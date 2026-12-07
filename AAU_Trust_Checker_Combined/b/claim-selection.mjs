import {claimSubject,populationScope} from '../research-context.mjs';
import {claimOutcomes} from '../evidence-outcomes.mjs';
// Claim selection: which sentences become claims, and which get checked first.
// DECISIONS.md D29–D31, with the shared research-context/outcome helpers.
// Both concepts import this module to select exactly the same claims.
//
//  1. Filter out non-claims   (advice, personal suggestions, greetings, lead-ins)
//  2. Score check-worthiness  (numbers, cause-and-effect, comparisons, studies…)
//  3. Cover the whole answer  (score every sentence; take the best from each part)

// ---------- 1. Clean up and filter ----------

const LEADING_EMOJI = /^[\p{Extended_Pictographic}☀-➿️‍\s]+/u;
const INTERJECTION = /^(?:yes|no|sure|absolutely|definitely|great question|good question|great|of course|okay|ok)\b[!.,:]*\s*/i;
// "But here's the catch: …", "But there's one important condition: …"
const LEAD_IN = /^(?:but |and |so )?(?:here(?:'|’)s|there(?:'|’)s|this is)\b[^:]{0,60}:\s*/i;

const NOT_A_CLAIM = [
  // Instructions and tips ("Avoid caffeine…", "Keep the bedroom dark…")
  /^(?:avoid|keep|try|maintain|limit|aim|make sure|start|stop|don(?:'|’)t|do not|remember|consider|set|plan|create|go to|take|use|choose|turn|put|drink|eat|skip|stick|protect|prioriti[sz]e|establish|follow|talk|ask|seek|see a|check|let|give|allow|schedule|get (?:at least|enough|some|more|outside|\d)|reduce your|increase your|wake up|go to bed|participate|engage|replace|swap|add|include|pair|opt for|switch)\b/i,
  // "For maximum heart-health benefits, use avocado…", "If you're sensitive, try…"
  /^(?:for (?:maximum|best|optimal|better|the best|most|extra)[^,]{0,60},|if you(?:'|’)re[^,]{0,60},|if you [^,]{0,60},)\s*(?:use|eat|drink|try|choose|aim|limit|avoid|keep|stop|start|consider|replace|swap|get|take|add)\b/i,
  // Timing tips under a label ("Early afternoon: May be okay…", "Evening: Best avoided…")
  /^(?:may be (?:okay|ok|fine|acceptable)|best avoided|generally (?:the )?best|(?:the )?best (?:time|choice|option)|ideal for|recommended)\b|\bdepending on your\b/i,
  // Offers and questions back to the user ("I can help you figure out…")
  /^(?:I can|I(?:'|’)ll|I will|I(?:'|’)m happy|let me know|would you like|do you|if you(?:'|’)d like|one question)\b/i,
  // "Exercise regularly…", "Sleep more…" (but not "Exercise improves…")
  /^(?:exercise|sleep|rest|study|walk|nap|stretch|meditate)\s+(?:regularly|more|less|early|earlier|well|enough|daily|every|at|before|in the|for at)\b/i,
  // Personal suggestions and opinions
  /\b(?:I(?:'|’)d|I would|I recommend|I suggest|I think|I believe|for you,|you should|you might want|you may want|you could try|my suggestion|feel free)\b/i,
  /^(?:you|we) (?:must|should|need to|have to|can try)\b/i,
  // Lead-ins and summaries
  /^(?:here(?:'|’)s|here are|in short|in summary|overall|to sum up|let me|in conclusion|the bottom line|bottom line)\b/i,
  // Made-up examples ("For example, a student who…")
  /^(?:imagine|say you|suppose)\b/i,
  /\b(?:should(?: not)?|must(?: not)?|ought to)\s+(?:replace|use|take|avoid|consult|seek|eat|drink|try|be used)\b/i,
  // Editing / grammar tips are instructions, not research claims, even when a
  // quoted example contains topical words such as "health" or "affect".
  /^(?:после\s+(?:do|does|did)\b|говорим\s+|используй\s+(?:слово|форму|глагол)\b|правильно\s+(?:сказать|писать)\b)/i,
  /^(?:after\s+(?:do|does|did)\b|(?:use|say|write)\s+(?:the\s+)?(?:word|verb|phrase)\b|the\s+correct\s+(?:word|form)\b)/i,
];

export function cleanClaim(sentence) {
  let text = String(sentence || '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 2; i++) {
    text = text.replace(LEADING_EMOJI, '').replace(INTERJECTION, '').replace(LEADING_EMOJI, '').replace(LEAD_IN, '').replace(/^[—–-]+\s*/, '').trim();
  }
  // Emoji right after a list label: "🧠 Better focus:" -> "Better focus:"
  return text.replace(/^[\p{Extended_Pictographic}️‍]+\s*/u, '').trim();
}

// The part after a short "Label:" prefix ("Better focus: A quiet morning…").
function body(text) {
  const m = text.match(/^([^:]{2,40}):\s+(.+)$/);
  return m && !/[.!?]/.test(m[1]) ? m[2] : text;
}

// Skip instructions and commentary about using/testing the extension.
 // These may contain words like "concept" or "mind", but research on those
 // words is not evidence about a GitHub PR or a button on this screen.
const HOW_TO_STEPS = /^(?:\s*(?:\d+[.)]\s*)?)(?:скачай|загрузи|открой|нажми|выбери|удали|установи|обнови|перезапусти|проверь|перейди|скопируй|распакуй|запусти|вернись|кликни|настрой|отправь|добавь|поставь|скачайте|нажмите|установите|обновите|зайдите)(?=\s|[.,:!?]|$)/iu;
const CHAT_PROGRESS = /^(?:(?:я|мы)\s+)?(?:посмотрел[аи]?|проверил[аи]?|исправил[аи]?|обновил[аи]?|добавил[аи]?|протестировал[аи]?|нашл[аи]?\s+ошибк)(?:\s|[.,:!?]|$)/iu;
const PROJECT_STATUS = /(?:\b(?:concept\s*[ab]|PR\s*#?\d+|AAU Trust Checker|check this answer|show in answer|load unpacked|chrome:\/\/extensions|download zip|github|evidence map|verification priority)\b|концепт[а-яё]*|расширени[а-яё]*|скриншот[а-яё]*|подсветк[а-яё]*|кнопк[а-яё]*|ветк[а-яё]*|пулл.?реквест[а-яё]*)/iu;
// Preserve genuine empirical HCI claims, e.g. "A controlled study found that
// interface highlighting improved source checking for 150 participants."
const RESEARCH_CONTEXT = /\b(?:study|studies|experiment|trial|participants|controlled|survey|meta-analysis|randomized|peer-reviewed)\b|исследовани[а-яё]*|эксперимент[а-яё]*|участник[а-яё]*|опрос[а-яё]*|рецензируем[а-яё]*/iu;

export function isCheckable(text) {
  if (text.length < 25 || /[?:]$/.test(text)) return false;
  if (/^\d{1,2}[.)]\s/.test(text)) return false; // numbered heading
  // Table rows with a ratio or number label ("5:2: Reduced calories on 2 days…").
  if (/^\d+(?:\s*[:/–-]\s*\d+)+\s*:/.test(text)) return false;
  if (/^(?:DOI\s*:?\s*)?10\.\d{4,9}\/\S+[.!?]?$/i.test(text) || /^https?:\/\/\S+$/i.test(text)) return false;
  const b = body(text);
  // Keep measured empirical examples, but never promote a hypothetical
  // student scenario merely because it includes numbers.
  if(/^(?:for example|for instance|e\.g\.)(?=\s|,|$)/i.test(b)){
    const empirical=b.replace(/^(?:for example|for instance|e\.g\.)[,\s]*/i,'');
    if(!/\d/.test(empirical) || /\b(?:imagine|suppose|a student who|if you|say you)\b/i.test(empirical))return false;
    return isCheckable(empirical);
  }
  if (HOW_TO_STEPS.test(text) || CHAT_PROGRESS.test(text)) return false;
  // Fragments under a label ("Morning (7–11 AM): Generally the best time.")
  // have no verb and no subject; there is nothing to look up.
  if (b !== text && b.split(/\s+/).length < 6 && !/\b(?:is|are|was|were|has|have|can|may|will|does|do|\w+(?:s|ed))\b/i.test(b.replace(/\b(?:times?|hours?|days?|minutes?|years?|this|its|less|unless)\b/gi,''))) return false;
  // Project status and on-screen UI instructions are not scholarly evidence
  // claims. An actual research result about interfaces remains checkable.
  if (PROJECT_STATUS.test(text) && !RESEARCH_CONTEXT.test(text)) return false;
  return !NOT_A_CLAIM.some(rule => rule.test(text) || rule.test(b));
}

// ---------- 2. Check-worthiness ----------

const SIGNALS = [
  { re: /\d|\b(?:percent|half|twice|double|one in|majority)\b/i, points: 0.25, why: 'numbers or statistics' },
  { re: /\b(?:improv\w*|reduc\w*|increas\w*|lower\w*|rais\w*|caus\w*|prevent\w*|strengthen\w*|regulat\w*|boost\w*|enhanc\w*|disrupt\w*|lead(?:s)? to|result(?:s)? in|risk\w*|linked|associated|affect\w*|impair\w*|protect\w*|support\w*|(?:good|bad|beneficial|harmful) for|helps? (?:you )?(?:\w+ )?(?:regulate|reduce|improve|prevent|manage))\b/i, points: 0.2, why: 'cause and effect' },
  { re: /\b(?:more|less|fewer|better|worse|higher|lower|greater|stronger|weaker)\b.{0,40}\bthan\b|\b(?:most|least|best|worst)\b/i, points: 0.15, why: 'comparison' },
  { re: /\b(?:study|studies|research\w*|meta-analys\w*|trial|survey|published|evidence|scientists|according to)\b|\b(?:19|20)\d{2}\b/i, points: 0.15, why: 'refers to research' },
  { re: /\b(?:always|never|all|every|everyone|guarantee\w*|proven|definitely|completely|isn(?:'|’)t healthy|is essential|matters much more)\b/i, points: 0.1, why: 'strong or absolute wording' },
];

export function checkWorthiness(text) {
  let score = 0.2;
  const reasons = [];
  for (const s of SIGNALS) if (s.re.test(text)) { score += s.points; reasons.push(s.why); }
  if (/\b(?:you|your)\b/i.test(text) && !reasons.includes('refers to research') && !reasons.includes('cause and effect')) score -= 0.1; // personal framing
  if (/\b(?:really|super|so much|amazing|great)\b/i.test(text)) score -= 0.05; // chatty wording
  return { score: Math.max(0, Math.min(1, +score.toFixed(3))), reasons };
}

// Relevance to the user's question: same formula as importanceScore() in priority.mjs (D5).
const STOP = new Set(('a an and are as at be been being but by can could did do does for from had has have how if in into is it its may might more most of on or our should so than that the their them then there these they this those to too was were what when where which while who why will with would you your about also both each other some such very just only much many make makes made help helps get gets').split(' '));
function words(text) {
  return (String(text || '').toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [])
    .map(w => w.replace(/'s$/, '').replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, ''))
    .filter(w => w.length > 2 && !STOP.has(w));
}
export function relevance(claim, question) {
  const q = [...new Set(words(question))];
  if (!q.length) return 0.5;
  const c = new Set(words(claim));
  return +(0.5 + 0.4 * (q.filter(w => c.has(w)).length / q.length) + (/\d/.test(claim) ? 0.1 : 0)).toFixed(3);
}

// ---------- 3. Whole answer, best from each part ----------

// Only strip an explicit source-chip count, e.g. "NHLBI, NIH +1".
// An optional count made ordinary short sentences look like source labels.
// Bare citation elements are removed structurally by the page reader.
const TRAILING_CHIP = /([.!?])\s+[A-Z][\w ,&()'’-]{0,40}\s*\+\d+\s*$/;

// blocks: text of each paragraph / list item / table row, in page order.
// parts:  same length; which part of the answer each block is in (headings and lists start new parts).
export function candidateClaims(blocks, parts = [], max = 30) {
  const out = [];
  (blocks || []).forEach((raw, i) => {
    let text = String(raw || '').replace(/\s+/g, ' ').trim();
    for (let k = 0; k < 2; k++) text = text.replace(TRAILING_CHIP, '$1').trim();
    const sentences = text.split(/(?<=[.!?])\s+(?=[\p{Extended_Pictographic}\p{Lu}“"‘(])/u)
      .reduce((items, sentence) => {
        // A citation abbreviation before its year is not a sentence boundary.
        // Merge before filtering, otherwise the short author fragment is lost.
        if (items.length && /\bet\s+al\.$/i.test(items.at(-1)) && /^\(?\d{4}\)?\b/.test(sentence))
          items[items.length - 1] += ' ' + sentence;
        else items.push(sentence);
        return items;
      }, []);
    for (const sentence of sentences) {
      const claim = cleanClaim(sentence);
      if (!isCheckable(claim) || out.some(c => c.text === claim)) continue;
      out.push({ text: claim, part: parts[i] ?? 0, order: out.length, worth: checkWorthiness(claim) });
    }
  });
  return out.slice(0, max);
}

// Which claims to search automatically (limit = 8), most useful first.
export function nearDuplicateClaim(a,b) {
  if(populationScope(a)!==populationScope(b))return false;
  // Deliberately lexical: preserve new outcomes, populations, numbers,
  // negation and opposing directions rather than guessing semantic identity.
  const qualifiers=text=>(text.toLowerCase().match(/\d+(?:\.\d+)?|\b(?:not|no|never|always|every|all|increas\w*|decreas\w*|reduc\w*|lower\w*|rais\w*)\b/g)||[]).join('|');
  if(qualifiers(a)!==qualifiers(b))return false;
  const subject=text=>words(claimSubject(text)).filter(w=>!['regular','consistent','adequate'].includes(w)).sort().join('|');
  if(!subject(a)&&!subject(b)){
    // Neither sentence has a clear subject (timeline items, compound subjects):
    // one that repeats almost every content word of the other is a duplicate.
    const first=new Set(words(a)),second=new Set(words(b));
    const shared=[...first].filter(w=>second.has(w)).length;
    return Math.min(first.size,second.size)>=4 && shared/Math.min(first.size,second.size)>=0.8;
  }
  if(!subject(a)||subject(a)!==subject(b))return false;
  const outcomes=text=>[...claimOutcomes(text)].sort().join('|');
  if(!outcomes(a)||outcomes(a)!==outcomes(b))return false;
  const first=new Set(words(a)),second=new Set(words(b));
  const intersection=[...first].filter(w=>second.has(w)).length;
  return intersection/(first.size+second.size-intersection)>=0.65;
}

// Exact contiguous display span only. Never drop uncertainty, negation,
// quantities, populations or trailing limitations just to shorten a mark.
// The complete original claim remains the research/cache/card identity.
export function highlightFragment(claim) {
  const original=String(claim||'');
  let span=original.replace(/^(?:for example|for instance|e\.g\.)[,\s]*/i,'');
  const label=span.match(/^[^.!?:]{2,40}:\s+(.+)$/);
  if(label)span=label[1];
  const attribution=span.match(/^(.{1,180}?)\b(?:found|shows?|reported|suggests?)\s+that\s+(.+)$/i);
  // Dated/quantified attributions are part of the empirical claim.
  if(attribution && !/\d/.test(attribution[1]) && /\b(?:research|studies|meta-analyses|trials)\b/i.test(attribution[1]))span=attribution[2];
  return span.length>=25 && original.includes(span) ? span : original;
}

// Selected claims get consecutive display numbers in answer order. Others
// follow afterward, so an individual reveal never renumbers the selected set.
export function claimNumber(claims,selected,claim){
  const chosen=new Set(selected);
  const ordered=[...claims.filter(c=>chosen.has(c)),...claims.filter(c=>!chosen.has(c))];
  return ordered.indexOf(claim)+1;
}
export function numberBadge(number){
  return String(number);
}

// Keep original numbers even when intervening candidates are not selected.
// An explicit Show in answer request may reveal one additional candidate.
export function selectedHighlightItems(items,selected,requestedNumber=null) {
  const chosen=new Set(selected);
  const ordered=items.slice().sort((a,b)=>a.number-b.number).map(item=>item.claim);
  return items.filter(item=>chosen.has(item.claim)||item.number===requestedNumber)
    .map(item=>({...item,displayNumber:claimNumber(ordered,selected,item.claim),highlightText:highlightFragment(item.claim)}));
}

export function selectClaimsForSearch(candidates, question, limit = 8, minWorth = 0.3) {
  // Short answers need a focus set too: five candidates produce at most three
  // automatic checks; answers up to ten candidates also stay at three.
  // Longer answers still have a hard maximum of eight.
  const budget=Math.min(limit,candidates.length<=10?3:Math.max(3,Math.ceil(candidates.length/2)));
  const focusWeight=c=> /\b(?:benefits? vary|effects? vary|depends? on|depending on|can vary|may vary)\b/i.test(c.text)
    && !c.worth.reasons.includes('numbers or statistics') && !c.worth.reasons.includes('refers to research') ? 0.65 : 1;
  const scored = candidates
    .filter(c => c.worth.score >= minWorth)
    .map(c => ({ ...c, value: +(c.worth.score * relevance(c.text, question) * focusWeight(c)).toFixed(3) }))
    .sort((a, b) => b.value - a.value || a.order - b.order);
  const chosen = [];
  const repeated=c=>chosen.some(previous=>nearDuplicateClaim(c.text,previous.text));
  // First pass: the best claim from each part of the answer, best parts first.
  const seenParts = new Set();
  for (const c of scored) {
    if (chosen.length >= budget) break;
    if (!seenParts.has(c.part) && !repeated(c)) { seenParts.add(c.part); chosen.push(c); }
  }
  // Second pass: fill the remaining places by score.
  for (const c of scored) {
    if (chosen.length >= budget) break;
    if (!chosen.includes(c) && !repeated(c)) chosen.push(c);
  }
  return chosen.map(c => c.text);
}



