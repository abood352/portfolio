// Turns in-portfolio demos into standalone Vite projects, each ready to be its own repository.
// Usage (from the repo root): node tools/publish/export.mjs --out <dir> [--ids a,b] [--lock] [--allow-missing-meta]
import { execSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const templates = join(here, 'template');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const { values: args } = parseArgs({
  options: {
    out: { type: 'string' },
    ids: { type: 'string' },
    lock: { type: 'boolean', default: false },
    'allow-missing-meta': { type: 'boolean', default: false },
  },
});
if (!args.out) fail('Usage: node tools/publish/export.mjs --out <dir> [--ids a,b] [--lock] [--allow-missing-meta]');

/** Resolves links in the existing part of a path, so a junction cannot smuggle the output into the repo. */
function realPath(path) {
  if (existsSync(path)) return realpathSync.native(path);
  const parent = dirname(path);
  return parent === path ? path : join(realPath(parent), basename(path));
}

function isInside(parent, child) {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

const out = resolve(args.out);
if (isInside(realpathSync.native(repo), realPath(out))) fail(`--out must be outside the portfolio repository: ${out}`);

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const template = (name) => read(join(templates, name));
const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const sorted = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : 1)));

async function loadProjects() {
  const { build } = createRequire(join(repo, 'package.json'))('esbuild');
  const result = await build({
    entryPoints: [join(repo, 'src/data/projects.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    loader: { '.webp': 'text', '.jpg': 'text', '.svg': 'text', '.css': 'empty' },
  });
  const code = Buffer.from(result.outputFiles[0].text).toString('base64');
  return (await import(`data:text/javascript;base64,${code}`)).projects;
}

/* ───── source files ───── */

// First match wins: demos/apps sits inside demos.
const areas = [
  [join(repo, 'src/demos/apps'), 'src/apps'],
  [join(repo, 'src/demos'), 'src'],
  [join(repo, 'src/lib'), 'src/lib'],
];

function destinationOf(source) {
  for (const [from, to] of areas) {
    if (isInside(from, source)) return `${to}/${relative(from, source).split(sep).join('/')}`;
  }
  return null;
}

function resolveImport(importer, specifier) {
  const base = resolve(dirname(importer), specifier);
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find(
    (path) => existsSync(path) && lstatSync(path).isFile(),
  );
}

/*
 * Comments in the copied files that point at things the standalone project does not have.
 * Every expected text must still be there, so the table cannot go stale silently.
 */
const rewrites = {
  'src/styles/tokens.css': [
    [' (تُطابق src/config/tokens.ts)', ''],
    [
      ` *
 * خط الهوية الرسمي «قمرة» مدفوع ولا يُضمَّن دون رخصة ويب. عند توفرها ضع ملفات WOFF2
 * في public/fonts، فعّل التعريف التالي، ثم أضف 'Qomra' في أول --font وفي config/tokens.ts:
 *
 * @font-face { font-family: 'Qomra'; font-weight: 400; font-display: swap; src: url('/fonts/qomra-regular.woff2') format('woff2'); }
 * @font-face { font-family: 'Qomra'; font-weight: 700; font-display: swap; src: url('/fonts/qomra-bold.woff2') format('woff2'); }
`,
      '',
    ],
  ],
  'src/lib/focusTrap.ts': [
    [
      `at its edges (same behaviour as the trap in
 * game/useDialog). Call it from a keydown handler; it ignores every key except Tab.`,
      `at its edges.
 * Call it from a keydown handler; it ignores every key except Tab.`,
    ],
  ],
  'src/demos/demo.module.css': [['\n * لون المشروع يصل عبر --brand و--brand-2 من DemoHost.', '']],
};

/** Reads a portfolio source file as it will be published. */
function readSource(source) {
  const name = relative(repo, source).split(sep).join('/');
  return (rewrites[name] ?? []).reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error(`${name}: text to rewrite not found: ${from.trim().split('\n')[0]}`);
    return text.replace(from, () => to);
  }, read(source));
}

const IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\2/g;
const CSS_REFERENCE = /(?:@import\s+|\bfrom\s+|url\(\s*)['"]?\.{1,2}\//;

/** Follows relative imports from the entry files. Returns the rewritten files and the font packages they import. */
function collect(entries) {
  const files = new Map();
  const fonts = new Set();
  const queue = [...entries];
  while (queue.length) {
    const source = queue.pop();
    const target = destinationOf(source);
    if (files.has(target)) continue;
    const name = relative(repo, source).split(sep).join('/');
    let text = readSource(source);
    if (extname(source) === '.css') {
      if (CSS_REFERENCE.test(text)) throw new Error(`${name}: relative reference inside CSS is not supported`);
    } else {
      // only statements at the start of a line or dynamic imports: UI copy may contain the words "from"/"import"
      text = text.replace(/^(?:import\b|export\b|\}\s*from\b)[^;]*?['"][^'"\n]+['"]|\bimport\(\s*['"][^'"\n]+['"]/gm, (statement) =>
        statement.replace(IMPORT, (match, keyword, quote, specifier) => {
          if (!specifier.startsWith('.')) {
            const font = /^@fontsource\/[^/]+/.exec(specifier)?.[0];
            if (font) fonts.add(font);
            else if (!/^react(-dom)?(\/|$)/.test(specifier)) throw new Error(`${name}: unexpected package import '${specifier}'`);
            return match;
          }
          const found = resolveImport(source, specifier);
          const destination = found && destinationOf(found);
          if (!destination) throw new Error(`${name}: cannot map relative import '${specifier}'`);
          queue.push(found);
          let next = relative(dirname(target), destination).split(sep).join('/');
          if (!next.startsWith('.')) next = `./${next}`;
          if (!extname(specifier) || extname(specifier) !== extname(found)) next = next.replace(/\.tsx?$/, '');
          return `${keyword}${quote}${next}${quote}`;
        }),
      );
    }
    files.set(target, text);
  }
  return { files, fonts };
}

/* ───── one project ───── */

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const markdown = (text) => String(text).replace(/</g, '&lt;');

const rootPackage = JSON.parse(read(join(repo, 'package.json')));

function versionOf(name, section) {
  const version = rootPackage[section]?.[name];
  if (!version) throw new Error(`${name} is not listed in the root package.json ${section}`);
  return version;
}

function generate(entry, tagline) {
  const { id, name } = entry;
  const nameEn = entry.nameEn ?? id[0].toUpperCase() + id.slice(1);
  const cover = join(repo, 'public/projects', `${id}.webp`);
  if (!existsSync(cover)) throw new Error(`missing cover public/projects/${id}.webp`);

  const { files, fonts } = collect([`apps/${id}.tsx`, 'kit.ts', 'demo.module.css'].map((file) => join(repo, 'src/demos', file)));
  for (const [, font] of template('src/main.tsx').matchAll(/'(@fontsource\/[^/']+)/g)) fonts.add(font);

  const dependencies = sorted(
    Object.fromEntries(['react', 'react-dom', ...fonts].map((pkg) => [pkg, versionOf(pkg, 'dependencies')])),
  );
  const devDependencies = Object.fromEntries(
    ['@types/react', '@types/react-dom', '@vitejs/plugin-react', 'typescript', 'vite'].map((pkg) => [pkg, versionOf(pkg, 'devDependencies')]),
  );
  const manifest = {
    name: id,
    private: true,
    version: '1.0.0',
    type: 'module',
    scripts: { dev: 'vite', build: 'tsc -b && vite build', preview: 'vite preview' },
    dependencies,
    devDependencies,
  };

  const tech = entry.tech.includes('Vite')
    ? entry.tech
    : entry.tech.toSpliced(entry.tech.indexOf('TypeScript') + 1 || entry.tech.length, 0, 'Vite');

  files.set('.gitignore', template('gitignore'));
  files.set('package.json', json(manifest));
  for (const file of ['tsconfig.json', 'vite.config.ts', 'src/main.tsx', 'src/Shell.tsx', 'src/shell.module.css', 'src/vite-env.d.ts', 'src/styles/base.css']) {
    files.set(file, template(file));
  }
  files.set('src/styles/tokens.css', readSource(join(repo, 'src/styles/tokens.css')));
  files.set(
    'src/project.ts',
    `export const project = { id: ${JSON.stringify(id)}, name: ${JSON.stringify(name)} };\nexport { default as App } from './apps/${id}';\n`,
  );
  files.set(
    'index.html',
    fill(template('index.html'), {
      title: escapeHtml(`${name} · ${nameEn}`),
      summary: escapeHtml(entry.summary),
    }),
  );
  files.set(
    'README.md',
    fill(template('README.md'), {
      id,
      name: markdown(name),
      nameEn: markdown(nameEn),
      tagline: markdown(tagline),
      tech: tech.map((item) => `\`${item}\``).join(' · '),
      category: markdown(entry.category),
      year: entry.year,
      description: markdown(entry.description),
      problem: markdown(entry.problem),
      solution: markdown(entry.solution),
      features: entry.features.map((feature) => `- ${markdown(feature)}`).join('\n'),
    }),
  );
  files.set('docs/cover.webp', readFileSync(cover));
  return { files, manifest };
}

/* ───── check of the written project ───── */

const ts = createRequire(join(repo, 'package.json'))('typescript');

/** Like existsSync for a file, but the letter case must match too: the repositories are also built on Linux. */
function isFileWithExactCase(root, path) {
  let current = root;
  for (const part of relative(root, path).split(sep)) {
    if (!existsSync(current) || !lstatSync(current).isDirectory() || !readdirSync(current).includes(part)) return false;
    current = join(current, part);
  }
  return lstatSync(current).isFile();
}

function cssReferences(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const urls = [...code.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
  const imports = [...code.matchAll(/(?:@import|\bfrom)\s+(['"])([^'"]+)\1/g)].map((m) => m[2]);
  return [...urls.filter((url) => !/^(data:|https?:|#)/.test(url)), ...imports];
}

function assertImportsResolve(dir, files) {
  const broken = [];
  for (const [file, content] of files) {
    const isCss = file.endsWith('.css');
    if (!isCss && !/\.tsx?$/.test(file)) continue;
    const specifiers = isCss
      ? cssReferences(content)
      : ts.preProcessFile(content, true, true).importedFiles.map((f) => f.fileName).filter((s) => s.startsWith('.'));
    for (const specifier of specifiers) {
      const base = resolve(dir, dirname(file), specifier);
      const candidates = isCss ? [base] : [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')];
      if (!candidates.some((path) => isFileWithExactCase(dir, path))) broken.push(`${file} -> ${specifier}`);
    }
  }
  if (broken.length) throw new Error(`unresolved imports: ${broken.join(', ')}`);
}

/* ───── lock files: one npm resolution per distinct dependency set ───── */

const locks = new Map();

function lockFor({ name, version, dependencies, devDependencies }) {
  const key = JSON.stringify([dependencies, devDependencies]);
  if (!locks.has(key)) {
    console.log(`Resolving lock file for dependency set ${locks.size + 1} (first needed by ${name})…`);
    const dir = mkdtempSync(join(tmpdir(), 'export-lock-'));
    try {
      writeFileSync(join(dir, 'package.json'), json({ name: 'lock', version, private: true, dependencies, devDependencies }));
      execSync('npm install --package-lock-only --ignore-scripts --no-audit --no-fund', { cwd: dir, stdio: 'pipe' });
      locks.set(key, read(join(dir, 'package-lock.json')));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const lock = JSON.parse(locks.get(key));
  lock.name = name;
  lock.packages[''].name = name;
  return json(lock);
}

/* ───── run ───── */

/** Why an existing `<out>/<id>` must not be deleted, or null when it is safe to recreate it. */
function refusal(dir) {
  const stat = lstatSync(dir, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isDirectory()) return 'exists and is not a real folder';
  if (existsSync(join(dir, '.git'))) return 'contains .git';
  if (!existsSync(join(dir, 'src/project.ts'))) return 'has no src/project.ts, so this script did not generate it';
  return null;
}

/** Deletes one generated folder. A linked node_modules is unlinked first so its target is never touched. */
function remove(dir) {
  const modules = join(dir, 'node_modules');
  if (lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) rmdirSync(modules);
  rmSync(dir, { recursive: true, force: true });
}

const projects = await loadProjects();
const demos = new Map(
  projects.filter((p) => !p.liveUrl && existsSync(join(repo, 'src/demos/apps', `${p.id}.tsx`))).map((p) => [p.id, p]),
);
const ids = args.ids ? [...new Set(args.ids.split(',').map((id) => id.trim()).filter(Boolean))] : [...demos.keys()];
const unknown = ids.filter((id) => !demos.has(id));
if (unknown.length) fail(`Not an exportable demo: ${unknown.join(', ')}`);
if (!ids.length) fail('Nothing to export.');

const meta = JSON.parse(read(join(here, 'meta.json')));
const missing = ids.filter((id) => !meta[id]?.tagline);
if (missing.length && !args['allow-missing-meta']) {
  fail(`Missing in tools/publish/meta.json (${missing.length}): ${missing.join(', ')}`);
}

const failures = [];
for (const [index, id] of ids.entries()) {
  const dir = join(out, id);
  const reason = refusal(dir);
  if (reason) {
    failures.push(`${id}: refusing to delete ${dir}: it ${reason}`);
    continue;
  }
  try {
    remove(dir);
    const entry = demos.get(id);
    const { files, manifest } = generate(entry, meta[id]?.tagline ?? entry.category);
    if (args.lock) files.set('package-lock.json', lockFor(manifest));
    // the marker goes first, so an interrupted run leaves a folder the next one may still recreate
    for (const [file, content] of [['src/project.ts', files.get('src/project.ts')], ...files]) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), content);
    }
    assertImportsResolve(dir, files);
    if (args.lock) console.log(`[${index + 1}/${ids.length}] ${id}`);
  } catch (error) {
    failures.push(`${id}: ${error.stderr?.toString().trim() || error.message}`);
    try {
      remove(dir);
    } catch (cleanup) {
      failures.push(`${id}: could not remove the partial folder: ${cleanup.message}`);
    }
  }
}

for (const failure of failures) console.error(`FAILED ${failure}`);
const failed = new Set(failures.map((f) => f.split(':')[0])).size;
console.log(`Generated ${ids.length - failed}/${ids.length} projects in ${out}, ${failed} failed.`);
if (failures.length) process.exitCode = 1;
