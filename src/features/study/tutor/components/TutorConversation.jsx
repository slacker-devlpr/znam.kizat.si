import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  ChevronDown,
  ChevronLeft,
  Copy,
  Pencil,
  Reply,
  RotateCw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from 'lucide-react';
import { Markdown } from './Markdown.jsx';
import { TutorThinking } from './TutorThinking.jsx';
import { ScrollBottomButton } from '../../shared/components/ScrollTopButton.jsx';
import { getSpeechText, splitSpeechText } from '../lib/speech.js';
import { lockScroll, unlockScroll } from '../../../../shared/lib/scrollLock.js';
import { useModalFocus } from '../../../../shared/lib/useModalFocus.js';

// Trajanje izhodne animacije povečane slike (ujemati se mora s CSS).
const IMAGE_CLOSE_MS = 200;

function messageHasSources(message) {
  return Array.isArray(message.citations) && message.citations.some((citation) => citation.cited !== false);
}

function MessageFooter({ message, showActions, onCopyMessage, onFeedback, onRegenerate, regenerateDisabled, onSpeak, speaking }) {
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const citations = Array.isArray(message.citations)
    ? message.citations.filter((citation) => citation.cited !== false)
    : [];
  const hasSources = citations.length > 0;
  const feedbackDisabled = String(message.id).startsWith('t-');
  const toggleFeedback = (value) => onFeedback?.(message, message.feedback === value ? null : value);

  return (
    <>
      <div className={`msg__footer${hasSources ? ' msg__footer--with-sources' : ''}`}>
        {hasSources && (
          <MessageSources open={sourcesOpen} onToggle={() => setSourcesOpen((value) => !value)} />
        )}
        {showActions && (
          <div className="msg__actions msg__actions--assistant">
            {message.text && (
              <button
                type="button"
                className="msg__action"
                onClick={() => onCopyMessage?.(message.text)}
                aria-label="Kopiraj odgovor"
                title="Kopiraj odgovor"
              >
                <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
            {message.text && (
              <button
                type="button"
                className={`msg__action${speaking ? ' msg__action--active' : ''}`}
                onClick={(event) => onSpeak(message, event.currentTarget.closest('.msg--assistant'))}
                aria-label={speaking ? 'Ustavi branje' : 'Preberi na glas'}
                aria-pressed={speaking}
                title={speaking ? 'Ustavi branje' : 'Preberi na glas'}
              >
                {speaking
                  ? <Square size={15} strokeWidth={1.75} aria-hidden="true" />
                  : <Volume2 size={16} strokeWidth={1.75} aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              className={`msg__action${message.feedback === 'like' ? ' msg__action--active' : ''}`}
              onClick={() => toggleFeedback('like')}
              disabled={feedbackDisabled}
              aria-pressed={message.feedback === 'like'}
              aria-label="Všeč mi je"
              title="Všeč mi je"
            >
              <ThumbsUp size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`msg__action${message.feedback === 'dislike' ? ' msg__action--active' : ''}`}
              onClick={() => toggleFeedback('dislike')}
              disabled={feedbackDisabled}
              aria-pressed={message.feedback === 'dislike'}
              aria-label="Ni mi všeč"
              title="Ni mi všeč"
            >
              <ThumbsDown size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="msg__action"
              onClick={() => onRegenerate?.(message)}
              disabled={feedbackDisabled || regenerateDisabled}
              aria-label="Ponovno ustvari odgovor"
              title="Ponovno ustvari odgovor"
            >
              <RotateCw size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {hasSources && sourcesOpen && (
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
    </>
  );
}

function MessageSources({ open, onToggle }) {
  return (
    <div className="msg__sources">
      <button
        type="button"
        className="msg__sources-toggle"
        aria-expanded={open}
        onClick={onToggle}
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
  onEditMessage,
  onCopyMessage,
  onFeedback,
  onRegenerate,
  onToast,
  editDisabled = false,
  regenerateDisabled = false,
  suggestionsDisabled = false,
  suggestionsEnabled = true,
}) {
  const [expandedImage, setExpandedImage] = useState(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timeoutRef = useRef(null);
  const imageViewerRef = useRef(null);
  const speechRef = useRef(null);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  useModalFocus(imageViewerRef, Boolean(expandedImage));

  const stopSpeech = () => {
    const session = speechRef.current;
    if (!session) return;
    speechRef.current = null;
    session.synth.cancel();
    setSpeakingMessageId(null);
  };

  const speakMessage = (message, element) => {
    if (speechRef.current?.messageId === message.id) {
      stopSpeech();
      return;
    }
    stopSpeech();
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      onToast?.('Branje na glas v tem brskalniku ni na voljo.');
      return;
    }
    const markdown = element?.querySelector('.msg__body .markdown');
    const chunks = markdown ? splitSpeechText(getSpeechText(markdown)) : [];
    if (!chunks.length) {
      onToast?.('Odgovora ni mogoče prebrati na glas.');
      return;
    }
    const synth = window.speechSynthesis;
    const session = { synth, messageId: message.id, text: message.text };
    speechRef.current = session;
    setSpeakingMessageId(message.id);

    const fail = (error) => {
      if (speechRef.current !== session) return;
      speechRef.current = null;
      setSpeakingMessageId(null);
      console.error('Unable to read tutor response aloud.', error);
      onToast?.('Branje na glas ni uspelo. Preveri nastavitve govora v napravi.');
    };
    const speakChunk = (index) => {
      if (speechRef.current !== session) return;
      if (index >= chunks.length) {
        speechRef.current = null;
        setSpeakingMessageId(null);
        return;
      }
      try {
        const utterance = new window.SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = 'sl-SI';
        const voices = synth.getVoices();
        const voice = voices.find((item) => /^sl(?:-|$)/i.test(item.lang));
        if (index === 0 && voices.length && !voice) {
          onToast?.('Slovenski glas ni na voljo; uporabljen bo razpoložljiv glas naprave.');
        }
        if (voice) utterance.voice = voice;
        utterance.onend = () => speakChunk(index + 1);
        utterance.onerror = fail;
        synth.speak(utterance);
      } catch (error) {
        fail(error);
      }
    };
    speakChunk(0);
  };

  useEffect(() => {
    const session = speechRef.current;
    if (session && !chat.messages.some((message) =>
      message.id === session.messageId && message.text === session.text
    )) stopSpeech();
  }, [chat.messages]);

  useEffect(() => () => {
    const session = speechRef.current;
    speechRef.current = null;
    if (session) session.synth.cancel();
  }, [chat.id]);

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
          <ChevronLeft size={24.2} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <h1 className="tutor__title">{chat.title}</h1>
      </header>

      <div
        className="chat"
        ref={scrollRef}
        onScroll={(event) => {
          const element = event.currentTarget;
          setShowScrollBottom(
            element.scrollHeight - element.scrollTop - element.clientHeight > 200
          );
        }}
      >
        {chat.messages.map((message, index) => {
          if (message.role === 'user') {
            return (
              <div key={message.id} className="msg msg--user">
                <div className="msg__user-content">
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
                  {(message.text || !String(message.id).startsWith('t-')) && (
                    <div className="msg__actions msg__actions--user">
                      {message.text && (
                        <button
                          type="button"
                          className="msg__action"
                          onClick={() => onCopyMessage?.(message.text, 'user')}
                          aria-label="Kopiraj sporočilo"
                          title="Kopiraj sporočilo"
                        >
                          <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                      {!String(message.id).startsWith('t-') && (
                        <button
                          type="button"
                          className="msg__action"
                          onClick={() => onEditMessage?.(message)}
                          disabled={editDisabled}
                          aria-label="Uredi sporočilo"
                          title="Uredi sporočilo"
                        >
                          <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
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
            suggestionsEnabled &&
            isLast &&
            !sending &&
            Array.isArray(message.suggestions) &&
            message.suggestions.length > 0;
          const hasSources = messageHasSources(message);
          const showActions = Boolean(message.text || message.deckAction || hasSources) && !(isLast && sending);

          return (
            <div key={message.id} className="msg msg--assistant msg--tutor">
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
                {message.text ? (
                  <Markdown streaming={isLast && sending}>{message.text}</Markdown>
                ) : null}
              </div>
              <div className="msg__details">
                {(hasSources || showActions) && (
                  <MessageFooter
                    message={message}
                    showActions={showActions}
                    onCopyMessage={onCopyMessage}
                    onFeedback={onFeedback}
                    onRegenerate={onRegenerate}
                    regenerateDisabled={regenerateDisabled || chat.messages[index - 1]?.role !== 'user'}
                    onSpeak={speakMessage}
                    speaking={speakingMessageId === message.id}
                  />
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
      <ScrollBottomButton
        visible={showScrollBottom}
        scrollRef={scrollRef}
        className="tutor-scroll-bottom"
      />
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
