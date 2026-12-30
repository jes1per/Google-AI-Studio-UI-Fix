// ==UserScript==
// @name         AI Studio Clean Performance, Scroll Fix & Download Blocker
// @namespace    http://tampermonkey.net/
// @version      2.0
// @description  Disables GPU blurs/animations, prevents scroll-fighting, and blocks automatic Google Drive media re-downloads.
// @match        https://aistudio.google.com/*
// @updateURL    https://github.com/jes1per/Google-AI-Studio-UI-Fix/raw/refs/heads/main/GoogleAIStudioOptimizer.user.js
// @downloadURL  https://github.com/jes1per/Google-AI-Studio-UI-Fix/raw/refs/heads/main/GoogleAIStudioOptimizer.user.js
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    // Set to false if your RAM optimizer extension already manages scrolling
    const ENABLE_SCROLL_GUARD = true;
    // Block automatic Google Drive media downloads while keeping uploads and prompts working
    const BLOCK_DRIVE_DOWNLOADS = true;
    // Log blocked downloads to the console for troubleshooting
    const DEBUG_DOWNLOADS = false;

    const injectPerformanceCSS = () => {
        if (document.getElementById('aistudio-clean-perf-css')) return;

        const style = document.createElement('style');
        style.id = 'aistudio-clean-perf-css';
        style.textContent = `
            /* 1. Kill GPU-heavy blurs, shadows, and smooth scrolling */
            *, *::before, *::after {
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                box-shadow: none !important;
                scroll-behavior: auto !important;
            }

            /* 2. Make animations/transitions instant without breaking opacity fades */
            *, *::before, *::after {
                animation-duration: 0.001ms !important;
                animation-iteration-count: 1 !important;
                transition-duration: 0.001ms !important;
            }

            /* 3. Isolate layout/paint and skip rendering off-screen turns */
            ms-chat-turn, .turn {
                contain: layout paint !important;
                content-visibility: auto !important;
                contain-intrinsic-size: auto 350px !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    };

    const initScrollGuard = () => {
        if (!ENABLE_SCROLL_GUARD) return;

        const originalScrollIntoView = Element.prototype.scrollIntoView;
        let isUserScrolling = false;
        let scrollTimer;

        const markUserScrolling = () => {
            isUserScrolling = true;
            clearTimeout(scrollTimer);
            scrollTimer = setTimeout(() => {
                isUserScrolling = false;
            }, 1000);
        };

        window.addEventListener('wheel', markUserScrolling, { passive: true, capture: true });
        window.addEventListener('keydown', (e) => {
            // Only treat navigation keys as scrolling, not typing in the prompt box
            if (e.target.closest('textarea, input, [contenteditable="true"]')) return;
            if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
                markUserScrolling();
            }
        }, { passive: true, capture: true });

        Element.prototype.scrollIntoView = function (...args) {
            if (isUserScrolling && this.closest('.conversation-container, ms-chat-turn, .turns-container')) {
                return;
            }
            return originalScrollIntoView.apply(this, args);
        };
    };

    const initDownloadBlocker = () => {
        if (!BLOCK_DRIVE_DOWNLOADS || typeof window.fetch !== 'function') return;

        const originalFetch = window.fetch;
        const DRIVE_FILE_PATH = /^\/drive\/v3\/files\/[^/]+$/;

        const isDriveMediaDownload = (input, init) => {
            let url;
            try {
                const rawUrl = input instanceof Request ? input.url : String(input);
                url = new URL(rawUrl, location.href);
            } catch {
                return false;
            }

            if (url.hostname !== 'www.googleapis.com') return false;
            if (!DRIVE_FILE_PATH.test(url.pathname)) return false;
            if (url.searchParams.get('alt') !== 'media') return false;

            const method = ((init && init.method) || (input instanceof Request ? input.method : 'GET')).toUpperCase();
            return method === 'GET';
        };

        window.fetch = function (input, init) {
            if (isDriveMediaDownload(input, init)) {
                if (DEBUG_DOWNLOADS) {
                    const rawUrl = input instanceof Request ? input.url : String(input);
                    console.info('[AI Studio Optimizer] Blocked Drive media download:', rawUrl);
                }

                // Return an empty successful response so AI Studio does not retry
                const response = new Response(new Blob([], { type: 'audio/mpeg' }), {
                    status: 200,
                    statusText: 'OK',
                    headers: { 'Content-Type': 'audio/mpeg' },
                });
                return Promise.resolve(response);
            }
            return originalFetch.apply(this, arguments);
        };
    };

    injectPerformanceCSS();
    initScrollGuard();
    initDownloadBlocker();

    // Re-ensure style exists if Angular modifies <head>
    document.addEventListener('DOMContentLoaded', injectPerformanceCSS);
})();
