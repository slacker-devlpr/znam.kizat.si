// Strežniška plast za DeepSeek (Tutor in pretvorba slik v flashcarde).
// API ključ živi samo na strežniku; odjemalec klice opravi prek /api/ai/*.
import OpenAI from 'openai';

const MODEL = 'deepseek-flash';

const SYSTEM_PROMPT = `Ti si Znam, prijazen in potrpežljiv slovenski inštruktor za dijake.
- Vedno odgovarjaj v slovenščini.
- Snov razloži jasno in korak za korakom, po potrebi s primeri.
- Uporabljaj Markdown za oblikovanje: naslove, sezname, tabele in poudarke.
- Matematične izraze zapisuj strogo v LaTeX in izključno z dolarskimi oklepaji: kratke izraze v besedilu med $...$ (v eni vrstici), samostojne enačbe med $$...$$ (vsaka v svoji vrstici, s prazno vrstico pred in za njo). Ne uporabljaj \\[ ... \\] ali \\( ... \\). Ne uporabljaj ukaza \\boxed{} za poudarjanje.
- Bodi spodbuden in prijazen ter ne preveč dolg.`;

const EXTRACT_SYSTEM_PROMPT = `Ti si Znam, pomočnik za učenje, ki iz slik zapiskov sestavlja flashcarde (učne kartice).

Iz priložene slike izlušči ključne pojme in jih zapiši kot flashcarde.

Odgovori IZKLJUČNO z veljavnim JSON poljem — brez uvoda, brez pojasnil in brez markdown oznak. Natančna oblika:

[
  { "front": "vprašanje ali pojem", "back": "odgovor ali razlaga" }
]

Pravila:
- Besedilo naj bo v slovenščini.
- "front" je kratko vprašanje ali pojem, "back" pa jasen, jedrnat odgovor ali razlaga.
- Ustvari največ 20 kartic in samo za res pomembno snov.
- Če na sliki ni prepoznavne snovi, vrni prazno polje [].`;

let client = null;

function getClient() {
  // Ključ beremo sproti (ne ob nalaganju modula), ker se .env naloži
  // šele po importih — glej server/dev-server.js.
  const apiKey = process.env.DEEPSEEK_API_KEY || '';
  if (!apiKey) {
    throw new Error('Manjka API ključ. Nastavi DEEPSEEK_API_KEY v okolju (npr. .env).');
  }
  if (!client) {
    const baseURL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
    client = new OpenAI({
      apiKey,
      baseURL,
    });
  }
  return client;
}

// Pretvori notranja sporočila v OpenAI (Chat Completions) obliko.
export function toApiMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((m) => m.role === 'user' || (m.role === 'assistant' && m.text && m.text.trim() !== ''))
    .map((m) => {
      if (m.role === 'user') {
        const blocks = [];
        if (m.image) blocks.push({ type: 'image_url', image_url: { url: m.image } });
        if (m.text) blocks.push({ type: 'text', text: m.text });
        return { role: 'user', content: blocks };
      }
      return { role: 'assistant', content: m.text };
    });
}

// Asinhroni generator: oddaja { type: 'reasoning'|'text', delta }.
export async function* streamTutor(messages) {
  const client = getClient();
  const stream = await client.chat.completions.create({
    model: MODEL,
    max_tokens: 8192,
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...toApiMessages(messages)],
    stream: true,
  });

  for await (const chunk of stream) {
    const delta = chunk.choices?.[0]?.delta;
    if (!delta) continue;
    if (delta.reasoning_content) yield { type: 'reasoning', delta: delta.reasoning_content };
    if (delta.content) yield { type: 'text', delta: delta.content };
  }
}

// Iz besedila modela varno izlušči seznam flashcardov.
export function parseCardsJson(text) {
  if (typeof text !== 'string') throw new Error('Model ni vrnil besedila.');

  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '');

  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Model ni vrnil veljavnega JSON-a.');
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error('Model ni vrnil veljavnega JSON-a.');
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.cards)
      ? parsed.cards
      : null;

  if (!list) throw new Error('Model ni vrnil seznama kartic.');

  return list
    .map((c) => ({
      front: String(c && c.front != null ? c.front : '').trim(),
      back: String(c && c.back != null ? c.back : '').trim(),
    }))
    .filter((c) => c.front && c.back);
}

// Pošlje sliko modelu in vrne seznam flashcardov [{ front, back }].
export async function extractCards(imageDataUrl) {
  const client = getClient();
  const completion = await client.chat.completions.create({
    model: MODEL,
    max_tokens: 4096,
    messages: [
      { role: 'system', content: EXTRACT_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: imageDataUrl } },
          { type: 'text', text: 'Sestavi flashcarde iz teh zapiskov.' },
        ],
      },
    ],
  });

  const content = completion?.choices?.[0]?.message?.content;
  return parseCardsJson(content);
}

// Prijazno sporočilo za napake modela.
export function friendlyAiError(err) {
  const status = err?.status;
  if (status === 401 || status === 403) return 'Neveljaven API ključ za umetno inteligenco.';
  if (status === 429) return 'Preveč zahtev za umetno inteligenco. Poskusi znova čez trenutek.';
  if (err?.message) return err.message;
  return 'Prišlo je do napake pri umetni inteligenci. Poskusi znova.';
}
