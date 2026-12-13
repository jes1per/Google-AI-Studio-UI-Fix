// ==UserScript==
// @name         AI Studio Clean Performance, Scroll Fix & Auto RTL
// @namespace    http://tampermonkey.net/
// @version      1.4
// @description  Disables GPU blurs/animations, prevents scroll-fighting, and adds zero-lag per-line Persian/RTL support.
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
    // Set to false to disable per-line Persian/RTL support
    const ENABLE_AUTO_RTL = true;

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

    const injectRTLStyle = () => {
        if (!ENABLE_AUTO_RTL || document.getElementById('aistudio-auto-rtl-css')) return;

        const style = document.createElement('style');
        style.id = 'aistudio-auto-rtl-css';
        style.textContent = `
            /* Per-line direction for prompt input, system instructions, user turns, and markdown blocks */
            textarea:not([aria-label*="JSON" i]):not([aria-label*="schema" i]),
            [contenteditable="true"],
            ms-chat-turn ms-text-chunk,
            ms-chat-turn ms-text-chunk > div,
            ms-cmark-node.cmark-node,
            ms-cmark-node.cmark-node > div,
            ms-cmark-node p,
            ms-cmark-node li,
            ms-cmark-node h1, ms-cmark-node h2, ms-cmark-node h3,
            ms-cmark-node h4, ms-cmark-node h5, ms-cmark-node h6,
            ms-cmark-node blockquote,
            ms-cmark-node td, ms-cmark-node th,
            ms-cmark-node dt, ms-cmark-node dd {
                unicode-bidi: plaintext !important;
                text-align: start !important;
            }

            /* Fix list indentation & blockquote borders when dir="auto" resolves to RTL */
            ms-cmark-node ul:dir(rtl),
            ms-cmark-node ol:dir(rtl) {
                padding-left: 0 !important;
                padding-inline-start: 24px !important;
            }
            ms-cmark-node ul:dir(rtl) > li:dir(ltr),
            ms-cmark-node ol:dir(rtl) > li:dir(ltr) {
                margin-inline-start: 24px !important;
            }
            ms-cmark-node li:dir(rtl) {
                padding-left: 0 !important;
            }
            ms-cmark-node blockquote:dir(rtl) {
                border-left: none !important;
                border-inline-start: 3px solid color-mix(in srgb, currentColor 35%, transparent) !important;
                padding-left: 0 !important;
                padding-inline-start: 16px !important;
            }

            /* Always keep code blocks, inline code, and JSON editors strictly LTR (excluding KaTeX math) */
            pre:not(ms-katex *),
            pre:not(ms-katex *) *,
            code:not(ms-katex *),
            kbd, samp,
            ms-code-block, ms-code-block *,
            .monaco-editor, .monaco-editor *,
            textarea[aria-label*="JSON" i],
            textarea[aria-label*="schema" i] {
                direction: ltr !important;
                text-align: left !important;
            }
            pre:not(ms-katex *), ms-code-block {
                unicode-bidi: isolate !important;
            }
            pre:not(ms-katex *) code, ms-code-block code {
                unicode-bidi: normal !important;
            }
            :not(pre) > code:not(ms-katex *),
            :not(pre) > kbd,
            :not(pre) > samp,
            ms-cmark-node .inline-code {
                direction: ltr !important;
                unicode-bidi: isolate !important;
            }

            /* Keep KaTeX math LTR, and center display formulas (including their inner pre/code) */
            ms-katex,
            ms-katex *,
            .katex,
            .katex * {
                direction: ltr !important;
                unicode-bidi: normal !important;
            }
            ms-katex.inline {
                unicode-bidi: isolate !important;
            }
            ms-katex.display,
            ms-katex:not(.inline),
            ms-katex.display pre,
            ms-katex.display code,
            ms-katex:not(.inline) pre,
            ms-katex:not(.inline) code,
            ms-katex.display .katex-display,
            ms-katex.display .katex-display > .katex,
            ms-katex:not(.inline) .katex-display,
            ms-katex:not(.inline) .katex-display > .katex {
                direction: ltr !important;
                text-align: center !important;
            }
            ms-katex.display,
            ms-katex:not(.inline) {
                unicode-bidi: isolate !important;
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

    // Lightweight structural dir="auto" helper (only for lists, blockquotes, and tables)
    const initAutoRTLObserver = () => {
        if (!ENABLE_AUTO_RTL) return;

        const STRUCTURAL_SELECTOR = 'ms-cmark-node ul, ms-cmark-node ol, ms-cmark-node li, ms-cmark-node blockquote, ms-cmark-node table';

        const applyDirAuto = (root) => {
            if (!root || root.nodeType !== 1) return;
            if (root.matches(STRUCTURAL_SELECTOR) && !root.hasAttribute('dir')) {
                root.setAttribute('dir', 'auto');
            }
            // Skip querySelectorAll on leaf elements (e.g. streamed inline spans)
            if (root.childElementCount > 0) {
                const nodes = root.querySelectorAll(STRUCTURAL_SELECTOR);
                for (let i = 0; i < nodes.length; i++) {
                    if (!nodes[i].hasAttribute('dir')) {
                        nodes[i].setAttribute('dir', 'auto');
                    }
                }
            }
        };

        const startObserver = () => {
            if (!document.body) return;
            applyDirAuto(document.body);

            const observer = new MutationObserver((mutations) => {
                for (let i = 0; i < mutations.length; i++) {
                    const added = mutations[i].addedNodes;
                    for (let j = 0; j < added.length; j++) {
                        if (added[j].nodeType === 1) {
                            applyDirAuto(added[j]);
                        }
                    }
                }
            });

            // Only watch element additions; never watch characterData or attributes
            observer.observe(document.body, { childList: true, subtree: true });
        };

        if (document.body) {
            startObserver();
        } else {
            document.addEventListener('DOMContentLoaded', startObserver, { once: true });
        }
    };

    injectPerformanceCSS();
    injectRTLStyle();
    initScrollGuard();
    initAutoRTLObserver();

    // Re-ensure style exists if Angular modifies <head>
    document.addEventListener('DOMContentLoaded', () => {
        injectPerformanceCSS();
        injectRTLStyle();
    });
})();