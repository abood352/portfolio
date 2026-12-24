// Fast single-demo check: typechecks src/demos/apps/<id>.tsx with the project compiler options
// and cross-checks the CSS-module classes it uses against src/demos/apps/<id>.module.css.
// Usage: node tools/demos/check-one.mjs <id> [<id> ...]
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const ids = process.argv.slice(2);
if (!ids.length) {
  console.error('Usage: node tools/demos/check-one.mjs <id> [<id> ...]');
  process.exit(1);
}

const cfgPath = path.join(root, 'tsconfig.json');
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(cfgPath, ts.sys.readFile).config, ts.sys, root);
const files = ids.map((id) => path.join(root, 'src/demos/apps', `${id}.tsx`));
const missing = files.filter((f) => !existsSync(f));
if (missing.length) {
  console.error(`Missing: ${missing.join(', ')}`);
  process.exit(1);
}

const program = ts.createProgram(files, { ...cfg.options, noEmit: true, incremental: false, composite: false });
const wanted = new Set(files.map((f) => path.resolve(f).toLowerCase()));
const diagnostics = ts
  .getPreEmitDiagnostics(program)
  .filter((d) => !d.file || wanted.has(path.resolve(d.file.fileName).toLowerCase()));

let failed = false;
for (const d of diagnostics) {
  failed = true;
  const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
  if (d.file) {
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
    console.log(`TS${d.code} ${path.relative(root, d.file.fileName)}:${line + 1}:${character + 1} ${msg}`);
  } else console.log(`TS${d.code} ${msg}`);
}

const banned = [
  [/(linear|radial|conic)-gradient\(/g, 'gradient'],
  [/backdrop-filter/g, 'backdrop-filter'],
  [/text-shadow/g, 'text-shadow'],
  [/filter:\s*blur/g, 'blur filter'],
];

for (const id of ids) {
  const tsx = readFileSync(path.join(root, 'src/demos/apps', `${id}.tsx`), 'utf8');
  const cssPath = path.join(root, 'src/demos/apps', `${id}.module.css`);
  if (!existsSync(cssPath)) continue;
  const css = readFileSync(cssPath, 'utf8');
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

  const open = (noComments.match(/{/g) ?? []).length;
  const close = (noComments.match(/}/g) ?? []).length;
  if (open !== close) {
    failed = true;
    console.log(`CSS ${id}.module.css: unbalanced braces ({ ${open} vs } ${close})`);
  }

  const imp = tsx.match(/import\s+(\w+)\s+from\s+'\.\/[\w-]+\.module\.css'/);
  if (imp) {
    const name = imp[1];
    const defined = new Set([...noComments.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]));
    const used = new Set([
      ...[...tsx.matchAll(new RegExp(`\\b${name}\\.([A-Za-z_]\\w*)`, 'g'))].map((m) => m[1]),
      ...[...tsx.matchAll(new RegExp(`\\b${name}\\[['"\`]([\\w-]+)['"\`]\\]`, 'g'))].map((m) => m[1]),
    ]);
    const undefinedClasses = [...used].filter((c) => !defined.has(c));
    if (undefinedClasses.length) {
      failed = true;
      console.log(`CSS ${id}: used in tsx but not defined in module css: ${undefinedClasses.join(', ')}`);
    }
  }

  for (const [re, label] of banned) {
    const n = (noComments.match(re) ?? []).length;
    if (n) console.log(`STYLE-WARN ${id}.module.css: ${n}x ${label} (remove unless it is a functional data visual)`);
  }
  if (/[\u2014]/.test(tsx.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''))) {
    console.log(`COPY-WARN ${id}.tsx: contains an em dash in code/copy; use a comma, colon or separate sentence in UI text`);
  }
}

console.log(failed ? 'CHECK FAILED' : 'CHECK OK');
process.exit(failed ? 1 : 0);
