import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/**
 * Preloads what the first screen needs but Vite can't see statically: the two font files it
 * paints with (Arabic display + body) and the lazily imported chunks it always requests.
 */
function preloadFirstScreen(patterns: RegExp[], chunks: RegExp[]): Plugin {
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle ?? {};
        const fonts = Object.keys(bundle).filter((f) => f.endsWith('.woff2') && patterns.some((p) => p.test(f)));
        const js = Object.values(bundle).filter((c) => c.type === 'chunk' && !!c.facadeModuleId && chunks.some((p) => p.test(c.facadeModuleId!.replace(/\\/g, '/'))));
        return [
          ...fonts.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `/projects/sufra/${f}` }, injectTo: 'head' as const })),
          ...js.map((c) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: `/projects/sufra/${c.fileName}` }, injectTo: 'head' as const })),
        ];
      },
    },
  };
}

/**
 * Sufra is served from https://abdulhadi.review/projects/sufra/ as a static build.
 * Routing is hash-based (#/r/<slug>, #/track/<id>) so the host needs no rewrite rules.
 * `@backend` resolves to the in-browser mock server, or to an empty module when
 * VITE_USE_MOCK=false — so a real-API build ships none of the mock code or seed data.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, here('.'), '');
  const mock = env.VITE_USE_MOCK !== 'false';
  // The cuisine names go into the bundle so the prerender and the first client render show the real
  // row (it wraps to two lines on phones). A real-API build gets null and shows the skeleton.
  const seedCuisines = mock
    ? (JSON.parse(readFileSync(here('./src/mock/data/cuisines.json'), 'utf8')) as { cuisines: { id: string; name: unknown }[] }).cuisines.map(({ id, name }) => ({ id, name }))
    : null;
  return {
    base: '/projects/sufra/',
    plugins: [react(), preloadFirstScreen([/noto-naskh-arabic-arabic-700-normal/, /ibm-plex-sans-arabic-arabic-400-normal/], [/src\/mock\/server\.ts$/, /src\/pages\/Home\.tsx$/])],
    resolve: { alias: { '@backend': here(mock ? './src/mock/server.ts' : './src/mock/none.ts') } },
    define: { __SEED_CUISINES__: JSON.stringify(seedCuisines) },
    esbuild: { legalComments: 'none' },
    server: { port: 5185, strictPort: true },
    preview: { port: 4175 },
    build: {
      target: 'es2022',
      outDir: '../../dist/projects/sufra',
      emptyOutDir: true,
      sourcemap: false,
      cssCodeSplit: true,
    },
  };
});
