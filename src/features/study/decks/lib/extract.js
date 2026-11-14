import { MAX_FLASHCARD_DIRECT_UPLOAD_BYTES } from '../../../../../shared/flashcardSources.js';

async function readJsonResponse(res) {
  if (!res.ok) {
    let message = 'Prišlo je do napake na strežniku.';
    try {
      const data = await res.json();
      if (data && data.error) message = data.error;
    } catch {
      /* telo ni JSON */
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

async function readExtractionResponse(res) {
  const data = await readJsonResponse(res);
  return {
    cards: Array.isArray(data.cards) ? data.cards : [],
    tokens: typeof data.tokens === 'number' ? data.tokens : null,
  };
}

async function extractFromServer(file) {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch('/api/ai/extract', {
    method: 'POST',
    body,
    credentials: 'include',
  });
  return readExtractionResponse(res);
}

async function extractViaPrivateBlob(file) {
  const { upload } = await import('@vercel/blob/client');
  const prepareResponse = await fetch('/api/ai/upload-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ action: 'prepare', filename: file.name }),
  });
  const { pathname } = await readJsonResponse(prepareResponse);
  if (typeof pathname !== 'string') throw new Error('Nalaganja datoteke ni bilo mogoče pripraviti.');

  const blob = await upload(pathname, file, {
    access: 'private',
    handleUploadUrl: '/api/ai/upload-token',
    contentType: file.type || undefined,
  });

  const extractResponse = await fetch('/api/ai/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ pathname: blob.pathname }),
  });
  return readExtractionResponse(extractResponse);
}

// Pomožne funkcije za samodejno ustvarjanje flashcardov iz datotek.
// Pretvorbo opravi strežnik (DeepSeek), ki ob tem porabi 2 kredita.
// Večje datoteke se zaradi omejitve Vercel Functions naložijo neposredno v zasebno shrambo.
export async function extractCardsFromFile(file) {
  if (file.size <= MAX_FLASHCARD_DIRECT_UPLOAD_BYTES) return extractFromServer(file);
  return extractViaPrivateBlob(file);
}
