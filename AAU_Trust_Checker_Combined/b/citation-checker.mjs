import {openAlexHeaders} from '../openalex-auth.mjs';
// Inspect citation identifiers from the *latest* ChatGPT answer.
// Finding a publication in OpenAlex is not proof that it supports any claim.
const MAX_CITATIONS = 12;
const SKIP_HOSTS = new Set(['chatgpt.com','chat.openai.com','openai.com',
  'github.com','www.github.com','gitlab.com','www.gitlab.com',
  'chromewebstore.google.com']);

function normalizedUrl(raw) {
  try {
    const url = new URL(String(raw || '').trim());
    if (url.protocol !== 'https:' || !url.hostname || url.href.length > 900) return null;
    if (SKIP_HOSTS.has(url.hostname.toLowerCase())) return null;
    return url;
  } catch { return null; }
}
function getDoi(raw) {
  let input = String(raw || '');
  try { input = decodeURIComponent(input); } catch { /* keep undecoded URL */ }
  const match = input.match(/10\.\d{4,9}\/[^\s<>"'?#]+/i);
  if (!match) return null;
  const doi = match[0].replace(/[.,;:)\]}]+$/g, '');
  return doi.length <= 180 && doi.length >= 8 ? doi.toLowerCase() : null;
}
function classifyLink(raw, label = '') {
  const url = normalizedUrl(raw);
  if (!url) return null;
  const doi = getDoi(url.href);
  const openalex = url.hostname === 'openalex.org'
    ? url.pathname.match(/(?:\/works\/|\/)(W\d{6,15})(?:\/|$)/i) : null;
  const pubmed = url.hostname === 'pubmed.ncbi.nlm.nih.gov'
    ? url.pathname.match(/^\/(\d{1,12})(?:\/|$)/) : null;
  return {
    url: url.href,
    label: String(label || '').replace(/\s+/g, ' ').trim().slice(0, 180) || url.hostname,
    doi,
    openalexId: openalex ? openalex[1].toUpperCase() : null,
    pmid: pubmed ? pubmed[1] : null,
  };
}
export function extractCitations(answerText, links = []) {
  const citations = new Map();
  function add(item) {
    if (!item) return;
    const id = item.doi ? 'doi:' + item.doi
      : item.openalexId ? 'openalex:' + item.openalexId
      : item.pmid ? 'pmid:' + item.pmid
      : item.url;
    if (!citations.has(id) && citations.size < MAX_CITATIONS) citations.set(id, { ...item, id });
  }
  // Direct links in the answer, including links wrapped around citation numbers.
  for (const item of links) {
    if (citations.size >= MAX_CITATIONS) break;
    add(classifyLink(item.href, item.label));
  }
  // DOI/URL text written without an HTML link.
  const text = String(answerText || '');
  for (const match of text.matchAll(/https:\/\/[^\s<>\"'\[\]]+/gi)) {
    if (citations.size >= MAX_CITATIONS) break;
    add(classifyLink(match[0].replace(/[.,;)\]}]+$/g, '')));
  }
  // Plain 'doi:10.xxx/yyy' references also count as citations.
  for (const match of text.matchAll(/\b10\.\d{4,9}\/[^\s<>"'?#]+/gi)) {
    if (citations.size >= MAX_CITATIONS) break;
    const doi = getDoi(match[0]);
    if (doi) add(classifyLink('https://doi.org/' + doi, 'DOI: ' + doi));
  }
  return [...citations.values()];
}

function normalizedWork(work) {
  return {
    title: String(work.display_name || 'Untitled publication').slice(0, 300),
    year: work.publication_year ?? null,
    authors: (work.authorships || []).slice(0, 3).map(x => x.author?.display_name).filter(Boolean).join(', '),
    venue: work.primary_location?.source?.display_name || 'Publication venue unavailable',
    doi: work.doi || '',
    url: typeof work.id === 'string' && /^https:\/\/openalex\.org\/W\d+$/.test(work.id)
      ? work.id : '',
    retracted: work.is_retracted === true
  };
}
function lookupPath(citation) {
  if (citation.doi) return 'doi:' + encodeURI(citation.doi);
  if (citation.openalexId) return citation.openalexId;
  if (citation.pmid) return 'pmid:' + citation.pmid;
  return null;
}
export async function verifyCitationMetadata(citation, fetchImpl = fetch) {
  const path = lookupPath(citation);
  if (!path) {
    return {
      status: 'unchecked',
      explanation: 'External URL detected, but it has no DOI, PubMed ID, or OpenAlex work ID. This URL was not checked and its contents may be unrelated to the claim.'
    };
  }
  try {
    const res = await fetchImpl('https://api.openalex.org/works/' + path, {
      headers: await openAlexHeaders(), credentials:'omit', redirect:'error'
    });
    if (res.status === 404) return {
      status: 'not_indexed',
      explanation: 'No matching publication was found in OpenAlex. This does not prove the citation is fake.'
    };
    if (!res.ok) return {
      status: 'lookup_failed',
      explanation: 'OpenAlex lookup did not succeed (HTTP ' + res.status + '). Try again later.'
    };
    const work = normalizedWork(await res.json());
    if (work.retracted) return {
      status: 'retracted',
      record: work,
      explanation: 'OpenAlex flags this publication as retracted. Do not rely on it without investigating the retraction.'
    };
    // DOI/PMID lookup confirms a catalog record, never the correctness of AI claims.
    return {
      status: 'found',
      record: work,
      explanation: 'Matching publication metadata found in OpenAlex. The source URL and the paper’s support for the claim have NOT been independently verified.'
    };
  } catch {
    return {
      status: 'lookup_failed',
      explanation: 'Could not reach the OpenAlex API. The citation remains unverified.'
    };
  }
}
export function citationLabel(result) {
  switch(result?.status) {
    case 'found': return {label:'Publication found', tone:'success'};
    case 'retracted': return {label:'Retracted publication', tone:'danger'};
    case 'not_indexed': return {label:'Not found in OpenAlex', tone:'warning'};
    case 'lookup_failed': return {label:'Lookup unavailable', tone:'neutral'};
    default: return {label:'Link not verified', tone:'neutral'};
  }
}

