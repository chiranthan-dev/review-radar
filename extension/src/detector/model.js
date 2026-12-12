/* AI Review Detector — scoring model.
 *
 * A calibrated linear (logistic) ensemble over the stylometric features. This
 * is deliberately transparent rather than a black box: every point of the final
 * score can be attributed back to a named signal, which is what powers the
 * "why?" panel.
 *
 * Honest statement of what this is: a *stylometric* detector. It measures how
 * closely a review's writing resembles the register of LLM output. It cannot
 * prove authorship, and a articulate human who writes polished marketing-style
 * prose will score high (false positive). Treat the output as a flag for
 * closer reading, not a verdict.
 */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});
  const T = AIRD.tokenize;

  /* Log-odds weights. Positive = evidence of machine authorship. */
  const WEIGHTS = {
    aiLexicon: 1.69,
    aiTemplates: 1.23,
    burstiness: 1.08,
    clauseBalance: 0.60,
    dashHabit: 0.55,
    specificityDeficit: 1.27,
    genericPraise: 1.14,
    anecdoteAbsence: 0.70,
    nominalization: 0.73,
    lexicalSophistication: 1.07,
    unmixedSentiment: 0.62,
    humanNoise: -2.50
  };

  const INTERCEPT = -2.69;

  /* Human-readable metadata for the explanation panel. */
  const META = {
    aiLexicon: {
      label: 'LLM vocabulary',
      up: 'Uses wording that models produce far more often than shoppers do',
      down: 'Vocabulary sits in the ordinary consumer-review range'
    },
    aiTemplates: {
      label: 'Rhetorical templates',
      up: 'Contains sentence frames that are hallmarks of generated copy',
      down: 'No formulaic sentence frames detected'
    },
    burstiness: {
      label: 'Sentence rhythm',
      up: 'Sentence lengths are unusually even — human writing is burstier',
      down: 'Sentence lengths vary the way human writing does'
    },
    clauseBalance: {
      label: 'Clause uniformity',
      up: 'Almost every sentence lands in the same mid-length band',
      down: 'Sentence structure is varied'
    },
    dashHabit: {
      label: 'Em-dash / semicolon use',
      up: 'Heavy use of em dashes and semicolons, a well-known LLM habit',
      down: 'Punctuation habits look typical of casual writing'
    },
    specificityDeficit: {
      label: 'Missing specifics',
      up: 'Almost no measurements, prices, dates or model numbers',
      down: 'Cites concrete, checkable details'
    },
    genericPraise: {
      label: 'Generic praise',
      up: 'Dense in vague evaluative adjectives with nothing behind them',
      down: 'Praise is not unusually vague'
    },
    anecdoteAbsence: {
      label: 'No personal story',
      up: 'No time-anchored personal narrative about actually using the item',
      down: 'Contains personal, time-anchored narrative'
    },
    nominalization: {
      label: 'Formal register',
      up: 'Abstract noun-heavy phrasing typical of formal generated prose',
      down: 'Phrasing stays concrete'
    },
    lexicalSophistication: {
      label: 'Word length',
      up: 'Unusually high proportion of long, formal words',
      down: 'Word length is conversational'
    },
    unmixedSentiment: {
      label: 'No caveats',
      up: 'Uniformly positive with no drawback or hedge anywhere',
      down: 'Includes criticism or hedging, as real experience usually does'
    },
    humanNoise: {
      label: 'Human typing noise',
      /* `up` is shown when the signal pushes toward AI, i.e. when noise is
         ABSENT; `down` when the review is full of it. */
      up: 'No typos, slang or informal noise at all — unusually clean for a shopper',
      down: 'Typos, slang, shouting and loose punctuation — a strong human signal'
    },
    duplicate: {
      label: 'Duplicate phrasing',
      up: 'Shares distinctive wording with other reviews on this page',
      down: ''
    }
  };

  const BANDS = [
    { min: 0,  max: 29,  key: 'human',    label: 'Likely human',    color: '#16a34a', bg: '#dcfce7' },
    { min: 30, max: 59,  key: 'unclear',  label: 'Uncertain',       color: '#b45309', bg: '#fef3c7' },
    { min: 60, max: 79,  key: 'likely',   label: 'Likely AI',       color: '#c2410c', bg: '#ffedd5' },
    { min: 80, max: 100, key: 'very',     label: 'Very likely AI',  color: '#b91c1c', bg: '#fee2e2' }
  ];

  const UNKNOWN_BAND = {
    key: 'unknown', label: 'Too short to judge', color: '#64748b', bg: '#e2e8f0'
  };

  /* Below this word count there is not enough text for stylometry to mean much. */
  const MIN_WORDS = 18;

  /* Reference feature value treated as "unremarkable" when explaining a score.
     Used only for the panel's reasoning, never for the score itself. */
  const NEUTRAL = 0.5;

  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }

  function bandFor(score) {
    for (const b of BANDS) if (score >= b.min && score <= b.max) return b;
    return BANDS[BANDS.length - 1];
  }

  /**
   * Score one review.
   * @param {string} text        review body
   * @param {object} [ctx]       optional cross-review context
   * @param {number} [ctx.duplicateBoost] extra log-odds from duplicate analysis
   * @param {string[]} [ctx.duplicateEvidence]
   */
  function score(text, ctx) {
    ctx = ctx || {};
    const f = AIRD.features.extract(text);
    const stats = f._stats;

    if (stats.words < MIN_WORDS) {
      return {
        score: null,
        band: UNKNOWN_BAND,
        reasons: [],
        stats,
        features: f,
        note: `Only ${stats.words} words — too short for a reliable stylometric read.`
      };
    }

    let logit = INTERCEPT;
    const contributions = [];

    for (const key in WEIGHTS) {
      const ft = f[key];
      if (!ft || !ft.applicable) continue;
      const c = WEIGHTS[key] * ft.value;
      logit += c;
      contributions.push({
        key,
        label: META[key].label,
        value: ft.value,
        raw: ft.raw,
        weight: WEIGHTS[key],
        contribution: c,
        /* For the explanation we report the deviation from a neutral feature
           value, not the raw term. Every weight except humanNoise is positive,
           so raw terms are always >= 0 and could never be presented as evidence
           FOR a human author — which would make the "points toward human" half
           of the panel dead. Measuring against a neutral 0.5 lets an unusually
           low AI-marker score read as exoneration, which is what a reader
           actually wants to know. Scoring itself is unaffected. */
        relative: WEIGHTS[key] * (ft.value - NEUTRAL),
        evidence: ft.evidence
      });
    }

    /* Cross-review duplicate evidence enters as extra log-odds. */
    const dupBoost = ctx.duplicateBoost || 0;
    if (dupBoost) {
      logit += dupBoost;
      contributions.push({
        key: 'duplicate',
        label: META.duplicate.label,
        value: Math.min(dupBoost / 2.4, 1),
        raw: dupBoost,
        weight: 2.4,
        contribution: dupBoost,
        /* Duplicate phrasing has no neutral baseline — its absence is simply
           the normal case, so the raw boost is the deviation. */
        relative: dupBoost,
        evidence: ctx.duplicateEvidence || []
      });
    }

    const pRaw = sigmoid(logit);

    /* Shrink toward 50% when there is little text to judge — an honest
       confidence penalty rather than a falsely crisp number. */
    const evidenceWeight = T.clamp(Math.sqrt(stats.words / 70), 0.35, 1);
    const p = 0.5 + (pRaw - 0.5) * evidenceWeight;
    const pct = Math.round(T.clamp(p * 100, 2, 97));

    /* Rank explanations by how far each signal pulls away from neutral. */
    contributions.sort((a, b) => Math.abs(b.relative) - Math.abs(a.relative));

    const reasons = contributions
      .filter((c) => Math.abs(c.relative) >= 0.12)
      .map((c) => {
        const towardAI = c.relative > 0;
        const m = META[c.key];
        return {
          key: c.key,
          label: m.label,
          direction: towardAI ? 'ai' : 'human',
          text: towardAI ? m.up : m.down,
          /* Roughly how many points of the 0-100 score this signal moves. */
          impact: Math.max(1, Math.round(Math.abs(c.relative) * 12)),
          strength: c.value,
          evidence: c.evidence
        };
      });

    return {
      score: pct,
      band: bandFor(pct),
      logit,
      confidence: evidenceWeight,
      reasons,
      stats,
      features: f,
      note: evidenceWeight < 0.75
        ? 'Short review — score pulled toward neutral because there is limited text to analyse.'
        : null
    };
  }

  AIRD.model = { score, WEIGHTS, INTERCEPT, META, BANDS, UNKNOWN_BAND, MIN_WORDS, bandFor, sigmoid };
})(typeof globalThis !== 'undefined' ? globalThis : this);
