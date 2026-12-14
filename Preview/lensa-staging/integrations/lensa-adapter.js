// Code Block Party — Lensa response normalization (no credentials or network calls).
// Input: documented Lensa response { job_adverts: [...] }.
// Output: stable provider-independent job objects for the UI.
export function normalizeLensaResponse(payload) {
  if (!payload || !Array.isArray(payload.job_adverts)) {
    throw new TypeError("Expected Lensa response with a job_adverts array");
  }
  const seen = new Set();
  return payload.job_adverts.flatMap((advert) => {
    if (!advert || typeof advert !== "object") return [];
    const id = String(advert.unique_id ?? "").trim();
    if (!id || seen.has(id)) return [];
    seen.add(id);
    const title = String(advert.cleaned_job_title ?? "").trim();
    const company = String(advert.company ?? "").trim();
    const city = String(advert.city ?? "").trim();
    const state = String(advert.state ?? "").trim();
    const rawUrl = String(advert.incoming_click_url ?? "").trim();
    let applyUrl = null;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") applyUrl = parsed.href;
    } catch { /* Invalid URLs are never used as links. */ }
    return [{
      id: "lensa:" + id,
      source: "lensa",
      title,
      company,
      location: [city, state].filter(Boolean).join(", "),
      description: String(advert.description_digest ?? "").trim(),
      applyUrl,
      // Revenue data is not shown to applicants and is not a guaranteed payout.
      revenuePerClick: advert.revenue_per_click ?? null
    }];
  });
}
