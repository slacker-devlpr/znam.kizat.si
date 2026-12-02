// Pomožne funkcije za Tutorja. Pogovori in sporočila se zdaj shranjujejo na
// strežniku (po uporabnikih), odjemalec pa odgovore prejema kot pretočni NDJSON.
import { readNdjsonStream } from '../../shared/lib/ndjson.js';
import { CHATS_PAGE_SIZE } from '../../../../../shared/chatLimits.js';

// Velikost ene strani zgodovine pogovorov (strežnik vrne največ toliko).
export { CHATS_PAGE_SIZE };

async function apiError(res) {
  let message = 'Prišlo je do napake na strežniku.';
  try {
    const data = await res.json();
    if (data && data.error) message = data.error;
  } catch {
    /* telo ni JSON */
  }
  const err = new Error(message);
  err.status = res.status;
  return err;
}

// Naloži eno stran zgodovine (najnovejši pogovori so prvi).
// Vrne { chats, hasMore } — hasMore pove, ali je na voljo še ena stran.
export async function listChats({ limit = CHATS_PAGE_SIZE, offset = 0 } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const res = await fetch(`/api/chats?${params}`, { credentials: 'include' });
  if (!res.ok) throw await apiError(res);
  const data = await res.json();
  return {
    chats: Array.isArray(data.chats) ? data.chats : [],
    hasMore: data.hasMore === true,
  };
}

export async function createChat(title) {
  const res = await fetch('/api/chats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
    credentials: 'include',
  });
  if (!res.ok) throw await apiError(res);
  const data = await res.json();
  return data.chat;
}

export async function getChat(id) {
  const res = await fetch(`/api/chats/${encodeURIComponent(id)}`, {
    credentials: 'include',
  });
  if (!res.ok) throw await apiError(res);
  const data = await res.json();
  return data.chat;
}

export async function renameChat(id, title) {
  const res = await fetch(`/api/chats/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
    credentials: 'include',
  });
  if (!res.ok) throw await apiError(res);
  const data = await res.json();
  return data.chat;
}

export async function generateChatTitle(id, content) {
  const res = await fetch(`/api/chats/${encodeURIComponent(id)}/title`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
    credentials: 'include',
  });
  if (!res.ok) throw await apiError(res);
  const data = await res.json();
  return data.chat;
}

export async function deleteChat(id) {
  const res = await fetch(`/api/chats/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw await apiError(res);
}

export async function restoreChat(id) {
  const res = await fetch(`/api/chats/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) throw await apiError(res);
}

// Pošlje novo sporočilo v pogovor in sproti kliče onDelta z vsakim koščkom.
// Vrne { tokens } (novo stanje kreditov) ali null.
export async function sendMessage(
  chatId,
  { text, image, editMessageId, regenerateMessageId, suggestionsEnabled },
  onDelta,
  onEvent,
  onAccepted
) {
  const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      image,
      suggestionsEnabled,
      ...(editMessageId ? { editMessageId } : {}),
      ...(regenerateMessageId ? { regenerateMessageId } : {}),
    }),
    credentials: 'include',
  });

  if (!res.ok) {
    throw await apiError(res);
  }

  onAccepted?.();
  return readNdjsonStream(res, onDelta, onEvent);
}

export async function recordDeckActionDecision(chatId, messageId, { decision, applied }) {
  const res = await fetch(
    `/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/deck-action-decision`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, applied }),
      credentials: 'include',
    }
  );
  if (!res.ok) throw await apiError(res);
  const data = await res.json();
  return data.message;
}

export async function recordMessageFeedback(chatId, messageId, feedback) {
  const res = await fetch(
    `/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/feedback`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feedback }),
      credentials: 'include',
    }
  );
  if (!res.ok) throw await apiError(res);
  const data = await res.json();
  return data.message;
}

// Če model vrne LaTeX oklepaje \[ ... \] ali \( ... \) namesto dolarskih,
// jih pretvori v $$ ... $$ oz. $ ... $, da jih remark-math pravilno izriše.
// Pomožnik živi med skupnimi funkcijami, ker ga uporabljajo tudi kartice.
export { fixMathDelimiters } from '../../shared/lib/utils.js';

// Prebere sliko, jo pomanjša in vrne kot JPEG data URL (base64).
export function compressImage(file, maxSize = 1280, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Slike ni bilo mogoče prebrati.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Datoteka ni veljavna slika.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(reader.result);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
