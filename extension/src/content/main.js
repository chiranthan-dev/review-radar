/* AI Review Detector — content-script orchestration.
 *
 * Everything runs locally in the page's isolated world. No review text ever
 * leaves the browser: there is no network code anywhere in this extension.
 */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});

  const DEFAULTS = {
    enabled: true,
    flagThreshold: 60,
    crossReview: true,
    showBadges: true,
    showSummary: true,
    autoScan: true,
    disabledSites: []
  };

  /* Cross-review comparison is O(n²); above this we skip it rather than
     janking the page on a listing with thousands of reviews. */
  const CROSS_REVIEW_LIMIT = 200;

  const state = {
    settings: Object.assign({}, DEFAULTS),
    results: [],
    summary: null,
    adapterName: 'this site',
    focused: false,
    scanning: false,
    summaryNode: null
  };

  /* ---------------- settings ------------------------------------------ */
  function loadSettings() {
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.get(DEFAULTS, (s) => {
          resolve(Object.assign({}, DEFAULTS, s || {}));
        });
      } catch (e) {
        resolve(Object.assign({}, DEFAULTS));
      }
    });
  }

  function siteDisabled(settings) {
    const host = location.hostname.replace(/^www\./, '').toLowerCase();
    return (settings.disabledSites || []).some(
      (d) => host === d || host.endsWith('.' + d)
    );
  }

  /* ---------------- injection ----------------------------------------- */
  function clearInjected() {
    document.querySelectorAll('.aird-badge, .aird-panel').forEach((n) => n.remove());
    document.querySelectorAll('[data-aird-done]').forEach((n) => {
      n.removeAttribute('data-aird-done');
      n.classList.remove('aird-marked', 'aird-dimmed');
      n.style.removeProperty('--aird-accent');
    });
  }

  function inject(review, result) {
    const host = review.element;
    if (!host || !host.isConnected) return;

    host.setAttribute('data-aird-done', result.id);
    host.classList.add('aird-marked');
    host.style.setProperty('--aird-accent', result.band.color);

    if (!state.settings.showBadges) return;

    const badge = AIRD.ui.renderBadge(result);
    const panel = AIRD.ui.renderPanel(result);

    const open = () => {
      panel.hidden = !panel.hidden;
      badge.querySelector('.aird-caret').textContent = panel.hidden ? '▾' : '▴';
    };
    badge.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); open(); });
    badge.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });

    /* Put the badge beside the review title where there is one, so it reads as
       part of the review header rather than floating above the block. */
    const anchor = review.anchorEl && review.anchorEl.isConnected ? review.anchorEl : null;
    if (anchor && anchor !== host) {
      anchor.insertAdjacentElement('afterend', badge);
    } else {
      host.insertBefore(badge, host.firstChild);
    }
    host.appendChild(panel);
  }

  /* ---------------- summary ------------------------------------------- */
  function renderSummary() {
    if (state.summaryNode) { state.summaryNode.remove(); state.summaryNode = null; }
    if (!state.settings.showSummary || !state.summary) return;
    if (!state.summary.total) return;

    const node = AIRD.ui.renderSummary(state.summary, state.adapterName, {
      onFocus: setFocus,
      onRescan: (done) => { scan().then(done); }
    });
    document.body.appendChild(node);
    state.summaryNode = node;
  }

  function setFocus(on) {
    state.focused = on;
    const threshold = state.settings.flagThreshold;
    for (const r of state.results) {
      const node = document.querySelector('[data-aird-done="' + CSS.escape(r.id) + '"]');
      if (!node) continue;
      const flagged = r.score !== null && r.score >= threshold;
      node.classList.toggle('aird-dimmed', on && !flagged);
    }
  }

  /* ---------------- scanning ------------------------------------------ */
  async function scan() {
    if (state.scanning) return;
    state.scanning = true;
    try {
      clearInjected();

      const { adapter, reviews } = AIRD.sites.extractReviews();
      state.adapterName = adapter.name;

      if (!reviews.length) {
        state.results = [];
        state.summary = AIRD.analyze.summarize([], state.settings);
        state.summary.total = 0;
        renderSummary();
        return;
      }

      const { results, summary } = AIRD.analyze.analyzeAll(
        reviews.map((r) => ({ id: r.id, text: r.text, meta: r.meta })),
        {
          flagThreshold: state.settings.flagThreshold,
          crossReview: state.settings.crossReview && reviews.length <= CROSS_REVIEW_LIMIT
        }
      );

      const byId = new Map(results.map((r) => [r.id, r]));
      for (const rev of reviews) {
        const res = byId.get(rev.id);
        if (res) inject(rev, res);
      }

      state.results = results;
      state.summary = summary;
      renderSummary();
      if (state.focused) setFocus(true);
    } catch (err) {
      console.warn('[Review Radar] scan failed:', err);
    } finally {
      state.scanning = false;
    }
  }

  /* Retail pages stream reviews in after load and on pagination, so re-scan
     when review-shaped nodes appear — debounced, and never in response to our
     own injected nodes. */
  function watch() {
    let timer = null;
    const observer = new MutationObserver((records) => {
      if (state.scanning) return;
      const relevant = records.some((r) =>
        Array.from(r.addedNodes).some((n) => {
          if (n.nodeType !== 1) return false;
          if (n.className && String(n.className).includes('aird-')) return false;
          const html = n.getAttribute && (n.getAttribute('data-hook') || n.className || '');
          return /review|comment|feedback/i.test(String(html)) ||
            (n.querySelector && !!n.querySelector('[data-hook="review"], [class*="review" i]'));
        })
      );
      if (!relevant) return;
      clearTimeout(timer);
      timer = setTimeout(scan, 700);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  /* ---------------- popup messaging ------------------------------------ */
  function listen() {
    try {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg.type === 'AIRD_GET_STATE') {
          sendResponse({
            summary: state.summary,
            adapterName: state.adapterName,
            settings: state.settings,
            host: location.hostname.replace(/^www\./, '')
          });
          return true;
        }
        if (msg.type === 'AIRD_RESCAN') {
          scan().then(() => sendResponse({ ok: true, summary: state.summary }));
          return true;
        }
        if (msg.type === 'AIRD_SETTINGS_CHANGED') {
          loadSettings().then((s) => {
            state.settings = s;
            if (!s.enabled || siteDisabled(s)) {
              clearInjected();
              if (state.summaryNode) { state.summaryNode.remove(); state.summaryNode = null; }
              sendResponse({ ok: true, disabled: true });
            } else {
              scan().then(() => sendResponse({ ok: true, summary: state.summary }));
            }
          });
          return true;
        }
        return false;
      });
    } catch (e) { /* messaging unavailable — extension still works standalone */ }
  }

  /* ---------------- boot ------------------------------------------------ */
  async function init() {
    state.settings = await loadSettings();
    listen();
    if (!state.settings.enabled || siteDisabled(state.settings)) return;

    const start = () => {
      scan();
      if (state.settings.autoScan) watch();
    };

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(start, 600);
    } else {
      window.addEventListener('DOMContentLoaded', () => setTimeout(start, 600));
    }
  }

  AIRD.content = { scan, init, state, DEFAULTS };
  init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
