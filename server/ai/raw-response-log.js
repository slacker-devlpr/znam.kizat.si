// Lokalno beleženje surovih odgovorov modela (za odpravljanje napak).
// Vsak odgovor se shrani v svojo datoteko v mapi ai-debug/, zadnji pa tudi v
// ai-debug/latest.txt, da ga je med preizkušanjem v localhostu hitro videti.
// Zapis je privzeto vklopljen lokalno, izklopljen pa v produkciji (Vercel) in
// med testi; nikoli ne sme prekiniti pretvorbe, zato so napake samo zabeležene.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const LOG_DIR = path.resolve(process.cwd(), process.env.AI_DEBUG_DIR || 'ai-debug');

// AI_DEBUG_RAW=on/off ročno preklopi zapis; brez nastavitve velja privzeto
// vedenje (lokalni strežnik da, Vercel in testi ne).
export function isRawAiLoggingEnabled() {
  const flag = String(process.env.AI_DEBUG_RAW || '').trim().toLowerCase();
  if (flag === 'on' || flag === '1' || flag === 'true') return true;
  if (flag === 'off' || flag === '0' || flag === 'false') return false;
  return !process.env.VERCEL && !process.env.NODE_TEST_CONTEXT;
}

function fileTimestamp(date) {
  // 2026-11-17T14-05-01-123Z — v imenu datoteke ni dvopičij (Windows).
  return date.toISOString().replace(/[:.]/g, '-');
}

function safeLabel(value) {
  const cleaned = String(value || '')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return cleaned || 'vir';
}

function buildFileContent({
  kind,
  source,
  attempt,
  model,
  maxTokens,
  finishReason,
  detail,
  raw,
  createdAt,
}) {
  const lines = [
    '# Surov odgovor modela',
    '',
    `- Čas: ${createdAt.toISOString()}`,
    `- Namen: ${kind}`,
  ];
  if (source) lines.push(`- Vir: ${source}`);
  lines.push(`- Poskus: ${attempt}`);
  if (model) lines.push(`- Model: ${model}`);
  if (typeof maxTokens === 'number') lines.push(`- max_tokens: ${maxTokens}`);
  if (finishReason) lines.push(`- finish_reason: ${finishReason}`);
  if (detail) lines.push(`- Opomba: ${detail}`);
  lines.push(
    `- Dolžina odgovora: ${raw.length} znakov`,
    '',
    '===== SUROV ODGOVOR (od tu naprej nedotaknjen) =====',
    raw
  );
  return lines.join('\n');
}

// Shrani en surov odgovor in vrne pot do datoteke (ali null, če zapis ni
// vklopljen oziroma ne uspe).
export async function saveRawAiResponse({
  kind = 'ai',
  source = '',
  attempt = 1,
  model = '',
  maxTokens,
  finishReason = '',
  detail = '',
  raw = '',
}) {
  if (!isRawAiLoggingEnabled()) return null;

  try {
    const createdAt = new Date();
    const content = buildFileContent({
      kind,
      source,
      attempt,
      model,
      maxTokens,
      finishReason,
      detail,
      raw: String(raw ?? ''),
      createdAt,
    });

    await mkdir(LOG_DIR, { recursive: true });
    const filename = `${fileTimestamp(createdAt)}_${safeLabel(source)}_poskus-${attempt}.txt`;
    const filePath = path.join(LOG_DIR, filename);
    await writeFile(filePath, content, 'utf8');

    // Zadnji odgovor vedno tudi v latest.txt, da ga ni treba iskati.
    try {
      await writeFile(path.join(LOG_DIR, 'latest.txt'), content, 'utf8');
    } catch {
      /* latest.txt je le pripomoček; napaka ne vpliva na zapis odgovora */
    }

    console.log(`[AI] Surov odgovor modela shranjen: ${filePath}`);
    return filePath;
  } catch (err) {
    console.warn(`[AI] Surovega odgovora ni bilo mogoče shraniti: ${err?.message || err}`);
    return null;
  }
}
