// Stanje in logika aplikacije, ločeno od prikaza (AppShell).
import { useEffect, useRef, useState } from 'react';
import { makeId, writeSkeletonCount } from '../shared/lib/utils.js';
import { api } from '../shared/lib/api.js';
import { buildPracticeSelection } from '../practice/lib/practice.js';
import { readUiSoundsEnabled, setUiSoundsEnabled } from '../shared/lib/sounds.js';
import { startVisiblePolling } from '../shared/lib/visiblePolling.js';
import { pickUnusedDeckColor } from '../../../../shared/deckColors.js';
import { nav } from '../shared/content.js';

export function useAppState({ user, onSignOut, initialDecksRequest } = {}) {
  const [page, setPage] = useState('decks');
  const [pageTransition, setPageTransition] = useState('');
  const [activeDeckId, setActiveDeckId] = useState(null);
  const [deckAnim, setDeckAnim] = useState('');
  const [practiceDeckId, setPracticeDeckId] = useState(null);
  const [practiceCards, setPracticeCards] = useState(null);
  const [chooserDeckId, setChooserDeckId] = useState(null);
  const [decks, setDecksState] = useState([]);
  const [chatHistory, setChatHistory] = useState(() => ({
    chats: [],
    hasMore: false,
    loadedCount: 0,
    loaded: false,
  }));
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(
    () => document.documentElement.getAttribute('data-theme') || 'light'
  );
  const [soundsEnabled, setSoundsEnabled] = useState(readUiSoundsEnabled);
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(() => {
    try {
      return localStorage.getItem('znam_tutor_suggestions_enabled') !== 'false';
    } catch (error) {
      console.warn('Unable to read tutor suggestion preference.', error);
      return true;
    }
  });
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState(null);
  const [tokens, setTokens] = useState(user?.tokens ?? 0);
  const [nextTopUpHours, setNextTopUpHours] = useState(user?.nextTopUpHours ?? null);
  const [shareRequests, setShareRequests] = useState([]);
  const [sharingDeck, setSharingDeck] = useState(null);
  // Položaj seznama kompletov, da se ob vrnitvi iz kompleta vrnemo tja.
  const deckListScrollRef = useRef(0);
  const scrollAfterShareRef = useRef(false);
  const deckRevisionRef = useRef(0);
  const pendingDeckWritesRef = useRef(0);
  const creditRevisionRef = useRef(0);
  const initialDecksRequestRef = useRef(initialDecksRequest);
  const onSignOutRef = useRef(onSignOut);
  onSignOutRef.current = onSignOut;
  const setDecks = (next) => {
    deckRevisionRef.current += 1;
    setDecksState(next);
  };

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try {
        localStorage.setItem('theme', next);
      } catch (e) {
        /* ignore */
      }
      return next;
    });
  };

  const toggleSounds = () => {
    setSoundsEnabled((previous) => {
      const next = !previous;
      setUiSoundsEnabled(next);
      return next;
    });
  };

  const showToast = (message, undo) => setToast({ message, undo });
  const hideToast = () => setToast(null);

  const toggleSuggestions = () => {
    const next = !suggestionsEnabled;
    setSuggestionsEnabled(next);
    try {
      localStorage.setItem('znam_tutor_suggestions_enabled', String(next));
    } catch (error) {
      console.warn('Unable to save tutor suggestion preference.', error);
      showToast('Nastavitve predlogov ni bilo mogoče trajno shraniti.');
    }
  };

  const fetchDecks = async (preparedRequest = null) => {
    let data;
    if (preparedRequest) {
      const prepared = await preparedRequest;
      if (prepared.error) throw prepared.error;
      data = prepared.data;
    } else {
      data = await api('GET', '/decks');
    }
    const next = Array.isArray(data.decks) ? data.decks : [];
    setDecks(next);
    setDbError(null);
    writeSkeletonCount('znam_deck_count', next.length);
    return next;
  };

  const reloadDecks = async () => {
    setLoading(true);
    const preparedRequest = initialDecksRequestRef.current;
    try {
      await fetchDecks(preparedRequest);
      return true;
    } catch (err) {
      if (err.status === 401) onSignOut?.();
      else setDbError(err.message || 'Baze ni bilo mogoče naložiti.');
      return false;
    } finally {
      if (preparedRequest === initialDecksRequestRef.current) {
        initialDecksRequestRef.current = null;
      }
      setLoading(false);
    }
  };

  // Tiho osveži komplete (brez polnega zaslona za nalaganje).
  const refreshDecks = async () => {
    try {
      return await fetchDecks();
    } catch (err) {
      if (err.status === 401) onSignOut?.();
      return null;
    }
  };

  const applyTokens = (n) => {
    if (typeof n === 'number') {
      creditRevisionRef.current += 1;
      setTokens(n);
    }
  };

  // Sprejme ali zavrne zahtevo za deljenje kompleta.
  const respondShare = async (requestId, accept, request) => {
    if (accept && page === 'decks' && !activeDeckId) {
      scrollAfterShareRef.current = true;
    }
    setShareRequests((rs) => rs.filter((r) => r.id !== requestId));
    if (accept) {
      setSharingDeck({ requestId, name: request.deckName, deckId: null });
      showToast(`Komplet »${request.deckName}« se nalaga.`);
    }

    pendingDeckWritesRef.current += 1;
    try {
      const data = await api('POST', '/shares/respond', { requestId, accept });
      if (accept) {
        if (data.deck) {
          setSharingDeck({ requestId, name: data.deck.name, deckId: data.deck.id });
          const refreshedDecks = await refreshDecks();
          if (refreshedDecks?.some((deck) => deck.id === data.deck.id)) {
            setSharingDeck(null);
            showToast(`Komplet »${data.deck.name}« je dodan.`);
          } else {
            showToast(`Komplet »${data.deck.name}« je sprejet, vendar ga še ni bilo mogoče naložiti.`);
          }
        } else if (data.status === 'gone') {
          setSharingDeck(null);
          showToast('Komplet je bil medtem izbrisan.');
        } else {
          setSharingDeck(null);
          showToast('Povabilo za komplet je bilo že obravnavano.');
        }
      }
      return true;
    } catch (err) {
      setSharingDeck(null);
      setShareRequests((rs) => [request, ...rs.filter((r) => r.id !== requestId)]);
      if (err.status === 401) {
        onSignOut?.();
        return false;
      }
      showToast(err.message || 'Prišlo je do napake.');
      return false;
    } finally {
      pendingDeckWritesRef.current -= 1;
    }
  };

  useEffect(() => {
    reloadDecks();
  }, []);

  useEffect(
    () => {
      if (loading) return undefined;
      return startVisiblePolling(
        async ({ isActive }) => {
          const canRefreshDecks = pendingDeckWritesRef.current === 0;
          const deckRevision = deckRevisionRef.current;
          const creditRevision = creditRevisionRef.current;
          const [decksResult, profileResult] = await Promise.allSettled([
            canRefreshDecks ? api('GET', '/decks') : Promise.resolve(null),
            api('GET', '/me'),
          ]);
          if (!isActive()) return;

          const refreshErrors = [decksResult, profileResult]
            .filter((result) => result.status === 'rejected')
            .map((result) => result.reason);
          if (refreshErrors.some((error) => error.status === 401)) {
            onSignOutRef.current?.();
            return;
          }

          if (
            canRefreshDecks &&
            decksResult.status === 'fulfilled' &&
            deckRevisionRef.current === deckRevision
          ) {
            const next = Array.isArray(decksResult.value.decks) ? decksResult.value.decks : [];
            setDecks(next);
            writeSkeletonCount('znam_deck_count', next.length);
          } else if (canRefreshDecks && decksResult.status === 'rejected') {
            console.error('Unable to refresh decks.', decksResult.reason);
          }

          if (profileResult.status === 'fulfilled') {
            if (creditRevisionRef.current !== creditRevision) return;
            const profile = profileResult.value.user;
            if (typeof profile?.tokens === 'number') setTokens(profile.tokens);
            if (profile && 'nextTopUpHours' in profile) {
              setNextTopUpHours(profile.nextTopUpHours);
            }
          } else {
            console.error('Unable to refresh account credits.', profileResult.reason);
          }
        },
        { intervalMs: 30000, runImmediately: false }
      );
    },
    [loading]
  );

  // Občasno preveri, ali so prišle nove zahteve za deljenje.
  useEffect(
    () =>
      startVisiblePolling(
        async ({ isActive }) => {
          try {
            const data = await api('GET', '/shares');
            if (isActive()) setShareRequests(data.requests || []);
          } catch (err) {
            if (err.status === 401) onSignOutRef.current?.();
            else console.error('Unable to refresh share requests.', err);
          }
        },
        { intervalMs: 5000, runImmediately: false }
      ),
    []
  );

  useEffect(() => {
    if (!scrollAfterShareRef.current) return;
    if (page !== 'decks' || activeDeckId) {
      scrollAfterShareRef.current = false;
      return;
    }
    if (shareRequests.length > 0) return;

    scrollAfterShareRef.current = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page, activeDeckId, shareRequests.length, sharingDeck]);

  // Požene operacijo; ob napaki pokaže obvestilo in osveži podatke.
  const run = async (op) => {
    pendingDeckWritesRef.current += 1;
    try {
      await op();
      return true;
    } catch (err) {
      if (err.status === 401) {
        onSignOut?.();
        return false;
      }
      showToast(err.message || 'Prišlo je do napake.');
      await reloadDecks();
      return false;
    } finally {
      pendingDeckWritesRef.current -= 1;
    }
  };

  const startPractice = (deck) => {
    if (!deck || deck.cards.length === 0) {
      showToast('V kompletu še ni flashcardov.');
      return;
    }
    setChooserDeckId(deck.id);
  };

  const beginPractice = (deckId, config) => {
    const deck = decks.find((d) => d.id === deckId);
    if (!deck) return;

    const selection = buildPracticeSelection(deck, config);
    if (selection.empty) {
      showToast('Za to izbiro ni flashcardov.');
      return;
    }

    setPracticeDeckId(deckId);
    setPracticeCards(selection.cards);
    setChooserDeckId(null);
  };

  const completePractice = (deckId, scores, { countPractice = true } = {}) => {
    const updatedAt = Date.now();
    setDecks((ds) =>
      ds.map((d) =>
        d.id === deckId
          ? {
              ...d,
              practised: d.practised + (countPractice ? 1 : 0),
              updatedAt,
              cards: d.cards.map((c) =>
                scores && scores[c.id] !== undefined ? { ...c, score: scores[c.id] } : c
              ),
            }
          : d
      )
    );
    return run(() => api('POST', `/decks/${deckId}/complete`, { scores, countPractice }));
  };
  const resetDeckProgress = (deckId) => {
    const updatedAt = Date.now();
    setDecks((ds) =>
      ds.map((d) =>
        d.id === deckId
          ? { ...d, updatedAt, cards: d.cards.map((c) => ({ ...c, score: 0 })) }
          : d
      )
    );
    run(() => api('POST', `/decks/${deckId}/reset`));
  };

  // Kompleti
  const createDeck = (name) => {
    const usedColors = decks.map((d) => d.color).filter(Boolean);
    const deck = {
      id: makeId('d'),
      name,
      practised: 0,
      color: pickUnusedDeckColor(usedColors),
      updatedAt: Date.now(),
      cards: [],
    };
    setDecks((ds) => [...ds, deck]);
    run(() => api('POST', '/decks', { id: deck.id, name, color: deck.color }));
  };
  const renameDeck = (id, name) => {
    const updatedAt = Date.now();
    setDecks((ds) => ds.map((d) => (d.id === id ? { ...d, name, updatedAt } : d)));
    run(() => api('PATCH', `/decks/${id}`, { name }));
  };
  const setDeckColor = (id, color) => {
    const updatedAt = Date.now();
    setDecks((ds) => ds.map((d) => (d.id === id ? { ...d, color, updatedAt } : d)));
    run(() => api('PATCH', `/decks/${id}`, { color }));
  };
  const deleteDeck = (id) => {
    const deck = decks.find((d) => d.id === id);
    if (!deck) return;
    setDecks((ds) => ds.filter((d) => d.id !== id));
    void run(() => api('DELETE', `/decks/${id}`)).then((deleted) => {
      if (!deleted) return;
      showToast('Komplet izbrisan.', () => {
        setDecks((ds) => [...ds, { ...deck, updatedAt: Date.now() }]);
        run(() =>
          api('POST', '/decks', {
            id: deck.id,
            name: deck.name,
            practised: deck.practised,
            cards: deck.cards,
            color: deck.color,
          })
        );
      });
    });
  };

  // Flashcardi
  const addCard = (deckId, card) => {
    const updatedAt = Date.now();
    const newCard = {
      id: makeId('c'),
      front: card.front,
      back: card.back,
      type: card.type || 'oneway',
      score: 0,
    };
    setDecks((ds) =>
      ds.map((d) =>
        d.id === deckId ? { ...d, updatedAt, cards: [...d.cards, newCard] } : d
      )
    );
    run(() => api('POST', `/decks/${deckId}/cards`, { cards: [newCard] }));
  };
  const addCards = (deckId, cards) => {
    const updatedAt = Date.now();
    const newCards = cards.map((c) => ({
      id: makeId('c'),
      front: c.front,
      back: c.back,
      type: c.type || 'oneway',
      score: 0,
    }));
    setDecks((ds) =>
      ds.map((d) =>
        d.id === deckId ? { ...d, updatedAt, cards: [...d.cards, ...newCards] } : d
      )
    );
    run(() => api('POST', `/decks/${deckId}/cards`, { cards: newCards }));
  };
  const applyTutorDeckAction = async (action, targetDeckId) => {
    if (action.type === 'create_deck') {
      const { deck } = await api('POST', '/decks', {
        name: action.name,
        cards: action.cards,
      });
      setDecks((ds) => [deck, ...ds]);
      return;
    }

    if (action.type === 'add_cards') {
      if (!decks.some((deck) => deck.id === targetDeckId)) {
        throw new Error('Izbrani komplet ne obstaja več.');
      }
      const { cards: created } = await api(
        'POST',
        `/decks/${encodeURIComponent(targetDeckId)}/cards`,
        { cards: action.cards }
      );
      setDecks((ds) =>
        ds.map((deck) =>
          deck.id === targetDeckId
            ? { ...deck, updatedAt: Date.now(), cards: [...deck.cards, ...created] }
            : deck
        )
      );
      return;
    }

    throw new Error('Neznana zahteva za komplet.');
  };
  const editCard = (deckId, cardId, patch) => {
    const updatedAt = Date.now();
    setDecks((ds) =>
      ds.map((d) =>
        d.id === deckId
          ? {
              ...d,
              updatedAt,
              cards: d.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
            }
          : d
      )
    );
    run(() => api('PATCH', `/cards/${cardId}`, patch));
  };
  const deleteCard = (deckId, cardId) => {
    const deck = decks.find((d) => d.id === deckId);
    const card = deck?.cards.find((c) => c.id === cardId);
    if (!card) return;
    const updatedAt = Date.now();
    setDecks((ds) =>
      ds.map((d) =>
        d.id === deckId
          ? { ...d, updatedAt, cards: d.cards.filter((c) => c.id !== cardId) }
          : d
      )
    );
    void run(() => api('DELETE', `/cards/${cardId}`)).then((deleted) => {
      if (!deleted) return;
      showToast('Flashcard izbrisan.', () => {
        setDecks((ds) =>
          ds.map((d) =>
            d.id === deckId
              ? { ...d, updatedAt: Date.now(), cards: [...d.cards, card] }
              : d
          )
        );
        run(() => api('POST', `/decks/${deckId}/cards`, { cards: [card] }));
      });
    });
  };
  const moveCard = (fromDeckId, cardId, toDeckId) => {
    const from = decks.find((d) => d.id === fromDeckId);
    const card = from?.cards.find((c) => c.id === cardId);
    if (!card) return;
    const updatedAt = Date.now();
    setDecks((ds) =>
      ds.map((d) => {
        if (d.id === fromDeckId) {
          return { ...d, updatedAt, cards: d.cards.filter((c) => c.id !== cardId) };
        }
        if (d.id === toDeckId) return { ...d, updatedAt, cards: [...d.cards, card] };
        return d;
      })
    );
    run(() => api('POST', `/cards/${cardId}/move`, { deckId: toDeckId }));
  };

  const activeDeck = decks.find((d) => d.id === activeDeckId);
  const practiceDeck = decks.find((d) => d.id === practiceDeckId);
  const chooserDeck = decks.find((d) => d.id === chooserDeckId);

  const navigate = (p) => {
    if (p !== page) {
      const currentIndex = nav.findIndex((item) => item.id === page);
      const nextIndex = nav.findIndex((item) => item.id === p);
      setPageTransition(nextIndex > currentIndex ? 'forward' : 'back');
    }
    setPage(p);
    setActiveDeckId(null);
    setDeckAnim('');
    // Preklop med stranmi se vedno začne na vrhu.
    window.scrollTo(0, 0);
  };

  const openDeck = (id) => {
    // Zapomni si mesto na seznamu in odpri podrobnosti od zgoraj.
    deckListScrollRef.current = window.scrollY;
    window.scrollTo(0, 0);
    setDeckAnim('enter-detail');
    setActiveDeckId(id);
  };

  const closeDeck = () => {
    setDeckAnim('enter-list');
    setActiveDeckId(null);
    // Seznam se izriše v istem okvirju; nato obnovi prejšnji položaj.
    window.requestAnimationFrame(() => {
      window.scrollTo(0, deckListScrollRef.current);
    });
  };

  const exitPractice = () => {
    setPageTransition('back');
    setDeckAnim(activeDeck ? 'enter-back' : 'enter-list');
    setPracticeDeckId(null);
    setPracticeCards(null);
  };

  const closeChooser = () => setChooserDeckId(null);

  return {
    page,
    pageTransition,
    activeDeck,
    deckAnim,
    practiceDeck,
    practiceCards,
    chooserDeck,
    decks,
    chatHistory,
    setChatHistory,
    toast,
    theme,
    toggleTheme,
    soundsEnabled,
    toggleSounds,
    suggestionsEnabled,
    toggleSuggestions,
    showToast,
    hideToast,
    startPractice,
    beginPractice,
    completePractice,
    resetDeckProgress,
    createDeck,
    renameDeck,
    setDeckColor,
    deleteDeck,
    addCard,
    addCards,
    applyTutorDeckAction,
    editCard,
    deleteCard,
    moveCard,
    navigate,
    openDeck,
    closeDeck,
    exitPractice,
    closeChooser,
    loading,
    dbError,
    retryLoad: reloadDecks,
    tokens,
    nextTopUpHours,
    applyTokens,
    shareRequests,
    sharingDeck,
    respondShare,
  };
}
