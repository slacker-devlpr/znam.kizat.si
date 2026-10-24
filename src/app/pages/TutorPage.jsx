import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Bot, ChevronLeft, ImagePlus, ArrowUp, Trash2, X, MoreVertical, Pencil, Sparkles } from 'lucide-react';
import { Markdown } from '../components/Markdown.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Sheet, SheetAction } from '../components/Sheet.jsx';
import { DeckNameSheet } from '../components/DeckNameSheet.jsx';
import {
  listChats,
  createChat,
  getChat,
  renameChat as apiRenameChat,
  deleteChat as apiDeleteChat,
  sendMessage,
  compressImage,
  fixMathDelimiters,
  MAX_CHATS,
} from '../lib/tutor.js';
import { makeId, hoursLabel, readSkeletonCount, writeSkeletonCount } from '../lib/utils.js';

function msgCountLabel(n) {
  const m = n % 100;
  if (m === 1) return 'sporočilo';
  if (m === 2) return 'sporočili';
  if (m === 3 || m === 4) return 'sporočila';
  return 'sporočil';
}

function friendlyError(err) {
  if (err?.message) return err.message;
  return 'Prišlo je do napake. Poskusi znova.';
}

function Reasoning({ text, active }) {
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!active) return;
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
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

export function TutorPage({ onToast, onTokensChange, tokens, nextTopUpHours }) {
  const [chats, setChats] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [sending, setSending] = useState(false);
  const [chatAnim, setChatAnim] = useState('');
  const [chatOptions, setChatOptions] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [openingChatId, setOpeningChatId] = useState(null);
  const [skeletonChatCount] = useState(() => readSkeletonCount('znam_chat_count', 4));

  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const scrollRef = useRef(null);

  const trimmed = text.trim();
  const outOfTokens = (tokens ?? 0) <= 0;
  const canSend = (trimmed !== '' || image) && !sending && !outOfTokens;

  // Naloži seznam pogovorov ob prvem prikazu (shranjeni so na strežniku).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await listChats();
        const next = list.slice(0, MAX_CHATS);
        if (!cancelled) setChats(next);
        writeSkeletonCount('znam_chat_count', next.length);
      } catch {
        /* prazno — napaka se pokaže ob interakciji */
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Samodejno večanje polja za vnos.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  // Drži pogled ob spodnjem robu med pisanjem odgovora.
  const lastMessage = activeChat?.messages[activeChat.messages.length - 1];
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && activeChat) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeChat?.id]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeChat) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (sending || nearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeChat?.id, activeChat?.messages.length, lastMessage?.text, lastMessage?.reasoning, sending]);

  const runSend = async () => {
    if (!canSend) return;

    let chat = activeChat;
    if (!chat) {
      const title = trimmed
        ? trimmed.length > 48
          ? `${trimmed.slice(0, 47)}…`
          : trimmed
        : 'Nov pogovor';
      try {
        const created = await createChat(title);
        setChats((prev) => [created, ...prev].slice(0, MAX_CHATS));
        chat = { id: created.id, title: created.title, messages: [] };
        setActiveChat(chat);
        setChatAnim('enter');
      } catch (err) {
        onToast?.(friendlyError(err));
        return;
      }
    }

    const chatId = chat.id;
    const userMsg = { id: makeId('t'), role: 'user', text: trimmed, image: image || null };
    const assistantMsg = { id: makeId('t'), role: 'assistant', text: '' };

    setActiveChat((c) =>
      c ? { ...c, messages: [...c.messages, userMsg, assistantMsg] } : c
    );
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, updatedAt: Date.now() } : c))
    );

    setText('');
    setImage(null);
    setSending(true);

    const applyDelta = (messageId, field, delta) => {
      setActiveChat((c) =>
        c
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId ? { ...m, [field]: (m[field] || '') + delta } : m
              ),
            }
          : c
      );
    };

    const buffer = { reasoning: '', text: '' };
    let timer = null;
    const flush = () => {
      if (buffer.reasoning) {
        const delta = buffer.reasoning;
        buffer.reasoning = '';
        applyDelta(assistantMsg.id, 'reasoning', delta);
      }
      if (buffer.text) {
        const delta = buffer.text;
        buffer.text = '';
        applyDelta(assistantMsg.id, 'text', delta);
      }
    };
    const onDelta = (field, delta) => {
      buffer[field] += delta;
      if (timer == null) {
        timer = setTimeout(() => {
          timer = null;
          flush();
        }, 40);
      }
    };

    try {
      const result = await sendMessage(chatId, { text: trimmed, image: image || null }, onDelta);
      if (result && typeof result.tokens === 'number') onTokensChange?.(result.tokens);
    } catch (err) {
      applyDelta(assistantMsg.id, 'text', `\n\n*${friendlyError(err)}*`);
    } finally {
      if (timer != null) clearTimeout(timer);
      flush();
      setSending(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      runSend();
    }
  };

  const onPickImage = () => fileRef.current?.click();

  const onFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast?.('Izberi slikovno datoteko.');
      return;
    }
    try {
      const dataUrl = await compressImage(file);
      setImage(dataUrl);
    } catch (err) {
      onToast?.(err.message);
    }
  };

  const deleteChat = async (id) => {
    const summary = chats.find((c) => c.id === id);
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (activeChat?.id === id) setActiveChat(null);
    try {
      await apiDeleteChat(id);
      onToast?.('Pogovor izbrisan.');
    } catch (err) {
      if (summary) {
        setChats((prev) => [summary, ...prev].sort((a, b) => b.updatedAt - a.updatedAt));
      }
      onToast?.(friendlyError(err));
    }
  };

  const renameChat = async (id, name) => {
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title: name } : c)));
    if (activeChat?.id === id) setActiveChat((c) => (c ? { ...c, title: name } : c));
    try {
      await apiRenameChat(id, name);
    } catch (err) {
      onToast?.(friendlyError(err));
    }
  };

  const openChat = async (id) => {
    setOpeningChatId(id);
    try {
      const chat = await getChat(id);
      // Animacija in zamenjava pogleda se zgodita skupaj, da prehod zaigra enkrat.
      setChatAnim('enter');
      setActiveChat(chat);
    } catch (err) {
      onToast?.(friendlyError(err));
    } finally {
      setOpeningChatId(null);
    }
  };
  const backToList = () => {
    setChatAnim('enter-back');
    setActiveChat(null);
  };
  return (
    <div className="tutor">
      <div
        className={`tutor-view${chatAnim === 'enter' ? ' tutor-view--enter' : chatAnim === 'enter-back' ? ' tutor-view--enter-back' : ''}`}
        key={activeChat ? `chat-${activeChat.id}` : 'history'}
      >
        {activeChat ? (
          <div className="tutor__chat">
            <header className="tutor__header">
              <button
                type="button"
                className="icon-btn icon-btn--small tutor__back"
                onClick={backToList}
                aria-label="Nazaj"
              >
                <ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <h1 className="tutor__title">{activeChat.title}</h1>
            </header>

            <div className="chat" ref={scrollRef}>
              {activeChat.messages.map((m) =>
                m.role === 'user' ? (
                  <div key={m.id} className="msg msg--user">
                    <div className="msg__bubble">
                      {m.image && (
                        <img className="msg__image" src={m.image} alt="Priložena slika" />
                      )}
                      {m.text && <p className="msg__text">{m.text}</p>}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="msg msg--assistant">
                    <span className="msg__avatar" aria-hidden="true">
                      <Bot size={20} strokeWidth={1.75} />
                    </span>
                    <div className="msg__body">
                      {m.reasoning && m.text === '' ? (
                        <Reasoning text={m.reasoning} active={sending} />
                      ) : null}
                      {m.text === '' && !m.reasoning && sending ? (
                        <span className="typing" aria-label="Tutor piše">
                          <span className="typing__dot" />
                          <span className="typing__dot" />
                          <span className="typing__dot" />
                        </span>
                      ) : m.text ? (
                        <Markdown>{fixMathDelimiters(m.text)}</Markdown>
                      ) : null}
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="tutor__history">
            <div className="tutor__intro">
              <Bot size={40} strokeWidth={1.75} aria-hidden="true" className="tutor__intro-icon" />
              <p className="tutor__intro-text">Tukaj se lahko pogovarjaš s svojim inštruktorjem.</p>
            </div>

            {historyLoading ? (
              <ul className="chatlist" role="status" aria-label="Nalagam pogovore">
                {Array.from({ length: skeletonChatCount }).map((_, i) => (
                  <li key={i}>
                    <div className="chatitem chatitem--skeleton">
                      <div className="chatitem__hit">
                        <h3 className="chatitem__title">
                          <span className="skeleton skeleton--title" />
                        </h3>
                        <p className="chatitem__meta">
                          <span className="skeleton skeleton--meta" />
                        </p>
                      </div>
                      <span className="icon-btn icon-btn--small chatitem__options" aria-hidden="true">
                        <MoreVertical className="skeleton-icon" size={20} strokeWidth={1.75} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : chats.length > 0 ? (
              <ul className="chatlist">
                {chats.map((c) => (
                  <li key={c.id}>
                    <div className="chatitem">
                      <button
                        type="button"
                        className="chatitem__hit"
                        onClick={() => openChat(c.id)}
                        disabled={openingChatId === c.id}
                      >
                        <h3 className="chatitem__title">{c.title}</h3>
                        {openingChatId === c.id ? (
                          <p className="chatitem__meta">
                            <Spinner size="sm" decorative />
                          </p>
                        ) : (
                          <p className="chatitem__meta">
                            {c.messageCount} {msgCountLabel(c.messageCount)}
                          </p>
                        )}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--small chatitem__options"
                        onClick={() => setChatOptions(c)}
                        aria-label={`Možnosti za ${c.title}`}
                      >
                        <MoreVertical size={20} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </div>

      <div className="tutor-composer">
        {image && (
          <div className="tutor-composer__preview">
            <img src={image} alt="Izbrana slika" />
            <button
              type="button"
              className="tutor-composer__remove"
              onClick={() => setImage(null)}
              aria-label="Odstrani sliko"
            >
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        )}

        {outOfTokens && (
          <p className="credit-note">
            <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Zmanjkalo ti je kreditov. +6 kreditov dobiš {hoursLabel(nextTopUpHours)}.</span>
          </p>
        )}

        <div className="tutor-composer__row">
          <button
            type="button"
            className="icon-btn tutor-composer__attach"
            onClick={onPickImage}
            aria-label="Dodaj sliko"
          >
            <ImagePlus size={24} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <textarea
            ref={textareaRef}
            className="tutor-composer__input"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Vprašaj svojega tutorja …"
            aria-label="Sporočilo tutorju"
          />

          <button
            type="button"
            className="tutor-send"
            onClick={runSend}
            disabled={!canSend}
            aria-label="Pošlji sporočilo"
          >
            <ArrowUp size={22} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>

        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFileChange} />
      </div>

      {chatOptions && (
        <Sheet title={chatOptions.title} onClose={() => setChatOptions(null)}>
          <div className="optionsmenu">
            <SheetAction
              className="optionsmenu__item"
              onAction={() => setRenaming(chatOptions)}
            >
              <Pencil size={24} strokeWidth={1.75} aria-hidden="true" />
              <span>Preimenuj</span>
            </SheetAction>
            <SheetAction
              className="optionsmenu__item optionsmenu__item--danger"
              onAction={() => deleteChat(chatOptions.id)}
            >
              <Trash2 size={24} strokeWidth={1.75} aria-hidden="true" />
              <span>Izbriši pogovor</span>
            </SheetAction>
          </div>
        </Sheet>
      )}

      {renaming && (
        <DeckNameSheet
          title="Preimenuj pogovor"
          label="Ime pogovora"
          initialValue={renaming.title}
          submitLabel="Shrani"
          onSubmit={(name) => {
            renameChat(renaming.id, name);
            onToast?.('Pogovor preimenovan.');
          }}
          onClose={() => setRenaming(null)}
        />
      )}
    </div>
  );
}
