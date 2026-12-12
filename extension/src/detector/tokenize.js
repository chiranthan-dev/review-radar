/* AI Review Detector — tokenization utilities.
 * Plain script (no ES modules) so it can be listed directly in a MV3
 * content_scripts array. Everything hangs off the AIRD namespace. */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});

  const EMOJI_RE = /[\u203C-\u3299\u{1F000}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}]/gu;
  const APOS = /[\u2019\u02BC\u055A]/g;

  /** Normalise smart quotes/whitespace but PRESERVE dashes — dash usage is a feature. */
  function normalize(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(APOS, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u00A0/g, ' ')
      .trim();
  }

  /* Abbreviations that must not end a sentence. */
  const ABBREV = new Set([
    'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'inc', 'ltd',
    'co', 'approx', 'est', 'fig', 'no', 'oz', 'lb', 'lbs', 'ft', 'in', 'cm', 'mm',
    'kg', 'hr', 'hrs', 'min', 'sec', 'i.e', 'e.g', 'u.s', 'a.m', 'p.m',
    'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sept', 'sep', 'oct', 'nov', 'dec',
    'vol', 'pp', 'ea', 'pkg', 'qty', 'ref', 'dept', 'gen', 'ver'
  ]);

  /** Sentence splitter tuned for review prose (handles "3.5 in.", "e.g.", "!!!"). */
  function sentences(text) {
    const t = normalize(text);
    if (!t) return [];
    const out = [];
    let buf = '';
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      buf += ch;
      if (ch === '\n') {
        // A hard line break in a review acts as a sentence boundary.
        if (buf.trim()) { out.push(buf.trim()); buf = ''; }
        continue;
      }
      if (ch !== '.' && ch !== '!' && ch !== '?') continue;

      // Swallow runs like "!!!" or "?!" into the same terminator.
      while (i + 1 < t.length && '.!?'.includes(t[i + 1])) { buf += t[++i]; }

      const next = t[i + 1];
      const nextNonSpace = t.slice(i + 1).match(/\S/);
      if (next !== undefined && next !== ' ' && next !== '\n') continue; // "3.5", "u.s.a"
      if (!nextNonSpace) { out.push(buf.trim()); buf = ''; break; }

      if (ch === '.') {
        const lastWord = (buf.slice(0, -1).match(/([A-Za-z.]+)$/) || [, ''])[1].toLowerCase();
        if (ABBREV.has(lastWord)) continue;
        if (/^\d+$/.test(lastWord)) continue;          // "1. Sturdy" list marker
        if (lastWord.length === 1 && lastWord !== 'i') continue; // initials: "J. Smith"
      }
      // Require the following sentence to start plausibly (upper, digit, quote, emoji).
      if (nextNonSpace && /^[a-z]/.test(nextNonSpace[0]) && ch === '.') continue;

      out.push(buf.trim());
      buf = '';
    }
    if (buf.trim()) out.push(buf.trim());
    return out.filter(Boolean);
  }

  /** Word tokens: keeps internal apostrophes and hyphens, drops pure punctuation. */
  function words(text) {
    const t = normalize(text).toLowerCase();
    const m = t.match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g);
    return m || [];
  }

  /** Raw (case-preserving) word tokens — needed for capitalisation features. */
  function rawWords(text) {
    const m = normalize(text).match(/[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*/g);
    return m || [];
  }

  function ngrams(arr, n) {
    const out = [];
    for (let i = 0; i + n <= arr.length; i++) out.push(arr.slice(i, i + n).join(' '));
    return out;
  }

  function countMatches(text, re) {
    const m = text.match(re);
    return m ? m.length : 0;
  }

  function countEmoji(text) {
    EMOJI_RE.lastIndex = 0;
    return countMatches(text, EMOJI_RE);
  }

  /** Rough syllable count — used for readability-style uniformity checks. */
  function syllables(word) {
    const w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 0;
    if (w.length <= 3) return 1;
    const groups = w
      .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
      .replace(/^y/, '')
      .match(/[aeiouy]{1,2}/g);
    return groups ? groups.length : 1;
  }

  function mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }
  function stdev(a) {
    if (a.length < 2) return 0;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / (a.length - 1));
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function clamp01(v) { return clamp(v, 0, 1); }

  /** Map a raw measurement onto 0..1 between `lo` (=0) and `hi` (=1). */
  function ramp(v, lo, hi) {
    if (hi === lo) return v >= hi ? 1 : 0;
    return clamp01((v - lo) / (hi - lo));
  }

  AIRD.tokenize = {
    normalize, sentences, words, rawWords, ngrams,
    countMatches, countEmoji, syllables,
    mean, stdev, clamp, clamp01, ramp, EMOJI_RE
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
