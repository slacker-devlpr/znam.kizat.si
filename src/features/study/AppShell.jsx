import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { CreditBookmark } from './shared/components/CreditBookmark.jsx';
import { BottomPillNav } from './shared/components/BottomPillNav.jsx';
import { Toast } from './shared/components/Toast.jsx';
import { PracticeChooser } from './practice/components/PracticeChooser.jsx';
import { DecksPage } from './decks/pages/DecksPage.jsx';
import { ShareRequestDialog } from './decks/components/ShareRequestDialog.jsx';
import { TOKEN_CAP, nav } from './shared/content.js';
import { useAppState } from './state/useAppState.js';
import { LoadingScreen } from './shared/components/LoadingScreen.jsx';
import { getHorizontalSwipeDirection, isInsideHorizontalScroller } from './shared/lib/utils.js';
import { InstallShortcutDialog } from './shared/components/InstallShortcutDialog.jsx';
import { shouldShowInstallPrompt } from './shared/lib/installPrompt.js';
import { api } from './shared/lib/api.js';
import { playUiSound } from './shared/lib/sounds.js';

const loadDeckDetailPage = () =>
  import('./decks/pages/DeckDetailPage.jsx').then(({ DeckDetailPage }) => ({
    default: DeckDetailPage,
  }));
const LazyDeckDetailPage = lazy(loadDeckDetailPage);
const loadSettingsPage = () =>
  import('./settings/pages/SettingsPage.jsx').then(({ SettingsPage }) => ({
    default: SettingsPage,
  }));
const LazySettingsPage = lazy(loadSettingsPage);
const loadPracticePage = () =>
  import('./practice/pages/PracticePage.jsx').then(({ PracticePage }) => ({
    default: PracticePage,
  }));
const LazyPracticePage = lazy(loadPracticePage);
const loadTutorPage = () =>
  import('./tutor/pages/TutorPage.jsx').then(({ TutorPage }) => ({
    default: TutorPage,
  }));
const LazyTutorPage = lazy(loadTutorPage);

function PracticeScreen({ preloadedPage, ...props }) {
  const [Page] = useState(() => preloadedPage || LazyPracticePage);
  return <Page {...props} />;
}

function TutorScreen({ preloadedPage, ...props }) {
  const [Page] = useState(() => preloadedPage || LazyTutorPage);
  return <Page {...props} />;
}

export function AppShell({ user, onSignOut, initialDecksRequest }) {
  const swipeStartRef = useRef(null);
  const installPromptRequestRef = useRef(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [settingsPage, setSettingsPage] = useState(null);
  const [tutorPage, setTutorPage] = useState(null);
  const [deckDetailPage, setDeckDetailPage] = useState(null);
  const [practicePage, setPracticePage] = useState(null);
  const {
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
    retryLoad,
    tokens,
    nextTopUpHours,
    applyTokens,
    shareRequests,
    sharingDeck,
    respondShare,
  } = useAppState({ user, onSignOut, initialDecksRequest });
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    if (loading) return;

    let active = true;
    let paintFrame = null;
    const preloadPage = (loadPage, setPage) =>
      loadPage().then(({ default: Page }) => {
        if (active) setPage(() => Page);
      });

    paintFrame = window.requestAnimationFrame(() => {
      paintFrame = window.requestAnimationFrame(() => {
        if (!active) return;
        void Promise.all([
          preloadPage(loadDeckDetailPage, setDeckDetailPage),
          preloadPage(loadPracticePage, setPracticePage),
          preloadPage(loadTutorPage, setTutorPage),
          preloadPage(loadSettingsPage, setSettingsPage),
        ]).catch((error) => {
          console.error('Unable to preload app pages.', error);
        });
      });
    });

    return () => {
      active = false;
      if (paintFrame !== null) window.cancelAnimationFrame(paintFrame);
    };
  }, [loading]);

  useEffect(() => {
    if (
      loading ||
      dbError ||
      !shouldShowInstallPrompt(window.navigator, window.matchMedia.bind(window))
    ) {
      return undefined;
    }

    if (!installPromptRequestRef.current) {
      installPromptRequestRef.current = api('POST', '/me/install-prompt');
    }

    let active = true;
    installPromptRequestRef.current
      .then(({ show }) => {
        if (active && show) setShowInstallGuide(true);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          onSignOut?.();
          return;
        }
        showToastRef.current(err.message || 'Navodil za namestitev ni bilo mogoče naložiti.');
      });

    return () => {
      active = false;
    };
  }, [loading, dbError, onSignOut]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const onTouchStart = (event) => {
    if (!window.matchMedia('(max-width: 767px)').matches || event.touches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }

    const target = event.target;
    if (
      target instanceof Element &&
      target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], .sheet-overlay, .deckfilter, .tutor-composer')
    ) {
      swipeStartRef.current = null;
      return;
    }

    // Tabele, bloki kode in podobni vodoravno drsni elementi obdržijo gesto zase.
    if (isInsideHorizontalScroller(target)) {
      swipeStartRef.current = null;
      return;
    }

    const touch = event.touches[0];
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const onTouchEnd = (event) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !window.matchMedia('(max-width: 767px)').matches) return;

    const touch = event.changedTouches[0];
    if (!touch) return;
    const direction = getHorizontalSwipeDirection(start, {
      x: touch.clientX,
      y: touch.clientY,
    });
    if (!direction) return;

    if (activeDeck) {
      if (direction === 'right') {
        playUiSound('navigate');
        closeDeck();
      }
      return;
    }

    const currentIndex = nav.findIndex((item) => item.id === page);
    const nextIndex = currentIndex + (direction === 'left' ? 1 : -1);
    if (nextIndex >= 0 && nextIndex < nav.length) {
      playUiSound('navigate');
      navigate(nav[nextIndex].id);
    }
  };

  if (loading) {
    return <LoadingScreen variant="app" />;
  }

  if (dbError) {
    return (
      <div className="app">
        <div className="app-state">
          <p className="app-state__text">{dbError}</p>
          <button type="button" className="btn btn--primary" onClick={retryLoad}>
            Poskusi znova
          </button>
        </div>
      </div>
    );
  }

  const renderPageContent = () => {
    if (page === 'settings') {
      const SettingsPage = settingsPage || LazySettingsPage;
      return (
        <SettingsPage
          email={user.email}
          tokens={tokens}
          nextTopUpHours={nextTopUpHours}
          theme={theme}
          onToggleTheme={toggleTheme}
          soundsEnabled={soundsEnabled}
          onToggleSounds={toggleSounds}
          suggestionsEnabled={suggestionsEnabled}
          onToggleSuggestions={toggleSuggestions}
          onToast={showToast}
          onSignOut={onSignOut}
        />
      );
    }

    if (page === 'decks' && activeDeck) {
      const DeckDetailPage = deckDetailPage || LazyDeckDetailPage;
      return (
        <div
          className={`deck-view${deckAnim === 'enter-detail' ? ' deck-view--enter' : deckAnim === 'enter-back' ? ' deck-view--enter-back' : ''}`}
          key={`detail-${activeDeck.id}`}
        >
          <DeckDetailPage
            deck={activeDeck}
            decks={decks}
            onBack={closeDeck}
            onRenameDeck={renameDeck}
            onSetDeckColor={setDeckColor}
            onDeleteDeck={(id) => {
              deleteDeck(id);
              closeDeck();
            }}
            onAddCard={(c) => addCard(activeDeck.id, c)}
            onAddCards={(cs) => addCards(activeDeck.id, cs)}
            onEditCard={(cid, patch) => editCard(activeDeck.id, cid, patch)}
            onDeleteCard={(cid) => deleteCard(activeDeck.id, cid)}
            onMoveCard={(cid, toId) => moveCard(activeDeck.id, cid, toId)}
            onPractice={startPractice}
            onResetProgress={resetDeckProgress}
            onToast={showToast}
            onSignOut={onSignOut}
            onTokensChange={applyTokens}
            tokens={tokens}
            nextTopUpHours={nextTopUpHours}
          />
        </div>
      );
    }

    return (
      <div
        className={`deck-view${deckAnim === 'enter-list' ? ' deck-view--enter-back' : ''}`}
        key="list"
      >
        <DecksPage
          decks={decks}
          sharingDeck={sharingDeck}
          onOpenDeck={openDeck}
          onCreateDeck={createDeck}
          onRenameDeck={renameDeck}
          onSetDeckColor={setDeckColor}
          onDeleteDeck={deleteDeck}
          onPractice={startPractice}
          onResetProgress={resetDeckProgress}
          onToast={showToast}
          onSignOut={onSignOut}
        />
      </div>
    );
  };

  if (practiceDeck && practiceCards) {
    return (
      <Suspense fallback={null}>
        <PracticeScreen
          preloadedPage={practicePage}
          deck={{ ...practiceDeck, cards: practiceCards }}
          onExit={exitPractice}
          onComplete={(scores, options) => completePractice(practiceDeck.id, scores, options)}
          tokens={tokens}
          nextTopUpHours={nextTopUpHours}
          onTokensChange={applyTokens}
        />
      </Suspense>
    );
  }

  return (
    <div className={`app${chatOpen && page === 'tutor' ? ' app--chat-open' : ''}`}>
      <CreditBookmark
        remaining={tokens}
        total={TOKEN_CAP}
        nextTopUpHours={nextTopUpHours}
        viewKey={`${page}:${activeDeck?.id ?? ''}`}
        chatOpen={chatOpen && page === 'tutor'}
      />
      <main className="app__main" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {page !== 'tutor' && (
          <div
            key={page}
            className={`page-transition${pageTransition ? ` page-transition--${pageTransition}` : ''}`}
          >
            <Suspense fallback={null}>{renderPageContent()}</Suspense>
          </div>
        )}
        {/* Keep TutorPage mounted so a stream survives navigation away and back. */}
        <div
          hidden={page !== 'tutor'}
          className={`page-transition${pageTransition ? ` page-transition--${pageTransition}` : ''}`}
        >
          <Suspense fallback={null}>
            <TutorScreen
              preloadedPage={tutorPage}
              onChatOpenChange={setChatOpen}
              onToast={showToast}
              onTokensChange={applyTokens}
              tokens={tokens}
              nextTopUpHours={nextTopUpHours}
              decks={decks}
              onApplyDeckAction={applyTutorDeckAction}
              suggestionsEnabled={suggestionsEnabled}
              chatHistory={chatHistory}
              setChatHistory={setChatHistory}
              onSignOut={onSignOut}
            />
          </Suspense>
        </div>
      </main>
      <BottomPillNav page={page} onNavigate={navigate} />
      {toast && <Toast message={toast.message} undo={toast.undo} onClose={hideToast} />}
      {chooserDeck && (
        <PracticeChooser
          deck={chooserDeck}
          onSelect={(config) => beginPractice(chooserDeck.id, config)}
          onClose={closeChooser}
        />
      )}
      {shareRequests.length > 0 && !sharingDeck && (
        <ShareRequestDialog request={shareRequests[0]} onRespond={respondShare} />
      )}
      {showInstallGuide && (
        <InstallShortcutDialog onClose={() => setShowInstallGuide(false)} />
      )}
    </div>
  );
}
