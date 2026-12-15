// Categories removed from the public directory must also stay out of API
// choices, publishing, and sitemaps, even while historical records remain.
export const RETIRED_CATEGORIES = ['female-escorts'];
export const isPublicCategory = slug => !RETIRED_CATEGORIES.includes(slug);
