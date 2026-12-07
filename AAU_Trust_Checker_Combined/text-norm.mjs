// Domain-general text normalisation shared by search, gates and the evidence
// validator. Nothing here knows about a topic: no synonyms such as
// "caffeine = coffee". Only English morphology, spelling variants and
// abbreviations that a text defines itself.

// British -> American spelling (behaviour/behavior, fibre/fiber,
// anaemia/anemia, oestrogen/estrogen, randomised/randomized).
const OUR = 'behaviour|colour|favour|flavour|harbour|honour|humour|labour|neighbour|odour|rumour|tumour|vapour|vigour|rigour|savour|endeavour|armour|parlour';
const RE_WORDS = 'centre|fibre|litre|metre|theatre|calibre|lustre|sombre|spectre|meagre|sabre';
export function usSpelling(text) {
  return String(text || '')
    .replace(new RegExp(`\\b(${OUR})(s|al|ally|ed|ing)?\\b`, 'gi'), (m, w, end = '') => w.slice(0, -3) + 'or' + end)
    .replace(new RegExp(`\\b(${RE_WORDS})(s)?\\b`, 'gi'), (m, w, end = '') => w.slice(0, -2) + 'er' + end)
    .replace(/\b(an|h|p|di|leuk|septic|isch|gyn)ae/gi, '$1e')
    .replace(/\boe(stro|soph|dema)/gi, 'e$1')
    // -isation and -ise verbs (randomised, organisation); not exercise, promise, otherwise, precise.
    .replace(/([a-z]{2,})isation(s?)\b/gi, '$1ization$2')
    .replace(/\b(?![a-z]*(?:prom|prem|exerc|otherw|prec|conc|adv|superv|surpr|enterpr|expert|franch|merchand|wise|rise|noise|poise|cruise|bruise|chemise|vise))([a-z]{3,}(?:al|im|an|gn|er|il|ard|om|at|ys|ar|og|ic|ior|on))is(e|es|ed|ing)\b/gi, '$1iz$2');
}

// Abbreviations a text defines: "intermittent energy restriction (IER)",
// "attention-deficit/hyperactivity disorder (ADHD)". The long form is added
// wherever the abbreviation is used again in the SAME text, so both spellings
// match. Abbreviations are never guessed across texts.
export function abbreviations(text) {
  const map = new Map();
  const re = /((?:[A-Za-z][\w'-]*[\s/-]+){1,7}?[A-Za-z][\w'-]*)\s*\(\s*([A-Za-z][A-Za-z0-9-]{1,9}?)s?\s*\)/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const abbr = m[2], letters = abbr.replace(/[^A-Za-z]/g, '').toLowerCase();
    if (letters.length < 2 || abbr === abbr.toLowerCase()) continue;
    const words = m[1].split(/[\s/-]+/).filter(Boolean);
    // Take the shortest tail of words whose initials spell the letters
    // (allowing small words such as "of"/"and" to be skipped).
    for (let start = words.length - 1; start >= 0; start--) {
      const tail = words.slice(start);
      const initials = tail.filter(w => !/^(?:of|and|the|in|on|for|to|with|a)$/i.test(w)).map(w => w[0].toLowerCase()).join('');
      if (initials === letters) {
        map.set(abbr.toLowerCase(), tail.join(' ').toLowerCase());
        break;
      }
    }
    // Letters taken from inside a word also count ("cardiovascular disease
    // (CVD)", "body mass index (BMI)" already works): every word gives its
    // initial, in order, and may give later letters of itself (pass-8 audit).
    if (!map.has(abbr.toLowerCase())) for (let start = words.length - 1; start >= Math.max(0, words.length - letters.length); start--) {
      const tail = words.slice(start).filter(w => !/^(?:of|and|the|in|on|for|to|with|a)$/i.test(w)).map(w => w.toLowerCase());
      const spells = (wi, li) => {
        if (wi === tail.length) return li === letters.length;
        if (li >= letters.length || tail[wi][0] !== letters[li]) return false;
        // This word gives its initial plus k more letters, in order, from inside it.
        let pos = 0;
        for (let k = li + 1; ; k++) {
          if (spells(wi + 1, k)) return true;
          if (k >= letters.length) return false;
          pos = tail[wi].indexOf(letters[k], pos + 1);
          if (pos < 0) return false;
        }
      };
      if (tail.length >= 2 && spells(0, 0)) { map.set(abbr.toLowerCase(), words.slice(start).join(' ').toLowerCase()); break; }
    }
  }
  return map;
}
// Expand abbreviations defined elsewhere (the paper's title/abstract) in a quote.
export function applyAbbreviations(text, map) {
  let out = String(text || '');
  for (const [abbr, long] of map || []) {
    if (out.toLowerCase().includes(long)) continue;
    out = out.replace(new RegExp(`\\b${abbr.replace(/-/g, '\\-')}s?\\b`, 'gi'), m => `${m} (${long})`);
  }
  return out;
}
export function expandAbbreviations(text) {
  const map = abbreviations(text);
  if (!map.size) return String(text || '');
  let out = String(text || '');
  for (const [abbr, long] of map) {
    out = out.replace(new RegExp(`\\b${abbr.replace(/[-]/g, '\\-')}s?\\b(?!\\s*\\))`, 'gi'), m => `${m} (${long})`);
  }
  return out;
}

// English derivational/inflectional suffixes, longest first. Stripped at most
// twice, normally never below a 4-letter root: autism/autistic -> aut, vaccination/
// vaccine/vaccinated -> vaccin, anxiety/anxious -> anx, hyperactive/
// hyperactivity -> hyperact, depressive/depression -> depress,
// metabolic/metabolism -> metabol.
const SUFFIXES = ['izations', 'ization', 'ational', 'ations', 'istic', 'atory', 'ation', 'ities', 'ments', 'ness', 'ists', 'isms',
  'iety', 'ated', 'ates', 'ions', 'ives', 'ical', 'ally', 'ious', 'ory', 'ity', 'ism', 'ist', 'ion', 'ive', 'ous', 'ate', 'ment', 'ence',
  'ance', 'ing', 'ies', 'ied', 'ic', 'al', 'ed', 'es', 'iv', 'ly'];
// These may leave a 3-letter root (autism/autistic -> aut, taxation/taxes -> tax).
const SHORT_OK = new Set(['iety', 'ation', 'ations', 'istic', 'ism', 'isms', 'ist', 'ists', 'es', 'ed', 'ing']);
export function rootOf(word) {
  let w = String(word || '').toLowerCase().replace(/'s?$/, '');
  if (w.length <= 3) return w;
  for (let pass = 0; pass < 2; pass++) {
    let suffix = SUFFIXES.find(s => w.endsWith(s) && w.length - s.length >= (SHORT_OK.has(s) ? 3 : 4));
    // "-es" only after s/x/z/ch/sh (taxes, boxes); otherwise just "-s" (cases).
    if (suffix === 'es' && !/(?:s|x|z|ch|sh)es$/.test(w)) suffix = pass === 0 ? 's' : null;
    if (!suffix && pass === 0 && /[^sui]s$/.test(w)) suffix = 's'; // eggs, uses (not less, virus, axis)
    if (suffix === 's' && /(?:ss|us|is)$/.test(w)) break;
    if (!suffix || w.length - suffix.length < 3) break;
    w = w.slice(0, -suffix.length);
  }
  // Trailing vowel/y and doubled consonants: anxie/anxi, therapy/therap, stopp/stop.
  w = w.replace(/(?<=[a-z]{3})[eiy]$/, '').replace(/(?<=[a-z]{3})([b-df-hj-np-tv-z])\1$/, '$1');
  return w;
}

// Normalised content words of a text (lower case, US spelling, defined
// abbreviations expanded, hyphenated compounds split).
// English a- adjectives name the same state as their base word.
const A_PREFIX = /\b(asleep|awake|alive|afraid)\b/g;
const A_BASE = {asleep: 'sleep', awake: 'wake', alive: 'live', afraid: 'fear'};
export function normalizedText(text) {
  const map = abbreviations(text);
  let out = usSpelling(expandAbbreviations(text)).toLowerCase().replace(/[‐-―]/g, '-')
    // "fall asleep", "stay awake": the verb adds nothing to the state.
    .replace(/\b(?:fall|falls|fell|falling|fallen|stay|stays|stayed|staying)\s+(?=asleep|awake)/g, '')
    .replace(A_PREFIX, w => A_BASE[w]);
  // A defined abbreviation duplicates its long form: keep only the words.
  for (const abbr of map.keys()) out = out.replace(new RegExp(`\\b${abbr.replace(/-/g, '\\-')}s?\\b`, 'g'), ' ');
  return out;
}
