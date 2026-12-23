import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const property = (node) =>
  ts.isPropertyAccessExpression(node)
    ? node.name.text
    : ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)
      ? node.argumentExpression.text
      : null;
const constant = (decl) =>
  decl && ts.isVariableDeclaration(decl) && (decl.parent.flags & ts.NodeFlags.Const) !== 0;
const walk = (node, visit) => {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
};

export function inspectSql(program, files) {
  const checker = program.getTypeChecker();
  const refs = new Map(),
    findings = [];
  let checked = 0;
  const symbol = (node) => checker.getSymbolAtLocation(node);
  for (const file of files)
    walk(file, (node) => {
      if (!ts.isIdentifier(node)) return;
      const s = symbol(node);
      if (!s) return;
      if (!refs.has(s)) refs.set(s, []);
      refs.get(s).push(node);
    });
  const uses = (decl) => (refs.get(symbol(decl.name)) ?? []).filter((use) => use !== decl.name);
  const invocation = (use) =>
    ts.isCallExpression(use.parent) && use.parent.expression === use ? use.parent : null;
  function fixed(node, visiting = new Set()) {
    if (!node || visiting.has(node)) return false;
    const next = new Set(visiting).add(node);
    const safe = (value) => fixed(value, next);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return true;
    if (ts.isParenthesizedExpression(node)) return safe(node.expression);
    if (ts.isTemplateExpression(node))
      return node.templateSpans.every((span) => safe(span.expression));
    if (ts.isConditionalExpression(node)) return safe(node.whenTrue) && safe(node.whenFalse);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken)
      return safe(node.left) && safe(node.right);
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const decl = symbol(node.expression)?.valueDeclaration;
      const fn = decl?.initializer;
      return Boolean(
        constant(decl) && fn && ts.isArrowFunction(fn) && !ts.isBlock(fn.body) && safe(fn.body),
      );
    }
    if (ts.isIdentifier(node)) {
      const decl = symbol(node)?.valueDeclaration;
      if (constant(decl)) return safe(decl.initializer);
      if (decl && ts.isParameter(decl) && ts.isArrowFunction(decl.parent)) {
        const fn = decl.parent,
          local = fn.parent;
        if (!constant(local) || !ts.isIdentifier(local.name) || local.initializer !== fn)
          return false;
        const calls = uses(local);
        return (
          calls.length > 0 &&
          calls.every((use) => safe(invocation(use)?.arguments[fn.parameters.indexOf(decl)]))
        );
      }
    }
    return false;
  }
  const bound = (value) =>
    property(value.parent) === 'bind' &&
    value.parent.expression === value &&
    Boolean(invocation(value.parent));
  const requireBind = (call) => {
    if (bound(call)) return true;
    const decl = call.parent;
    return Boolean(
      constant(decl) &&
        ts.isIdentifier(decl.name) &&
        decl.initializer === call &&
        uses(decl).length > 0 &&
        uses(decl).every(bound),
    );
  };
  const report = (node, message) => {
    const source = node.getSourceFile();
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart());
    findings.push({
      file: relative(process.cwd(), source.fileName),
      line: line + 1,
      column: character + 1,
      message,
    });
  };
  for (const file of files)
    walk(file, (node) => {
      const method = property(node);
      if (method === 'prepare') {
        const call = invocation(node);
        if (!call) {
          report(node, 'Usa prepare directamente, sin pasar el método por alias.');
          return;
        }
        checked++;
        if (!fixed(call.arguments[0]))
          report(node, 'La estructura SQL debe ser fija; pasa los datos por bind().');
        if (!requireBind(call))
          report(node, 'Ejecuta la consulta preparada únicamente a través de bind().');
      }
      if (
        method === 'exec' &&
        checker.getTypeAtLocation(node.expression).getSymbol()?.name !== 'RegExp'
      )
        report(node, 'No ejecutes SQL crudo desde src/; usa prepare().bind().');
    });
  return { checked, findings };
}

export function productionFiles(dir) {
  const generated = new Set(['showcase-assets.ts', 'browser-asset.ts', 'noctiva-font-assets.ts']);
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory()
      ? productionFiles(path)
      : /\.(?:[cm]?[jt]sx?)$/.test(entry.name) && !generated.has(entry.name)
        ? [path]
        : [];
  });
}
export function sqlProgram(files, host) {
  return ts.createProgram(
    files,
    {
      allowJs: true,
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      skipLibCheck: true,
    },
    host,
  );
}
