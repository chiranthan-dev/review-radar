/* AI Review Detector — cross-review analysis.
 *
 * Per-review stylometry is blind to a signal that matters a lot in practice:
 * bulk-generated reviews on the same listing tend to share phrasing, because
 * they came from one prompt. This module compares every review against every
 * other on the page using w-shingling (Broder 1997) over 5-grams and surfaces:
 *
 *   - near-duplicate pairs (high Jaccard similarity)
 *   - distinctive phrases repeated verbatim across otherwise different reviews
 *
 * Both feed extra log-odds into the per-review score.
 */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});
  const T = AIRD.tokenize;

  const SHINGLE_N = 5;
  /* Phrases this long, repeated verbatim across reviews, are not coincidence. */
  const PHRASE_N = 6;

  /* Boilerplate that legitimately recurs and must not count as collusion. */
  const BOILERPLATE = [
    'i would highly recommend this product to',
    'i received this product at a discounted',
    'in exchange for my honest review',
    'this review is based on my own',
    'i was not paid for this review'
  ];

  function shingles(text, n) {
    const w = T.words(text);
    if (w.length < n) return new Set(w.length ? [w.join(' ')] : []);
    return new Set(T.ngrams(w, n));
  }

  function jaccard(a, b) {
    if (!a.size || !b.size) return 0;
    let inter = 0;
    const [small, large] = a.size <= b.size ? [a, b] : [b, a];
    for (const s of small) if (large.has(s)) inter++;
    return inter / (a.size + b.size - inter);
  }

  function isBoilerplate(phrase) {
    return BOILERPLATE.some((b) => phrase.includes(b) || b.includes(phrase));
  }

  /**
   * @param {Array<{id:string, text:string}>} reviews
   * @returns {Map<string, {boost:number, evidence:string[]}>} keyed by review id
   */
  function analyze(reviews) {
    const out = new Map();
    reviews.forEach((r) => out.set(r.id, { boost: 0, evidence: [], similarTo: [] }));
    if (reviews.length < 2) return out;

    const prepared = reviews.map((r) => ({
      id: r.id,
      text: r.text,
      sh: shingles(r.text, SHINGLE_N),
      ph: shingles(r.text, PHRASE_N),
      words: T.words(r.text).length
    }));

    /* --- 1. Pairwise near-duplicate detection ------------------------- */
    for (let i = 0; i < prepared.length; i++) {
      for (let j = i + 1; j < prepared.length; j++) {
        const a = prepared[i];
        const b = prepared[j];
        if (a.words < 15 || b.words < 15) continue;
        const sim = jaccard(a.sh, b.sh);
        if (sim < 0.18) continue;

        /* 0.18 -> mild boost, 0.6+ -> near-certain template reuse. */
        const boost = T.clamp((sim - 0.15) * 5.0, 0, 2.4);
        const pct = Math.round(sim * 100);
        const noteA = `${pct}% phrase overlap with another review on this page`;
        for (const [self, other] of [[a, b], [b, a]]) {
          const rec = out.get(self.id);
          rec.boost = Math.max(rec.boost, boost);
          if (!rec.evidence.includes(noteA)) rec.evidence.push(noteA);
          rec.similarTo.push({ id: other.id, similarity: sim });
        }
      }
    }

    /* --- 2. Distinctive phrases shared across reviews ------------------ */
    const phraseOwners = new Map();
    for (const p of prepared) {
      for (const phrase of p.ph) {
        if (isBoilerplate(phrase)) continue;
        if (!phraseOwners.has(phrase)) phraseOwners.set(phrase, new Set());
        phraseOwners.get(phrase).add(p.id);
      }
    }

    const repeated = new Map(); // id -> Set(phrase)
    for (const [phrase, owners] of phraseOwners) {
      if (owners.size < 2) continue;
      for (const id of owners) {
        if (!repeated.has(id)) repeated.set(id, new Set());
        repeated.get(id).add(phrase);
      }
    }

    for (const [id, phrases] of repeated) {
      const rec = out.get(id);
      if (!rec) continue;
      /* Collapse overlapping n-grams so one long shared sentence counts once. */
      const distinct = collapse([...phrases]);
      const boost = T.clamp(distinct.length * 0.6, 0, 1.8);
      rec.boost = Math.max(rec.boost, boost);
      rec.evidence.push(
        `${distinct.length} distinctive phrase${distinct.length === 1 ? '' : 's'} repeated verbatim in other reviews: ` +
        distinct.slice(0, 3).map((s) => `"${s}"`).join('; ')
      );
    }

    return out;
  }

  /** Merge n-grams that are substrings of one another into their longest form. */
  function collapse(phrases) {
    const sorted = phrases.slice().sort((a, b) => b.length - a.length);
    const kept = [];
    for (const p of sorted) {
      if (!kept.some((k) => k.includes(p))) kept.push(p);
    }
    return kept;
  }

  AIRD.duplicates = { analyze, jaccard, shingles, SHINGLE_N, PHRASE_N };
})(typeof globalThis !== 'undefined' ? globalThis : this);
