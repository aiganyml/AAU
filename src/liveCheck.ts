/**
 * Live mode: the participant asks a question in the chat.
 *
 * 1. answerQuestion() searches OpenAlex (fallback: Crossref) for papers on the
 *    question and writes a ChatGPT-style answer whose statements are sentences
 *    taken from the papers' abstracts, each with a numbered citation.
 * 2. verifyCitations() is what the AAU Trust Checker extension does: it checks
 *    only the cited papers, independently, against Crossref (DOI exists, title
 *    and year match, Retraction Watch notices) and OpenAlex (venue type,
 *    citation count, retraction flag), then assigns a verification priority.
 */

export type LiveClaimId = 1 | 2 | 3 | 4 | 5;
export type LivePriority = "high" | "medium" | "low";

export type Reference = {
  n: LiveClaimId;
  title: string;
  authors: string;
  venue: string;
  year: string;
  doi: string | null;
  url: string;
  abstract: string;
  citedBy: number | null;
  workType: string;
  /** OpenAlex source type: "journal", "repository", "conference", … (null if unknown). */
  sourceType: string | null;
  openalexRetracted: boolean | null;
  provider: "OpenAlex" | "Crossref";
  relevance: number;
};

export type AnswerPoint = { label: string; text: string; ref: LiveClaimId };

export type LiveAnswer = {
  question: string;
  intro: string;
  points: AnswerPoint[];
  closing: string;
  references: Reference[];
};

export type CheckRow = { type: "database" | "match"; ok: boolean | null; text: string };

export type CitationCheck = {
  id: LiveClaimId;
  reference: Reference;
  statement: string;
  priority: LivePriority;
  status: string;
  checks: CheckRow[];
  reasons: string[];
};

const MAX_REFERENCES = 4;
const OPENALEX_KEY = (import.meta as { env?: Record<string, string | undefined> }).env
  ?.VITE_OPENALEX_API_KEY;

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

const STOPWORDS = new Set(
  `a an and are as at be been being but by can could did do does doing for from had has have
  having he her here hers him his how i if in into is it its itself just may me might more most
  my no nor not of off on once only or other our ours out over own same she should so some such
  than that the their theirs them then there these they this those through to too under until up
  very was we were what when where which while who whom why will with would you your yours also
  much many thing things way ways really tell explain know want please give list does affect
  effect effects impact good bad best better important benefit benefits`
    .split(/\s+/)
    .filter(Boolean),
);

export function stem(word: string) {
  return word
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/ies$/, "y")
    .replace(/(ing|ed|es|s)$/, "");
}

export function keyTerms(text: string) {
  const seen = new Set<string>();
  const terms: string[] = [];
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .forEach((word) => {
      if (word.length < 3 || STOPWORDS.has(word)) return;
      const s = stem(word);
      if (!s || seen.has(s)) return;
      seen.add(s);
      terms.push(word);
    });
  return terms;
}

function overlap(terms: string[], text: string) {
  if (terms.length === 0) return 0;
  const words = new Set(text.toLowerCase().split(/[^a-z0-9]+/).map(stem));
  return terms.filter((t) => words.has(stem(t))).length / terms.length;
}

function splitSentences(text: string) {
  return text
    .replace(/([a-z)])\.([A-Z])/g, "$1. $2") // "ingested.Objective" → "ingested. Objective"
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatAuthors(names: string[]) {
  if (names.length === 0) return "Unknown authors";
  return names.length > 3 ? `${names.slice(0, 3).join(", ")}, et al.` : names.join(", ");
}

function normalizeTitle(title: string) {
  return title
    .toLowerCase()
    .replace(/<[^>]+>/g, " ")
    .replace(/^retracted:?\s*/, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function titleSimilarity(a: string, b: string) {
  const x = new Set(normalizeTitle(a));
  const y = new Set(normalizeTitle(b));
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  x.forEach((w) => {
    if (y.has(w)) shared += 1;
  });
  return shared / Math.max(x.size, y.size);
}

// ---------------------------------------------------------------------------
// Searching papers
// ---------------------------------------------------------------------------

type OpenAlexWork = {
  id: string;
  doi: string | null;
  display_name: string | null;
  publication_year: number | null;
  authorships?: Array<{ author?: { display_name?: string } }>;
  primary_location?: {
    landing_page_url?: string | null;
    source?: { display_name?: string; type?: string } | null;
  } | null;
  cited_by_count?: number;
  is_retracted?: boolean;
  type?: string;
  abstract_inverted_index?: Record<string, number[]> | null;
};

function rebuildAbstract(index: Record<string, number[]> | null | undefined) {
  if (!index) return "";
  const words: string[] = [];
  Object.entries(index).forEach(([word, positions]) => {
    positions.forEach((p) => {
      words[p] = word;
    });
  });
  return words.filter(Boolean).join(" ");
}

type Candidate = Omit<Reference, "n">;

async function searchOpenAlex(query: string, terms: string[], signal?: AbortSignal): Promise<Candidate[]> {
  const params = new URLSearchParams({
    search: query,
    filter: "has_abstract:true,type:article|review",
    "per-page": "12",
    select:
      "id,doi,display_name,publication_year,authorships,primary_location,cited_by_count,is_retracted,type,abstract_inverted_index",
  });
  if (OPENALEX_KEY) params.set("api_key", OPENALEX_KEY);
  const response = await fetch(`https://api.openalex.org/works?${params}`, { signal });
  if (!response.ok) throw new Error(`OpenAlex ${response.status}`);
  const data = (await response.json()) as { results?: OpenAlexWork[] };
  return (data.results ?? []).map((work) => {
    const abstract = rebuildAbstract(work.abstract_inverted_index);
    const title = work.display_name ?? "Untitled";
    return {
      title,
      authors: formatAuthors(
        (work.authorships ?? []).map((a) => a.author?.display_name ?? "").filter(Boolean),
      ),
      venue: work.primary_location?.source?.display_name ?? "Venue not listed",
      year: work.publication_year ? String(work.publication_year) : "n.d.",
      doi: work.doi ? work.doi.replace("https://doi.org/", "") : null,
      url: work.doi ?? work.primary_location?.landing_page_url ?? work.id,
      abstract,
      citedBy: work.cited_by_count ?? null,
      workType: work.type ?? "article",
      sourceType: work.primary_location?.source?.type ?? null,
      openalexRetracted: typeof work.is_retracted === "boolean" ? work.is_retracted : null,
      provider: "OpenAlex" as const,
      relevance: overlap(terms, `${title} ${abstract}`),
    };
  });
}

type CrossrefItem = {
  DOI: string;
  title?: string[];
  author?: Array<{ given?: string; family?: string; name?: string }>;
  "container-title"?: string[];
  published?: { "date-parts"?: number[][] };
  "is-referenced-by-count"?: number;
  type?: string;
  abstract?: string;
  "updated-by"?: Array<{ type?: string; label?: string }>;
};

function crossrefYear(item: CrossrefItem) {
  const year = item.published?.["date-parts"]?.[0]?.[0];
  return year ? String(year) : "n.d.";
}

async function searchCrossref(query: string, terms: string[], signal?: AbortSignal): Promise<Candidate[]> {
  const params = new URLSearchParams({
    query,
    rows: "12",
    filter: "type:journal-article,has-abstract:true",
    select: "DOI,title,author,container-title,published,is-referenced-by-count,type,abstract",
  });
  const response = await fetch(`https://api.crossref.org/works?${params}`, { signal });
  if (!response.ok) throw new Error(`Crossref ${response.status}`);
  const data = (await response.json()) as { message?: { items?: CrossrefItem[] } };
  return (data.message?.items ?? []).map((item) => {
    const title = item.title?.[0] ?? "Untitled";
    const abstract = (item.abstract ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return {
      title,
      authors: formatAuthors(
        (item.author ?? [])
          .map((a) => a.name ?? [a.given, a.family].filter(Boolean).join(" "))
          .filter(Boolean),
      ),
      venue: item["container-title"]?.[0] ?? "Venue not listed",
      year: crossrefYear(item),
      doi: item.DOI,
      url: `https://doi.org/${item.DOI}`,
      abstract,
      citedBy: item["is-referenced-by-count"] ?? null,
      workType: item.type ?? "journal-article",
      sourceType: null,
      openalexRetracted: null,
      provider: "Crossref" as const,
      relevance: overlap(terms, `${title} ${abstract}`),
    };
  });
}

function rank(c: Candidate) {
  const citations = c.citedBy ? Math.min(1, Math.log10(c.citedBy + 1) / 3) : 0;
  const review = c.workType === "review" ? 0.1 : 0;
  return c.relevance * 0.65 + citations * 0.25 + review;
}

const FINDING_CUES =
  /\b(found|find|showed?|shown|suggest\w*|indicat\w*|associat\w*|linked|conclu\w*|reduc\w*|improv\w*|increas\w*|decreas\w*|lower\w*|higher|predict\w*|evidence|significant\w*|effective|benefit\w*|related)\b/i;
const METHOD_START =
  /^(this (study|paper|review|article)|the (aim|purpose|objective)|we (aimed|conducted|searched|recruited|used)|methods?|background|objectives?|design|participants|data (were|was))\b/i;
const BOILERPLATE =
  /\b(disclos\w*|conflicts? of interest|copyright|all rights reserved|©|funding|funded by|registration|trial registr\w*|keywords?)\b/i;
const LEADING_LABEL = /^(results?|conclusions?|findings|interpretation|in conclusion|overall|taken together)\s*[:,.-]?\s*/i;

/** Picks the abstract sentence that best states a finding relevant to the question. */
function keyFinding(abstract: string, terms: string[], subject: string[]) {
  const sentences = splitSentences(abstract).filter(
    (s) =>
      s.split(" ").length >= 6 &&
      !BOILERPLATE.test(s) &&
      (subject.length === 0 || overlap(subject, s) > 0),
  );
  if (sentences.length === 0) return null;
  let best = sentences[0];
  let bestScore = -Infinity;
  let bestOverlap = 0;
  sentences.forEach((sentence, index) => {
    const termOverlap = overlap(terms, sentence);
    let score = termOverlap * 3;
    if (FINDING_CUES.test(sentence)) score += 1;
    if (METHOD_START.test(sentence)) score -= 1.5;
    if (LEADING_LABEL.test(sentence)) score += 0.5;
    score += (index / sentences.length) * 0.5; // findings tend to come later
    if (sentence.length > 320) score -= 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = sentence;
      bestOverlap = termOverlap;
    }
  });
  // The quoted sentence must itself be about the question, not just the paper.
  if (bestOverlap < 0.25) return null;
  let text = best.replace(LEADING_LABEL, "");
  text = text.charAt(0).toUpperCase() + text.slice(1);
  if (text.length > 300) text = `${text.slice(0, 297).replace(/\s+\S*$/, "")}…`;
  return text;
}

function pointLabel(c: Candidate) {
  const kind = c.workType === "review" ? "Review" : "Study";
  return `${kind} (${c.year})`;
}

/** Builds a ChatGPT-style answer from real papers, with numbered citations. */
export async function answerQuestion(question: string, signal?: AbortSignal): Promise<LiveAnswer> {
  const terms = keyTerms(question).slice(0, 8);
  const query = terms.join(" ");
  if (!query) {
    return {
      question,
      intro: "I can answer questions about health, science, or research topics. Try asking something like “Does caffeine improve exam performance?”",
      points: [],
      closing: "",
      references: [],
    };
  }

  let candidates: Candidate[];
  try {
    candidates = await searchOpenAlex(query, terms, signal);
    if (candidates.length === 0) candidates = await searchCrossref(query, terms, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    candidates = await searchCrossref(query, terms, signal);
  }

  // The question's main subject: the key term(s) found in the most
  // candidate titles (e.g. "caffeine"). Quoted sentences must mention it.
  const titleWords = candidates.map(
    (c) => new Set(c.title.toLowerCase().split(/[^a-z0-9]+/).map(stem)),
  );
  const titleCount = (t: string) => titleWords.filter((w) => w.has(stem(t))).length;
  const maxCount = Math.max(0, ...terms.map(titleCount));
  const subject = maxCount > 0 ? terms.filter((t) => titleCount(t) === maxCount) : [];

  const seen = new Set<string>();
  const chosen: Array<{ candidate: Candidate; finding: string }> = [];
  for (const candidate of [...candidates].sort((a, b) => rank(b) - rank(a))) {
    if (chosen.length >= MAX_REFERENCES) break;
    if (!candidate.abstract || candidate.relevance < 0.34) continue;
    const key = normalizeTitle(candidate.title).slice(0, 6).join(" ");
    if (seen.has(key)) continue;
    const finding = keyFinding(candidate.abstract, terms, subject);
    if (!finding) continue;
    seen.add(key);
    chosen.push({ candidate, finding });
  }

  if (chosen.length === 0) {
    return {
      question,
      intro: `I couldn't find published research that clearly addresses “${question}”. Try rephrasing your question with more specific terms.`,
      points: [],
      closing: "",
      references: [],
    };
  }

  const references: Reference[] = chosen.map(({ candidate }, index) => ({
    ...candidate,
    n: (index + 1) as LiveClaimId,
  }));
  const points: AnswerPoint[] = references.map((ref, index) => ({
    label: pointLabel(ref),
    text: chosen[index].finding,
    ref: ref.n,
  }));

  return {
    question,
    intro: `Here's what published research says about this:`,
    points,
    closing:
      "Findings depend on the population and how each study was designed, so look at the sources before relying on them.",
    references,
  };
}

// ---------------------------------------------------------------------------
// Extension: verify the cited papers
// ---------------------------------------------------------------------------

type CrossrefLookup =
  | { status: "found"; item: CrossrefItem }
  | { status: "not-found" }
  | { status: "unavailable" };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function lookupDoi(doi: string, signal?: AbortSignal, attempt = 0): Promise<CrossrefLookup> {
  try {
    const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { signal });
    if (response.status === 429 && attempt < 2) {
      await wait(1000 * (attempt + 1));
      return lookupDoi(doi, signal, attempt + 1);
    }
    if (response.status === 404) return { status: "not-found" };
    if (!response.ok) return { status: "unavailable" };
    const data = (await response.json()) as { message: CrossrefItem };
    return { status: "found", item: data.message };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: "unavailable" };
  }
}

const LEVELS: LivePriority[] = ["low", "medium", "high"];
const worst = (a: LivePriority, b: LivePriority) =>
  LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b;

async function verifyReference(ref: Reference, statement: string, signal?: AbortSignal): Promise<CitationCheck> {
  const checks: CheckRow[] = [];
  const reasons: string[] = [];
  let priority: LivePriority = "low";
  const currentYear = new Date().getFullYear();

  // 1. Does the citation exist? (independent registry lookup)
  const lookup: CrossrefLookup = ref.doi ? await lookupDoi(ref.doi, signal) : { status: "not-found" };
  let crossrefRetracted = false;
  if (!ref.doi) {
    checks.push({ type: "database", ok: false, text: "No DOI: citation cannot be confirmed in Crossref" });
    reasons.push("Citation has no DOI");
    priority = "high";
  } else if (lookup.status === "not-found") {
    checks.push({ type: "database", ok: false, text: `DOI ${ref.doi} not found in Crossref` });
    reasons.push("Citation could not be confirmed: possibly incorrect");
    priority = "high";
  } else if (lookup.status === "unavailable") {
    checks.push({ type: "database", ok: null, text: "Crossref unavailable: existence not confirmed" });
    priority = worst(priority, "medium");
  } else {
    const item = lookup.item;
    checks.push({ type: "database", ok: true, text: `DOI confirmed in Crossref: ${ref.doi}` });

    // 2. Do the cited details match the registry?
    const registryTitle = item.title?.[0] ?? "";
    const similarity = titleSimilarity(ref.title, registryTitle);
    const registryYear = crossrefYear(item);
    const yearOk =
      registryYear === "n.d." || ref.year === "n.d." || Math.abs(Number(registryYear) - Number(ref.year)) <= 1;
    if (similarity >= 0.6 && yearOk) {
      checks.push({ type: "database", ok: true, text: "Title and year match the Crossref record" });
    } else {
      checks.push({
        type: "database",
        ok: false,
        text: `Citation details differ from Crossref (“${registryTitle.slice(0, 80)}”, ${registryYear})`,
      });
      reasons.push("Cited title or year does not match the registered paper");
      priority = "high";
    }

    crossrefRetracted =
      (item["updated-by"] ?? []).some((u) => /retract|withdraw/i.test(`${u.type} ${u.label}`)) ||
      /^retracted/i.test(registryTitle);
  }

  // 3. Retraction status (Crossref / Retraction Watch + OpenAlex)
  const retracted = crossrefRetracted || ref.openalexRetracted === true;
  if (retracted) {
    checks.push({ type: "database", ok: false, text: "Retraction notice found: do not rely on this paper" });
    reasons.push("Paper has been retracted");
    priority = "high";
  } else if (lookup.status === "found" || ref.openalexRetracted === false) {
    checks.push({ type: "database", ok: true, text: "No retraction notice (Crossref / Retraction Watch, OpenAlex)" });
  } else {
    checks.push({ type: "database", ok: null, text: "Retraction status not checked" });
  }

  // 4. Venue: peer-reviewed journal or preprint?
  if (ref.sourceType === "repository" || /preprint|posted-content/i.test(ref.workType)) {
    checks.push({ type: "database", ok: false, text: `Preprint/repository (${ref.venue}): not peer-reviewed` });
    reasons.push("Not peer-reviewed");
    priority = worst(priority, "medium");
  } else if (ref.sourceType === "journal" || ref.provider === "Crossref") {
    checks.push({ type: "database", ok: true, text: `Published in a journal: ${ref.venue}` });
  } else {
    checks.push({ type: "database", ok: null, text: `Venue type unclear: ${ref.venue}` });
  }

  // 5. Citation count
  if (ref.citedBy !== null) {
    const few = ref.citedBy < 10 && Number(ref.year) < currentYear - 2;
    checks.push({
      type: "database",
      ok: few ? false : true,
      text: `Cited by ${ref.citedBy.toLocaleString()} other works`,
    });
    if (few) {
      reasons.push("Few other researchers have cited it");
      priority = worst(priority, "medium");
    }
  }

  // 6. Age
  const year = Number(ref.year);
  if (year && year < currentYear - 15) {
    checks.push({ type: "database", ok: false, text: `Published ${year}: newer evidence may exist` });
    reasons.push("Older study");
    priority = worst(priority, "medium");
  }

  // 7. Does the paper say what the answer says, and is it on topic?
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const quoted = norm(ref.abstract).includes(norm(statement.replace(/…$/, "")).slice(0, 60));
  checks.push({
    type: "match",
    ok: quoted,
    text: quoted
      ? "The answer's statement appears in the paper's abstract"
      : "The answer's statement was not found in the abstract",
  });
  const relevancePct = Math.round(ref.relevance * 100);
  checks.push({
    type: "match",
    ok: ref.relevance >= 0.5,
    text: `${relevancePct}% of your question's key terms appear in the paper`,
  });
  if (ref.relevance < 0.5) {
    reasons.push("Paper is only partly about your question");
    priority = worst(priority, "medium");
  }
  if (ref.workType !== "review") {
    reasons.push("Single study: results may not generalize");
  }

  const status =
    priority === "high"
      ? retracted
        ? "Retracted paper"
        : "Citation problem found"
      : priority === "medium"
        ? "Citation verified · some concerns"
        : "Citation verified";

  return { id: ref.n, reference: ref, statement, priority, status, checks, reasons };
}

/** What the extension runs: verify every paper cited in the answer. */
export async function verifyCitations(answer: LiveAnswer, signal?: AbortSignal) {
  // Crossref's public API allows one request at a time, so check papers in turn.
  const results: CitationCheck[] = [];
  for (const ref of answer.references) {
    const statement = answer.points.find((p) => p.ref === ref.n)?.text ?? "";
    results.push(await verifyReference(ref, statement, signal));
  }
  return results;
}
