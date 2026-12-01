import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const escapeAttr = (value) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Javne strani izrišemo ob gradnji, da so vsebina in metapodatki dostopni
// tudi odjemalcem, ki ne izvajajo JavaScripta.
function prerenderRoutes() {
  let outDir = 'dist';
  let root = process.cwd();
  return {
    name: 'znam-prerender-routes',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      root = config.root;
    },
    async closeBundle() {
      const source = readFileSync(join(outDir, 'index.html'), 'utf8');
      const { ROUTES, routeUrl } = await import(
        pathToFileURL(join(root, 'src/features/landing/routes.js')).href
      );
      const { faqJsonLd } = await import(
        pathToFileURL(join(root, 'src/features/landing/jsonld.js')).href
      );

      const server = await createServer({
        configFile: false,
        root,
        plugins: [react()],
        server: { middlewareMode: true },
        appType: 'custom',
      });
      try {
        const { renderLanding } = await server.ssrLoadModule('/src/features/landing/prerender.jsx');
        for (const route of ROUTES) {
          const title = escapeAttr(route.title);
          const description = escapeAttr(route.description);
          const url = routeUrl(route);
          if (!source.includes('<div id="root"></div>')) {
            throw new Error('Cannot prerender landing pages: root element not found.');
          }
          let html = source
            .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${title}</title>`)
            .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, (_, a, b) => `${a}${description}${b}`)
            .replace(/(<link rel="canonical" href=")[^"]*(")/, (_, a, b) => `${a}${url}${b}`)
            .replace(/(<meta property="og:title" content=")[^"]*(")/, (_, a, b) => `${a}${title}${b}`)
            .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, (_, a, b) => `${a}${description}${b}`)
            .replace(/(<meta property="og:url" content=")[^"]*(")/, (_, a, b) => `${a}${url}${b}`)
            .replace(/(<meta name="twitter:title" content=")[^"]*(")/, (_, a, b) => `${a}${title}${b}`)
            .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, (_, a, b) => `${a}${description}${b}`)
            .replace('<div id="root"></div>', () => `<div id="root">${renderLanding(route)}</div>`);

          if (route.id === 'help') {
            const json = JSON.stringify(faqJsonLd()).replace(/</g, '\\u003c');
            html = html.replace(
              '</head>',
              `    <script id="faq-jsonld" type="application/ld+json">${json}</script>\n  </head>`
            );
          }

          const dir = route.path === '/' ? outDir : join(outDir, route.path.slice(1));
          mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, 'index.html'), html);
        }
      } finally {
        await server.close();
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), prerenderRoutes()],
  server: {
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
});
