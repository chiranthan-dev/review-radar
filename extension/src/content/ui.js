/* AI Review Detector — DOM rendering.
 * Builds nodes with the DOM API rather than innerHTML, so review text (which is
 * untrusted page content) can never be injected as markup. */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------------- Inline badge ------------------------------------- */
  function renderBadge(result) {
    const b = el('span', 'aird-badge');
    b.setAttribute('role', 'button');
    b.setAttribute('tabindex', '0');
    b.style.color = result.band.color;
    b.style.background = result.band.bg;

    b.appendChild(el('span', 'aird-dot'));

    if (result.score === null) {
      b.appendChild(el('span', 'aird-badge-label', result.band.label));
      b.title = result.note || '';
    } else {
      b.appendChild(el('span', 'aird-score', result.score + '%'));
      b.appendChild(el('span', 'aird-badge-label', result.band.label));
      b.title = `${result.score}% confidence this review is AI-generated — click for the reasoning`;
    }
    b.appendChild(el('span', 'aird-caret', '▾'));
    return b;
  }

  /* ---------------- Explanation panel --------------------------------- */
  function renderPanel(result) {
    const p = el('div', 'aird-panel');
    p.style.setProperty('--aird-accent', result.band.color);
    p.hidden = true;

    const head = el('div', 'aird-panel-head');
    const verdict = el('div', 'aird-panel-verdict',
      result.score === null
        ? result.band.label
        : `${result.score}% likely AI-generated — ${result.band.label}`);
    head.appendChild(verdict);
    head.appendChild(el('div', 'aird-panel-meta',
      `${result.stats.words} words · ${result.stats.sentences} sentences`));
    p.appendChild(head);

    if (result.note) p.appendChild(el('div', 'aird-note', result.note));

    if (!result.reasons.length) {
      p.appendChild(el('div', 'aird-reason-text',
        'No signal was strong enough in either direction to say much about this review.'));
    }

    const ai = result.reasons.filter((r) => r.direction === 'ai');
    const human = result.reasons.filter((r) => r.direction === 'human');

    /* Cap each side: past half a dozen the weakest signals add noise, not
       insight, and a 12-item list buries the reason that actually mattered. */
    const MAX_PER_SIDE = 6;
    if (ai.length) {
      p.appendChild(el('div', 'aird-section-title', 'Points toward AI generation'));
      ai.slice(0, MAX_PER_SIDE).forEach((r) => p.appendChild(reasonNode(r, result.band.color)));
      if (ai.length > MAX_PER_SIDE) {
        p.appendChild(el('div', 'aird-reason-text',
          `+ ${ai.length - MAX_PER_SIDE} weaker signal${ai.length - MAX_PER_SIDE === 1 ? '' : 's'} not shown.`));
      }
    }
    if (human.length) {
      p.appendChild(el('div', 'aird-section-title', 'Points toward a human author'));
      human.slice(0, MAX_PER_SIDE).forEach((r) => p.appendChild(reasonNode(r, '#16a34a')));
      if (human.length > MAX_PER_SIDE) {
        p.appendChild(el('div', 'aird-reason-text',
          `+ ${human.length - MAX_PER_SIDE} weaker signal${human.length - MAX_PER_SIDE === 1 ? '' : 's'} not shown.`));
      }
    }

    p.appendChild(el('div', 'aird-disclaimer',
      'How to read this: the score measures how closely the writing matches the ' +
      'style of AI-generated text — vocabulary, sentence rhythm, specificity and ' +
      'punctuation habits. It is evidence, not proof. Articulate people who write ' +
      'polished, promotional-sounding prose can score high, and a generated review ' +
      'that has been edited by hand can score low.'));

    return p;
  }

  function reasonNode(reason, accent) {
    const wrap = el('li', 'aird-reason');
    const row = el('div', 'aird-reason-row');

    const icon = el('span', 'aird-reason-icon ' + reason.direction, reason.direction === 'ai' ? '!' : '✓');
    row.appendChild(icon);

    const main = el('div', 'aird-reason-main');
    const impact = el('span', 'aird-reason-impact',
      (reason.direction === 'ai' ? '+' : '−') + reason.impact +
      (reason.impact === 1 ? ' pt' : ' pts'));
    main.appendChild(impact);
    main.appendChild(el('span', 'aird-reason-label', reason.label + ' — '));
    main.appendChild(el('span', 'aird-reason-text', reason.text));

    const bar = el('div', 'aird-bar');
    const fill = el('i');
    fill.style.width = Math.round(reason.strength * 100) + '%';
    fill.style.background = accent;
    bar.appendChild(fill);
    main.appendChild(bar);

    for (const ev of reason.evidence.slice(0, 4)) {
      const e = el('div', 'aird-evidence');
      if (ev && typeof ev === 'object') {
        e.appendChild(document.createTextNode(ev.why + ' — found: '));
        e.appendChild(el('code', null, ev.sample));
        if (ev.count > 1) e.appendChild(document.createTextNode(` (×${ev.count})`));
      } else {
        e.textContent = String(ev);
      }
      main.appendChild(e);
    }

    row.appendChild(main);
    wrap.appendChild(row);
    return wrap;
  }

  /* ---------------- Floating summary ----------------------------------- */
  function renderSummary(summary, adapterName, handlers) {
    const box = el('div', 'aird-summary');
    box.id = 'aird-summary';

    const head = el('div', 'aird-summary-head');
    head.appendChild(el('span', 'aird-summary-title', 'Review Radar'));
    const toggle = el('button', 'aird-summary-toggle', '—');
    toggle.setAttribute('aria-label', 'Collapse');
    head.appendChild(toggle);
    box.appendChild(head);

    const body = el('div', 'aird-summary-body');

    const headline = el('div', 'aird-headline');
    const big = el('b', null, summary.analyzed ? summary.pctFlagged + '%' : '—');
    big.style.color = summary.verdictColor;
    headline.appendChild(big);
    headline.appendChild(el('span', null,
      summary.analyzed
        ? `${summary.flagged} of ${summary.analyzed} reviews flagged as likely AI`
        : 'no reviews long enough to analyse'));
    body.appendChild(headline);

    const verdict = el('div', 'aird-verdict', summary.verdict);
    verdict.style.color = summary.verdictColor;
    body.appendChild(verdict);

    /* Stacked distribution bar. */
    const BANDS = AIRD.model.BANDS;
    const stack = el('div', 'aird-stack');
    for (const band of BANDS) {
      const n = summary.counts[band.key] || 0;
      if (!n) continue;
      const seg = el('i');
      seg.style.width = (n / summary.analyzed) * 100 + '%';
      seg.style.background = band.color;
      seg.title = `${n} ${band.label}`;
      stack.appendChild(seg);
    }
    body.appendChild(stack);

    const legend = el('div', 'aird-legend');
    for (const band of BANDS) {
      const row = el('div');
      const sw = el('em');
      sw.style.background = band.color;
      row.appendChild(sw);
      row.appendChild(document.createTextNode(band.label));
      row.appendChild(el('b', null, String(summary.counts[band.key] || 0)));
      legend.appendChild(row);
    }
    body.appendChild(legend);

    const actions = el('div', 'aird-actions');
    const focusBtn = el('button', 'aird-btn aird-primary', 'Focus flagged');
    const rescanBtn = el('button', 'aird-btn', 'Rescan');
    actions.appendChild(focusBtn);
    actions.appendChild(rescanBtn);
    body.appendChild(actions);

    const foot = el('div', 'aird-foot');
    foot.textContent =
      `${summary.total} review${summary.total === 1 ? '' : 's'} found on ${adapterName}` +
      (summary.skipped ? `, ${summary.skipped} too short to score` : '') +
      '. Scores are a stylistic estimate, not proof of authorship.';
    body.appendChild(foot);

    box.appendChild(body);

    /* -- wiring -- */
    let collapsed = false;
    head.addEventListener('click', (e) => {
      if (e.target === focusBtn || e.target === rescanBtn) return;
      collapsed = !collapsed;
      box.classList.toggle('aird-collapsed', collapsed);
      toggle.textContent = collapsed ? '+' : '—';
      toggle.setAttribute('aria-label', collapsed ? 'Expand' : 'Collapse');
    });

    let focused = false;
    focusBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      focused = !focused;
      focusBtn.textContent = focused ? 'Show all' : 'Focus flagged';
      handlers.onFocus(focused);
    });
    rescanBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      rescanBtn.textContent = 'Scanning…';
      handlers.onRescan(() => { rescanBtn.textContent = 'Rescan'; });
    });

    return box;
  }

  AIRD.ui = { renderBadge, renderPanel, renderSummary, el };
})(typeof globalThis !== 'undefined' ? globalThis : this);
