import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const escapeAttr = (value) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Za vsako javno pot ustvari statični HTML z njenim naslovom, opisom in
// kanonično povezavo, da jih ob neposrednem nalaganju in deljenju povezav
// vidijo tudi iskalniki in družbena omrežja (aplikacija se sicer izrisuje v brskalniku).
function routeMetadata() {
  let outDir = 'dist';
  let root = process.cwd();
  return {
    name: 'znam-route-metadata',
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

      for (const route of ROUTES) {
        if (route.path === '/') continue;
        const title = escapeAttr(route.title);
        const description = escapeAttr(route.description);
        const url = routeUrl(route);
        let html = source
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${route.title}</title>`)
          .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${description}$2`)
          .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
          .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
          .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${description}$2`)
          .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
          .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
          .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, `$1${description}$2`);

        if (route.id === 'help') {
          const json = JSON.stringify(faqJsonLd()).replace(/</g, '\\u003c');
          html = html.replace(
            '</head>',
            `    <script type="application/ld+json">${json}</script>\n  </head>`
          );
        }

        const dir = join(outDir, route.path.slice(1));
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'index.html'), html);
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), routeMetadata()],
  server: {
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
});
