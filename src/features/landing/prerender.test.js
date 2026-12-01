import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { faqGroups, plainText } from './faq.js';
import { ROUTES, routeUrl } from './routes.js';

test('production pages expose their content and metadata without JavaScript', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'znam-prerender-'));
  try {
    execFileSync(process.execPath, [
      resolve('node_modules', 'vite', 'bin', 'vite.js'),
      'build',
      '--outDir',
      outDir,
      '--emptyOutDir',
    ], { stdio: 'pipe' });

    const headings = {
      home: 'hero__title',
      how: 'Od strani v zvezku do kompleta, ki ga znaš',
      about: 'Manj priprave, več razumevanja',
      help: 'Odgovori na pogosta vprašanja',
    };
    const sitemap = readFileSync(join(outDir, 'sitemap.xml'), 'utf8');
    const robots = readFileSync(join(outDir, 'robots.txt'), 'utf8');
    assert.match(robots, /User-agent: \*\s+Allow: \//);
    for (const route of ROUTES) {
      const html = readFileSync(join(outDir, route.path.slice(1), 'index.html'), 'utf8');
      assert.ok(html.includes(`<title>${route.title}</title>`));
      assert.ok(html.includes(`<link rel="canonical" href="${routeUrl(route)}"`));
      assert.ok(html.includes(`content="${route.description}"`));
      assert.ok(sitemap.includes(`<loc>${routeUrl(route)}</loc>`));
      assert.ok(html.includes('<main id="glavna-vsebina"'));
      assert.ok(html.includes(headings[route.id]));
      assert.ok(html.includes('href="/pomoc"'));

      const faqScript = html.match(/<script id="faq-jsonld" type="application\/ld\+json">([^<]+)<\/script>/);
      if (route.id !== 'help') {
        assert.equal(faqScript, null);
        continue;
      }
      assert.ok(faqScript);
      const faq = JSON.parse(faqScript[1]);
      const items = faqGroups.flatMap((group) => group.items);
      assert.equal(faq.mainEntity.length, items.length);
      for (const item of items) {
        assert.ok(html.includes(`id="${item.id}-panel" role="region" aria-labelledby="${item.id}-btn">`));
        assert.ok(faq.mainEntity.some((entry) =>
          entry.name === item.q && entry.acceptedAnswer.text === plainText(item.a)
        ));
      }
    }
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});
