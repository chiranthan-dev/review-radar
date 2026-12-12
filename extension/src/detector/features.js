/* AI Review Detector — feature extraction.
 *
 * Every feature returns { value, raw, applicable, evidence[] } where `value` is
 * normalised to 0..1 in the AI-LIKE direction (1 = maximally machine-like),
 * EXCEPT `humanNoise`, which is 1 = maximally human and carries a negative
 * weight in the model.
 *
 * `applicable:false` means the review is too short//structurally unsuitable for
 * that measurement; the model then drops the term entirely rather than guessing.
 */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});
  const T = AIRD.tokenize;
  const L = AIRD.lexicons;
  const { sentences, words, rawWords, mean, stdev, ramp, clamp01 } = T;

  /* Acronyms that are legitimately upper-case and must not read as shouting. */
  const OK_CAPS = new Set([
    'USB', 'LED', 'LCD', 'OLED', 'HDMI', 'USA', 'UK', 'EU', 'DIY', 'PC', 'TV',
    'AC', 'DC', 'GPS', 'SD', 'HD', 'UHD', 'RGB', 'BPA', 'UV', 'SPF', 'ID',
    'CPU', 'GPU', 'RAM', 'SSD', 'HDD', 'WIFI', 'IP', 'NFC', 'PDF', 'OK', 'A',
    'I', 'XL', 'XXL', 'XS', 'S', 'M', 'L', 'US', 'CD', 'DVD', 'AM', 'PM',
    'ETA', 'FYI', 'ASAP', 'AI', 'QC', 'IMO', 'PS', 'MSRP', 'OEM', 'PSI'
  ]);

  /* Words that signal criticism or hedging — used for the mixed-sentiment check. */
  const NEGATIVE_MARKERS = /\b(?:but|however|although|though|unfortunately|disappoint\w*|problem\w*|issue\w*|flaw\w*|downside|drawback|complaint|annoying|frustrat\w*|cheap|flimsy|broke\w*|defect\w*|return\w*|refund\w*|wish|hoped|expected better|not worth|waste|poor|bad|terrible|awful|useless|fail\w*|leak\w*|crack\w*|scratch\w*|loose|wobbl\w*|smell\w*|stain\w*|too (?:small|big|large|tight|loose|heavy|light|short|long|expensive)|doesn'?t|didn'?t|won'?t|can'?t|couldn'?t|wouldn'?t|lacks?|missing|barely|hardly|only lasted|stopped)\b/gi;

  const NOMINALIZATION = /\b\w{4,}(?:tion|sion|ment|ness|ity|ance|ence|ization|isation|ability)s?\b/gi;

  function uniqueMatches(text, re) {
    re.lastIndex = 0;
    const found = text.match(re);
    return found || [];
  }

  /** Count weighted lexicon hits; each entry contributes at most `cap` times. */
  function weightedLexicon(haystack, table, cap) {
    let total = 0;
    const hits = [];
    for (const term in table) {
      const w = table[term];
      const re = new RegExp(
        '(?<![a-z0-9])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])',
        'g'
      );
      const m = haystack.match(re);
      if (!m) continue;
      const n = Math.min(m.length, cap);
      total += w * n;
      hits.push({ term, weight: w, count: m.length });
    }
    hits.sort((a, b) => b.weight * b.count - a.weight * a.count);
    return { total, hits };
  }

  function feat(value, raw, evidence, applicable) {
    return {
      value: clamp01(value),
      raw,
      evidence: evidence || [],
      applicable: applicable !== false
    };
  }

  /**
   * Extract the full feature vector for one review body.
   * @param {string} text raw review text
   */
  function extract(text) {
    const norm = T.normalize(text);
    const lower = norm.toLowerCase();
    const sents = sentences(norm);
    const w = words(norm);
    const raws = rawWords(norm);
    const nWords = w.length;
    const nSents = sents.length;
    const per100 = (n) => (nWords ? (n / nWords) * 100 : 0);

    const f = {};

    /* ---- 1. Burstiness: variance of sentence length ------------------ *
     * Human prose alternates long and short sentences; LLM decoding under
     * a likelihood objective produces unusually even sentence lengths.
     * (GLTR, Gehrmann et al. 2019; burstiness as used by GPTZero.)      */
    const sentLens = sents.map((s) => words(s).length).filter((n) => n > 0);
    if (sentLens.length >= 4) {
      const m = mean(sentLens);
      const cv = m > 0 ? stdev(sentLens) / m : 0;
      f.burstiness = feat(ramp(cv, 0.62, 0.22), cv,
        [`sentence-length variation ${cv.toFixed(2)} (human prose typically >0.55)`]);
    } else {
      f.burstiness = feat(0, 0, [], false);
    }

    /* ---- 2. Clause balance: share of sentences in the "LLM band" ----- */
    if (sentLens.length >= 4) {
      const inBand = sentLens.filter((n) => n >= 11 && n <= 26).length / sentLens.length;
      f.clauseBalance = feat(ramp(inBand, 0.52, 0.92), inBand,
        [`${Math.round(inBand * 100)}% of sentences are 11-26 words (uniform mid-length)`]);
    } else {
      f.clauseBalance = feat(0, 0, [], false);
    }

    /* ---- 3. LLM-marker vocabulary density ---------------------------- */
    const lex = weightedLexicon(lower, L.AI_TERMS, 2);
    const lexDensity = per100(lex.total);
    f.aiLexicon = feat(
      ramp(lexDensity, 0.5, 6.0),
      lexDensity,
      lex.hits.slice(0, 8).map((h) => `"${h.term}"${h.count > 1 ? ` ×${h.count}` : ''}`)
    );
    f._lexHits = lex.hits;

    /* ---- 4. LLM rhetorical templates --------------------------------- */
    let tplScore = 0;
    const tplEvidence = [];
    for (const p of L.AI_PATTERNS) {
      p.re.lastIndex = 0;
      const m = norm.match(p.re);
      if (!m) continue;
      tplScore += p.w * Math.min(m.length, 2);
      tplEvidence.push({ id: p.id, why: p.why, sample: m[0].trim().slice(0, 90), count: m.length });
    }
    f.aiTemplates = feat(ramp(tplScore, 0.3, 2.5), tplScore, tplEvidence);

    /* ---- 6. Em-dash / semicolon habit -------------------------------- */
    const dashes = (norm.match(/[—–]/g) || []).length;
    const semis = (norm.match(/;/g) || []).length;
    const dashDensity = per100(dashes + semis);
    f.dashHabit = feat(ramp(dashDensity, 0.15, 1.2), dashDensity,
      dashes + semis > 0
        ? [`${dashes} em/en dash${dashes === 1 ? '' : 'es'} and ${semis} semicolon${semis === 1 ? '' : 's'} in ${nWords} words`]
        : []);

    /* ---- 7. Specificity deficit -------------------------------------- */
    if (nWords >= 25) {
      const spec = uniqueMatches(norm, L.SPECIFICITY_RE);
      const specDensity = per100(spec.length);
      f.specificityDeficit = feat(ramp(specDensity, 2.0, 0.0), specDensity,
        spec.length
          ? [`only ${spec.length} concrete detail${spec.length === 1 ? '' : 's'}: ` +
             spec.slice(0, 6).map((s) => `"${s}"`).join(', ')]
          : ['no measurements, prices, dates or model numbers anywhere in the review']);
      f._specifics = spec;
    } else {
      f.specificityDeficit = feat(0, 0, [], false);
      f._specifics = [];
    }

    /* ---- 8. Generic praise density ----------------------------------- */
    const praiseHits = w.filter((tok) => L.GENERIC_PRAISE.has(tok));
    const praiseDensity = per100(praiseHits.length);
    f.genericPraise = feat(ramp(praiseDensity, 1.5, 7.0), praiseDensity,
      praiseHits.length
        ? [`${praiseHits.length} vague evaluative words: ` +
           [...new Set(praiseHits)].slice(0, 8).map((s) => `"${s}"`).join(', ')]
        : []);

    /* ---- 9. Human noise (EXONERATING — negative weight) --------------- */
    const slang = weightedLexicon(lower, L.HUMAN_SLANG, 2);
    const noApos = uniqueMatches(norm, L.MISSING_APOSTROPHE);
    const typos = w.filter((tok) => L.COMMON_TYPOS.has(tok));
    const shouting = raws.filter((t) => t.length >= 3 && t === t.toUpperCase() &&
      /[A-Z]/.test(t) && !OK_CAPS.has(t));
    const bangs = (norm.match(/[!?]{2,}/g) || []).length;
    const ellipsis = (norm.match(/\.{2,}/g) || []).length;
    const emoji = T.countEmoji(norm);
    const elongations = (norm.match(/\b[a-z]*([a-z])\1{2,}[a-z]*\b/gi) || []).length;
    const lowerStarts = sents.filter((s) => /^[a-z]/.test(s)).length;
    const loneLowerI = (norm.match(/(?:^|[^\w'])i(?![\w'])/g) || []).length;
    const noFinalPunct = nSents && !/[.!?]"?$/.test(norm) ? 1 : 0;
    const fragments = sentLens.filter((n) => n > 0 && n <= 4).length;

    const noiseScore =
      slang.total * 1.0 +
      noApos.length * 1.3 +
      typos.length * 1.6 +
      Math.min(shouting.length, 6) * 0.7 +
      bangs * 0.7 + ellipsis * 0.4 + emoji * 0.6 +
      elongations * 1.2 +
      Math.min(lowerStarts, 5) * 0.6 +
      Math.min(loneLowerI, 4) * 1.1 +
      noFinalPunct * 0.3 +
      Math.min(fragments, 4) * 0.35;

    const noiseEvidence = [];
    if (slang.hits.length) noiseEvidence.push('informal register: ' + slang.hits.slice(0, 6).map((h) => `"${h.term}"`).join(', '));
    if (noApos.length) noiseEvidence.push('missing apostrophes: ' + [...new Set(noApos)].slice(0, 5).map((s) => `"${s}"`).join(', '));
    if (typos.length) noiseEvidence.push('misspellings: ' + [...new Set(typos)].slice(0, 5).map((s) => `"${s}"`).join(', '));
    if (shouting.length) noiseEvidence.push(`${shouting.length} all-caps word(s): ` + [...new Set(shouting)].slice(0, 4).map((s) => `"${s}"`).join(', '));
    if (bangs) noiseEvidence.push(`${bangs} run(s) of repeated !/?`);
    if (emoji) noiseEvidence.push(`${emoji} emoji`);
    if (elongations) noiseEvidence.push(`${elongations} stretched word(s) ("sooo")`);
    if (lowerStarts) noiseEvidence.push(`${lowerStarts} sentence(s) start lowercase`);
    if (loneLowerI) noiseEvidence.push(`lowercase "i" used as a pronoun ×${loneLowerI}`);
    if (fragments) noiseEvidence.push(`${fragments} very short fragment(s)`);

    f.humanNoise = feat(ramp(noiseScore, 0, 3.0), noiseScore, noiseEvidence);

    /* ---- 10. Absent personal narrative -------------------------------- */
    if (nWords >= 40) {
      const anecdotes = uniqueMatches(norm, L.ANECDOTE_RE);
      f.anecdoteAbsence = feat(ramp(anecdotes.length, 2.0, 0), anecdotes.length,
        anecdotes.length
          ? [`${anecdotes.length} personal-narrative marker(s): ` + anecdotes.slice(0, 5).map((s) => `"${s}"`).join(', ')]
          : ['no time-anchored personal narrative (no "last week", "my wife", "it arrived"…)']);
      f._anecdotes = anecdotes;
    } else {
      f.anecdoteAbsence = feat(0, 0, [], false);
      f._anecdotes = [];
    }

    /* ---- 11. Nominalisation (formal register) ------------------------- */
    const noms = uniqueMatches(lower, NOMINALIZATION);
    const nomDensity = per100(noms.length);
    f.nominalization = feat(ramp(nomDensity, 1.2, 6.0), nomDensity,
      noms.length ? [`abstract nominalisations: ` + [...new Set(noms)].slice(0, 6).map((s) => `"${s}"`).join(', ')] : []);

    /* ---- 12. Lexical sophistication ----------------------------------- */
    if (nWords >= 25) {
      const longFrac = w.filter((t) => t.length >= 8).length / nWords;
      f.lexicalSophistication = feat(ramp(longFrac, 0.11, 0.26), longFrac,
        [`${Math.round(longFrac * 100)}% of words are 8+ letters (conversational reviews run ~8-12%)`]);
    } else {
      f.lexicalSophistication = feat(0, 0, [], false);
    }

    /* ---- 13. Unmixed sentiment ---------------------------------------- */
    if (nWords >= 55) {
      const negs = uniqueMatches(lower, NEGATIVE_MARKERS);
      const negDensity = per100(negs.length);
      f.unmixedSentiment = feat(ramp(negDensity, 1.5, 0), negDensity,
        negs.length
          ? [`${negs.length} critical/hedging marker(s) present`]
          : ['uniformly positive — no caveat, drawback or hedge anywhere']);
    } else {
      f.unmixedSentiment = feat(0, 0, [], false);
    }

    f._stats = {
      words: nWords,
      sentences: nSents,
      chars: norm.length,
      avgSentence: sentLens.length ? mean(sentLens) : 0
    };

    return f;
  }

  AIRD.features = { extract, NEGATIVE_MARKERS, NOMINALIZATION, OK_CAPS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
