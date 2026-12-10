import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Clock, MessageCircle, ScanLine, Sparkles } from 'lucide-react';
import { hoursLabel } from '../lib/utils.js';
import { creditStats, creditWord } from '../lib/creditStats.js';
import { hasMeaningfulScroll } from '../lib/bookmarkVisibility.js';
import { EXTRACT_COST, TOKEN_DAILY, TUTOR_COST } from '../content.js';
import { lockScroll, unlockScroll } from '../../../../shared/lib/scrollLock.js';
import { isTopmostModal, useModalFocus } from '../../../../shared/lib/useModalFocus.js';

const DRAWER_CLOSE_MS = 320;
const HISTORY_REENTER_DELAY_MS = 32;

function isNonTouchClick(event) {
  const pointerType = event.nativeEvent?.pointerType;
  if (pointerType) return pointerType !== 'touch';
  return (
    event.detail === 0 ||
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );
}

function shouldShowBookmark(chatOpen) {
  const root = document.scrollingElement || document.documentElement;
  const knownScroller = document.querySelector(
    chatOpen ? '.app--chat-open .chat' : '.tutor__history',
  );
  return (
    hasMeaningfulScroll(root, window.scrollY) ||
    (
      knownScroller instanceof Element &&
      !knownScroller.closest('[hidden]') &&
      hasMeaningfulScroll(knownScroller)
    )
  );
}

export function CreditBookmark({
  remaining,
  total,
  nextTopUpHours,
  viewKey,
  chatOpen = false,
}) {
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(false);
  const [chatEntranceComplete, setChatEntranceComplete] = useState(false);
  const [instantHide, setInstantHide] = useState(false);
  const wrapRef = useRef(null);
  const chatOpenRef = useRef(chatOpen);
  const previousChatOpenRef = useRef(chatOpen);
  const chatEntranceCompleteRef = useRef(chatEntranceComplete);
  const openRef = useRef(open);
  const restoringHistoryRef = useRef(false);
  chatOpenRef.current = chatOpen;
  chatEntranceCompleteRef.current = chatEntranceComplete;
  openRef.current = open;
  useModalFocus(wrapRef, open);

  const updateVisible = (nextVisible) => {
    setVisible(nextVisible);
    if (!nextVisible) {
      setOpen(false);
    }
  };
  const {
    balance,
    capacity,
    percentage,
    empty,
    full,
    tutorMessages,
    documentConversions,
    nextAddition,
  } = creditStats({
    remaining,
    capacity: total,
    daily: TOKEN_DAILY,
    tutorCost: TUTOR_COST,
    conversionCost: EXTRACT_COST,
  });

  let status = 'Aktivna rezerva';
  let summary = 'Uporabi kredite za tutorja ali pretvorbo zapiskov v kartice.';
  if (full) {
    status = 'Polna rezerva';
    summary = 'Rezerva je polna. Ko nekaj kreditov porabiš, se bodo ob naslednjem polnjenju dopolnili.';
  } else if (empty) {
    status = 'Rezerva je prazna';
    summary = 'AI funkcije se bodo spet odprle ob naslednjem polnjenju.';
  } else if (balance < EXTRACT_COST) {
    status = 'Še zadnji kredit';
    summary = 'Na voljo je še eno sporočilo tutorju.';
  }

  useLayoutEffect(() => {
    const wasOpen = openRef.current;
    const leavingOpenChat =
      previousChatOpenRef.current && !chatOpen && wasOpen;
    previousChatOpenRef.current = chatOpen;
    setOpen(false);
    if (!chatOpen) {
      setChatEntranceComplete(false);
      if (leavingOpenChat) {
        restoringHistoryRef.current = true;
        setInstantHide(true);
        setVisible(false);
        let transitionStarted = false;
        let hideFrame = 0;
        let transitionTimer = 0;
        let revealTimer = 0;
        const historyView = document.querySelector('.tutor-view--enter-back');

        function startHistoryReentry() {
          if (transitionStarted) return;
          transitionStarted = true;
          window.clearTimeout(transitionTimer);
          cancelAnimationFrame(hideFrame);
          historyView?.removeEventListener(
            'animationend',
            onHistoryAnimationEnd,
          );
          setInstantHide(false);
          revealTimer = window.setTimeout(() => {
            if (!chatOpenRef.current) {
              restoringHistoryRef.current = false;
              updateVisible(shouldShowBookmark(false));
            }
          }, HISTORY_REENTER_DELAY_MS);
        }

        function onHistoryAnimationEnd(event) {
          if (event.target === historyView) startHistoryReentry();
        }

        if (
          historyView &&
          getComputedStyle(historyView).animationName !== 'none'
        ) {
          historyView.addEventListener('animationend', onHistoryAnimationEnd);
          const style = getComputedStyle(historyView);
          const duration = Number.parseFloat(style.animationDuration) || 0;
          const delay = Number.parseFloat(style.animationDelay) || 0;
          transitionTimer = window.setTimeout(
            startHistoryReentry,
            (duration + delay) * 1000 + 100,
          );
        } else {
          transitionTimer = window.setTimeout(
            startHistoryReentry,
            HISTORY_REENTER_DELAY_MS,
          );
          hideFrame = requestAnimationFrame(startHistoryReentry);
        }

        return () => {
          cancelAnimationFrame(hideFrame);
          window.clearTimeout(transitionTimer);
          window.clearTimeout(revealTimer);
          historyView?.removeEventListener(
            'animationend',
            onHistoryAnimationEnd,
          );
          restoringHistoryRef.current = false;
        };
      }
      restoringHistoryRef.current = false;
      setInstantHide(false);
      if (!wasOpen) {
        updateVisible(shouldShowBookmark(false));
        return undefined;
      }
      const closeTimer = window.setTimeout(
        () => updateVisible(shouldShowBookmark(false)),
        DRAWER_CLOSE_MS,
      );
      return () => window.clearTimeout(closeTimer);
    }

    setInstantHide(false);
    restoringHistoryRef.current = false;
    setChatEntranceComplete(false);
    if (!wasOpen) setVisible(false);
    const chatView = document.querySelector('.app--chat-open .tutor-view--enter');
    let timeoutId = 0;
    let frameId = 0;
    let closeTimerId = 0;
    let entranceDone = false;
    let closeDone = !wasOpen;
    let finalized = false;
    const finalize = () => {
      if (
        finalized ||
        !chatOpenRef.current ||
        !entranceDone ||
        !closeDone
      ) return;
      finalized = true;
      window.clearTimeout(timeoutId);
      window.clearTimeout(closeTimerId);
      frameId = requestAnimationFrame(() => {
        setChatEntranceComplete(true);
        updateVisible(shouldShowBookmark(true));
      });
    };
    const finishEntrance = () => {
      if (entranceDone) return;
      entranceDone = true;
      finalize();
    };
    const onAnimationEnd = (event) => {
      if (event.target === chatView) finishEntrance();
    };

    if (!chatView || getComputedStyle(chatView).animationName === 'none') {
      finishEntrance();
    } else {
      chatView.addEventListener('animationend', onAnimationEnd);
      const style = getComputedStyle(chatView);
      const duration = Number.parseFloat(style.animationDuration) || 0;
      const delay = Number.parseFloat(style.animationDelay) || 0;
      timeoutId = window.setTimeout(
        finishEntrance,
        (duration + delay) * 1000 + 100,
      );
    }

    if (!closeDone) {
      closeTimerId = window.setTimeout(() => {
        closeDone = true;
        finalize();
      }, DRAWER_CLOSE_MS);
    }

    return () => {
      finalized = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      window.clearTimeout(closeTimerId);
      chatView?.removeEventListener('animationend', onAnimationEnd);
    };
  }, [chatOpen, viewKey]);

  useEffect(() => {
    const onScroll = (event) => {
      if (
        openRef.current ||
        restoringHistoryRef.current ||
        (chatOpenRef.current && !chatEntranceCompleteRef.current)
      ) return;

      const target = event?.target;
      if (target instanceof Element && wrapRef.current?.contains(target)) return;
      updateVisible(shouldShowBookmark(chatOpenRef.current));
    };

    const onResize = () => {
      if (openRef.current || restoringHistoryRef.current) return;
      updateVisible(shouldShowBookmark(chatOpenRef.current));
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    const bookmark = wrapRef.current;
    const drawer = bookmark?.querySelector('.credit-bookmark__drawer');
    const handle = bookmark?.querySelector('.credit-bookmark__handle');
    const panel = bookmark?.querySelector('.credit-panel');
    if (!bookmark || !drawer || !handle || !panel) return undefined;

    let drag = null;
    const FLICK = 0.5;

    const reset = () => {
      bookmark.classList.remove('credit-bookmark--dragging');
      drawer.style.transform = '';
    };

    const onStart = (event) => {
      if (drag || event.touches.length !== 1) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const isOpen = openRef.current;
      if (!isOpen && !handle.contains(target)) return;
      if (
        isOpen &&
        !handle.contains(target) &&
        panel.scrollTop + panel.clientHeight < panel.scrollHeight - 1
      ) return;
      if (!isOpen && !bookmark.classList.contains('credit-bookmark--visible')) return;
      const touch = event.touches[0];
      drag = {
        id: touch.identifier,
        isOpen,
        startX: touch.clientX,
        startY: touch.clientY,
        lastY: touch.clientY,
        lastTime: performance.now(),
        velocity: 0,
        distance: Math.max(1, drawer.offsetHeight - handle.offsetHeight),
        offset: 0,
        active: false,
      };
    };

    const onMove = (event) => {
      if (!drag) return;
      const touch = Array.from(event.touches).find((item) => item.identifier === drag.id);
      if (!touch || event.touches.length !== 1) {
        drag = null;
        reset();
        return;
      }
      const dx = touch.clientX - drag.startX;
      const dy = touch.clientY - drag.startY;
      if (!drag.active) {
        if (dx === 0 && dy === 0) return;
        const wrongWay = drag.isOpen ? dy >= 0 : dy <= 0;
        if (wrongWay || Math.abs(dx) >= Math.abs(dy)) {
          drag = null;
          return;
        }
        drag.active = true;
        bookmark.classList.add('credit-bookmark--dragging');
      }
      if (event.cancelable) event.preventDefault();
      const now = performance.now();
      const elapsed = now - drag.lastTime;
      if (elapsed > 0) drag.velocity = (touch.clientY - drag.lastY) / elapsed;
      drag.lastY = touch.clientY;
      drag.lastTime = now;
      drag.offset = drag.isOpen
        ? Math.min(drag.distance, Math.max(0, -dy))
        : Math.min(drag.distance, Math.max(0, dy));
      const position = drag.isOpen ? -drag.offset : -drag.distance + drag.offset;
      drawer.style.transform = `translateY(${position}px)`;
    };

    const onEnd = (event) => {
      if (!drag) return;
      const current = drag;
      drag = null;
      if (!current.active) return;
      if (event.cancelable) event.preventDefault();
      const cancelled = event.type === 'touchcancel';
      const progress = current.offset / current.distance;
      const towards = current.isOpen ? -current.velocity : current.velocity;
      const commit = !cancelled && (progress > 0.3 || towards > FLICK);
      reset();
      if (commit) setOpen(!current.isOpen);
    };

    bookmark.addEventListener('touchstart', onStart, { passive: true });
    bookmark.addEventListener('touchmove', onMove, { passive: false });
    bookmark.addEventListener('touchend', onEnd, { passive: false });
    bookmark.addEventListener('touchcancel', onEnd, { passive: false });
    return () => {
      bookmark.removeEventListener('touchstart', onStart);
      bookmark.removeEventListener('touchmove', onMove);
      bookmark.removeEventListener('touchend', onEnd);
      bookmark.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && isTopmostModal(wrapRef.current)) setOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    lockScroll();
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unlockScroll();
    };
  }, [open]);

  return (
    <>
      <div
        className={`credit-bookmark__backdrop${open ? ' credit-bookmark__backdrop--open' : ''}${instantHide ? ' credit-bookmark__backdrop--instant' : ''}`}
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />
      <div
        className={`credit-bookmark${visible ? ' credit-bookmark--visible' : ''}${open ? ' credit-bookmark--open' : ''}${instantHide ? ' credit-bookmark--instant' : ''}${chatOpen && !chatEntranceComplete && !open && !visible ? ' credit-bookmark--awaiting-chat' : ''}${empty ? ' credit-bookmark--empty' : ''}`}
        ref={wrapRef}
        role={open ? 'dialog' : undefined}
        aria-modal={open ? 'true' : undefined}
        aria-label={open ? 'AI krediti' : undefined}
        aria-hidden={!visible}
        onClick={(event) => {
          if (open && isNonTouchClick(event)) setOpen(false);
        }}
      >
        <div className="credit-bookmark__drawer">
          <div
            className="credit-bookmark__reveal"
            id="credit-bookmark-panel"
            aria-hidden={!open}
          >
            <div className="credit-bookmark__clip">
              <section className="credit-panel">
                <div className="credit-panel__heading">
                  <span className="credit-panel__icon" aria-hidden="true">
                    <Sparkles size={20} strokeWidth={1.75} />
                  </span>
                  <div>
                    <p className="credit-panel__eyebrow">AI rezerva</p>
                    <h2 className="credit-panel__title">Tvoji krediti</h2>
                  </div>
                  <span className="credit-panel__status">{status}</span>
                </div>

                <div className="credit-panel__balance">
                  <div
                    className="credit-ring"
                    role="progressbar"
                    aria-label="Preostali AI krediti"
                    aria-valuemin={0}
                    aria-valuemax={capacity}
                    aria-valuenow={balance}
                    aria-valuetext={`${balance} od ${capacity} kreditov`}
                    style={{ '--credit-progress': `${percentage * 3.6}deg` }}
                  >
                    <div className="credit-ring__inner" aria-hidden="true">
                      <strong>{balance}</strong>
                      <span>od {capacity}</span>
                    </div>
                  </div>
                  <div className="credit-panel__summary">
                    <span className="credit-panel__available">Na voljo zdaj</span>
                    <p>{summary}</p>
                  </div>
                </div>

                <div className="credit-panel__stats" aria-label="Kaj lahko še narediš">
                  <div className="credit-stat">
                    <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" />
                    <strong>{tutorMessages}</strong>
                    <span>sporočil tutorju</span>
                  </div>
                  <div className="credit-stat">
                    <ScanLine size={18} strokeWidth={1.75} aria-hidden="true" />
                    <strong>{documentConversions}</strong>
                    <span>pretvorb zapiskov</span>
                  </div>
                </div>

                <div className="credit-panel__refill">
                  <span className="credit-panel__refill-icon" aria-hidden="true">
                    <Clock size={18} strokeWidth={1.75} />
                  </span>
                  <div>
                    <strong>
                      {full
                        ? `Dnevni cikel ${hoursLabel(nextTopUpHours)}`
                        : `+${nextAddition} ${creditWord(nextAddition)} ${hoursLabel(nextTopUpHours)}`}
                    </strong>
                    <p>
                      {full
                        ? `Ko porabiš nekaj kreditov, se vsak dan vrne do ${TOKEN_DAILY}.`
                        : `Polni se do ${capacity}; na dan prejmeš največ ${TOKEN_DAILY}.`}
                    </p>
                  </div>
                </div>

                <div className="credit-panel__costs">
                  <div>
                    <span>Tutorjevo sporočilo</span>
                    <strong>{TUTOR_COST} kredit</strong>
                  </div>
                  <div>
                    <span>Pretvorba zapiskov</span>
                    <strong>{EXTRACT_COST} kredita</strong>
                  </div>
                </div>
                <p className="credit-panel__note">
                  Vadba, ročno urejanje in deljenje kreditov ne porabljajo.
                </p>
              </section>
            </div>
          </div>

          <button
            type="button"
            className="credit-bookmark__handle"
            aria-expanded={open}
            aria-controls="credit-bookmark-panel"
            aria-label={`${open ? 'Stanje' : 'Odpri stanje'} AI kreditov: ${balance} od ${capacity}`}
            tabIndex={visible ? 0 : -1}
            onClick={(event) => {
              event.stopPropagation();
              if (open && isNonTouchClick(event)) setOpen(false);
              else if (!open) setOpen(true);
            }}
          >
            <Sparkles size={18} strokeWidth={1.75} aria-hidden="true" />
            <strong className="credit-bookmark__count" aria-live="polite">
              {balance}/{capacity}
            </strong>
          </button>
        </div>
      </div>
    </>
  );
}
