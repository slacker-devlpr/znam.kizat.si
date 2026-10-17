import { useEffect, useRef, useState } from 'react';
import { Bot, ChevronLeft, ImagePlus, ArrowUp, Trash2, X, MoreVertical, Pencil } from 'lucide-react';
import { Markdown } from '../components/Markdown.jsx';
import { Sheet } from '../components/Sheet.jsx';
import { DeckNameSheet } from '../components/DeckNameSheet.jsx';
import { streamChat, compressImage, fixMathDelimiters, MAX_CHATS, STORAGE_KEY } from '../lib/tutor.js';
import { makeId } from '../lib/utils.js';

function loadChats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_CHATS) : [];
  } catch {
    return [];
  }
}

function saveChats(chats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, MAX_CHATS)));
  } catch {
    /* kvota je polna — ignoriraj */
  }
}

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
        {active && <span className="msg__reasoning-spinner" aria-hidden="true" />}
      </div>
      <div className="msg__reasoning-body" ref={bodyRef}>
        <p className="msg__reasoning-text">{text}</p>
      </div>
    </div>
  );
}

export function TutorPage({ onToast, onTokensChange }) {
  const [chats, setChats] = useState(loadChats);
  const [activeChatId, setActiveChatId] = useState(null);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [sending, setSending] = useState(false);
  const [chatAnim, setChatAnim] = useState('');
  const [chatOptions, setChatOptions] = useState(null);
  const [renaming, setRenaming] = useState(null);

  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const scrollRef = useRef(null);

  const activeChat = chats.find((c) => c.id === activeChatId) || null;
  const trimmed = text.trim();
  const canSend = (trimmed !== '' || image) && !sending;

  useEffect(() => {
    saveChats(chats);
  }, [chats]);

  // Samodejno večanje polja za vnos.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  // Drži pogled ob spodnjem robu med pisanjem odgovora.
  const lastMessage = activeChat?.messages[activeChat.messages.length - 1];
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeChat) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (sending || nearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeChatId, activeChat?.messages.length, lastMessage?.text, lastMessage?.reasoning, sending]);

  const appendDelta = (chatId, messageId, field, delta) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId ? { ...m, [field]: (m[field] || '') + delta } : m
              ),
            }
          : c
      )
    );
  };

  const runSend = async () => {
    if (!canSend) return;

    const currentChat = activeChat;
    const chatId = currentChat?.id || makeId('t');
    const userMsg = { id: makeId('t'), role: 'user', text: trimmed, image: image || null };
    const assistantMsg = { id: makeId('t'), role: 'assistant', text: '' };
    const apiMessages = [...(currentChat?.messages || []), userMsg];

    setChats((prev) => {
      if (currentChat) {
        return prev.map((c) =>
          c.id === chatId ? { ...c, messages: [...c.messages, userMsg, assistantMsg] } : c
        );
      }
      const title = trimmed
        ? trimmed.length > 48
          ? `${trimmed.slice(0, 47)}…`
          : trimmed
        : 'Nov pogovor';
      const newChat = {
        id: chatId,
        title,
        createdAt: Date.now(),
        messages: [userMsg, assistantMsg],
      };
      return [newChat, ...prev].slice(0, MAX_CHATS);
    });

    setActiveChatId(chatId);
    setText('');
    setImage(null);
    setSending(true);

    const buffer = { reasoning: '', text: '' };
    let timer = null;
    const flush = () => {
      if (buffer.reasoning) {
        const delta = buffer.reasoning;
        buffer.reasoning = '';
        appendDelta(chatId, assistantMsg.id, 'reasoning', delta);
      }
      if (buffer.text) {
        const delta = buffer.text;
        buffer.text = '';
        appendDelta(chatId, assistantMsg.id, 'text', delta);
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
      const result = await streamChat(apiMessages, onDelta);
      if (result && typeof result.tokens === 'number') onTokensChange?.(result.tokens);
    } catch (err) {
      appendDelta(chatId, assistantMsg.id, 'text', `\n\n*${friendlyError(err)}*`);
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

  const deleteChat = (id) => {
    const chat = chats.find((c) => c.id === id);
    if (!chat) return;
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (activeChatId === id) setActiveChatId(null);
    onToast?.('Pogovor izbrisan.', () => {
      setChats((prev) =>
        [...prev, chat].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_CHATS)
      );
    });
  };

  const renameChat = (id, name) => {
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title: name } : c)));
  };

  const openChat = (id) => {
    setChatAnim('enter');
    setActiveChatId(id);
  };
  const backToList = () => {
    setChatAnim('enter-back');
    setActiveChatId(null);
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

            {chats.length > 0 && (
              <ul className="chatlist">
                {chats.map((c) => (
                  <li key={c.id}>
                    <div className="chatitem">
                      <button
                        type="button"
                        className="chatitem__hit"
                        onClick={() => openChat(c.id)}
                      >
                        <h3 className="chatitem__title">{c.title}</h3>
                        <p className="chatitem__meta">
                          {c.messages.length} {msgCountLabel(c.messages.length)}
                        </p>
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
            )}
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
            <button
              type="button"
              className="optionsmenu__item"
              onClick={() => {
                setRenaming(chatOptions);
                setChatOptions(null);
              }}
            >
              <Pencil size={24} strokeWidth={1.75} aria-hidden="true" />
              <span>Preimenuj</span>
            </button>
            <button
              type="button"
              className="optionsmenu__item optionsmenu__item--danger"
              onClick={() => {
                deleteChat(chatOptions.id);
                setChatOptions(null);
              }}
            >
              <Trash2 size={24} strokeWidth={1.75} aria-hidden="true" />
              <span>Izbriši pogovor</span>
            </button>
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
            setRenaming(null);
            onToast?.('Pogovor preimenovan.');
          }}
          onClose={() => setRenaming(null)}
        />
      )}
    </div>
  );
}



