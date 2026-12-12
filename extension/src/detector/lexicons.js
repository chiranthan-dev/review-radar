/* AI Review Detector — lexicons.
 *
 * Sources / rationale for the LLM-marker lists:
 *  - Liang et al. 2024, "Mapping the Increasing Use of LLMs in Scientific Papers"
 *    (arXiv:2404.01268) — measured post-ChatGPT frequency surges for a specific
 *    adjective/adverb set ("intricate", "meticulous", "notably", "commendable").
 *  - Juzek & Ward 2025, "Why Does ChatGPT 'Delve' So Much?" — LLM lexical overuse
 *    traced back to RLHF preference data.
 *  - Kobak et al. 2024, "Delving into ChatGPT usage in academic writing" —
 *    excess-word-frequency methodology.
 *  - Marketing-register terms ("game-changer", "elevate", "must-have") are the
 *    review-domain analogue: they dominate LLM-written promotional copy.
 *
 * WEIGHTS: 1.0 = strong / rare in genuine reviews, 0.5 = moderate,
 * 0.25 = weak (common in human reviews too, so it only matters in aggregate).
 */
(function (root) {
  'use strict';
  const AIRD = (root.AIRD = root.AIRD || {});

  /* ---------------- LLM-favoured vocabulary --------------------------- */
  const AI_TERMS = {
    // --- Tier A: strong markers, rare in organic consumer reviews ---
    'game-changer': 1.0, 'game changer': 1.0, 'a testament to': 1.0,
    'testament to the': 1.0, 'elevate your': 1.0, 'elevates your': 1.0,
    'seamlessly integrates': 1.0, 'seamless integration': 0.9,
    'look no further': 1.0, 'leaves much to be desired': 1.0,
    'delve': 1.0, 'delving': 1.0, 'myriad': 0.9, 'plethora': 1.0,
    'nestled': 1.0, 'unparalleled': 1.0, 'second to none': 0.9,
    'stands out from the crowd': 1.0, 'the perfect blend': 1.0,
    'perfect blend of': 1.0, 'ticks all the boxes': 0.9,
    'a breeze': 0.8, 'is a breeze': 0.9, 'with ease': 0.5,
    'in conclusion': 1.0, 'to sum up': 0.9, 'all in all': 0.5,
    'boasts a': 0.9, 'boasts an': 0.9, 'boasting': 0.8,
    'exceeded my expectations': 0.7, 'exceeds expectations': 0.7,
    'aesthetically pleasing': 0.9, 'visually appealing': 0.8,
    'meticulous': 0.9, 'meticulously': 0.9, 'intricate': 0.8,
    'commendable': 1.0, 'noteworthy': 0.8, 'realm of': 0.9,
    'in the realm': 1.0, 'when it comes to': 0.5, 'navigating the': 0.8,
    'a wide array': 0.8, 'wide array of': 0.8, 'an array of': 0.6,
    'underscores': 0.9, 'underscoring': 0.9, 'showcasing': 0.8,
    'showcases': 0.7, 'epitome': 0.9, 'quintessential': 0.9,
    'hassle-free': 0.7, 'effortless': 0.6, 'effortlessly': 0.7,
    'transformative': 0.9, 'holistic': 0.8, 'synergy': 0.9,
    'leverage': 0.7, 'robust': 0.6, 'streamlined': 0.7,
    'a must-have': 0.7, 'must-have for': 0.8, 'go-to': 0.4,
    'peace of mind': 0.5, 'worth every penny': 0.5,
    'bang for your buck': 0.35, 'value for money': 0.4,

    // --- Tier B: moderate; LLM-frequent but plausible in human reviews ---
    'top-notch': 0.5, 'sleek design': 0.7, 'sleek': 0.45,
    'sturdy construction': 0.6, 'solid construction': 0.45,
    'premium feel': 0.6, 'premium quality': 0.5,
    'user-friendly': 0.55, 'intuitive': 0.45, 'versatile': 0.5,
    'attention to detail': 0.6, 'well worth': 0.35,
    'highly recommend': 0.3, 'would highly recommend': 0.4,
    'i highly recommend': 0.4, 'impressive': 0.3, 'impressed with': 0.25,
    'vibrant': 0.45, 'ergonomic': 0.4,
    'durable': 0.3, 'durability': 0.35, 'longevity': 0.5,
    'overall,': 0.5, 'overall, i': 0.55, 'notably': 0.6,
    'furthermore': 0.9, 'moreover': 0.9, 'additionally': 0.6,
    'that said,': 0.4, 'in terms of': 0.4,
    'ensuring': 0.5, 'ensures that': 0.5, 'allowing for': 0.5,
    'making it ideal': 0.8, 'making it perfect': 0.8, 'making it a': 0.6,
    'ideal for those': 0.8, 'perfect for those': 0.7,
    'whether you': 0.7, "whether you're": 0.8,
    'if you are looking for': 0.7, "if you're looking for": 0.6,
    'i recently purchased': 0.8, 'i recently bought': 0.7,
    'this product': 0.35, 'the product': 0.3, 'this item': 0.25,
    'one of the standout': 1.0, 'standout feature': 0.9,
    'a great addition': 0.6, 'great addition to': 0.6,
    'does not disappoint': 0.6, "doesn't disappoint": 0.55,
    'lives up to': 0.4,
    'pros and cons': 0.4, 'well-made': 0.35,
    'reliable': 0.3, 'consistently': 0.35, 'seamless': 0.6,
    'enhance': 0.5, 'enhances': 0.55, 'enhanced': 0.4,
    'optimal': 0.5, 'maximize': 0.4, 'significantly': 0.35,
    'remarkably': 0.6, 'exceptionally': 0.55,
    'undoubtedly': 0.6, 'genuinely': 0.35,
    'a joy to use': 0.7, 'pleasure to use': 0.6,
    'cannot fault': 0.6,
    'superb': 0.4, 'outstanding': 0.4, 'stellar': 0.5, 'flawless': 0.45,
    'immaculate': 0.6, 'pristine': 0.5,
    'i appreciate': 0.4, 'i particularly': 0.6, 'particularly impressed': 0.9,
    'what i love most': 0.6, 'what really stands out': 0.9,
    'the only downside': 0.5, 'the only drawback': 0.6,
    'minor gripe': 0.5, 'minor nitpick': 0.5,
    'for the price point': 0.5, 'price point': 0.4,
    'without a hitch': 0.5, 'right out of the box': 0.3
  };

  /* Rhetorical templates LLMs reach for. Regex + weight + human-readable reason. */
  const AI_PATTERNS = [
    {
      id: 'not-only-but-also', w: 1.0,
      re: /\bnot only\b[^.!?]{2,60}\bbut (?:also|it)\b/gi,
      why: '"Not only … but also" — a balanced-clause construction LLMs strongly favour'
    },
    {
      id: 'not-just-its', w: 1.0,
      re: /\b(?:it'?s|this is|these are) not (?:just|merely|only)\b[^.!?]{2,60}?,\s*(?:it'?s|they'?re|this is)\b/gi,
      why: '"It\'s not just X, it\'s Y" antithesis — a signature LLM rhetorical frame'
    },
    {
      id: 'whether-or', w: 0.85,
      re: /\bwhether you(?:'re| are)?\b[^.!?]{2,70}\bor\b/gi,
      why: '"Whether you\'re X or Y" audience-addressing template'
    },
    {
      id: 'from-to-sweep', w: 0.6,
      re: /\bfrom\b [^.!?,]{2,35} \bto\b [^.!?,]{2,35}[,.]/gi,
      why: '"From X to Y" sweeping-range construction'
    },
    {
      id: 'what-sets-apart', w: 1.0,
      re: /\bwhat (?:sets|makes|really sets)\b[^.!?]{2,50}\b(?:apart|special|stand out)\b/gi,
      why: '"What sets this apart…" — formulaic LLM pivot sentence'
    },
    {
      id: 'in-summary', w: 0.9,
      re: /\b(?:in (?:summary|conclusion|closing)|to conclude|in short,|to sum (?:it )?up)\b/gi,
      why: 'Essay-style summary connective — real reviews rarely have a formal conclusion'
    },
    {
      id: 'formal-connective', w: 0.75,
      re: /\b(?:furthermore|moreover|additionally|in addition,|consequently|nevertheless)\b/gi,
      why: 'Formal academic connective, uncommon in conversational review register'
    },
    {
      id: 'one-of-the', w: 0.6,
      re: /\bone of the (?:standout|most impressive|key|main|biggest) (?:features|aspects|things|benefits)\b/gi,
      why: '"One of the standout features…" enumeration frame'
    },
    {
      id: 'i-must-say', w: 0.5,
      re: /\bi must (?:say|admit)\b/gi,
      why: '"I must say" — stock LLM interjection'
    },
    {
      id: 'md-formatting', w: 0.7,
      re: /(?:^|\n)\s*(?:\*\*[^*\n]{2,40}\*\*|#{1,4} \S)/g,
      why: 'Markdown heading / bold formatting — an artefact of pasted LLM output'
    },
    {
      id: 'pros-cons', w: 0.6,
      re: /(?:^|\n)\s*(?:pros?\s*:|cons?\s*:)/gi,
      why: 'Explicit Pros:/Cons: sectioning — structured report format'
    },
    {
      id: 'bullet-list', w: 0.45,
      re: /(?:^|\n)\s*(?:[-*•]|\d+\.)\s+\S/g,
      why: 'Bulleted or numbered list structure'
    },
    {
      id: 'labelled-verdict', w: 0.5,
      re: /\b(?:rating|verdict|bottom line|final thoughts?)\s*:/gi,
      why: '"Bottom line:" / "Verdict:" labelled section'
    },
    {
      id: 'adverb-tricolon', w: 0.7,
      re: /\b\w+ly\b,? \b\w+ly\b,? and \b\w+ly\b/gi,
      why: 'Tricolon of adverbs — characteristic LLM cadence'
    },
    {
      id: 'adj-triple', w: 0.55,
      re: /\b(\w+), (\w+), and (\w+) [a-z]+\b/g,
      why: 'Three-adjective stack before a noun — rule-of-three cadence'
    }
  ];

  /* ---------------- Human-noise markers -------------------------------- */
  /* These EXONERATE a review. LLM output is fluent, punctuated and typo-free;
     genuine consumer reviews are messy, clipped and informal. */
  const HUMAN_SLANG = {
    'lol': 1.0, 'lmao': 1.0, 'meh': 1.0, 'yeah': 0.7, 'yep': 0.9, 'nope': 0.9,
    'nah': 1.0, 'gonna': 0.9, 'wanna': 0.9, 'kinda': 1.0, 'sorta': 1.0,
    'gotta': 0.9, 'tbh': 1.0, 'imo': 1.0, 'imho': 1.0, 'fyi': 0.5,
    'btw': 0.8, 'smh': 1.0, 'ugh': 1.0, 'wtf': 1.0, 'omg': 0.9, 'oof': 1.0,
    'dang': 0.9, 'darn': 0.9, 'heck': 0.8, 'crap': 0.9, 'sucks': 0.9,
    'junk': 0.7, 'garbage': 0.6, 'ripoff': 0.9, 'bucks': 0.8,
    'cheapo': 1.0, 'wonky': 1.0, 'janky': 1.0, 'iffy': 1.0,
    'fiddly': 0.9, 'clunky': 0.7, 'pricey': 0.6, 'legit': 0.9,
    'anyway': 0.7, 'anyways': 1.0, 'whatever': 0.7, 'honestly': 0.4,
    'seriously': 0.5, 'basically': 0.4,
    'stuff': 0.7, 'thingy': 1.0, 'okay': 0.5, 'oh well': 0.9,
    'edit': 0.8, 'ps': 0.8, 'returned': 0.6, 'refund': 0.7,
    'seller': 0.5, 'warranty': 0.4, 'defective': 0.6,
    'broke': 0.6, 'died': 0.7, 'stopped working': 0.7
  };

  /* Contractions typed without the apostrophe — strong human-typing signal. */
  const MISSING_APOSTROPHE = /\b(?:dont|doesnt|didnt|cant|wont|wouldnt|couldnt|shouldnt|isnt|arent|wasnt|werent|hasnt|havent|hadnt|ive|im|ill|youre|youve|theyre|theyve|thats|whats|theres|heres|lets|aint)\b/gi;

  /* High-frequency misspellings; presence is near-proof of human authorship. */
  const COMMON_TYPOS = new Set([
    'recieve', 'recieved', 'seperate', 'definately', 'definatly', 'occured',
    'untill', 'alot', 'accomodate', 'begining', 'beleive', 'calender',
    'collegue', 'concious', 'existance', 'foriegn', 'goverment',
    'grammer', 'gaurd', 'harrass', 'independant', 'liesure', 'maintainance',
    'neccessary', 'noticable', 'occassion', 'occurence', 'persistant',
    'posession', 'prefered', 'priviledge', 'publically', 'realy', 'refered',
    'religous', 'remeber', 'sence', 'succesful', 'supercede',
    'suprise', 'tommorow', 'truely', 'unfortunatly', 'wierd', 'writting',
    'thier', 'teh', 'adn', 'hte', 'jsut', 'taht', 'wich',
    'wtih', 'woudl', 'coudl', 'shoudl', 'becuase', 'becasue', 'quility',
    'qulaity', 'produt', 'prodcut', 'delevery', 'deliverd', 'purchace',
    'bougth', 'payed', 'excelent', 'confortable', 'comfy'
  ]);

  /* Vague evaluative adjectives — praise with no concrete referent. */
  const GENERIC_PRAISE = new Set([
    'great', 'good', 'nice', 'amazing', 'awesome', 'perfect', 'excellent',
    'fantastic', 'wonderful', 'beautiful', 'lovely', 'quality', 'solid',
    'sturdy', 'durable', 'comfortable', 'stylish', 'elegant', 'modern',
    'practical', 'convenient', 'efficient', 'effective', 'impressive',
    'reliable', 'versatile', 'attractive', 'pleasant', 'satisfying',
    'incredible', 'superb', 'outstanding', 'exceptional', 'remarkable',
    'brilliant', 'terrific', 'delightful', 'charming', 'gorgeous',
    'well-made', 'well-built', 'high-quality', 'top-quality', 'premium'
  ]);

  /* Units and specificity anchors — humans cite concrete, checkable detail.
   *
   * NOTE: digits only, deliberately. Humans type "6 months" and "$24"; LLMs
   * tend to spell numbers out ("approximately three months"). Matching only
   * numerals therefore preserves a genuine register difference rather than
   * washing it out. */
  const SPECIFICITY_RE = new RegExp(
    '(?:' +
    '\\$\\s?\\d+(?:\\.\\d+)?' +
    '|\\b\\d+(?:\\.\\d+)?\\s?(?:%|percent)\\b' +
    '|\\b\\d+(?:\\.\\d+)?\\s?(?:mm|cm|m|in|inch|inches|ft|feet|foot|yd|yard|mi|mile|miles|km)\\b' +
    '|\\b\\d+(?:\\.\\d+)?\\s?(?:lb|lbs|pound|pounds|oz|ounce|ounces|g|gram|grams|gsm|kg|ml|l|liter|litre|liters|litres|gal|gallon|quart|qt|cup|cups|tsp|tbsp)\\b' +
    '|\\b\\d+(?:\\.\\d+)?\\s?(?:gb|tb|mb|kb|mhz|ghz|mah|wh|w|watt|watts|v|volt|volts|amp|amps|db|hz|khz|fps|mp|px|dpi|ppi|rpm|mph|kph|psi|lumen|lumens|btu|iso|k)\\b' +
    '|\\b(?:iso|dpi|ppi|rpm|psi|mah|fps)\\s?\\d{2,}\\b' +
    '|\\b\\d+\\s?(?:x|by)\\s?\\d+\\b' +
    '|\\b\\d+\\s?(?:second|sec|minute|min|hour|hr|day|week|month|year)s?\\b' +
    '|\\b\\d+[-\\s]?(?:year|month|week|day)[-\\s]?old\\b' +
    '|\\b(?:jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s?\\d{1,2},?\\s?\\d{4}\\b' +
    '|\\b\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}\\b' +
    '|\\b[A-Z]{2,}[-\\s]?\\d{2,}[A-Z0-9-]*\\b' +
    '|\\b\\d+[-\\s]?(?:pack|count|ct|piece|pc|pcs|set|star|stars)\\b' +
    '|\\bsize\\s+\\d+' +
    '|\\bmodel\\s+\\S+' +
    '|\\bversion\\s+\\d' +
    '|\\b\\d{3,}\\b' +                                    // bare large numbers: "1600", "8000"
    ')', 'gi');

  /* First-person episodic narrative — a specific thing that happened to the
   * writer. Generic LLM promotional copy describes the product, not an event. */
  const ANECDOTE_RE = /\b(?:yesterday|last (?:week|month|year|night|summer|winter|christmas)|this morning|a (?:few|couple) (?:of )?(?:days|weeks|months|years) ago|after (?:about )?\d+ (?:days|weeks|months|years)|when i (?:got|opened|unboxed|tried|first|received)|my (?:wife|husband|son|daughter|kid|kids|mom|dad|mother|father|dog|cat|partner|roommate|grandma|grandpa|brother|sister|friend|neighbou?r|boss|coworker)|i (?:ordered|returned|contacted|emailed|called|complained|swapped|replaced|measured|weighed|tested|compared)|i had to|i ended up|i figured|i noticed|it arrived|showed up|came in|turns out|for my|so far so good|update:|edit:)\b/gi;

  AIRD.lexicons = {
    AI_TERMS, AI_PATTERNS, HUMAN_SLANG, MISSING_APOSTROPHE,
    COMMON_TYPOS, GENERIC_PRAISE, SPECIFICITY_RE, ANECDOTE_RE
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
