// Turns each standalone app in apps/<id> into a self-contained project folder that builds outside the monorepo.
// Usage (from the repo root): node tools/publish/export-app.mjs --out <dir> [--ids a,b] [--lock]
// Without --ids every gallery entry with a liveUrl is exported. An existing <out>/<id> is replaced only when
// it is a real folder without .git that carries this script's marker (core/package.json).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SITE = 'https://abdulhadi.review';
const DEV_DEPENDENCIES = ['@types/node', '@types/react', '@types/react-dom', '@vitejs/plugin-react', 'typescript', 'vite'];
// Used when neither the app nor the root package.json declares a version.
const FALLBACK_VERSIONS = { '@types/node': '^26.6.6' };
const SKIPPED = new Set(['node_modules', 'dist', '.ssr', '.vscode', '.idea']);
// Present in every folder this script generates, and written first so an interrupted run can be retried.
const MARKER = 'core/package.json';
const LOCK_ATTEMPTS = 3;
const USAGE = 'Usage: node tools/publish/export-app.mjs --out <dir> [--ids a,b] [--lock]';
const GITIGNORE = 'node_modules\ndist\n.ssr\n*.local\n*.tsbuildinfo\n.env\n';

const require = createRequire(path.join(ROOT, 'package.json'));
const readText = (file) => fs.readFileSync(file, 'utf8');
const readJson = (file) => JSON.parse(readText(file));

function fail(message) {
  throw new Error(message);
}

/** Resolves symlinks and junctions on the longest existing prefix, so containment checks can't be fooled. */
function realPath(target) {
  let current = path.resolve(target);
  const rest = [];
  while (!fs.existsSync(current)) {
    rest.unshift(path.basename(current));
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.join(fs.realpathSync.native(current), ...rest);
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const relativeTo = (base, file) => path.relative(base, file).split(path.sep).join('/');

async function loadProjects() {
  const { build } = require('esbuild');
  const result = await build({
    entryPoints: [path.join(ROOT, 'src/data/projects.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'silent',
    loader: { '.webp': 'text', '.jpg': 'text', '.svg': 'text', '.css': 'empty' },
  });
  const code = Buffer.from(result.outputFiles[0].text).toString('base64');
  const module = await import(`data:text/javascript;base64,${code}`);
  return module.projects ?? fail('src/data/projects.ts does not export `projects`');
}

// ---------- copy and rewrite ----------

/** One rule for everything copied out of the repository: no builds, editor settings or local secrets. */
function isPublishable(source) {
  const name = path.basename(source);
  if (SKIPPED.has(name) || name.endsWith('.tsbuildinfo') || name.endsWith('.local')) return false;
  return !name.startsWith('.env') || name === '.env.example';
}

function copySources(id, target) {
  const core = path.join(ROOT, 'packages/core');
  fs.mkdirSync(path.join(target, 'core'), { recursive: true });
  fs.copyFileSync(path.join(core, 'package.json'), path.join(target, MARKER));
  fs.cpSync(path.join(core, 'src'), path.join(target, 'core/src'), { recursive: true, filter: isPublishable });

  const app = path.join(ROOT, 'apps', id);
  fs.cpSync(app, target, {
    recursive: true,
    // The app README is rewritten into the generated one.
    filter: (from) => from === app || (from !== path.join(app, 'README.md') && isPublishable(from)),
  });
}

// ---------- replacing an earlier export ----------

/** Why an existing target must not be deleted, or null when it is safe to replace. */
function refusal(target) {
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isDirectory()) return 'exists and is not a real directory (file, link or junction)';
  if (fs.lstatSync(path.join(target, '.git'), { throwIfNoEntry: false })) return 'contains .git';
  if (!fs.existsSync(path.join(target, MARKER))) return `has no ${MARKER}, so this script did not generate it`;
  return null;
}

/** Unlinks node_modules junctions left by local builds, so the delete can never reach through one. */
function unlinkModules(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink() && entry.name === 'node_modules') fs.rmdirSync(full);
    else if (entry.isDirectory()) unlinkModules(full);
  }
}

function removeTarget(target) {
  if (!fs.existsSync(target)) return;
  unlinkModules(target);
  fs.rmSync(target, { recursive: true, force: true, maxRetries: 3 });
}

function replaceOnce(target, file, search, replacement) {
  const full = path.join(target, file);
  const text = readText(full);
  const found = text.split(search).length - 1;
  if (found !== 1) fail(`${file}: expected exactly one ${JSON.stringify(search)}, found ${found}`);
  fs.writeFileSync(full, text.replace(search, () => replacement));
}

function rewritePaths(id, target) {
  replaceOnce(target, 'vite.config.ts', `outDir: '../../dist/projects/${id}'`, "outDir: 'dist'");
  replaceOnce(target, 'tsconfig.json', '"../../packages/core/src"', '"core/src"');
  replaceOnce(target, 'scripts/prerender.mjs', `'../../../dist/projects/${id}/index.html'`, "'../dist/index.html'");
  const html = path.join(target, 'index.html');
  fs.writeFileSync(html, readText(html).replaceAll('../../node_modules/', './node_modules/'));
}

/** Fails if a config, script or HTML file still depends on the monorepo layout. */
function checkStandalone(target) {
  for (const file of walk(target)) {
    const name = relativeTo(target, file);
    if (name.startsWith('src/') || name.startsWith('core/') || !/\.(?:[cm]?[jt]sx?|json|html)$/.test(name)) continue;
    const leftover = ['../../', 'packages/core', 'dist/projects'].find((needle) => readText(file).includes(needle));
    if (leftover) fail(`${name}: still contains ${JSON.stringify(leftover)}`);
  }
  // Vite options that would reach outside the project folder.
  const config = readText(path.join(target, 'vite.config.ts'));
  const outside = /['"`]\.\.(?:\/|['"`])/.exec(config);
  if (outside) fail(`vite.config.ts: refers to a parent folder (${config.slice(outside.index, outside.index + 40)})`);
}

// ---------- package.json ----------

/** Bare package names imported by src/** and core/src/**, plus every @fontsource package referenced. */
function importedPackages(target) {
  const ts = require('typescript');
  const aliases = Object.keys(
    ts.parseConfigFileTextToJson('tsconfig.json', readText(path.join(target, 'tsconfig.json'))).config.compilerOptions
      .paths ?? {},
  );
  const packages = new Set();
  const add = (specifier) => {
    if (/^(?:\.|\/|node:|virtual:|data:|https?:)/.test(specifier) || aliases.includes(specifier)) return;
    const name = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
    if (!builtinModules.includes(name)) packages.add(name);
  };

  const sources = [...walk(path.join(target, 'src')), ...walk(path.join(target, 'core/src'))];
  for (const file of sources) {
    if (/\.[cm]?[jt]sx?$/.test(file)) {
      for (const { fileName } of ts.preProcessFile(readText(file), true, true).importedFiles) add(fileName);
    } else if (file.endsWith('.css')) {
      for (const match of readText(file).matchAll(/@import\s+(?:url\()?\s*['"]~?([^'"]+)['"]/g)) {
        // A bare CSS import can also be a sibling file.
        if (!fs.existsSync(path.join(path.dirname(file), match[1]))) add(match[1]);
      }
    }
  }
  for (const file of [...walk(path.join(target, 'src')), path.join(target, 'index.html')]) {
    for (const match of readText(file).matchAll(/@fontsource(?:-variable)?\/[a-z0-9-]+/g)) packages.add(match[0]);
  }
  return packages;
}

const sorted = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : 1)));

function writePackageJson(id, target) {
  const app = readJson(path.join(ROOT, 'apps', id, 'package.json'));
  const root = readJson(path.join(ROOT, 'package.json'));
  const version = (name) => {
    const declared = (pkg) => pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
    // Font ranges always come from the root package.json.
    const own = name.startsWith('@fontsource') ? undefined : declared(app);
    const range = own ?? declared(root) ?? FALLBACK_VERSIONS[name];
    return range ?? fail(`no version known for "${name}" (needed by ${id}): add it to the root package.json`);
  };

  const dependencies = { '@pf/core': 'file:./core' };
  for (const name of new Set(['react', 'react-dom', ...importedPackages(target)])) {
    if (name !== '@pf/core' && name !== 'vite') dependencies[name] = version(name);
  }
  const devDependencies = Object.fromEntries(DEV_DEPENDENCIES.map((name) => [name, version(name)]));

  const result = { ...app, name: id, dependencies: sorted(dependencies), devDependencies };
  fs.writeFileSync(path.join(target, 'package.json'), `${JSON.stringify(result, null, 2)}\n`);
}

// ---------- Markdown ----------

/** Adapts monorepo paths to the standalone layout: only in code and relative link targets, never in prose or URLs. */
function standaloneMarkdown(id, text) {
  // Fenced blocks, inline code spans (within one paragraph) and link targets.
  const paths = /^[ \t]*(```|~~~)[\s\S]*?(?:^[ \t]*\1|(?![\s\S]))|(`+)(?:(?!\n[ \t]*\n)[\s\S])*?\2|(?<=\]\()(?![a-z][a-z\d+.-]*:)[^)\s]+/gim;
  const monorepo = new RegExp(
    `(https?://[^\\s\`"'<>)]+)|(?<![\\w/.-])(?:\\.{1,2}/)*(?:(packages/core)(?![\\w-])|apps/${id}/)`,
    'g',
  );
  const adapt = (part) => part.replace(monorepo, (_match, url, core) => url ?? (core ? 'core' : ''));
  return text.replace(/\r\n/g, '\n').replace(paths, adapt);
}

/**
 * Removes the app README's monorepo-only command block (the "Run locally" section replaces it) and
 * returns the dev port it advertises, as long as vite.config.ts really sets that port.
 */
function takeMonorepoCommands(id, notes) {
  const block = [...notes.matchAll(/^```bash\n[\s\S]*?^```[ \t]*(?:\n|$)/gm)].find(
    ([text]) => text.includes(`dev:${id}`) || text.includes('from the repo root'),
  );
  if (!block) return { notes, port: '<port>' };
  const rest = (notes.slice(0, block.index) + notes.slice(block.index + block[0].length))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const advertised = /localhost:(\d+)/.exec(block[0])?.[1];
  const config = readText(path.join(ROOT, 'apps', id, 'vite.config.ts'));
  const configured = /\bserver:\s*\{[^}]*?\bport:\s*(\d+)/.exec(config)?.[1];
  return { notes: rest, port: advertised && advertised === configured ? advertised : '<port>' };
}

function buildReadme(id, project, tagline, { notes, port }) {
  const nameEn = project.nameEn ?? id[0].toUpperCase() + id.slice(1);
  const tech = project.tech.map((item) => `\`${item}\``).join(' · ');
  return `<div align="center">

# ${project.name} · ${nameEn}

**${tagline}**

[![Live app](https://img.shields.io/badge/Live%20app-Open-1f4d3a?style=for-the-badge)](${SITE}/projects/${id}/) [![Portfolio](https://img.shields.io/badge/Portfolio-abdulhadi.review-b9a779?style=for-the-badge)](${SITE})

${tech}

<img src="docs/cover.webp" alt="${nameEn} screenshot" width="900" />

</div>

---

<div dir="rtl" align="right">

## عن المشروع

**${project.category}** · ${project.year}

${project.description}

**المشكلة:** ${project.problem}

**الحل:** ${project.solution}

### أبرز المزايا

${project.features.map((feature) => `- ${feature}`).join('\n')}

</div>

---

## Run locally

\`\`\`bash
npm install
npm run dev        # http://localhost:${port}/projects/${id}/
npm run build      # type-check, build and prerender to dist/
\`\`\`

Runs fully in the browser on a built-in mock server, so no backend is needed. \`core/\` holds the shared plumbing (service layer, auth, i18n, theme, router, formatters) used by all my portfolio apps.

## Technical notes

${notes}

---

Designed and built by **Abdulhadi Almohammad** ([@abood352](https://github.com/abood352)) · [abdulhadi.review](${SITE})
`;
}

function writeMarkdown(id, target, project, tagline, warnings) {
  const source = readText(path.join(ROOT, 'apps', id, 'README.md'))
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/^\s*# [^\n]*\n/, '')
    .trim();
  const docs = path.join(target, 'docs');
  const files = walk(docs).filter((file) => file.endsWith('.md'));
  for (const file of files) fs.writeFileSync(file, standaloneMarkdown(id, readText(file)));
  const readme = path.join(target, 'README.md');
  fs.writeFileSync(readme, standaloneMarkdown(id, buildReadme(id, project, tagline, takeMonorepoCommands(id, source))));

  for (const file of [readme, ...files]) {
    readText(file)
      .split('\n')
      .forEach((line, index) => {
        if (/apps\/|packages\/|dist\/projects\/|from the repo root|-w apps\//.test(line) || line.includes(`dev:${id}`)) {
          warnings.push(`${id}/${relativeTo(target, file)}:${index + 1}: ${line.trim()}`);
        }
      });
  }
}

// ---------- lock file ----------

async function lock(id, target) {
  const command = 'npm install --package-lock-only --ignore-scripts --no-audit --no-fund';
  for (let attempt = 1; attempt <= LOCK_ATTEMPTS; attempt++) {
    console.log(`  ${id}: resolving package-lock.json (attempt ${attempt}/${LOCK_ATTEMPTS})`);
    // shell: npm is a .cmd file on Windows; the command is a constant.
    const result = spawnSync(command, { cwd: target, shell: true, stdio: 'inherit', timeout: 5 * 60_000 });
    if (result.status === 0 && fs.existsSync(path.join(target, 'package-lock.json'))) return;
    if (attempt < LOCK_ATTEMPTS) await sleep(5_000 * attempt);
  }
  fail(`${id}: npm could not create package-lock.json after ${LOCK_ATTEMPTS} attempts`);
}

// ---------- main ----------

async function main() {
  const { values: args } = parseArgs({
    options: { out: { type: 'string' }, ids: { type: 'string' }, lock: { type: 'boolean', default: false } },
  });
  if (!args.out) fail(USAGE);
  const out = realPath(args.out);
  if (isInside(realPath(ROOT), out)) fail(`--out must be outside the portfolio repository: ${out}`);

  const projects = await loadProjects();
  const ids = args.ids
    ? [...new Set(args.ids.split(',').map((s) => s.trim()).filter(Boolean))]
    : projects.filter((p) => p.liveUrl).map((p) => p.id);
  if (!ids.length) fail('no project ids to export');
  const meta = readJson(path.join(ROOT, 'tools/publish/meta-apps.json'));

  // Validate everything before the first folder is deleted.
  const jobs = ids.map((id) => {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) fail(`${id}: not a safe folder name`);
    const project = projects.find((p) => p.id === id && p.liveUrl) ?? fail(`${id}: no gallery entry with a liveUrl`);
    if (!fs.existsSync(path.join(ROOT, 'apps', id, 'README.md'))) fail(`${id}: apps/${id}/README.md not found`);
    const tagline = meta[id]?.tagline ?? fail(`${id}: no tagline in tools/publish/meta-apps.json`);
    const cover = path.join(ROOT, 'public', project.image);
    if (!fs.existsSync(cover)) fail(`${id}: gallery image not found: ${cover}`);
    const target = path.join(out, id);
    if (isInside(target, realPath(ROOT))) fail(`${id}: ${target} contains the portfolio repository`);
    return { id, project, tagline, cover, target };
  });

  // Every target is checked before the first one is touched; a refusal fails that id only.
  const allowed = jobs.filter(({ id, target }) => {
    const reason = refusal(target);
    if (reason) {
      console.error(`export-app: ${id}: refusing to replace ${target}: it ${reason}`);
      process.exitCode = 1;
    }
    return !reason;
  });

  const warnings = [];
  for (const { id, project, tagline, cover, target } of allowed) {
    removeTarget(target);
    copySources(id, target);
    rewritePaths(id, target);
    checkStandalone(target);
    writePackageJson(id, target);
    fs.writeFileSync(path.join(target, '.gitignore'), GITIGNORE);
    fs.mkdirSync(path.join(target, 'docs'), { recursive: true });
    fs.copyFileSync(cover, path.join(target, 'docs/cover.webp'));
    writeMarkdown(id, target, project, tagline, warnings);
    if (args.lock) await lock(id, target);
    console.log(`${id}: exported ${walk(target).length} files to ${target}`);
  }

  if (warnings.length) {
    console.warn(`\nWarnings: ${warnings.length} Markdown line(s) still mention the monorepo, please review:`);
    for (const warning of warnings) console.warn(`  ${warning}`);
  }
}

try {
  await main();
} catch (error) {
  console.error(`export-app: ${error.message}`);
  process.exitCode = 1;
}
