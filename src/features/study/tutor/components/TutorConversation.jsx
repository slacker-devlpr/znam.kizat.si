import { useEffect, useRef } from 'react';
import { Bot, ChevronLeft } from 'lucide-react';
import { Markdown } from './Markdown.jsx';
import { Spinner } from '../../shared/components/Spinner.jsx';
import { fixMathDelimiters } from '../lib/tutor.js';

function Reasoning({ text, active }) {
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!active) return;
    const element = bodyRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [text, active]);

  return (
    <div className="msg__reasoning">
      <div className="msg__reasoning-header">
        <span className="msg__reasoning-label">Razmišljam</span>
        {active && <Spinner size="sm" decorative />}
      </div>
      <div className="msg__reasoning-body" ref={bodyRef}>
        <p className="msg__reasoning-text">{text}</p>
      </div>
    </div>
  );
}

export function TutorConversation({ chat, sending, scrollRef, onBack }) {
  return (
    <div className="tutor__chat">
      <header className="tutor__header">
        <button
          type="button"
          className="icon-btn icon-btn--small tutor__back"
          onClick={onBack}
          aria-label="Nazaj"
        >
          <ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <h1 className="tutor__title">{chat.title}</h1>
      </header>

      <div className="chat" ref={scrollRef}>
        {chat.messages.map((message) =>
          message.role === 'user' ? (
            <div key={message.id} className="msg msg--user">
              <div className="msg__bubble">
                {message.image && (
                  <img className="msg__image" src={message.image} alt="Priložena slika" />
                )}
                {message.text && <p className="msg__text">{message.text}</p>}
              </div>
            </div>
          ) : (
            <div key={message.id} className="msg msg--assistant">
              <span className="msg__avatar" aria-hidden="true">
                <Bot size={20} strokeWidth={1.75} />
              </span>
              <div className="msg__body">
                {message.reasoning && message.text === '' ? (
                  <Reasoning text={message.reasoning} active={sending} />
                ) : null}
                {message.text === '' && !message.reasoning && sending ? (
                  <span className="typing" aria-label="Tutor piše">
                    <span className="typing__dot" />
                    <span className="typing__dot" />
                    <span className="typing__dot" />
                  </span>
                ) : message.text ? (
                  <Markdown>{fixMathDelimiters(message.text)}</Markdown>
                ) : null}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
