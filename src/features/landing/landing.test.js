import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { faqGroups, plainText } from './faq.js';
import { conversionsLabel, creditsLabel, messagesLabel } from './credits.js';
import { ROUTES, matchRoute, normalizePath } from './routes.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const PAGE_FILES = {
  '/': 'pages/HomePage.jsx',
  '/kako-deluje': 'pages/HowPage.jsx',
  '/o-znamu': 'pages/AboutPage.jsx',
  '/pomoc': 'pages/HelpPage.jsx',
};

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'styles' ? [] : sourceFiles(full);
    return /\.(jsx|js)$/.test(entry.name) && !entry.name.endsWith('.test.js') ? [full] : [];
  });
}

test('matches public routes regardless of a trailing slash and rejects unknown paths', () => {
  assert.equal(normalizePath('/pomoc/'), '/pomoc');
  assert.equal(normalizePath(''), '/');
  assert.equal(matchRoute('/kako-deluje/')?.id, 'how');
  assert.equal(matchRoute('/api/boot'), null);
  assert.equal(new Set(ROUTES.map((route) => route.path)).size, ROUTES.length);
});

test('uses correct Slovenian noun forms for credits, conversions and messages', () => {
  assert.deepEqual([1, 2, 3, 5, 40].map(creditsLabel), [
    '1 kredit',
    '2 kredita',
    '3 kredite',
    '5 kreditov',
    '40 kreditov',
  ]);
  assert.equal(conversionsLabel(2), '2 pretvorbi');
  assert.equal(messagesLabel(30), '30 sporočil');
});

test('FAQ entries have unique ids and plain-text answers without link markup', () => {
  const ids = faqGroups.flatMap((group) => [group.id, ...group.items.map((item) => item.id)]);
  assert.equal(new Set(ids).size, ids.length);
  for (const item of faqGroups.flatMap((group) => group.items)) {
    assert.ok(item.q.trim() && item.a.trim());
    assert.doesNotMatch(plainText(item.a), /\]\(/);
  }
});

test('landing accordions opt into the page reveal animation', () => {
  const accordion = readFileSync(join(root, 'components/Accordion.jsx'), 'utf8');
  const helpPage = readFileSync(join(root, PAGE_FILES['/pomoc']), 'utf8');
  assert.match(accordion, /<div className="acc" data-reveal>/);
  assert.match(helpPage, /<h2 className="helpgroup__title"[^>]*data-reveal>/);
});

test('internal links on public pages point to existing pages and anchors', () => {
  const faqIds = new Set(faqGroups.flatMap((group) => [group.id, ...group.items.map((i) => i.id)]));
  const anchorsOf = (path) => {
    const ids = new Set(
      [...readFileSync(join(root, PAGE_FILES[path]), 'utf8').matchAll(/\bid="([^"]+)"/g)].map(
        (match) => match[1]
      )
    );
    if (path === '/pomoc') faqIds.forEach((id) => ids.add(id));
    ids.add('kontakt');
    return ids;
  };

  const links = [];
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    for (const match of text.matchAll(/(?:to=|href=)["'`](\/[^"'`]*)["'`]|\]\((\/[^)]*)\)|to: '(\/[^']*)'/g)) {
      links.push({ file, target: match[1] || match[2] || match[3] });
    }
  }
  assert.ok(links.length > 10);

  for (const { file, target } of links) {
    const [path, hash] = target.split('#');
    if (path.startsWith('/favicon') || path.startsWith('/api')) continue;
    assert.ok(PAGE_FILES[path], `${file}: unknown page ${target}`);
    if (hash) assert.ok(anchorsOf(path).has(hash), `${file}: missing anchor ${target}`);
  }
});
