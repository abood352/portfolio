import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/**
 * Preloads what the first screen needs but Vite can't see statically: the two font files it
 * paints with (Arabic display + body), the lazily imported chunks it always requests, and those
 * chunks' stylesheets — the prerendered HTML must not paint before its CSS (that was a layout shift).
 */
function preloadFirstScreen(patterns: RegExp[], chunks: RegExp[]): Plugin {
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle ?? {};
        const fonts = Object.keys(bundle).filter((f) => f.endsWith('.woff2') && patterns.some((p) => p.test(f)));
        const js = Object.values(bundle).filter((c) => c.type === 'chunk' && [c.facadeModuleId ?? '', ...c.moduleIds].some((id) => chunks.some((p) => p.test(id.replace(/\\/g, '/')))));
        // CSS of the first-screen chunks and of the shared chunks they import
        const css = new Set<string>();
        const seen = new Set<string>();
        const walk = (name: string) => {
          const c = bundle[name];
          if (!c || c.type !== 'chunk' || seen.has(name)) return;
          seen.add(name);
          c.viteMetadata?.importedCss.forEach((f) => css.add(f));
          c.imports.forEach(walk);
        };
        js.forEach((c) => walk(c.fileName));
        // the entry stylesheet is small once gzipped: inlining it saves the request round trip before first paint
        const inlined = html.replace(/<link rel="stylesheet"[^>]*href="[^"]*?\/(assets\/[^"/]+\.css)"[^>]*>/g, (m, f: string) => {
          const a = bundle[f];
          return a && a.type === 'asset' ? `<style>${String(a.source)}</style>` : m;
        });
        const tags = [
          // small chunk stylesheets are inlined: one less render-blocking request on slow networks
          ...[...css]
            .filter((f) => !html.includes(f))
            .map((f) => {
              const a = bundle[f];
              const src = a && a.type === 'asset' ? String(a.source) : '';
              return src && src.length < 12_000
                ? { tag: 'style', children: src, injectTo: 'head' as const }
                : { tag: 'link', attrs: { rel: 'stylesheet', crossorigin: '', href: `/projects/midad/${f}` }, injectTo: 'head' as const };
            }),
          ...fonts.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `/projects/midad/${f}` }, injectTo: 'head' as const })),
        ];
        // The app script starts after the first frame (public/theme.js reads this list): the prerendered
        // first screen paints without competing with ~100 KB of JS, which is what the mobile LCP waits for.
        const scripts: string[] = [];
        let page = inlined.replace(/<link rel="modulepreload"[^>]*href="([^"]+)"[^>]*>\s*/g, (_m, h: string) => (scripts.push(h), ''));
        page = page.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>\s*/, (_m, h: string) => (scripts.unshift(h), ''));
        for (const c of js) scripts.push(`/projects/midad/${c.fileName}`);
        page = page.replace('<script src="/projects/midad/theme.js">', `<meta name="midad-entry" content="${[...new Set(scripts)].join(',')}" />
    <script src="/projects/midad/theme.js">`);
        return { html: page, tags };
      },
    },
  };
}

/**
 * Midad is served from https://abdulhadi.review/projects/midad/ as a static build.
 * Routing is hash-based (#/doctors, #/doctor/<slug>) so the host needs no rewrite rules.
 * `@backend` resolves to the in-browser mock server, or to an empty module when
 * VITE_USE_MOCK=false — so a real-API build ships none of the mock code or seed data.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, here('.'), '');
  const mock = env.VITE_USE_MOCK !== 'false';
  return {
    base: '/projects/midad/',
    plugins: [react(), preloadFirstScreen([/ibm-plex-sans-arabic-arabic-400-normal/, /noto-kufi-arabic-arabic-800-normal/], [/src\/mock\/server\.ts$/, /src\/pages\/Home\.tsx$/])],
    resolve: { alias: { '@backend': here(mock ? './src/mock/server.ts' : './src/mock/none.ts') } },
    esbuild: { legalComments: 'none' },
    server: { port: 5191, strictPort: true },
    preview: { port: 4181 },
    build: {
      target: 'es2022',
      outDir: '../../dist/projects/midad',
      emptyOutDir: true,
      sourcemap: false,
      cssCodeSplit: true,
    },
  };
});
