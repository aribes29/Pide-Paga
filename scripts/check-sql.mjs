import { resolve } from 'node:path';
import { inspectSql, productionFiles, sqlProgram } from './sql-policy.mjs';

const paths = productionFiles(resolve('src'));
const program = sqlProgram(paths);
const { checked, findings } = inspectSql(
  program,
  paths.map((path) => program.getSourceFile(path)),
);
for (const f of findings) console.error(f.file + ':' + f.line + ':' + f.column + ': ' + f.message);
if (findings.length || !checked) process.exitCode = 1;
else console.log('Política SQL: ' + checked + ' consultas preparadas comprobadas.');
