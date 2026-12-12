/* AI Review Detector — batch orchestration.
 * Runs cross-review analysis first, then scores each review with that context,
 * then rolls the results up into the page-level summary. */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});

  const DEFAULT_OPTIONS = {
    /* Score at or above which a review is counted as "AI" in the summary. */
    flagThreshold: 60,
    crossReview: true
  };

  /**
   * @param {Array<{id:string, text:string, meta?:object}>} reviews
   * @param {object} [options]
   */
  function analyzeAll(reviews, options) {
    const opts = Object.assign({}, DEFAULT_OPTIONS, options || {});
    const dup = opts.crossReview && reviews.length > 1
      ? AIRD.duplicates.analyze(reviews)
      : new Map();

    const results = reviews.map((r) => {
      const d = dup.get(r.id) || { boost: 0, evidence: [] };
      const res = AIRD.model.score(r.text, {
        duplicateBoost: d.boost,
        duplicateEvidence: d.evidence
      });
      res.id = r.id;
      res.meta = r.meta || {};
      return res;
    });

    return { results, summary: summarize(results, opts) };
  }

  function summarize(results, opts) {
    const threshold = (opts && opts.flagThreshold) || DEFAULT_OPTIONS.flagThreshold;
    const scored = results.filter((r) => r.score !== null);
    const skipped = results.length - scored.length;

    const counts = { human: 0, unclear: 0, likely: 0, very: 0 };
    let sum = 0;
    for (const r of scored) {
      counts[r.band.key] = (counts[r.band.key] || 0) + 1;
      sum += r.score;
    }

    const flagged = scored.filter((r) => r.score >= threshold).length;
    const pctFlagged = scored.length ? Math.round((flagged / scored.length) * 100) : 0;
    const avg = scored.length ? Math.round(sum / scored.length) : 0;

    /* Overall page verdict — deliberately conservative wording. */
    let verdict, verdictColor;
    if (!scored.length) {
      verdict = 'Not enough review text to analyse';
      verdictColor = '#64748b';
    } else if (pctFlagged >= 50) {
      verdict = 'Heavily affected — most reviews read as generated';
      verdictColor = '#b91c1c';
    } else if (pctFlagged >= 25) {
      verdict = 'Significant AI presence in these reviews';
      verdictColor = '#c2410c';
    } else if (pctFlagged >= 10) {
      verdict = 'Some reviews look generated';
      verdictColor = '#b45309';
    } else {
      verdict = 'Reviews mostly read as human-written';
      verdictColor = '#16a34a';
    }

    return {
      total: results.length,
      analyzed: scored.length,
      skipped,
      flagged,
      pctFlagged,
      averageScore: avg,
      counts,
      threshold,
      verdict,
      verdictColor
    };
  }

  AIRD.analyze = { analyzeAll, summarize, DEFAULT_OPTIONS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
