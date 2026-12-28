// Branje pretočnega odgovora NDJSON (en dogodek JSON na vrstico), ki ga
// uporabljata Tutor in pomoč tutorja pri kartici. onDelta(field, delta) se
// kliče za 'reasoning' in 'text'; prek onEvent dobimo dogodke 'tokens',
// 'deck_action_start', 'retry', 'suggestions', 'search_status' in 'citations'.
// Funkcija vrne { tokens, deckAction, assistantMessageId } iz dogodka 'done'.
export async function readNdjsonStream(res, onDelta, onEvent = () => {}) {
  if (!res.body) {
    throw new Error('Strežnik ni vrnil odgovora.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let tokens = null;
  let deckAction = null;
  let assistantMessageId = null;
  let assistantMessage = null;
  let title = null;
  let completed = false;

  const processLines = (lines) => {
    for (const line of lines) {
      const s = line.trim();
      if (!s) continue;
      let evt;
      try {
        evt = JSON.parse(s);
      } catch {
        throw new Error('Odgovora strežnika ni bilo mogoče prebrati. Poskusi znova.');
      }
      if (evt.type === 'reasoning') onDelta('reasoning', evt.delta);
      else if (evt.type === 'text') onDelta('text', evt.delta);
      else if (evt.type === 'tokens') {
        tokens = typeof evt.tokens === 'number' ? evt.tokens : tokens;
        onEvent(evt);
      } else if (evt.type === 'deck_action_start') onEvent(evt);
      else if (evt.type === 'retry') onEvent(evt);
      else if (evt.type === 'suggestions') onEvent(evt);
      else if (evt.type === 'search_status' || evt.type === 'citations') onEvent(evt);
      else if (evt.type === 'deck_action') {
        deckAction = evt.action;
        onEvent(evt);
      }
      else if (evt.type === 'done') {
        completed = true;
        title = typeof evt.title === 'string' ? evt.title : null;
        tokens = typeof evt.tokens === 'number' ? evt.tokens : null;
        assistantMessageId = evt.assistantMessageId || null;
        assistantMessage = evt.assistantMessage || null;
        deckAction = evt.deckAction || deckAction;
      } else if (evt.type === 'error') {
        if (typeof evt.tokens === 'number') {
          tokens = evt.tokens;
          onEvent({ type: 'tokens', tokens });
        }
        const error = new Error(evt.message || 'Prišlo je do napake.');
        if (evt.code) error.code = evt.code;
        throw error;
      }
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      processLines(lines);
    }
    buffer += decoder.decode();
    processLines([buffer]);
    if (!completed) {
      throw new Error('Odgovor je bil prekinjen. Preveri pogovor in poskusi znova.');
    }
  } finally {
    reader.releaseLock();
  }

  return { tokens, deckAction, assistantMessageId, ...(title ? { title } : {}), ...(assistantMessage ? { assistantMessage } : {}) };
}
