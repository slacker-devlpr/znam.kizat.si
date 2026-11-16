// Pomoč tutorja pri posamezni flashcard med vadbo. Pogovor ostane samo na
// odjemalcu (nič se ne shranjuje), zato vsaka zahteva pošlje celotno zgodovino.
// Strežnik za vsak odgovor porabi 1 kredit in odgovori pretočno (NDJSON).
import { readNdjsonStream } from '../../shared/lib/ndjson.js';
import { TUTOR_COST } from '../../shared/content.js';

// Cena enega odgovora tutorja (enaka kot pri Tutorju; porabo obračuna strežnik).
export const CARD_TUTOR_COST = TUTOR_COST;

// Kontekst kartice, ki ga strežnik doda kot sistemsko sporočilo. `visibleSide`
// pove, katera stran je trenutno na kartici, `revealed` pa, ali je učenec
// kartico že obrnil in odgovor vidi.
export function buildCardContext({ deckName, card, reverse, revealed }) {
  return {
    deckName,
    front: card.front,
    back: card.back,
    type: card.type || 'oneway',
    visibleSide: reverse ? 'back' : 'front',
    revealed: Boolean(revealed),
  };
}

// Pošlje celoten pogovor in sproti kliče onDelta z vsakim koščkom odgovora.
// Prek onEvent prejme dogodke toka (npr. novo stanje kreditov ob napaki).
// Vrne { tokens } (novo stanje kreditov).
export async function sendCardTutorMessage({ card, messages }, onDelta, onEvent) {
  const res = await fetch('/api/ai/card-tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ card, messages }),
    credentials: 'include',
  });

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

  return readNdjsonStream(res, onDelta, onEvent);
}
