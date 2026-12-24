// Deterministic headline-only prototype; not a factual or semantic classifier.
const categories={
  ai:/\b(?:artificial intelligence|generative ai|ai|machine learning|llm)\b/i,
  workforce:/\b(?:jobs?|careers?|hiring|workforce|employment|layoffs?|reskilling|recruitment)\b/i,
  technology:/\b(?:technology|semiconductors?|robotics|cybersecurity|software|automation|chips?)\b/i,
  economy:/\b(?:economy|economic|investment|funding|wages?|income|opportunities|training)\b/i
};
export function rankArticles(articles){
  return articles.map(article=>{
    const topics=Object.entries(categories).filter(([,pattern])=>pattern.test(article.headline)).map(([name])=>name);
    return {...article,topics,relevance:topics.length};
  }).filter(a=>a.relevance>0).sort((a,b)=>b.relevance-a.relevance||Number(Boolean(b.imageUrl))-Number(Boolean(a.imageUrl))||String(b.detectedAt??'').localeCompare(String(a.detectedAt??'')));
}
