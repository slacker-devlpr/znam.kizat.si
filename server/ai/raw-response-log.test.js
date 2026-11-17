import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('shrani surov odgovor modela v svojo datoteko in latest.txt', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'znam-ai-debug-'));
  process.env.AI_DEBUG_RAW = 'on';
  process.env.AI_DEBUG_DIR = dir;
  try {
    const { saveRawAiResponse } = await import('./raw-response-log.js');
    const raw = '{\n  "cards": [{"type":"oneway","front":"a","back":"b"}]\n}';

    const file = await saveRawAiResponse({
      kind: 'extract-cards',
      source: 'zapiski-čšž.pdf',
      attempt: 1,
      model: 'deepseek-flash',
      maxTokens: 8192,
      finishReason: 'stop',
      raw,
    });

    assert.ok(file);
    assert.equal(path.dirname(file), path.resolve(dir));

    const content = await readFile(file, 'utf8');
    assert.match(content, /# Surov odgovor modela/);
    assert.match(content, /- Vir: zapiski-čšž\.pdf/);
    assert.match(content, /- Poskus: 1/);
    assert.match(content, /- finish_reason: stop/);
    // Surov izpis mora ostati popolnoma nespremenjen.
    assert.ok(content.endsWith('===== SUROV ODGOVOR (od tu naprej nedotaknjen) =====\n' + raw));

    const latest = await readFile(path.join(dir, 'latest.txt'), 'utf8');
    assert.equal(latest, content);

    const files = await readdir(dir);
    assert.equal(files.filter((name) => name.endsWith('.txt')).length, 2);
  } finally {
    delete process.env.AI_DEBUG_RAW;
    delete process.env.AI_DEBUG_DIR;
    await rm(dir, { recursive: true, force: true });
  }
});

test('brez izrecne nastavitve zapis med testi ni vklopljen', async () => {
  const { isRawAiLoggingEnabled } = await import('./raw-response-log.js');
  assert.equal(isRawAiLoggingEnabled(), false);
});
