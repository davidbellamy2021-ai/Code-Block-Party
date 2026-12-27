/* BATCH semantic qualification evidence gate (prototype).
 * Exact/approved-equivalent retrieval is not proof. Reject negative, planned,
 * observed-only, and ambiguous mentions; report original evidence separately.
 * This is deliberately conservative and is not a general language model. */
const GROUPS = [
 ['defect reporting','bug reporting'],
 ['test case design','test case construction'],
 ['requirements traceability','traceability of requirements'],
 ['REST API testing','RESTful API testing'],
 ['regression testing','regression tests'],
 ['user acceptance testing','UAT']
];
export const normalize = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const contains = (text,term) => !!normalize(term)&&(' '+normalize(text)+' ').includes(' '+normalize(term)+' ');
const aliases = term => GROUPS.find(g=>g.some(x=>normalize(x)===normalize(term)))??[term];
const splitClauses = text => String(text??'').split(/[;.!?\n]+|\b(?:but|however|although|whereas)\b/gi).map(x=>x.trim()).filter(Boolean);

function verdict(clause,alias,type) {
  const s=normalize(clause), a=normalize(alias);
  // Negative clauses take precedence over keyword similarity, including skill-list entries.
  const negative = /\b(?:no|not|never|without|lack(?:s|ed|ing)?|unable to|did not|don t|doesn t|didn t|have not|haven t|has not|hasn t)\b/.test(s);
  if (negative) return {state:'uncertain',reason:'negative or limiting context'};
  const speculative = /\b(?:plan(?:s|ned|ning)?|intend(?:s|ed|ing)?|hope(?:s|d)?|will|would|future|upcoming|next quarter|next year|not yet|pending|proposed|aspir(?:e|ing|ation)|learning|training in|studying|interested in|exposure to|observ(?:e|ed|ing|ation)|shadow(?:ed|ing)?|watched|familiar(?:ity)? with|knowledge of)\b/.test(s);
  if(speculative)return {state:'uncertain',reason:'planned, observed, learning, or limited context'};
  if(type==='skill')return {state:'supported',reason:'candidate-listed skill'};
  // An explicit evidence-bearing action is required for narrative evidence.
  if(/\b(?:performed|executed|conducted|completed|designed|developed|implemented|maintained|managed|led|owned|created|built|wrote|validated|verified|tested|ran|supported|delivered|resolved|documented|tracked|analyzed|reviewed|used|applied|implemented|automated|tested|handled|assisted|contributed|participated|coordinated|utilized)\b/.test(s)) {
    // Assistance or participation does not by itself prove independent execution.
    if(/\b(?:assisted|contributed|participated|supported|reviewed)\b/.test(s) && !/\b(?:performed|executed|conducted|completed|designed|developed|implemented|maintained|managed|led|owned|created|built|wrote|validated|verified|tested|ran|used|applied|automated|documented|resolved)\b/.test(s))
      return {state:'uncertain',reason:'scope of contribution unclear'};
    return {state:'supported',reason:'explicit activity statement'};
  }
  return {state:'uncertain',reason:'mention without clear evidence of activity'};
}

export function findEvidence(text,term,type='bullet'){
  const found=[];
  for(const clause of splitClauses(text)){
    for(const alias of aliases(term)){
      if(!contains(clause,alias))continue;
      const decision=verdict(clause,alias,type);
      found.push({alias,clause,exact:normalize(alias)===normalize(term),...decision});
    }
  }
  return found;
}
export function evidenceFor(text,term,type='bullet'){
  const hits=findEvidence(text,term,type);
  return hits.find(h=>h.state==='supported'&&h.exact)?.alias??hits.find(h=>h.state==='supported')?.alias??null;
}
export function qualifyRequirement(term,records){
  const hits=[],uncertain=[];
  for(const record of records){
    const candidates=findEvidence(record.text,term,record.type);
    const confirmed=candidates.filter(h=>h.state==='supported');
    const disputed=candidates.filter(h=>h.state==='uncertain');
    if(confirmed.length && !disputed.length){
      const best=confirmed.find(h=>h.exact)??confirmed[0];
      hits.push({...record,matched:best.alias,exact:best.exact,reason:best.reason});
    }
    if(disputed.length)uncertain.push({id:record.id,text:record.text,reasons:[...new Set(disputed.map(h=>h.reason))]});
  }
  // Contradictions across sources require clarification rather than an automatic pass.
  const conflict=hits.length&&uncertain.length;
  return {term,hits:conflict?[]:hits,status:hits.length&&!conflict?(hits.some(h=>h.exact)?'exact':'equivalent'):'not-evidenced',uncertain:conflict?[...uncertain,...hits.map(h=>({id:h.id,text:h.text,reasons:['conflicting evidence; confirm scope']}))]:uncertain};
}
