export type ListingSearchParams = Record<string, string | string[] | undefined>;

export function listingQuery(params: ListingSearchParams = {}) {
  const value = Array.isArray(params.page) ? params.page[0] : params.page;
  const page = value && /^\d+$/.test(value) ? Number(value) : 1;
  const q = Array.isArray(params.q) ? params.q[0] : params.q;
  return { page: Number.isSafeInteger(page) && page >= 1 && page <= 10000 ? page : 1, search: (q || '').trim().slice(0, 120) };
}

export function listingHref(path: string, page: number, search = '') {
  const query = new URLSearchParams();
  if (page > 1) query.set('page', String(page));
  if (search) query.set('q', search);
  return path + (query.size ? '?' + query.toString() : '');
}
