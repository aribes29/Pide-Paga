import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { resolve } from 'node:path';
import { inspectSql, sqlProgram } from '../scripts/sql-policy.mjs';

function check(text) {
  const canonical = (name) => resolve(name).split(String.fromCharCode(92)).join('/');
  const filename = canonical('sql-policy-fixture.ts');
  const host = ts.createCompilerHost({});
  const original = host.getSourceFile.bind(host);
  const exists = host.fileExists.bind(host);
  host.fileExists = (name) => canonical(name) === filename || exists(name);
  host.getSourceFile = (name, lang, ...rest) =>
    canonical(name) === filename
      ? ts.createSourceFile(name, text, lang, true)
      : original(name, lang, ...rest);
  const program = sqlProgram([filename], host);
  return inspectSql(program, [program.getSourceFile(filename)]);
}
test('la política SQL permite valores enlazados y opciones de estructura fijas', () => {
  const result = check(
    "const names='name'; const sort=flag?'ASC':'DESC'; db.prepare('SELECT '+names+' FROM products ORDER BY name '+sort+' LIMIT ?').bind(limit);",
  );
  assert.deepEqual(result, { checked: 1, findings: [] });
});
test('la política SQL rechaza campos pegados a la consulta y ejecución sin bind', () => {
  for (const sql of [
    "function save(name:string){db.prepare('SELECT '+name).bind();}",
    "const passthrough=(sql:string)=>db.prepare(sql).bind(); function read(field:string){passthrough('SELECT '+field);}",
    "db.prepare('SELECT ?').first();",
    "const prepared=db.prepare('SELECT ?'); prepared.first();",
    "db.exec('SELECT 1');",
  ])
    assert.ok(check(sql).findings.length > 0, sql);
});
