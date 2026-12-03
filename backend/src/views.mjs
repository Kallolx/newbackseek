import { z } from 'zod';
import { sql } from './db.mjs';
import { config } from './config.mjs';

const periods = { '24h': 86400000, '7d': 604800000, '30d': 2592000000, '90d': 7776000000 };
const rank = (rows, limit = 20) => (Array.isArray(rows) ? rows : []).map(row => ({ name: String(row.x ?? row.name ?? row.path ?? ''), count: Number(row.y ?? row.views ?? row.count ?? 0) })).filter(row => row.name && Number.isFinite(row.count)).sort((a, b) => b.count - a.count).slice(0, limit);
const metric = value => Number(typeof value === 'object' && value !== null ? value.value || 0 : value || 0);

export function viewsRoutes(app, { admin, fail }) {
  app.get('/api/admin/views/active', { preHandler: admin }, async req => {
    if (!config.UMAMI_WEBSITE_ID || !config.UMAMI_API_KEY || !config.UMAMI_INTERNAL_URL) return { active: null };
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const response = await fetch(`${config.UMAMI_INTERNAL_URL}/api/websites/${encodeURIComponent(config.UMAMI_WEBSITE_ID)}/active`, {
          headers: { Authorization: `Bearer ${config.UMAMI_API_KEY}` }, signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Analytics responded ${response.status}`);
        const result = await response.json();
        return { active: Number(result.visitors || 0) };
      } finally { clearTimeout(timeout); }
    } catch (error) {
      req.log.warn({ err: error }, 'Live visitor count unavailable');
      return { active: null };
    }
  });
  app.get('/api/admin/views', { preHandler: admin }, async req => {
    const { period } = z.object({ period: z.enum(Object.keys(periods)).default('7d') }).parse(req.query);
    const favoriteRows = await sql`with totals as (select ad_id,count(*)::int as saves from post_favorites group by ad_id)
      select a.id,a.title,a.category_slug,t.saves,
      (select c.href from placements p join cities c on c.id=p.city_id where p.ad_id=a.id and p.published order by c.id limit 1) as city_href,
      (select m.variants from media m where m.ad_id=a.id and m.status='ready' and m.purpose='ad' order by m.created_at,m.id limit 1) as image
      from totals t join ads a on a.id=t.ad_id where a.status='published' order by t.saves desc,a.id desc limit 20`;
    const favoriteLeaders = favoriteRows.map(post => ({ id: String(post.id), title: post.title, saves: post.saves,
      image: post.image?.card?.url || post.image?.thumb?.url || null,
      href: post.city_href ? `${post.city_href}/${post.category_slug}/${post.id}` : null }));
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
        get(`/websites/${website}/metrics?${range}&type=url&limit=2000`),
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
    const posts = ids.length ? await sql`select a.id,a.title,a.category_slug,
      (select c.href from placements p join cities c on c.id=p.city_id where p.ad_id=a.id and p.published order by c.id limit 1) as city_href,
      (select m.variants from media m where m.ad_id=a.id and m.status='ready' and m.purpose='ad' order by m.created_at,m.id limit 1) as image
      from ads a where a.id in ${sql(ids)} and a.status='published'` : [];
    const postById = new Map(posts.map(post => [String(post.id), post]));
    return {
      configured: true, period, active: Number(active.visitors || 0),
      stats: { pageviews: metric(stats.pageviews), visitors: metric(stats.visitors), visits: metric(stats.visits), bounces: metric(stats.bounces) },
      pages: pages.slice(0, 30), referrers: rank(referrers), devices: rank(devices), countries: rank(countries), events: rank(events),
      series: (Array.isArray(series?.pageviews) ? series.pageviews : Array.isArray(series) ? series : [])
        .map(point => ({ time: String(point.x || ''), views: Number(point.y || 0) }))
        .filter(point => point.time && Number.isFinite(point.views)),
      postViews: ids.filter(id => postById.has(id)).map(id => {
        const post = postById.get(id);
        return { id, title: post.title, views: byPost.get(id), image: post.image?.card?.url || post.image?.thumb?.url || null,
          href: post.city_href ? `${post.city_href}/${post.category_slug}/${post.id}` : null };
      }),
      favoriteLeaders,
    };
  });
}
