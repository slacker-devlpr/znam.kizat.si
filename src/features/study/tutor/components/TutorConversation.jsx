import { useEffect, useRef, useState } from 'react';
import { BookOpen, Bot, ChevronDown, ChevronLeft, Reply, X } from 'lucide-react';
import { Markdown } from './Markdown.jsx';
import { TutorThinking } from './TutorThinking.jsx';
import { fixMathDelimiters } from '../lib/tutor.js';
import { lockScroll, unlockScroll } from '../../../../shared/lib/scrollLock.js';
import { useModalFocus } from '../../../../shared/lib/useModalFocus.js';

// Trajanje izhodne animacije povečane slike (ujemati se mora s CSS).
const IMAGE_CLOSE_MS = 200;

function MessageSources({ citations }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="msg__sources">
      <button
        type="button"
        className="msg__sources-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <BookOpen size={16} strokeWidth={2} aria-hidden="true" />
        <span>Viri</span>
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className={`msg__sources-chevron${open ? ' msg__sources-chevron--open' : ''}`}
        />
      </button>
      {open && (
        <ul className="msg__sources-list">
          {citations.map((citation) => (
            <li key={citation.url}>
              <a href={citation.url} target="_blank" rel="noopener noreferrer">
                {citation.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TutorConversation({
  chat,
  sending,
  deckActionThinking,
  searching,
  applyingMessageId,
  scrollRef,
  onBack,
  onPickSuggestion,
  suggestionsDisabled = false,
}) {
  const [expandedImage, setExpandedImage] = useState(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timeoutRef = useRef(null);
  const imageViewerRef = useRef(null);
  useModalFocus(imageViewerRef, Boolean(expandedImage));

  const openImage = (src) => {
    closingRef.current = false;
    setClosing(false);
    setExpandedImage(src);
  };

  const closeImage = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    timeoutRef.current = window.setTimeout(() => setExpandedImage(null), IMAGE_CLOSE_MS);
  };

  useEffect(() => {
    if (!expandedImage) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeImage();
    };
    window.addEventListener('keydown', onKeyDown);
    lockScroll();
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unlockScroll();
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, [expandedImage]);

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
        {chat.messages.map((message, index) => {
          if (message.role === 'user') {
            return (
              <div key={message.id} className="msg msg--user">
                <div className="msg__bubble">
                  {message.image && (
                    <button
                      type="button"
                      className="msg__image-button"
                      onClick={() => openImage(message.image)}
                      aria-label="Povečaj priloženo sliko"
                    >
                      <img className="msg__image" src={message.image} alt="" />
                    </button>
                  )}
                  {message.text && <p className="msg__text">{message.text}</p>}
                </div>
              </div>
            );
          }

          const isLast = index === chat.messages.length - 1;
          const isThinking = isLast && sending && message.text === '';
          // Predlagani odgovori se pokažejo šele, ko je pisanje končano, in le
          // pod zadnjim sporočilom — s tem pošiljanje novega sporočila (ali
          // nadaljevanje pogovora) stare predloge samodejno skrije.
          const showSuggestions =
            isLast &&
            !sending &&
            Array.isArray(message.suggestions) &&
            message.suggestions.length > 0;

          return (
            <div key={message.id} className="msg msg--assistant">
              <span
                className={`msg__avatar${isThinking ? ' msg__avatar--thinking' : ''}`}
                aria-hidden="true"
              >
                <Bot size={20} strokeWidth={1.75} />
              </span>
              <div className="msg__body">
                {isLast && (
                  <TutorThinking
                    active={isThinking || deckActionThinking || searching}
                    hasReasoning={Boolean(message.reasoning)}
                    hasImage={Boolean(chat.messages[index - 1]?.image)}
                    hasDeckAction={deckActionThinking}
                    hasSearch={searching}
                  />
                )}
                {message.text ? <Markdown>{fixMathDelimiters(message.text)}</Markdown> : null}
                {Array.isArray(message.citations) && message.citations.length > 0 && (
                  <MessageSources citations={message.citations} />
                )}
                {showSuggestions && (
                  <div
                    className="msg__suggestions"
                    role="group"
                    aria-label="Predlagana nadaljevalna vprašanja"
                  >
                    {message.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="msg__suggestion"
                        data-sound="none"
                        onClick={() => onPickSuggestion?.(suggestion)}
                        disabled={suggestionsDisabled}
                      >
                        <Reply size={16} strokeWidth={2} aria-hidden="true" />
                        <span>{suggestion}</span>
                      </button>
                    ))}
                  </div>
                )}
                {message.deckActionDecision && (
                  <p className="tutor-deck-action__status" role="status">
                    {message.deckActionDecision === 'rejected'
                      ? 'Predlog zavrnjen; nič ni bilo spremenjeno.'
                      : message.deckActionApplied
                        ? 'Predlog sprejet in spremembe uveljavljene.'
                        : message.id === applyingMessageId
                          ? 'Uveljavljam spremembe …'
                          : 'Predlog sprejet, vendar sprememb ni bilo mogoče uveljaviti.'}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="tutor__fade" aria-hidden="true" />
      {expandedImage && (
        <div
          className={`msg-image-overlay${closing ? ' msg-image-overlay--closing' : ''}`}
          onClick={closeImage}
        >
          <div
            ref={imageViewerRef}
            className={`msg-image-viewer${closing ? ' msg-image-viewer--closing' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label="Povečana priložena slika"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="icon-btn msg-image-viewer__close"
              onClick={closeImage}
              aria-label="Zapri povečano sliko"
            >
              <X size={24} aria-hidden="true" />
            </button>
            <img src={expandedImage} alt="Povečana priložena slika" />
          </div>
        </div>
      )}
    </div>
  );
}
