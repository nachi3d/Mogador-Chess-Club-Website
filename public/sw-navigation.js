/**
 * PAGES: NETWORK FIRST, THE PRECACHE AS THE OFFLINE FALLBACK.
 *
 * Loaded by the generated `sw.js` through `importScripts` (scripts/build-sw.mjs),
 * so it runs BEFORE Workbox registers its routes and its fetch listener is the
 * first one. Plain JS: it runs in the worker as written, nothing bundles it.
 *
 * ⚠️ WHY IT EXISTS. Workbox's precache route answers a navigation from the
 * cache. A returning visitor therefore got the PREVIOUS release's page on their
 * first visit after a deploy, while the new worker installed in the background,
 * and the new one only on the visit after. Seàn needed a hard reload to see
 * v0.36.0's full-screen button. Measured against v0.36.1 before this landed:
 * second visit `fromServiceWorker: true`, the network asked 0 times.
 *
 * ⚠️ WHY NOT "RELOAD WHEN A NEW WORKER TAKES CONTROL". The new worker can
 * finish installing seconds after load, by which time the reader may have
 * started a game on /jouer/, and a reload there throws the game away. This
 * never reloads anything, so it cannot interrupt anything.
 *
 * ⚠️ OFFLINE IS UNCHANGED. Every page is still in the precache (build-sw.mjs
 * puts `*.html` in it); this only changes which source is asked FIRST. No
 * network, or no answer within NETWORK_TIMEOUT_MS on a connection that is up
 * but useless, and the precached copy is served. A page that is not precached
 * fails offline exactly as before: no fallback page exists to give instead.
 *
 * ⚠️ `stopImmediatePropagation()` IS LOAD-BEARING. Without it Workbox's own
 * listener would also call `respondWith()` on the same navigation and throw
 * "already responded". Everything that is NOT a same-origin GET navigation
 * returns early and Workbox handles it exactly as before: the assets stay
 * cache-first, and they are content-hashed, so a new page names new files.
 */
(function () {
  'use strict';

  /* Long enough for a slow mobile connection to deliver a ~70 KB page; short
     enough that a dead one does not leave the reader on a blank screen. */
  var NETWORK_TIMEOUT_MS = 4000;

  function precached(url) {
    var path = url.pathname;
    if (path.charAt(path.length - 1) === '/') path += 'index.html';
    /* Workbox stores HTML under `?__WB_REVISION__=…`; ignoreSearch finds it. */
    return caches.match(url.origin + path, { ignoreSearch: true });
  }

  function page(request, url) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var finish = function (response) {
        if (!done) {
          done = true;
          resolve(response);
        }
      };
      var fallback = function (error) {
        return precached(url).then(function (hit) {
          if (hit) finish(hit);
          else if (error) reject(error);
        });
      };

      /* Slow network: serve the copy if there is one, but let the fetch run.
         With no copy, keep waiting for the network. */
      var timer = setTimeout(function () {
        fallback(null);
      }, NETWORK_TIMEOUT_MS);

      fetch(request).then(
        function (response) {
          clearTimeout(timer);
          finish(response);
        },
        function (error) {
          clearTimeout(timer);
          fallback(error).catch(function () {
            if (!done) reject(error);
          });
        },
      );
    });
  }

  self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.mode !== 'navigate' || request.method !== 'GET') return;
    var url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    event.respondWith(page(request, url));
    event.stopImmediatePropagation();
  });
})();
