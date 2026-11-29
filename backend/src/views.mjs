import { z } from 'zod';
import { sql } from './db.mjs';
import { config } from './config.mjs';

const periods = { '24h': 86400000, '7d': 604800000, '30d': 2592000000, '90d': 7776000000 };
const rank = (rows, limit = 20) => (Array.isArray(rows) ? rows : []).map(row => ({ name: String(row.x ?? row.name ?? row.path ?? ''), count: Number(row.y ?? row.views ?? row.count ?? 0) })).filter(row => row.name && Number.isFinite(row.count)).sort((a, b) => b.count - a.count).slice(0, limit);

export function viewsRoutes(app, { admin, fail }) {
  app.get('/api/admin/views', { preHandler: admin }, async req => {
    const { period } = z.object({ period: z.enum(Object.keys(periods)).default('7d') }).parse(req.query);
    const favoriteLeaders = await sql`select a.id,a.title,count(*)::int as saves from post_favorites f join ads a on a.id=f.ad_id where a.status='published' group by a.id,a.title order by saves desc,a.id desc limit 20`;
    if (!config.UMAMI_WEBSITE_ID || !config.UMAMI_API_KEY || !config.UMAMI_INTERNAL_URL) return { configured: false, period, favoriteLeaders };
    const startAt = Date.now() - periods[period];
    const endAt = Date.now();
    const root = `${config.UMAMI_INTERNAL_URL}/api`;
    const website = encodeURIComponent(config.UMAMI_WEBSITE_ID);
    const range = `startAt=${startAt}&endAt=${endAt}`;
    async function get(path) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5500);
      try {
        const response = await fetch(root + path, { headers: { Authorization: `Bearer ${config.UMAMI_API_KEY}` }, signal: controller.signal });
        if (!response.ok) throw new Error(`Analytics responded ${response.status}`);
        return await response.json();
      } finally { clearTimeout(timeout); }
    }
    let active, stats, paths, referrers, devices, countries, events, series;
    try {
      [active, stats, paths] = await Promise.all([
        get(`/websites/${website}/active`),
        get(`/websites/${website}/stats?${range}`),
        get(`/websites/${website}/metrics?${range}&type=path&limit=2000`),
      ]);
    } catch (error) {
      req.log.warn({ err: error }, 'Views analytics unavailable');
      throw fail(503, 'Views are temporarily unavailable. Check the analytics service.');
    }
    [referrers, devices, countries, events, series] = await Promise.all([
      get(`/websites/${website}/metrics?${range}&type=referrer&limit=20`),
      get(`/websites/${website}/metrics?${range}&type=device&limit=10`),
      get(`/websites/${website}/metrics?${range}&type=country&limit=20`),
      get(`/websites/${website}/metrics?${range}&type=event&limit=20`),
      get(`/websites/${website}/pageviews?${range}&unit=${period === '24h' ? 'hour' : 'day'}`),
    ].map(async request => { try { return await request; } catch { return []; } }));
    const pages = rank(paths, 2000);
    const byPost = new Map();
    for (const page of pages) {
      const match = page.name.match(/^\/browse\/(?:[^/]+\/){4,}(\d+)\/?$/);
      if (match) byPost.set(match[1], (byPost.get(match[1]) || 0) + page.count);
    }
    const ids = [...byPost.keys()].sort((a, b) => byPost.get(b) - byPost.get(a)).slice(0, 20);
    const posts = ids.length ? await sql`select id,title from ads where id in ${sql(ids)} and status='published'` : [];
    const titles = new Map(posts.map(post => [String(post.id), post.title]));
    return {
      configured: true, period, active: Number(active.visitors || 0),
      stats: { pageviews: Number(stats.pageviews || 0), visitors: Number(stats.visitors || 0), visits: Number(stats.visits || 0), bounces: Number(stats.bounces || 0) },
      pages: pages.slice(0, 30), referrers: rank(referrers), devices: rank(devices), countries: rank(countries), events: rank(events),
      series: Array.isArray(series) ? series : [],
      postViews: ids.map(id => ({ id, title: titles.get(id) || `Post #${id}`, views: byPost.get(id) })),
      favoriteLeaders,
    };
  });
}
