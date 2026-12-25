// Himalayas provider adapter. No API key or upstream record is exposed to browser code.
// Terms: https://himalayas.app/terms (API users), https://himalayas.app/api
const ORIGIN = 'https://himalayas.app';
const own = (value) => typeof value === 'string' ? value.trim() : '';
const strings = (value) => Array.isArray(value) ? [...new Set(value.map(own).filter(Boolean))] : [];
const num = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const utc = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0
  && value < 1e11 ? value : null;
function sourceUrl(value) {
  if (typeof value !== 'string' || value !== value.trim()) return null;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && u.hostname === 'himalayas.app' && !u.username && !u.password
      && !u.port && /^\/companies\/[^/]+\/jobs\/[^/]+\/?$/.test(u.pathname) ? value : null;
  } catch { return null; }
}
export function normalizeHimalayasJob(raw, { now = Date.now() / 1000 } = {}) {
  if (!raw || typeof raw !== 'object') return { job: null, reason: 'invalid_record' };
  const guid = sourceUrl(raw.guid), apply = sourceUrl(raw.applicationLink);
  const title = own(raw.title), company = own(raw.companyName), expiry = utc(raw.expiryDate);
  if (!guid || !apply || !title || !company) return { job: null, reason: 'missing_identity_or_apply_link' };
  if (expiry === null) return { job: null, reason: 'unknown_expiry' };
  if (expiry <= now) return { job: null, reason: 'expired' };
  const locations = strings(raw.locationRestrictions);
  const min = num(raw.minSalary), max = num(raw.maxSalary);
  const currency = /^[A-Z]{3}$/.test(own(raw.currency)) ? raw.currency : null;
  const period = own(raw.salaryPeriod).toLowerCase();
  const validRange = !(min !== null && max !== null && min > max);
  const salary = validRange && currency && ['annual','monthly','weekly','daily','hourly'].includes(period)
    && (min !== null || max !== null) ? { min, max, currency, period } : null;
  const us = locations.some(x => ['united states','united states of america','us','usa','worldwide'].includes(x.toLowerCase()));
  return { job: {
    id: 'himalayas:' + guid, provider: 'Himalayas', sourceUrl: guid,
    applyUrl: apply, // MUST remain exactly what the API provides, including its attribution parameters.
    title, company, companySlug: own(raw.companySlug) || null,
    excerpt: own(raw.excerpt), employmentType: own(raw.employmentType) || null,
    seniority: strings(raw.seniority), categories: strings(raw.categories),
    parentCategories: strings(raw.parentCategories), locations,
    usEligibility: us ? 'country_included' : locations.length ? 'country_not_listed' : 'unknown',
    stateEligibility: 'unverified', // country inclusion does not prove eligibility in all 50 states.
    salary, sixFigureAnnualUSD: !!(salary && salary.currency === 'USD' && salary.period === 'annual'
      && salary.min !== null && salary.min >= 100000),
    postedAt: utc(raw.pubDate), expiresAt: expiry, openStatus: 'unexpired_provider_record'
  }, reason: null };
}
export function normalizeHimalayasPage(payload, { now = Date.now() / 1000, seen = new Set() } = {}) {
  if (!payload || !Array.isArray(payload.jobs)) throw new TypeError('Invalid Himalayas response: jobs array missing');
  const jobs = [], rejected = { invalid_record: 0, missing_identity_or_apply_link: 0, unknown_expiry: 0, expired: 0, duplicate: 0 };
  for (const raw of payload.jobs) {
    const result = normalizeHimalayasJob(raw, { now });
    if (!result.job) { rejected[result.reason] += 1; continue; }
    if (seen.has(result.job.id)) { rejected.duplicate++; continue; }
    seen.add(result.job.id);
    jobs.push(result.job);
  }
  return { jobs, rejected, providerReportedTotal: Number.isSafeInteger(payload.totalCount) && payload.totalCount >= 0 ? payload.totalCount : null,
    updatedAt: utc(payload.updatedAt), nextCursor: typeof payload.nextCursor === 'string' && payload.nextCursor ? payload.nextCursor : null };
}
export function searchUrl({ q = '', page = 1, sort = 'recent', country = 'US' } = {}) {
  if (!Number.isSafeInteger(page) || page < 1) throw new RangeError('Invalid page');
  if (!/^[A-Z]{2}$/.test(country)) throw new RangeError('Invalid country');
  if (!['recent','salaryDesc'].includes(sort)) throw new RangeError('Invalid sort');
  if (typeof q !== 'string' || q.length > 150) throw new RangeError('Invalid search text');
  const url = new URL('/jobs/api/search', ORIGIN);
  url.searchParams.set('country', country); url.searchParams.set('page', String(page));
  url.searchParams.set('sort', sort); if (q.trim()) url.searchParams.set('q', q.trim());
  return url;
}
export class HimalayasError extends Error {
  constructor(status, retryAfter = null) {
    super('Himalayas request failed (HTTP ' + status + ')');
    this.name = 'HimalayasError'; this.status = status; this.retryAfter = retryAfter;
  }
}
export async function fetchHimalayasSearch(params, { fetchImpl = fetch, apiKey, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
  const response = await fetchImpl(searchUrl(params), { headers, signal, redirect: 'error' });
  if (!response.ok) throw new HimalayasError(response.status, response.headers.get('retry-after'));
  return response.json();
}
export async function checkHimalayasOpen(source, { fetchImpl = fetch, apiKey, signal } = {}) {
  if (!sourceUrl(source)) throw new TypeError('Invalid Himalayas source URL');
  const sourcePath = new URL(source).pathname;
  const headers = { Accept: 'application/json' };
  if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
  const response = await fetchImpl(new URL('/jobs/api' + sourcePath, ORIGIN), { headers, signal, redirect: 'error' });
  if (response.status === 410) return { status: 'closed' };
  if (response.status === 404) return { status: 'not_found' };
  if (!response.ok) throw new HimalayasError(response.status, response.headers.get('retry-after'));
  const raw = (await response.json()).job;
  if (!raw || raw.guid !== source) throw new TypeError('Unexpected Himalayas status response');
  return { status: 'open', job: normalizeHimalayasJob(raw).job };
}
