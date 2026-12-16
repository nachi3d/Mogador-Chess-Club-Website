/**
 * Full-screen play — the element Fullscreen API where it exists, a CSS focus
 * mode where it does not.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ AN iPHONE HAS NO ELEMENT FULLSCREEN API, AND THAT IS WHY THERE ARE TWO PATHS.
 *
 * Safari on iPhone implements fullscreen for `<video>` only: neither
 * `requestFullscreen` nor `webkitRequestFullscreen` exists on other elements,
 * and `document.fullscreenEnabled` is false. Every browser on an iPhone is
 * WebKit underneath, so Chrome and Firefox there are the same. A button that
 * did nothing on the phone most of the club owns would be worse than none.
 *
 * So the decision is made by FEATURE, never by user agent:
 *
 *   'native' — `requestFullscreen()` (or the `webkit` prefix, older iPadOS
 *              and Safari) exists, is enabled, and resolved. Desktop browsers,
 *              Android, iPad.
 *   'focus'  — it is missing, disabled (an iframe without `allowfullscreen`),
 *              or it refused. `<html data-play-focus>` hides the header, the
 *              footer and the bottom bar, and the shell fixes itself over the
 *              viewport. iPhone, and anything else that says no.
 *
 * If Apple ever ships the API on iPhone, the iPhone takes the native path
 * with no change here.
 *
 * ⚠️ NOTHING HERE MAY REMOUNT THE GAME. Both paths change ATTRIBUTES on an
 * element that already exists — the browser lifts it into the top layer, or
 * CSS fixes it in place. The board, chess.js's game in a ref and a search in
 * flight are all untouched; `play-screen.spec.ts` proves it with the engine
 * held mid-thought.
 *
 * ⚠️ CHESSGROUND CACHES ITS BOUNDS. It re-reads them on scroll, on window
 * resize and when its own size changes (ResizeObserver). The focus mode can
 * move the board WITHOUT any of those — a fixed element at the same size —
 * and a tap would then land on the square the board used to be over. A
 * synthetic `resize` after every switch clears the cache; it is cheap and it
 * makes the question moot.
 * ─────────────────────────────────────────────────────────────────────────
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { RefObject } from 'preact';

export type ScreenMode = 'off' | 'native' | 'focus';

/** The attribute on <html> the focus-mode CSS hangs off. See play.css. */
const FOCUS_ATTR = 'data-play-focus';

/* The prefixed members, typed rather than cast to `any`. */
type PrefixedElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type PrefixedDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

function fullscreenElement(): Element | null {
  const doc = document as PrefixedDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

/** The element's request function, or null where the API is absent or disabled. */
function nativeRequest(el: HTMLElement): (() => Promise<void> | void) | null {
  const doc = document as PrefixedDocument;
  const enabled = doc.fullscreenEnabled === true || doc.webkitFullscreenEnabled === true;
  if (!enabled) return null;
  const prefixed = el as PrefixedElement;
  if (typeof prefixed.requestFullscreen === 'function') return () => prefixed.requestFullscreen();
  if (typeof prefixed.webkitRequestFullscreen === 'function') {
    const request = prefixed.webkitRequestFullscreen;
    return () => request.call(prefixed);
  }
  return null;
}

function exitNative(): void {
  if (!fullscreenElement()) return;
  const doc = document as PrefixedDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') void doc.exitFullscreen().catch(() => undefined);
    else if (typeof doc.webkitExitFullscreen === 'function') void doc.webkitExitFullscreen();
  } catch {
    /* already out — the browser got there first (Escape) */
  }
}

/** Clear Chessground's cached bounds — see the header. */
function refreshBoardBounds(): void {
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}

export function useFullscreen(target: RefObject<HTMLElement>) {
  const [mode, setMode] = useState<ScreenMode>('off');

  const enter = useCallback(async () => {
    const el = target.current;
    if (!el) return;
    const request = nativeRequest(el);
    if (request) {
      try {
        await request();
        setMode('native');
        return;
      } catch {
        /* Refused — a permissions policy, or no user activation left. The
           reader asked for full screen; the focus mode is the next best. */
      }
    }
    setMode('focus');
  }, [target]);

  const exit = useCallback(() => {
    exitNative();
    setMode('off');
  }, []);

  const toggle = useCallback(() => {
    if (mode === 'off') void enter();
    else exit();
  }, [enter, exit, mode]);

  /* The browser leaves native full screen on its own — Escape, a system
     gesture, a tab switch. Follow it, or the button would say "Quitter" over
     a page that has already left. An error after the request resolved (old
     WebKit reports refusal this way) falls back to the focus mode. */
  useEffect(() => {
    if (mode !== 'native') return;
    const onChange = () => {
      if (!fullscreenElement()) setMode('off');
    };
    const onError = () => setMode('focus');
    for (const name of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(name, onChange);
    for (const name of ['fullscreenerror', 'webkitfullscreenerror']) document.addEventListener(name, onError);
    return () => {
      for (const name of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(name, onChange);
      for (const name of ['fullscreenerror', 'webkitfullscreenerror']) document.removeEventListener(name, onError);
    };
  }, [mode]);

  /* Escape leaves, in BOTH modes. The browser handles it for native full
     screen and usually swallows the key; the focus mode is ours to handle,
     and handling it for native too costs nothing (`exitNative` checks). */
  useEffect(() => {
    if (mode === 'off') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) exit();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [exit, mode]);

  /* The focus mode's page-level half: hide the chrome around the shell. Removed
     on exit AND on unmount, so navigating away never strands a page with no
     header. */
  useEffect(() => {
    if (mode !== 'focus') return;
    document.documentElement.setAttribute(FOCUS_ATTR, '');
    return () => document.documentElement.removeAttribute(FOCUS_ATTR);
  }, [mode]);

  /* ⚠️ THE ACHIEVEMENT TOAST FOLLOWS THE SHELL INTO NATIVE FULL SCREEN.
     Native full screen paints the shell and nothing else, and the toast
     (ScoreResolver, at the end of <body>) is outside it: a first win in full
     screen would be announced to a screen reader and shown to nobody. So
     while native is on, the toast element is MOVED into the shell, then put
     back exactly where it was. It is the same element, so the live region,
     the resolver's timers and its `querySelector` all keep working; a toast
     still showing when the reader leaves simply goes on showing on the page.
     Preact does not own that node, and the shell's own children are never
     touched (a trailing foreign child is ignored by the diff).
     The focus mode needs none of this: the toast (60) already sits above the
     fixed shell (50). */
  useEffect(() => {
    if (mode !== 'native') return;
    const shell = target.current;
    const toast = document.querySelector<HTMLElement>('[data-score-toast]');
    if (!shell || !toast || shell.contains(toast)) return;
    const home = toast.parentNode;
    const next = toast.nextSibling;
    shell.appendChild(toast);
    return () => {
      if (!home || !home.isConnected) return;
      home.insertBefore(toast, next && next.parentNode === home ? next : null);
    };
  }, [mode, target]);

  useEffect(() => {
    refreshBoardBounds();
  }, [mode]);

  /* Leaving the page while in native full screen: hand the screen back. */
  useEffect(() => () => exitNative(), []);

  return { mode, toggle, exit };
}
