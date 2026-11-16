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
          ...fonts.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `/projects/raff/${f}` }, injectTo: 'head' as const })),
          ...js.map((c) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: `/projects/raff/${c.fileName}` }, injectTo: 'head' as const })),
        ];
      },
    },
  };
}

/**
 * Raff is served from https://abdulhadi.review/projects/raff/ as a static build.
 * Routing is hash-based (#/shop, #/p/<slug>) so the host needs no rewrite rules.
 * `@backend` resolves to the in-browser mock server, or to an empty module when
 * VITE_USE_MOCK=false — so a real-API build ships none of the mock code or seed data.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, here('.'), '');
  const mock = env.VITE_USE_MOCK !== 'false';
  return {
    base: '/projects/raff/',
    plugins: [react(), preloadFirstScreen([/reem-kufi-arabic-600-normal/, /ibm-plex-sans-arabic-arabic-400-normal/], [/src\/mock\/server\.ts$/, /src\/pages\/Home\.tsx$/])],
    resolve: { alias: { '@backend': here(mock ? './src/mock/server.ts' : './src/mock/none.ts') } },
    esbuild: { legalComments: 'none' },
    server: { port: 5184, strictPort: true },
    preview: { port: 4174 },
    build: {
      target: 'es2022',
      outDir: '../../dist/projects/raff',
      emptyOutDir: true,
      sourcemap: false,
      cssCodeSplit: true,
    },
  };
});
