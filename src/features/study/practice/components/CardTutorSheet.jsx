import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Sparkles } from 'lucide-react';
import { Sheet } from '../../shared/components/Sheet.jsx';
import { Markdown } from '../../tutor/components/Markdown.jsx';
import { hoursLabel, makeId } from '../../shared/lib/utils.js';
import { TOKEN_CAP } from '../../shared/content.js';
import { CARD_TUTOR_COST, buildCardContext, sendCardTutorMessage } from '../lib/cardTutor.js';
import { playUiSound } from '../../shared/lib/sounds.js';

// Plošča s pogovorom o eni sami kartici med vadbo. Sporočila hrani starš
// (PracticePage), da pogovor preživi zaprtje plošče; nič se ne shrani na strežnik.
export function CardTutorSheet({
  deckName,
  card,
  reverse = false,
  revealed = false,
  dataDeckColor,
  tokens,
  nextTopUpHours,
  onTokensChange,
  messages,
  onMessagesChange,
  sending,
  onSendingChange,
  onClose,
}) {
  const [text, setText] = useState('');
  const sendingRef = useRef(false);
  const logRef = useRef(null);
  const textareaRef = useRef(null);

  const trimmed = text.trim();
  const outOfTokens = (tokens ?? 0) < CARD_TUTOR_COST;
  const canSend = trimmed !== '' && !sending && !outOfTokens;

  // Drži pogled ob spodnjem robu, ko se odgovor dopisuje.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, sending]);

  // Samodejno večanje vnosnega polja.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  const send = async (raw) => {
    const content = (raw ?? text).trim();
    if (!content || sending || sendingRef.current || outOfTokens) return;

    sendingRef.current = true;
    playUiSound('send');
    const userMsg = { id: makeId('ct'), role: 'user', text: content };
    const assistantMsg = { id: makeId('ct'), role: 'assistant', text: '' };
    const history = [...messages, userMsg];

    onMessagesChange([...history, assistantMsg]);
    setText('');
    onSendingChange(true);

    const buffer = { text: '' };
    let timer = null;
    const flush = () => {
      if (!buffer.text) return;
      const delta = buffer.text;
      buffer.text = '';
      onMessagesChange((prev) =>
        prev.map((m) => (m.id === assistantMsg.id ? { ...m, text: m.text + delta } : m))
      );
    };
    const onDelta = (field, delta) => {
      // Razmišljanja modela v tej strnjeni plošči ne prikazujemo.
      if (field !== 'text') return;
      buffer.text += delta;
      if (timer == null) {
        timer = window.setTimeout(() => {
          timer = null;
          flush();
        }, 40);
      }
    };

    try {
      const result = await sendCardTutorMessage(
        {
          card: buildCardContext({ deckName, card, reverse, revealed }),
          messages: history.map((m) => ({ role: m.role, text: m.text })),
        },
        onDelta,
        (event) => {
          if (event.type === 'tokens') onTokensChange?.(event.tokens);
        }
      );
      if (result && typeof result.tokens === 'number') onTokensChange?.(result.tokens);
    } catch (err) {
      if (timer != null) {
        window.clearTimeout(timer);
        timer = null;
      }
      flush();
      const message = err?.message || 'Prišlo je do napake. Poskusi znova.';
      onMessagesChange((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, text: m.text ? `${m.text}\n\n*${message}*` : `*${message}*` }
            : m
        )
      );
    } finally {
      if (timer != null) window.clearTimeout(timer);
      flush();
      sendingRef.current = false;
      onSendingChange(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const lastId = messages[messages.length - 1]?.id;

  return (
    <Sheet
      title="Pomoč tutorja"
      className="cardtutor-sheet"
      dataDeckColor={dataDeckColor}
      onClose={onClose}
      footer={
        <div className="cardtutor__composer">
          {outOfTokens && (
            <p className="credit-note">
              <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Zmanjkalo ti je kreditov. +6 kreditov dobiš {hoursLabel(nextTopUpHours)}.</span>
            </p>
          )}

          <div className="tutor-composer">
            <div className="tutor-composer__row">
              <textarea
                ref={textareaRef}
                className="tutor-composer__input"
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Vprašaj o tej kartici …"
                aria-label="Sporočilo tutorju o kartici"
              />
              <button
                type="button"
                className="tutor-send"
                data-sound="none"
                onClick={() => send()}
                disabled={!canSend}
                aria-label="Pošlji sporočilo"
              >
                <ArrowUp size={22} strokeWidth={2.25} aria-hidden="true" />
              </button>
            </div>
          </div>

          <p className="cardtutor__cost">
            <Sparkles size={12} strokeWidth={1.75} aria-hidden="true" />
            <span>
              Vsak odgovor porabi {CARD_TUTOR_COST} kredit · na voljo {tokens ?? 0}/{TOKEN_CAP}
            </span>
          </p>
        </div>
      }
    >
      <div className="cardtutor__log" ref={logRef}>
        {messages.length === 0 && (
          <div className="cardtutor__intro">
            <span className="msg__avatar" aria-hidden="true">
              <Bot size={20} strokeWidth={1.75} />
            </span>
            <p className="cardtutor__intro-text">
              {revealed
                ? 'Tutor ti lahko razloži odgovor in zakaj je pravilen.'
                : 'Tutor ti pomaga z namigi, ne da bi izdal odgovor.'}
            </p>
            <button
              type="button"
              className="cardtutor__suggestion"
              data-sound="none"
              onClick={() => send(revealed ? 'Razloži mi odgovor s te kartice.' : 'Daj mi namig.')}
              disabled={outOfTokens}
            >
              {revealed ? 'Razloži mi odgovor' : 'Daj mi namig'}
            </button>
          </div>
        )}

        {messages.map((message) =>
          message.role === 'user' ? (
            <div key={message.id} className="msg msg--user">
              <div className="msg__bubble">
                <p className="msg__text">{message.text}</p>
              </div>
            </div>
          ) : (
            <div key={message.id} className="msg msg--assistant">
              <span className="msg__avatar" aria-hidden="true">
                <Bot size={20} strokeWidth={1.75} />
              </span>
              <div className="msg__body">
                {message.text === '' && sending && message.id === lastId ? (
                  <span className="typing" aria-label="Tutor piše">
                    <span className="typing__dot" />
                    <span className="typing__dot" />
                    <span className="typing__dot" />
                  </span>
                ) : message.text ? (
                  <Markdown streaming={sending && message.id === lastId}>
                    {message.text}
                  </Markdown>
                ) : null}
              </div>
            </div>
          )
        )}
      </div>
    </Sheet>
  );
}
