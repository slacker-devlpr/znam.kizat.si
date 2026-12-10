import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ImagePlus, ArrowUp, Trash2, X, Pencil, Sparkles } from 'lucide-react';
import { TutorConversation } from '../components/TutorConversation.jsx';
import { TutorDeckActionSheet } from '../components/TutorDeckActionSheet.jsx';
import { TutorHistory } from '../components/TutorHistory.jsx';
import { Sheet, SheetAction } from '../../shared/components/Sheet.jsx';
import { Dialog } from '../../shared/components/Dialog.jsx';
import { DeckNameSheet } from '../../decks/components/DeckNameSheet.jsx';
import { playUiSound } from '../../shared/lib/sounds.js';
import { TUTOR_COST } from '../../shared/content.js';
import {
  listChats,
  createChat,
  getChat,
  renameChat as apiRenameChat,
  deleteChat as apiDeleteChat,
  restoreChat as apiRestoreChat,
  sendMessage,
  recordDeckActionDecision as apiRecordDeckActionDecision,
  recordMessageFeedback as apiRecordMessageFeedback,
  compressImage,
  generateChatTitle as apiGenerateChatTitle,
  CHATS_PAGE_SIZE,
} from '../lib/tutor.js';
import {
  makeId,
  getHorizontalSwipeDirection,
  isInsideHorizontalScroller,
  hoursLabel,
  readSkeletonCount,
  writeSkeletonCount,
} from '../../shared/lib/utils.js';
import {
  friendlyError,
  groupByDay,
  mergeChatPage,
  previewText,
  readSkeletonGroups,
  writeSkeletonGroups,
} from '../lib/history.js';
import { startVisiblePolling } from '../../shared/lib/visiblePolling.js';

export function TutorPage({
  onChatOpenChange,
  onToast,
  onTokensChange,
  tokens,
  nextTopUpHours,
  decks = [],
  onApplyDeckAction,
  suggestionsEnabled,
  chatHistory,
  setChatHistory,
  onSignOut,
}) {
  const { chats, hasMore, loadedCount = chats.length, loaded: historyLoaded } = chatHistory;
  const [activeChat, setActiveChat] = useState(null);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [regenerateTarget, setRegenerateTarget] = useState(null);
  const [sendingChatId, setSendingChatId] = useState(null);
  const sending = Boolean(sendingChatId);
  const [searching, setSearching] = useState(false);
  const [deckActionThinking, setDeckActionThinking] = useState(false);
  const [decisionPending, setDecisionPending] = useState(false);
  // Predlog se lahko potrdi šele, ko ga strežnik shrani. Do takrat ima sporočilo
  // začasen ID iz makeId('t'); sporočila iz zgodovine imajo vedno strežniški ID.
  // Predlog se najprej shrani kot sprejet (applied = false), šele nato se
  // kompleti oziroma kartice dejansko ustvarijo. Medtem je sporočilo videti
  // »sprejeto, a neuspešno«, zato ta oznaka omogoči nevtralno stanje
  // »Uveljavljam spremembe …«, dokler postopek ni končan.
  const [applyingMessageId, setApplyingMessageId] = useState(null);
  const [deckActionDialogError, setDeckActionDialogError] = useState('');
  const [deckActionDialogAttempt, setDeckActionDialogAttempt] = useState(0);
  const [chatAnim, setChatAnim] = useState('');
  const [chatOptions, setChatOptions] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(!historyLoaded);
  const [loadingMore, setLoadingMore] = useState(false);
  const [openingChatId, setOpeningChatId] = useState(null);
  const [skeletonChatCount] = useState(() => readSkeletonCount('znam_chat_count', 4));
  const [skeletonGroups] = useState(() => readSkeletonGroups(skeletonChatCount));
  const [query, setQuery] = useState('');
  const loadingMoreRef = useRef(false);
  const sendInProgressRef = useRef(false);
  const chatsRef = useRef([]);
  const historyRefreshRevisionRef = useRef(0);
  const chatTitleRevisionRef = useRef(new Map());
  const onSignOutRef = useRef(onSignOut);
  onSignOutRef.current = onSignOut;
  const setChats = (nextChats) => {
    historyRefreshRevisionRef.current += 1;
    setChatHistory((previous) => ({
      ...previous,
      chats: typeof nextChats === 'function' ? nextChats(previous.chats) : nextChats,
    }));
  };
  const setHasMore = (nextHasMore) => {
    historyRefreshRevisionRef.current += 1;
    setChatHistory((previous) => ({
      ...previous,
      hasMore: typeof nextHasMore === 'function' ? nextHasMore(previous.hasMore) : nextHasMore,
    }));
  };
  const refreshHistory = async () => {
    const revision = historyRefreshRevisionRef.current;
    const page = await listChats();
    if (revision !== historyRefreshRevisionRef.current) return;
    const merged = mergeChatPage(chatsRef.current, page.chats);
    chatsRef.current = merged;
    historyRefreshRevisionRef.current += 1;
    setChatHistory((previous) => ({
      ...previous,
      chats: mergeChatPage(previous.chats, page.chats),
      hasMore: page.hasMore || previous.hasMore,
      loaded: true,
    }));
    writeSkeletonCount('znam_chat_count', Math.min(merged.length, CHATS_PAGE_SIZE));
    writeSkeletonGroups(merged.slice(0, CHATS_PAGE_SIZE));
    return true;
  };
  const handleMissingChat = async (id, error) => {
    if (error?.status !== 404) return false;

    chatsRef.current = chatsRef.current.filter((chat) => chat.id !== id);
    setChats((previous) => previous.filter((chat) => chat.id !== id));
    if (activeChat?.id === id) {
      setChatAnim('enter-back');
    }
    setActiveChat((chat) => chat?.id === id ? null : chat);

    try {
      if (await refreshHistory()) {
        onToast?.('Pogovor ne obstaja več. Zgodovina je osvežena.');
      }
    } catch (refreshError) {
      if (refreshError.status === 401) onSignOutRef.current?.();
      else onToast?.(friendlyError(refreshError));
    }
    return true;
  };

  const chatOpen = Boolean(activeChat);
  useLayoutEffect(() => {
    onChatOpenChange?.(chatOpen);
    return () => onChatOpenChange?.(false);
  }, [chatOpen, onChatOpenChange]);

  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const scrollRef = useRef(null);
  const historyRef = useRef(null);
  const pendingScrollRef = useRef(null);
  const swipeStartRef = useRef(null);
  const editDraftRef = useRef(null);
  // Med pisanjem odgovora se pogled drži dna. Sledenje se ustavi samo ob
  // uporabnikovi gesti navzgor (kolesce ali prst), ne pa ob spremembah
  // postavitve, ki jih prinesejo tipkovnica, animacije ali rast vsebine.
  const stickToBottomRef = useRef(true);

  // Skelet za naslednji obisk posnema prvo stran zgodovine, ki se naloži takoj.
  useEffect(() => {
    chatsRef.current = chats;
    if (historyLoaded) {
      writeSkeletonCount('znam_chat_count', Math.min(chats.length, CHATS_PAGE_SIZE));
      writeSkeletonGroups(chats.slice(0, CHATS_PAGE_SIZE));
    }
  }, [chats, historyLoaded]);

  const trimmed = text.trim();
  const outOfTokens = (tokens ?? 0) <= 0;
  const pendingDeckActionMessage = activeChat?.messages
    ? [...activeChat.messages]
        .reverse()
        .find((message) => message.deckAction && !message.deckActionDecision)
    : null;
  const pendingAssistantMessage = activeChat?.messages
    ? [...activeChat.messages]
        .reverse()
        .find((message) => message.role === 'assistant' && message.pending)
    : null;

  // Napaka prejšnjega predloga ne sme ostati vidna v novem potrditvenem oknu.
  useEffect(() => {
    setDeckActionDialogError('');
    setDeckActionDialogAttempt(0);
  }, [pendingDeckActionMessage?.id]);

  const canSend =
    (trimmed !== '' || image) &&
    !sending &&
    !pendingAssistantMessage &&
    !decisionPending &&
    !pendingDeckActionMessage &&
    !outOfTokens;

  // Naloži prvo stran pogovorov ob prvem prikazu (shranjeni so na strežniku).
  useEffect(() => {
    if (historyLoaded) {
      setHistoryLoading(false);
      return undefined;
    }

    let cancelled = false;
    (async () => {
      try {
        const page = await listChats();
        chatsRef.current = page.chats;
        setChatHistory((previous) => ({
          ...previous,
          chats: page.chats,
          hasMore: page.hasMore,
          loadedCount: page.chats.length,
          loaded: true,
        }));
        writeSkeletonCount('znam_chat_count', page.chats.length);
        writeSkeletonGroups(page.chats);
      } catch (err) {
        if (!cancelled) {
          if (err.status === 401) onSignOutRef.current?.();
          else console.error('Unable to load tutor history.', err);
        }
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [historyLoaded, setChatHistory]);

  useEffect(() => {
    if (
      !activeChat?.id ||
      !pendingAssistantMessage ||
      sendingChatId === activeChat.id
    ) return undefined;

    let active = true;
    let timer = null;
    const chatId = activeChat.id;
    const refresh = async () => {
      try {
        const refreshed = await getChat(chatId);
        if (!active) return;
        setActiveChat((chat) => (chat?.id === chatId ? refreshed : chat));
        const latestAssistant = [...refreshed.messages]
          .reverse()
          .find((message) => message.role === 'assistant');
        if (latestAssistant && !latestAssistant.pending) {
          const preview = previewText(latestAssistant.text, null);
          if (preview) {
            setChats((previous) =>
              previous.map((chat) =>
                chat.id === chatId ? { ...chat, preview } : chat
              )
            );
          }
          const firstUser = refreshed.messages.find((message) => message.role === 'user');
          if (refreshed.title === 'Nov pogovor' && firstUser && latestAssistant.text.trim()) {
            try {
              const source = `Vprašanje: ${firstUser.text}\nOdgovor: ${latestAssistant.text
                .trim()
                .slice(0, 300)}`;
              const generated = await apiGenerateChatTitle(chatId, source);
              setChats((previous) =>
                previous.map((chat) =>
                  chat.id === chatId ? { ...chat, title: generated.title } : chat
                )
              );
              setActiveChat((chat) =>
                chat?.id === chatId ? { ...chat, title: generated.title } : chat
              );
            } catch (err) {
              console.error('Unable to generate chat title.', err);
            }
          }
          return;
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          onSignOutRef.current?.();
          return;
        }
        if (!(await handleMissingChat(chatId, err))) {
          console.error('Unable to refresh pending tutor response.', err);
        }
      }
      if (active) timer = window.setTimeout(refresh, 1000);
    };
    timer = window.setTimeout(refresh, 500);
    return () => {
      active = false;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [activeChat?.id, pendingAssistantMessage?.id, sendingChatId]);

  useEffect(() => {
    if (!historyLoaded || activeChat || openingChatId || historyLoading || loadingMore) {
      return undefined;
    }

    return startVisiblePolling(
      async ({ isActive }) => {
        const revision = historyRefreshRevisionRef.current;
        try {
          const page = await listChats();
          if (!isActive() || revision !== historyRefreshRevisionRef.current) return;

          const merged = mergeChatPage(chatsRef.current, page.chats);
          chatsRef.current = merged;
          historyRefreshRevisionRef.current += 1;
          setChatHistory((previous) => ({
            ...previous,
            chats: mergeChatPage(previous.chats, page.chats),
            hasMore: page.hasMore || previous.hasMore,
            loaded: true,
          }));
          writeSkeletonCount('znam_chat_count', Math.min(merged.length, CHATS_PAGE_SIZE));
          writeSkeletonGroups(merged.slice(0, CHATS_PAGE_SIZE));
        } catch (err) {
          if (err.status === 401) onSignOutRef.current?.();
          else console.error('Unable to refresh tutor history.', err);
        }
      },
      { intervalMs: 30000, runImmediately: false }
    );
  }, [historyLoaded, activeChat, openingChatId, historyLoading, loadingMore, setChatHistory]);

  // Odmik sledi številu vrstic, ki jih je strežnik že vrnil; združena zgodovina
  // lahko vsebuje nove pogovore iz osvežitve in zato ni zanesljiv odmik.
  const loadMore = async () => {
    if (loadingMoreRef.current || historyLoading || !hasMore) return;
    loadingMoreRef.current = true;
    historyRefreshRevisionRef.current += 1;
    setLoadingMore(true);
    try {
      const offset = loadedCount;
      const page = await listChats({ offset });
      const known = new Set(chatsRef.current.map((chat) => chat.id));
      const fresh = page.chats.filter((chat) => !known.has(chat.id));
      chatsRef.current = [...chatsRef.current, ...fresh];
      historyRefreshRevisionRef.current += 1;
      setChatHistory((previous) => ({
        ...previous,
        chats: [
          ...previous.chats,
          ...fresh.filter((chat) => !previous.chats.some((item) => item.id === chat.id)),
        ],
        loadedCount: offset + page.chats.length,
        hasMore: page.hasMore && page.chats.length > 0,
      }));
    } catch {
      /* ob napaki ostane hasMore — poskus se ponovi ob naslednjem drsenju */
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  // Ob drsenju proti dnu zgodovine naloži naslednjo stran.
  const onHistoryScroll = (event) => {
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 240) loadMore();
  };

  // Če prva stran ne napolni zaslona, se drsenje ne sproži — naloži še eno.
  useEffect(() => {
    if (historyLoading || activeChat || loadingMore || !hasMore) return;
    const el = historyRef.current;
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 16) loadMore();
  }, [historyLoading, activeChat, loadingMore, hasMore, chats.length]);

  // Iskanje pregleda celotno zgodovino, zato ob vpisu naloži še preostale strani.
  useEffect(() => {
    if (historyLoading || activeChat || loadingMore || !hasMore) return;
    if (query.trim() === '') return;
    loadMore();
  }, [query, historyLoading, activeChat, loadingMore, hasMore]);

  // Samodejno večanje polja za vnos.
  // Ko je stran skrita, je scrollHeight 0, zato višine takrat ne smemo nastaviti.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return undefined;
    const resize = () => {
      if (el.offsetParent === null) return;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    };
    resize();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(resize);
    observer.observe(el.parentElement || el);
    return () => observer.disconnect();
  }, [text, activeChat?.id]);

  useEffect(() => {
    if (editingMessageId) textareaRef.current?.focus();
  }, [editingMessageId]);

  // Drži pogled ob spodnjem robu med pisanjem odgovora.
  const lastMessage = activeChat?.messages[activeChat.messages.length - 1];
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeChat) return undefined;

    stickToBottomRef.current = true;
    const startedAt = performance.now();
    let raf = 0;
    const pinToBottom = () => {
      if (stickToBottomRef.current) el.scrollTop = el.scrollHeight;
      if (performance.now() - startedAt < 400) {
        raf = requestAnimationFrame(pinToBottom);
      }
    };
    raf = requestAnimationFrame(pinToBottom);
    return () => cancelAnimationFrame(raf);
  }, [activeChat?.id]);

  // Višina pogovora se ob odprtju animira; ob vsaki spremembi ostani na dnu.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeChat || typeof ResizeObserver === 'undefined') return undefined;
    let frame = 0;
    const pinAfterLayout = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (stickToBottomRef.current) el.scrollTop = el.scrollHeight;
      });
    };
    const observer = new ResizeObserver(pinAfterLayout);
    observer.observe(el);
    const observeMessages = () => {
      for (const child of el.children) observer.observe(child);
    };
    observeMessages();
    const mutations = new MutationObserver(() => {
      observeMessages();
      pinAfterLayout();
    });
    mutations.observe(el, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      observer.disconnect();
    };
  }, [activeChat?.id]);

  // Uporabnikova gesta navzgor ustavi sledenje; vrnitev na dno ga spet vklopi.
  // Sledimo samo namernim dejanjem, zato tipkovnica, sprememba višine zaslona
  // ali zlaganje vrstice razmišljanja ne ustavijo samodejnega drsenja.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeChat) return undefined;

    let touchY = null;

    const onWheel = (event) => {
      if (event.deltaY < 0) stickToBottomRef.current = false;
    };

    const onTouchStart = (event) => {
      touchY = event.touches[0]?.clientY ?? null;
    };

    const onTouchMove = (event) => {
      const y = event.touches[0]?.clientY;
      if (touchY == null || y == null) return;
      // Prst navzdol pomeni, da vsebina drsi navzgor. Prag loči namerno
      // drsenje od majhnega premika ob dotiku.
      if (y > touchY + 6) stickToBottomRef.current = false;
      touchY = y;
    };

    const onTouchEnd = () => {
      touchY = null;
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 8) {
        stickToBottomRef.current = true;
      }
    };

    const onScroll = () => {
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 8) {
        stickToBottomRef.current = true;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('scroll', onScroll);
    };
  }, [activeChat?.id]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeChat) return;
    if (stickToBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [
    activeChat?.id,
    activeChat?.messages.length,
    lastMessage?.text,
    lastMessage?.reasoning,
    lastMessage?.suggestions,
    lastMessage?.citations,
    searching,
    sending,
  ]);

  // Ob prvem prikazu se seznam začne na vrhu; ob vrnitvi obnovimo položaj.
  useLayoutEffect(() => {
    if (activeChat || historyLoading) return;
    const el = historyRef.current;
    if (!el) return;
    if (pendingScrollRef.current != null) {
      el.scrollTop = pendingScrollRef.current;
      pendingScrollRef.current = null;
    } else {
      el.scrollTop = 0;
    }
  }, [activeChat, historyLoading]);

  // Pošlje sporočilo. Če podamo besedilo (npr. klik na predlagani odgovor),
  // uporabimo njega namesto vsebine vnosnega polja.
  const runSend = async (presetText, regenerateMessageId = null) => {
    const targetIndex = regenerateMessageId
      ? activeChat?.messages.findIndex((message) => message.id === regenerateMessageId) ?? -1
      : -1;
    const originalUserMessage = targetIndex > 0 ? activeChat.messages[targetIndex - 1] : null;
    if (regenerateMessageId && (
      targetIndex < 1 ||
      activeChat.messages[targetIndex].role !== 'assistant' ||
      originalUserMessage.role !== 'user' ||
      editingMessageId
    )) {
      onToast?.('Odgovora ni mogoče ponovno ustvariti.');
      return;
    }
    const outgoing = regenerateMessageId
      ? originalUserMessage.text || ''
      : typeof presetText === 'string' ? presetText.trim() : trimmed;
    const outgoingImage = regenerateMessageId ? originalUserMessage.image : image;
    const editMessageId = regenerateMessageId ? null : editingMessageId;
    if (
      (!outgoing && !outgoingImage) ||
      sending ||
      sendInProgressRef.current ||
      pendingAssistantMessage ||
      decisionPending ||
      pendingDeckActionMessage ||
      outOfTokens
    ) {
      return;
    }

    const restoreDraft = () => {
      if (!regenerateMessageId && text) {
        setText((current) => current ? `${text}\n\n${current}` : text);
      }
      if (!regenerateMessageId && image) {
        setImage((current) => current || image);
      }
      if (!regenerateMessageId && editMessageId) {
        setEditingMessageId(editMessageId);
      }
    };
    if (!regenerateMessageId) {
      setText('');
      setImage(null);
      if (editMessageId) setEditingMessageId(null);
    }

    sendInProgressRef.current = true;
    setSendingChatId('creating');
    playUiSound('send');
    let chat = activeChat;
    const isFirstQuestion = !chat;
    if (!chat) {
      try {
        const created = await createChat('Nov pogovor');
        setChats((prev) => [created, ...prev]);
        chat = { id: created.id, title: created.title, messages: [] };
        setActiveChat(chat);
        setChatAnim('enter');
      } catch (err) {
        restoreDraft();
        sendInProgressRef.current = false;
        setSendingChatId(null);
        onToast?.(friendlyError(err));
        return;
      }
    }

    const chatId = chat.id;
    const previousMessages = chat.messages;
    const editIndex = editMessageId
      ? previousMessages.findIndex((message) => message.id === editMessageId)
      : -1;
    if (editMessageId && editIndex < 0) {
      restoreDraft();
      sendInProgressRef.current = false;
      setSendingChatId(null);
      onToast?.('Sporočila ni več mogoče urediti.');
      return;
    }
    const userMsg = regenerateMessageId
      ? originalUserMessage
      : editMessageId
        ? { ...previousMessages[editIndex], text: outgoing, image: outgoingImage || null }
        : { id: makeId('t'), role: 'user', text: outgoing, image: outgoingImage || null };
    const assistantMsg = { id: makeId('t'), role: 'assistant', text: '', pending: true };
    const messagesBeforeAssistant = regenerateMessageId
      ? previousMessages.slice(0, targetIndex)
      : editMessageId
        ? [...previousMessages.slice(0, editIndex), userMsg]
        : [...previousMessages, userMsg];

    setActiveChat((c) =>
      c?.id === chatId
        ? { ...c, messages: [...messagesBeforeAssistant, assistantMsg] }
        : c
    );
    const updateUserPreview = () => setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? { ...c, updatedAt: Date.now(), preview: previewText(outgoing, outgoingImage) }
          : c
      )
    );
    if (!regenerateMessageId) updateUserPreview();

    let requestAccepted = false;
    setSendingChatId(chatId);
    setSearching(false);
    setDeckActionThinking(false);
    // Pošiljanje je uporabnikovo namerno dejanje — pogled skoči na novo sporočilo.
    stickToBottomRef.current = true;

    let assistantMessageId = assistantMsg.id;
    const applyDelta = (field, delta) => {
      setActiveChat((c) =>
        c?.id === chatId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantMessageId ? { ...m, [field]: (m[field] || '') + delta } : m
              ),
            }
          : c
      );
    };

    const buffer = { reasoning: '', text: '' };
    let responseText = '';
    let completed = false;
    let timer = null;
    const flush = () => {
      if (buffer.reasoning) {
        const delta = buffer.reasoning;
        buffer.reasoning = '';
        applyDelta('reasoning', delta);
      }
      if (buffer.text) {
        const delta = buffer.text;
        buffer.text = '';
        applyDelta('text', delta);
      }
    };
    const onDelta = (field, delta) => {
      buffer[field] += delta;
      if (field === 'text') responseText += delta;
      if (timer == null) {
        timer = setTimeout(() => {
          timer = null;
          flush();
        }, 40);
      }
    };

    try {
      const result = await sendMessage(
        chatId,
        {
          suggestionsEnabled,
          ...(regenerateMessageId
            ? { regenerateMessageId }
            : {
                text: outgoing,
                image: outgoingImage || null,
                ...(editMessageId ? { editMessageId } : {}),
              }),
        },
        onDelta,
        (event) => {
          if (
            event.assistantMessageId &&
            event.assistantMessageId !== assistantMessageId
          ) {
            const temporaryId = assistantMessageId;
            assistantMessageId = event.assistantMessageId;
            setActiveChat((c) =>
              c?.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((message) =>
                      message.id === temporaryId
                        ? { ...message, id: assistantMessageId, pending: true }
                        : message
                    ),
                  }
                : c
            );
          }
          if (event.userMessage) {
            setActiveChat((c) =>
              c?.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((message) =>
                      message.id === userMsg.id
                        ? { ...message, ...event.userMessage }
                        : message
                    ),
                  }
                : c
            );
          }
          if (event.type === 'search_status') setSearching(event.active === true);
          if (event.type === 'citations' && Array.isArray(event.citations)) {
            setActiveChat((c) =>
              c?.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((message) =>
                      message.id === assistantMessageId
                        ? { ...message, citations: event.citations, searched: event.searched === true }
                        : message
                    ),
                  }
                : c
            );
          }
          if (event.type === 'deck_action_start') setDeckActionThinking(true);
          if (event.type === 'deck_action' && event.action) {
            setActiveChat((c) =>
              c?.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((message) =>
                      message.id === assistantMessageId
                        ? { ...message, deckAction: event.action }
                        : message
                    ),
                  }
                : c
            );
            setDeckActionThinking(false);
          }
          if (event.type === 'tokens') onTokensChange?.(event.tokens);
          if (event.type === 'suggestions' && Array.isArray(event.suggestions)) {
            // Predloge pripnemo na pravkar nastali odgovor; prikažejo se takoj,
            // ko se pisanje konča (glej TutorConversation).
            const suggestions = event.suggestions.filter(
              (suggestion) => typeof suggestion === 'string' && suggestion.trim() !== ''
            );
            if (suggestions.length > 0) {
              setActiveChat((c) =>
                c?.id === chatId
                  ? {
                      ...c,
                      messages: c.messages.map((message) =>
                        message.id === assistantMessageId ? { ...message, suggestions } : message
                      ),
                    }
                  : c
              );
            }
          }
          if (event.type === 'retry') {
            // Model popravlja neveljaven predlog kartic; začnemo odgovor znova.
            buffer.text = '';
            buffer.reasoning = '';
            responseText = '';
            setSearching(false);
            setActiveChat((c) =>
              c?.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((message) =>
                      message.id === assistantMessageId
                        ? { ...message, text: '', reasoning: '', deckAction: null, citations: [], searched: false }
                        : message
                    ),
                  }
                : c
            );
          }
        },
        () => {
          requestAccepted = true;
          if (regenerateMessageId) updateUserPreview();
          if (editMessageId) {
            editDraftRef.current = null;
          }
        }
      );
      if (timer != null) {
        clearTimeout(timer);
        timer = null;
      }
      flush();
      if (result && typeof result.tokens === 'number') onTokensChange?.(result.tokens);
      if (result?.assistantMessageId) {
        setActiveChat((c) =>
          c?.id === chatId
            ? {
                ...c,
                messages: c.messages.map((message) =>
                  message.id === assistantMessageId
                    ? result.assistantMessage ? { ...message, ...result.assistantMessage } : {
                        ...message,
                        id: result.assistantMessageId,
                        pending: false,
                        ...(result.deckAction ? { deckAction: result.deckAction } : {}),
                      }
                    : message
                ),
              }
            : c
        );
      }
      completed = true;
    } catch (err) {
      if (!requestAccepted) restoreDraft();
      if (!requestAccepted && err.status) {
        if (!(await handleMissingChat(chatId, err))) {
          setActiveChat((c) =>
            c?.id === chatId ? { ...c, messages: previousMessages } : c
          );
          onToast?.(friendlyError(err));
        }
      } else if (!(await handleMissingChat(chatId, err))) {
        onToast?.(friendlyError(err));
        if (timer != null) {
          clearTimeout(timer);
          timer = null;
        }
        flush();
        try {
          const refreshed = await getChat(chatId);
          setActiveChat((c) => c?.id === chatId ? refreshed : c);
        } catch (refreshError) {
          if (!(await handleMissingChat(chatId, refreshError))) {
            console.error('Unable to recover tutor conversation.', refreshError);
          }
        }
      }
    } finally {
      if (timer != null) clearTimeout(timer);
      flush();
      setDeckActionThinking(false);
      setSearching(false);
      const assistantPreview = previewText(responseText, null);
      if (assistantPreview) {
        setChats((prev) =>
          prev.map((c) => (c.id === chatId ? { ...c, preview: assistantPreview } : c))
        );
      }
      sendInProgressRef.current = false;
      setSendingChatId(null);
    }
    if (completed && isFirstQuestion && responseText.trim()) {
      try {
        const answerExcerpt = responseText.trim().slice(0, 300);
        const titleSource = `Vprašanje: ${outgoing}\nOdgovor: ${answerExcerpt}`;
        const titleRevision = chatTitleRevisionRef.current.get(chatId) || 0;
        const generated = await apiGenerateChatTitle(chatId, titleSource);
        if ((chatTitleRevisionRef.current.get(chatId) || 0) === titleRevision) {
          setChats((prev) =>
            prev.map((c) => (c.id === chatId ? { ...c, title: generated.title } : c))
          );
          setActiveChat((c) =>
            c?.id === chatId ? { ...c, title: generated.title } : c
          );
        }
      } catch (err) {
        if (!(await handleMissingChat(chatId, err))) {
          onToast?.(friendlyError(err));
        }
      }
    }
  };

  const updateDeckActionMessage = (chatId, messageId, decision, applied) => {
    const update = (message) =>
      message.id === messageId
        ? {
            ...message,
            deckActionDecision: decision,
            deckActionApplied: applied,
          }
        : message;
    setActiveChat((chat) =>
      chat?.id === chatId
        ? { ...chat, messages: chat.messages.map(update) }
        : chat
    );
  };

  const saveDeckActionDecision = async (message, decision, applied) => {
    const chatId = message.chatId;
    if (!chatId) throw new Error('Pogovor ne obstaja več.');
    const updated = await apiRecordDeckActionDecision(chatId, message.id, {
      decision,
      applied,
    });
    updateDeckActionMessage(
      chatId,
      message.id,
      updated.deckActionDecision,
      updated.deckActionApplied
    );
  };

  const rejectDeckAction = async (message) => {
    setDeckActionDialogError('');
    setDecisionPending(true);
    try {
      await saveDeckActionDecision(message, 'rejected', false);
      onToast?.('Predlog zavrnjen. Nič ni bilo spremenjeno.');
    } catch (err) {
      setDeckActionDialogError(friendlyError(err));
      setDeckActionDialogAttempt((attempt) => attempt + 1);
    } finally {
      setDecisionPending(false);
    }
  };

  const acceptDeckAction = async (message, targetDeckId, cards) => {
    setDeckActionDialogError('');
    setDecisionPending(true);
    setApplyingMessageId(message.id);
    const action = cards ? { ...message.deckAction, cards } : message.deckAction;
    try {
      await saveDeckActionDecision(message, 'accepted', false);
    } catch (err) {
      setDeckActionDialogError(friendlyError(err));
      setDeckActionDialogAttempt((attempt) => attempt + 1);
      setDecisionPending(false);
      setApplyingMessageId(null);
      return;
    }

    try {
      await onApplyDeckAction(action, targetDeckId);
      try {
        await saveDeckActionDecision(message, 'accepted', true);
        onToast?.('Predlog je uveljavljen.');
      } catch (err) {
        updateDeckActionMessage(message.chatId, message.id, 'accepted', true);
        onToast?.(`Spremembe so uveljavljene, vendar stanja tutorju ni bilo mogoče shraniti: ${friendlyError(err)}`);
      }
    } catch (err) {
      onToast?.(`Predlog je bil sprejet, vendar ga ni bilo mogoče uveljaviti: ${friendlyError(err)}`);
    } finally {
      setDecisionPending(false);
      setApplyingMessageId(null);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      runSend();
    }
  };

  const startMessageEdit = (message) => {
    if (sending || decisionPending || pendingDeckActionMessage || outOfTokens) return;
    editDraftRef.current = { text, image };
    setEditingMessageId(message.id);
    setText(message.text || '');
    setImage(message.image || null);
  };

  const cancelMessageEdit = () => {
    if (sending) return;
    const draft = editDraftRef.current;
    setEditingMessageId(null);
    editDraftRef.current = null;
    setText(draft?.text || '');
    setImage(draft?.image || null);
  };

  const setMessageFeedback = async (message, feedback) => {
    const chatId = activeChat?.id;
    if (!chatId) return;
    const previous = message.feedback || null;
    const apply = (value) =>
      setActiveChat((c) =>
        c?.id === chatId
          ? {
              ...c,
              messages: c.messages.map((m) => (m.id === message.id ? { ...m, feedback: value } : m)),
            }
          : c
      );
    apply(feedback);
    try {
      await apiRecordMessageFeedback(chatId, message.id, feedback);
    } catch (err) {
      apply(previous);
      onToast?.(friendlyError(err));
    }
  };

  const copyMessage = async (messageText, role) => {
    if (!navigator.clipboard?.writeText) {
      onToast?.('Kopiranje v tej napravi ni na voljo.');
      return;
    }
    try {
      await navigator.clipboard.writeText(messageText);
      onToast?.(role === 'user' ? 'Sporočilo kopirano.' : 'Odgovor kopiran.');
    } catch (err) {
      console.error('Unable to copy message.', err);
      onToast?.(role === 'user' ? 'Sporočila ni bilo mogoče kopirati.' : 'Odgovora ni bilo mogoče kopirati.');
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
      onToast?.('Pogovor izbrisan.', () => {
        void (async () => {
          try {
            await apiRestoreChat(id);
            if (!summary) return;
            setChats((prev) =>
              [...prev.filter((chat) => chat.id !== id), summary].sort(
                (a, b) => b.updatedAt - a.updatedAt
              )
            );
          } catch (err) {
            if (!(await handleMissingChat(id, err))) {
              onToast?.(friendlyError(err));
            }
          }
        })();
      });
    } catch (err) {
      if (err?.status === 404) {
        await handleMissingChat(id, err);
      } else {
        if (summary) {
          setChats((prev) => [summary, ...prev].sort((a, b) => b.updatedAt - a.updatedAt));
        }
        onToast?.(friendlyError(err));
      }
    }
  };

  const renameChat = async (id, name) => {
    chatTitleRevisionRef.current.set(
      id,
      (chatTitleRevisionRef.current.get(id) || 0) + 1
    );
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title: name } : c)));
    if (activeChat?.id === id) setActiveChat((c) => (c ? { ...c, title: name } : c));
    try {
      await apiRenameChat(id, name);
    } catch (err) {
      if (!(await handleMissingChat(id, err))) {
        onToast?.(friendlyError(err));
      }
    }
  };

  const openChat = async (id) => {
    pendingScrollRef.current = historyRef.current?.scrollTop ?? 0;
    setOpeningChatId(id);
    try {
      const chat = await getChat(id);
      // Animacija in zamenjava pogleda se zgodita skupaj, da prehod zaigra enkrat.
      setChatAnim('enter');
      setActiveChat(chat);
    } catch (err) {
      if (!(await handleMissingChat(id, err))) {
        onToast?.(friendlyError(err));
      }
    } finally {
      setOpeningChatId(null);
    }
  };
  const backToList = () => {
    if (editingMessageId) {
      setEditingMessageId(null);
      editDraftRef.current = null;
      setText('');
      setImage(null);
    }
    setChatAnim('enter-back');
    setActiveChat(null);
  };

  const onSwipeTouchStart = (event) => {
    if (!activeChat || event.touches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    // Vodoravno drsenje tabele ali bloka kode ne sme zapreti pogovora.
    if (isInsideHorizontalScroller(event.target)) {
      swipeStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const onSwipeTouchEnd = (event) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!activeChat || !start) return;

    const touch = event.changedTouches[0];
    if (!touch) return;
    const direction = getHorizontalSwipeDirection(start, {
      x: touch.clientX,
      y: touch.clientY,
    });
    if (!direction) return;

    event.stopPropagation();
    if (window.matchMedia('(max-width: 767px)').matches && direction === 'right') {
      backToList();
    }
  };

  const q = query.trim().toLowerCase();
  const filtered = q
    ? chats.filter(
        (c) =>
          (c.title || '').toLowerCase().includes(q) ||
          (c.preview || '').toLowerCase().includes(q)
      )
    : chats;
  const groups = groupByDay(filtered);

  return (
    <div className="tutor">
      <div
        className={`tutor-view${chatAnim === 'enter' ? ' tutor-view--enter' : chatAnim === 'enter-back' ? ' tutor-view--enter-back' : ''}`}
        key={activeChat ? `chat-${activeChat.id}` : 'history'}
        onTouchStart={onSwipeTouchStart}
        onTouchEnd={onSwipeTouchEnd}
      >
        {activeChat ? (
          <TutorConversation
            chat={activeChat}
            sending={
              sendingChatId === activeChat.id ||
              Boolean(pendingAssistantMessage)
            }
            deckActionThinking={deckActionThinking}
            searching={searching}
            applyingMessageId={applyingMessageId}
            scrollRef={scrollRef}
            onBack={backToList}
            onEditMessage={startMessageEdit}
            onCopyMessage={copyMessage}
            onToast={onToast}
            onFeedback={setMessageFeedback}
            onRegenerate={(message) => setRegenerateTarget({ chatId: activeChat.id, messageId: message.id })}
            regenerateDisabled={
              sending ||
              decisionPending ||
              Boolean(pendingDeckActionMessage) ||
              Boolean(editingMessageId) ||
              outOfTokens
            }
            editDisabled={
              sending ||
              decisionPending ||
              Boolean(pendingDeckActionMessage) ||
              Boolean(editingMessageId) ||
              outOfTokens
            }
            onPickSuggestion={(suggestion) => runSend(suggestion)}
            suggestionsEnabled={suggestionsEnabled}
            suggestionsDisabled={outOfTokens || Boolean(editingMessageId)}
          />
        ) : (
          <TutorHistory
            historyRef={historyRef}
            historyLoading={historyLoading}
            skeletonGroups={skeletonGroups}
            chats={chats}
            hasMore={hasMore}
            loadingMore={loadingMore}
            query={query}
            onQueryChange={setQuery}
            groups={groups}
            openingChatId={openingChatId}
            onOpenChat={openChat}
            onOptions={setChatOptions}
            onScroll={onHistoryScroll}
          />
        )}
      </div>

      <div className="tutor-composer">
        {editingMessageId && (
          <div className="tutor-composer__edit-banner">
            <span>Urejanje sporočila</span>
            <button
              type="button"
              className="tutor-composer__edit-cancel"
              onClick={cancelMessageEdit}
              disabled={sending}
            >
              Prekliči
            </button>
          </div>
        )}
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
            data-sound="none"
            onClick={() => runSend()}
            disabled={!canSend}
            aria-label={editingMessageId ? 'Shrani spremembo in pošlji' : 'Pošlji sporočilo'}
          >
            <ArrowUp size={22} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>

        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFileChange} />
      </div>

      <p className="tutor__disclaimer">
        Tutor se lahko zmoti. Preverite pomembne informacije.
      </p>

      {regenerateTarget && (
        <Dialog
          title="Ponovno ustvari odgovor?"
          description={`Ponovno ustvarjanje porabi ${TUTOR_COST} kredit. Ta odgovor in vsa poznejša sporočila bodo izbrisana. Že uveljavljene spremembe kompletov bodo ostale.`}
          confirmLabel="Ponovno ustvari"
          onConfirm={() => {
            const target = regenerateTarget;
            setRegenerateTarget(null);
            if (activeChat?.id === target.chatId) {
              void runSend(undefined, target.messageId);
            } else {
              onToast?.('Pogovor ni več odprt.');
            }
          }}
          onCancel={() => setRegenerateTarget(null)}
        />
      )}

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
      {pendingDeckActionMessage && !pendingDeckActionMessage.pending && activeChat && (
        <TutorDeckActionSheet
          key={`${pendingDeckActionMessage.id}-${deckActionDialogAttempt}`}
          message={{ ...pendingDeckActionMessage, chatId: activeChat.id }}
          decks={decks}
          error={deckActionDialogError}
          busy={decisionPending || pendingDeckActionMessage.pending || String(pendingDeckActionMessage.id).startsWith('t-')}
          onConfirm={acceptDeckAction}
          onCancel={rejectDeckAction}
        />
      )}
    </div>
  );
}
