// ==UserScript==
// @name         Clean Bilibili Home Feed
// @namespace    https://github.com/hongyilyu/tampermonkey-scripts
// @version      1.8
// @description  Removes the recommended swipe, ads, promoted videos, livestreams and category cards from the bilibili.com home feed, and makes 换一换 refresh the whole feed instantly
// @author       hongyilyu
// @license      MIT
// @homepageURL  https://github.com/hongyilyu/tampermonkey-scripts
// @supportURL   https://github.com/hongyilyu/tampermonkey-scripts/issues
// @match        https://www.bilibili.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    const SELECTORS = {
        feedContainer: '.recommended-container_floor-aside .container',
        carousel: '.recommended-swipe',
        cards: '.container > .feed-card, .container > .bili-feed-card, .container > .floor-single-card',
        loadMoreAnchor: '.container > .load-more-anchor',
        rollButton: '.feed-roll-btn .roll-btn',
        fullRefreshButton: '.flexible-roll-btn-inner',
    };

    // ---- Hide unwanted cards ----

    const CARD_FILTERS = {
        // Category cards (番剧, 国创, 综艺, 直播, ...)
        floor: card => card.classList.contains('floor-single-card'),
        ad: card => card.querySelector('a[href*="cm.bilibili.com"]') !== null ||
            [...card.querySelectorAll('.bili-video-card__stats--text')].some(el => el.textContent.trim() === '广告'),
        // Promoted videos show a rocket icon in the bottom-right stats area instead of the duration
        promo: card => card.querySelector('.bili-video-card__stats > svg') !== null,
        live: card => card.querySelector('.bili-live-card, a[href*="live.bilibili.com"]') !== null,
    };

    function isUnwanted(card) {
        return Object.values(CARD_FILTERS).some(filter => filter(card));
    }

    function hideUnwantedCards() {
        document.querySelectorAll(SELECTORS.carousel).forEach(el => el.remove());

        document.querySelectorAll(SELECTORS.cards).forEach(card => {
            // Recompute every time, since Vue may reuse a hidden element for a different card
            const display = isUnwanted(card) ? 'none' : '';
            if (card.style.display !== display) card.style.display = display;
        });
    }

    // ---- Even grid layout ----

    function setupLayoutFix() {
        const style = document.createElement('style');
        style.textContent = `
            /* Bilibili's per-position (nth-of-type) margins assume no cards are hidden; use an even row gap instead */
            ${SELECTORS.feedContainer} > * { margin-top: 0 !important; }
            ${SELECTORS.feedContainer} { row-gap: 24px !important; }
            /* Grey placeholders for batches not loaded yet */
            ${SELECTORS.feedContainer} > .bili-video-card { display: none !important; }
            /* Keep the load-more anchor in the DOM for loading, without taking a grid cell */
            ${SELECTORS.feedContainer} > .load-more-anchor { grid-column: 1 / -1; height: 0; overflow: hidden; }
        `;
        document.documentElement.appendChild(style);
    }

    // ---- Fill the viewport ----
    // The page only loads more when the load-more anchor nears the viewport during a scroll.
    // Send a synthetic scroll whenever the anchor is already in view (after refresh, hiding cards, or resize).

    const LOAD_MORE_MARGIN_PX = 200;
    let loadCheckQueued = false;

    function loadMoreIfVisible() {
        if (loadCheckQueued) return;
        loadCheckQueued = true;
        requestAnimationFrame(() => {
            loadCheckQueued = false;
            const anchor = document.querySelector(SELECTORS.loadMoreAnchor);
            if (anchor && anchor.getBoundingClientRect().top < window.innerHeight + LOAD_MORE_MARGIN_PX) {
                window.dispatchEvent(new Event('scroll'));
            }
        });
    }

    function setupFillViewport() {
        window.addEventListener('resize', loadMoreIfVisible);
    }

    // ---- Full-feed refresh on 换一换 ----
    // 换一换 only replaces the top block of cards; the page's hidden 刷新内容 button replaces the whole feed.
    // The page pads each refresh with two 500ms sleeps (setTimeout), which are skipped right after a click.

    const REFRESH_SLEEP_MS = 500;
    const SKIP_SLEEPS_WINDOW_MS = 1500;
    let skipSleepsUntil = 0;

    function setupFullRefresh() {
        const nativeSetTimeout = window.setTimeout;
        window.setTimeout = function(handler, delay, ...rest) {
            if (delay === REFRESH_SLEEP_MS && Date.now() < skipSleepsUntil) delay = 0;
            return nativeSetTimeout.call(this, handler, delay, ...rest);
        };

        document.addEventListener('click', event => {
            if (!event.target.closest(SELECTORS.rollButton)) return;
            const fullRefresh = document.querySelector(SELECTORS.fullRefreshButton);
            if (!fullRefresh) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            skipSleepsUntil = Date.now() + SKIP_SLEEPS_WINDOW_MS;
            fullRefresh.click();
        }, true);
    }

    // ---- Prefetch the next refresh ----
    // A full refresh sends two feed requests: the top block (fetch_row=1) and the first rows below it (fetch_row=4).
    // After each one, the next batch of both is fetched in the background so the next refresh is answered from memory.

    const FEED_API_PATH = '/x/web-interface/wbi/index/top/feed/rcmd';
    const CACHE_MAX_AGE_MS = 10 * 60 * 1000;
    const FEED_REQUESTS = {
        head: { fetch_row: '1', ps: '10', y_num: '5', fresh_type: '5' },
        rows: { fetch_row: '4', ps: '12', y_num: '4', fresh_type: '4' },
    };
    const PAGE_SIZE_PARAMS = ['ps', 'domestic_zh_ps', 'domestic_other_ps', 'overseas_zh_ps'];

    function setupPrefetch() {
        const nativeFetch = window.fetch;
        const cache = {};

        function feedKind(url) {
            if (!url.includes(FEED_API_PATH)) return null;
            const row = new URL(url, location.href).searchParams.get('fetch_row');
            return Object.keys(FEED_REQUESTS).find(kind => FEED_REQUESTS[kind].fetch_row === row) ?? null;
        }

        // Reuses the page's latest request (with its signature and session params) as a template
        function feedUrl(kind, templateUrl) {
            const url = new URL(templateUrl, location.href);
            const { ps, ...params } = FEED_REQUESTS[kind];
            for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
            for (const key of PAGE_SIZE_PARAMS) url.searchParams.set(key, ps);
            return url.href;
        }

        function prefetch(kind, templateUrl) {
            if (cache[kind]) return;
            const body = nativeFetch(feedUrl(kind, templateUrl), { credentials: 'include' })
                .then(response => response.text())
                .then(text => (JSON.parse(text).code === 0 ? text : null))
                .catch(() => null);
            cache[kind] = { body, time: Date.now() };
        }

        async function takeCached(kind) {
            const entry = cache[kind];
            delete cache[kind];
            return entry && Date.now() - entry.time < CACHE_MAX_AGE_MS ? entry.body : null;
        }

        async function cachedFeedFetch(kind, url, args) {
            const body = await takeCached(kind);
            const response = body
                ? new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })
                : await nativeFetch.apply(window, args);
            Object.keys(FEED_REQUESTS).forEach(k => prefetch(k, url));
            return response;
        }

        window.fetch = function(input) {
            const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url ?? '';
            const kind = feedKind(url);
            return kind ? cachedFeedFetch(kind, url, arguments) : nativeFetch.apply(this, arguments);
        };
    }

    // ---- Start ----

    setupPrefetch();
    setupFullRefresh();
    setupLayoutFix();
    setupFillViewport();

    new MutationObserver(() => {
        hideUnwantedCards();
        loadMoreIfVisible();
    }).observe(document.documentElement, { childList: true, subtree: true });
})();
