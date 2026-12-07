// Report sections 3.1–3.2: A encodes evidence, B encodes checking priority.
// The source/claim evidence rules stay shared; priority never means truth.
export const EVIDENCE_COLORS = [
  {tone:'success',label:'Source found',description:'Preliminary support: at least one listed paper has a quoted result that supports the claim, and none contradicts it. Read the quote; this is not verification.'},
  {tone:'warning',label:'Limited / mixed evidence',description:'The assessed evidence is incomplete or mixed; it does not establish the whole claim.'},
  {tone:'danger',label:'Possible contradiction',description:'An assessed source reports a potentially opposing finding about the claim.'},
  {tone:'neutral',label:'Incomplete / unavailable evidence',description:'Read the exact status: not checked, keyword match only, partially assessed, no sources found, or related papers with no finding on this claim. Grey does not mean false.'},
];
export const PRIORITY_COLORS = [
  {tone:'danger',label:'Check first',description:'Highest checking priority; this does not mean the claim is false.'},
  {tone:'warning',label:'Consider checking',description:'Worth further checking; this does not mean the claim has been supported.'},
  {tone:'success',label:'Source found',description:'Lowest checking priority: at least one listed paper has a quoted result supporting the claim and none contradicts it; not independently verified.'},
  {tone:'neutral',label:'Not checked yet',description:'The claim has not been searched yet; it has no evidence verdict.'},
];
export function evidenceSummary(statuses) {
  return EVIDENCE_COLORS.map(entry=>({...entry,count:statuses.filter(s=>s.tone===entry.tone).length}));
}
export function appendColorLegend(parent,el,badge,view) {
  const details=el('details','color-legend');
  details.append(el('summary','how-ranked',view==='a'?'Evidence colors — what do they mean?':'Priority colors — what do they mean?'));
  const entries=view==='a'?EVIDENCE_COLORS:PRIORITY_COLORS;
  for(const entry of entries){
    const row=el('p','how-text');
    row.append(badge(entry.label,entry.tone),el('span','',` ${entry.description}`));
    details.append(row);
  }
  details.append(el('p','how-text',view==='a'
    ?'Page highlights summarize the entire claim. Paper evidence badges describe one paper, so a grey partially assessed claim can contain a yellow or green paper. Neither a publication record nor a matching DOI proves support.'
    :'Page highlights and the numbered card header show priority. Claim evidence and Paper evidence badges separately show the shared evidence assessment. A yellow priority card can therefore contain grey, yellow or green evidence badges.'));
  parent.append(details);
  return details;
}
