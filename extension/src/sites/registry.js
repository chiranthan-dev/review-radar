/* AI Review Detector — site adapters.
 *
 * Retail DOMs change without notice, so every adapter is a LIST of candidate
 * selectors tried in order, and there is a structural fallback that works on
 * any site by finding repeated review-shaped blocks. An adapter that stops
 * matching degrades to the fallback rather than to nothing.
 */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});

  /* Elements whose text must never be counted as part of a review body.
   * Our own injected UI is listed first and unconditionally: a rescan must never
   * read back the badge and panel we added on the previous pass, or the score
   * would feed on itself. */
  const NOISE_SELECTOR = [
    '.aird-badge', '.aird-panel',
    'script', 'style', 'noscript', 'button', 'select', 'textarea', 'form',
    '[data-hook="review-voting-widget"]', '.review-votes', '.a-expander-prompt',
    '.cr-vote', '.review-comments', '[data-hook="see-all-reviews-link-foot"]',
    '.a-declarative[data-action="a-expander-toggle"]'
  ].join(',');

  const READ_MORE = /\b(?:read|see)\s+(?:more|less)\b|\bshow (?:more|less)\b|^more$/gi;
  const HELPFUL = /\b\d+\s+(?:people|person)\s+found this helpful\b|\bhelpful\b\s*$|\breport abuse\b/gi;

  /** Pull clean text out of a review container without mutating the page. */
  function textOf(el) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll(NOISE_SELECTOR).forEach((n) => n.remove());
    let t = clone.innerText || clone.textContent || '';
    return t.replace(READ_MORE, ' ').replace(HELPFUL, ' ')
      .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  function firstMatch(scope, selectors) {
    for (const s of selectors) {
      const el = scope.querySelector(s);
      if (el) return el;
    }
    return null;
  }

  function collect(selectors, scope) {
    const root_ = scope || document;
    for (const s of selectors) {
      const found = Array.from(root_.querySelectorAll(s));
      if (found.length) return found;
    }
    return [];
  }

  /* ------------------------------------------------------------------ *
   *  Adapters                                                           *
   * ------------------------------------------------------------------ */
  const ADAPTERS = [
    {
      id: 'amazon',
      name: 'Amazon',
      match: (h) => /(^|\.)amazon\.[a-z.]+$/.test(h),
      containers: [
        'div[data-hook="review"]',
        'li[data-hook="review"]',
        '#cm-cr-dp-review-list > div',
        '.review.aok-relative',
        'div[id^="customer_review-"]'
      ],
      body: ['span[data-hook="review-body"] span', 'span[data-hook="review-body"]', '.review-text-content span', '.review-text'],
      title: ['a[data-hook="review-title"] span:last-child', 'a[data-hook="review-title"]', 'span[data-hook="review-title"]', '.review-title'],
      author: ['.a-profile-name'],
      rating: ['i[data-hook="review-star-rating"]', 'i[data-hook="cmps-review-star-rating"]', '.a-icon-alt'],
      verified: ['span[data-hook="avp-badge"]'],
      anchor: ['div[data-hook="review-title"]', 'a[data-hook="review-title"]', '.review-title']
    },
    {
      id: 'walmart',
      name: 'Walmart',
      match: (h) => /(^|\.)walmart\.(com|ca)$/.test(h),
      containers: ['div[data-testid="reviews-section"] li', 'li[data-testid="review-card"]', '.review-card', 'div[data-automation-id="review"]'],
      body: ['[data-testid="review-text"]', '.review-text', 'span.tl-m'],
      title: ['[data-testid="review-title"]', 'h3'],
      author: ['[data-testid="review-author"]', '.review-footer-userNickname'],
      rating: ['[aria-label*="star" i]'],
      verified: ['[data-testid="verified-purchaser"]'],
      anchor: ['[data-testid="review-title"]', 'h3']
    },
    {
      id: 'bestbuy',
      name: 'Best Buy',
      match: (h) => /(^|\.)bestbuy\.(com|ca)$/.test(h),
      containers: ['li.review-item', '.review-item', '[data-testid="review-item"]'],
      body: ['.ugc-review-body', '.pre-white-space', '.review-content'],
      title: ['.review-title', 'h4'],
      author: ['.ugc-author', '.review-author'],
      rating: ['.c-review-average', '[aria-label*="star" i]'],
      verified: ['.verified-purchaser'],
      anchor: ['.review-title', 'h4']
    },
    {
      id: 'target',
      name: 'Target',
      match: (h) => /(^|\.)target\.com$/.test(h),
      containers: ['[data-test="review-card"]', 'div[data-test*="review" i]'],
      body: ['[data-test="review-card--text"]', '.review-text'],
      title: ['[data-test="review-card--title"]', 'h4'],
      author: ['[data-test="review-card--username"]'],
      rating: ['[aria-label*="star" i]'],
      verified: ['[data-test="verified-purchaser"]'],
      anchor: ['[data-test="review-card--title"]', 'h4']
    },
    {
      id: 'ebay',
      name: 'eBay',
      match: (h) => /(^|\.)ebay\.[a-z.]+$/.test(h),
      containers: ['.ebay-review-section', '.reviews .review-item', 'li.fdbk-container'],
      body: ['.review-item-content', '.fdbk-container__details__comment', '.ebay-review-section-r'],
      title: ['.review-item-title', 'h3'],
      author: ['.review-item-author', '.fdbk-container__details__info__username'],
      rating: ['[aria-label*="star" i]', '.star-rating'],
      verified: [],
      anchor: ['.review-item-title', 'h3']
    },
    {
      id: 'etsy',
      name: 'Etsy',
      match: (h) => /(^|\.)etsy\.com$/.test(h),
      containers: ['[data-region="review"]', '.review-card', '#reviews li.wt-grid__item-xs-12'],
      body: ['[data-region="review-text"]', '.wt-text-truncate--multi-line', 'p#review-preview-toggle-0'],
      title: [],
      author: ['.shop2-review-attribution a', '.wt-text-caption a'],
      rating: ['[aria-label*="star" i]', 'input[name="rating"]'],
      verified: [],
      anchor: []
    },
    {
      id: 'flipkart',
      name: 'Flipkart',
      match: (h) => /(^|\.)flipkart\.com$/.test(h),
      /* Flipkart ships obfuscated, rotating class names, so match structurally. */
      containers: ['div[class*="EKFha8"]', 'div[class*="col _2wzgFH"]', 'div._27M-vq', 'div._1AtVbE div._16PBlm'],
      body: ['div.t-ZTKy div', 'div.t-ZTKy', 'div[class*="ZmyHeo"]'],
      title: ['p._2-N8zT', 'p[class*="z9E0IG"]'],
      author: ['p._2sc7ZR', 'p[class*="_2NsDsF"]'],
      rating: ['div._3LWZlK', 'div[class*="XQDdHH"]'],
      verified: [],
      anchor: ['p._2-N8zT', 'p[class*="z9E0IG"]']
    },
    {
      id: 'newegg',
      name: 'Newegg',
      match: (h) => /(^|\.)newegg\.(com|ca)$/.test(h),
      containers: ['.comments-cell', '.review-item'],
      body: ['.comments-content', '.comment-content'],
      title: ['.comments-title-content'],
      author: ['.comments-name'],
      rating: ['.comments-rating i', '[aria-label*="star" i]'],
      verified: ['.comments-verified-owner'],
      anchor: ['.comments-title-content']
    }
  ];

  /* ------------------------------------------------------------------ *
   *  Structural fallback                                                *
   * ------------------------------------------------------------------ */
  const REVIEWISH_ATTR =
    '[class*="review" i],[id*="review" i],[data-hook*="review" i],' +
    '[data-testid*="review" i],[data-test*="review" i],[itemprop="review"],' +
    '[class*="comment" i],[class*="feedback" i],[class*="testimonial" i]';

  /** Find repeated review-shaped blocks on an unknown site.
   *
   * Review markup nests review-ish nodes inside review-ish nodes (a
   * `[data-hook="review"]` container holding a `review-title` and a
   * `review-body`), so filtering to leaves picks the fragments rather than the
   * reviews. Instead: keep every candidate, group them by structural shape, and
   * take the largest group. A list of N reviews yields a group of N sibling
   * containers, which outnumbers any group of wrappers or of inner fragments. */
  function fallbackContainers() {
    const candidates = Array.from(document.querySelectorAll(REVIEWISH_ATTR))
      .filter((el) => {
        if (el.closest('nav, header, footer, form')) return false;
        /* Exclude our own widgets — but match them precisely. Testing for an
           "aird-" class anywhere would also reject the review containers, which
           we tag with .aird-marked on every pass. */
        if (el.closest('.aird-panel, .aird-summary')) return false;
        if (el.classList.contains('aird-badge')) return false;
        const t = (el.innerText || '').trim();
        return t.length >= 40 && t.length <= 8000;
      });

    /* Shape = tag + digit-normalised class prefix + the review-ish data
       attribute, so containers that carry no class (Amazon) still group. */
    const groups = new Map();
    for (const el of candidates) {
      const cls = (el.className || '').toString()
        .replace(/\baird-\S*/g, '').replace(/\d+/g, '#')
        .trim().split(/\s+/).slice(0, 3).join('.');
      const hook = el.getAttribute('data-hook') || el.getAttribute('data-testid') ||
        el.getAttribute('data-test') || el.getAttribute('itemprop') || '';
      const sig = el.tagName + '|' + cls + '|' + hook;
      if (!groups.has(sig)) groups.set(sig, []);
      groups.get(sig).push(el);
    }

    /* Review containers and their inner body/date spans all form groups of the
       same size N. Break that tie on total text: the outer containers hold the
       most, so they win regardless of document order. */
    const weight = (g) => g.reduce((s, el) => s + (el.innerText || '').length, 0);
    let best = [];
    let bestWeight = -1;
    for (const g of groups.values()) {
      const w = weight(g);
      if (g.length > best.length || (g.length === best.length && w > bestWeight)) {
        best = g;
        bestWeight = w;
      }
    }
    if (best.length >= 2) return best;

    /* No repeated shape — fall back to leaf review-ish nodes. */
    return candidates.filter((el) => !el.querySelector(REVIEWISH_ATTR)).slice(0, 40);
  }

  const FALLBACK = {
    id: 'generic',
    name: 'this site',
    containers: [],
    /* Attribute-based first; nothing as loose as [class*="content"], which
       happily matches an author byline and starves the body of text. */
    body: [
      '[data-hook*="review-body" i]', '[data-testid*="review-text" i]',
      '[data-test*="review-card--text" i]', '[class*="review-text" i]',
      '[class*="review-body" i]', '[class*="review-content" i]',
      '[class*="comment-content" i]', '[itemprop="reviewBody"]'
    ],
    title: ['h2', 'h3', 'h4', '[class*="title" i]'],
    author: ['[class*="author" i]', '[class*="user" i]', '[class*="name" i]'],
    rating: ['[aria-label*="star" i]', '[class*="rating" i]'],
    verified: [],
    anchor: []
  };

  function adapterFor(hostname) {
    return ADAPTERS.find((a) => a.match(hostname)) || null;
  }

  /**
   * Extract every review currently in the DOM.
   * @returns {{adapter:object, reviews:Array}}
   */
  function extractReviews() {
    const host = location.hostname.toLowerCase();
    let adapter = adapterFor(host);
    let containers = adapter ? collect(adapter.containers) : [];

    if (!containers.length) {
      containers = fallbackContainers();
      adapter = Object.assign({}, FALLBACK, {
        name: adapter ? adapter.name : FALLBACK.name,
        id: adapter ? adapter.id + '-fallback' : 'generic'
      });
    }

    const seen = new Set();
    const reviews = [];

    containers.forEach((el, i) => {
      /* Prefer the dedicated body node; fall back to the whole container. */
      const bodyEl = firstMatch(el, adapter.body) || el;
      let text = textOf(bodyEl);

      /* Guard against a body selector that matched a fragment rather than the
         review (an author byline, a rating label). If what we got is tiny, or a
         small slice of the container, score the whole container instead — a
         little header noise beats scoring twelve words of username. */
      if (bodyEl !== el) {
        const full = textOf(el);
        if (text.length < 40 || text.length < full.length * 0.35) text = full;
      }
      if (!text || text.length < 20) return;

      /* Guard against the same review appearing twice (lazy re-render). */
      const key = text.slice(0, 160);
      if (seen.has(key)) return;
      seen.add(key);

      const titleEl = firstMatch(el, adapter.title);
      const authorEl = firstMatch(el, adapter.author);
      const ratingEl = firstMatch(el, adapter.rating);
      const verifiedEl = firstMatch(el, adapter.verified);
      const ratingText = ratingEl ? (ratingEl.getAttribute('aria-label') || ratingEl.innerText || '') : '';
      const ratingNum = (ratingText.match(/([0-5](?:\.\d)?)\s*(?:out of|\/|star)/i) || [])[1];

      reviews.push({
        id: 'aird-' + i + '-' + hash(key),
        text,
        element: el,
        anchorEl: firstMatch(el, adapter.anchor) || titleEl || bodyEl,
        meta: {
          title: titleEl ? textOf(titleEl) : '',
          author: authorEl ? textOf(authorEl) : '',
          rating: ratingNum ? Number(ratingNum) : null,
          verified: !!verifiedEl
        }
      });
    });

    return { adapter, reviews };
  }

  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  AIRD.sites = { extractReviews, adapterFor, ADAPTERS, textOf, hash };
})(typeof globalThis !== 'undefined' ? globalThis : this);
