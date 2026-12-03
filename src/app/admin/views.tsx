'use client';

import { useEffect, useState } from 'react';
import { AreaChart } from '@mantine/charts';
import { Button, Group, Paper, SegmentedControl, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core';
import { FiActivity, FiRefreshCw, FiHeart, FiEye, FiUsers, FiImage, FiExternalLink } from 'react-icons/fi';
import { adminApi } from './live-api';
import { EmptyState } from '../../components/page-state';
import styles from './views.module.css';

type Ranked = { name: string; count: number };
type PopularPost = { id: string; title: string; image: string | null; href: string | null; views?: number; saves?: number };
type ViewData = { configured: boolean; active?: number; stats?: { pageviews: number; visitors: number; visits: number; bounces: number }; series?: { time: string; views: number }[]; pages?: Ranked[]; referrers?: Ranked[]; devices?: Ranked[]; countries?: Ranked[]; events?: Ranked[]; postViews?: PopularPost[]; favoriteLeaders: PopularPost[] };
const number = (value: number | undefined) => (value || 0).toLocaleString();
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const actionNames: Record<string, string> = {
  post_card_click: 'Opened a post', phone_reveal: 'Revealed a phone number', phone_click: 'Tapped a phone number',
  email_click: 'Tapped an email address', favorite_added: 'Saved a post', favorite_removed: 'Removed a saved post',
  post_share: 'Shared a post', post_report: 'Reported a post',
};
function readable(value: string) { return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()); }
function pageName(path: string) {
  if (path === '/') return 'Home page';
  if (path === '/browse') return 'Browse locations';
  if (path === '/myaccount/favorites') return 'Saved posts';
  if (path.startsWith('/myaccount')) return 'My account';
  if (path.startsWith('/auth')) return 'Sign in or create account';
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'browse' && parts.length >= 5) {
    const last = parts.at(-1) || '';
    if (/^\d+$/.test(last)) return `Post #${last}`;
    return `${readable(last)} in ${readable(parts.at(-2) || '')}`;
  }
  return readable(parts.at(-1) || path);
}
function countryLabel(code: string) {
  const upper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper) || upper === 'ZZ') return { flag: '🌐', label: 'Unknown country' };
  return { flag: String.fromCodePoint(...[...upper].map(letter => letter.charCodeAt(0) + 127397)), label: regionNames.of(upper) || upper };
}
function trendLabel(time: string, period: string) {
  const parsed = new Date(time.includes('T') ? time : `${time.replace(' ', 'T')}Z`);
  if (Number.isNaN(parsed.getTime())) return time;
  return period === '24h'
    ? parsed.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })
    : parsed.toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

function RankedList({ rows, empty, kind }: { rows: Ranked[]; empty: string; kind: 'pages' | 'actions' | 'referrers' | 'devices' | 'countries' }) {
  const visible = kind === 'actions' ? rows.filter(row => row.name !== 'deployment_check') : rows;
  if (!visible.length) return <Text size="sm" c="dimmed">{empty}</Text>;
  return <div className={styles.ranked}>{visible.map((row, index) => {
    const country = kind === 'countries' ? countryLabel(row.name) : null;
    const label = kind === 'actions' ? actionNames[row.name] || readable(row.name) : kind === 'pages' ? pageName(row.name) : kind === 'countries' ? country?.label : kind === 'devices' ? readable(row.name) : row.name || 'Direct visit';
    return <div className={styles.row} key={row.name + index}><div className={styles.rowHead}>
      {country && <span className={styles.flag} aria-hidden="true">{country.flag}</span>}
      <div className={styles.rowTitle}><Text size="sm" fw={600} lineClamp={1} title={label}>{label}</Text></div>
      <Text size="sm" fw={700}>{number(row.count)}</Text>
    </div></div>;
  })}</div>;
}

function PostCards({ posts, metric, empty }: { posts: PopularPost[]; metric: 'views' | 'saves'; empty: string }) {
  if (!posts.length) return <Text size="sm" c="dimmed">{empty}</Text>;
  return <div className={styles.postGrid}>{posts.slice(0, 10).map(post => {
    const content = <>
      <div className={styles.postImage}>{post.image ? <img src={post.image} alt="" loading="lazy" decoding="async" /> : <FiImage aria-hidden="true" />}</div>
      <div className={styles.postDetails}><Text size="xs" c="dimmed">Post #{post.id}</Text><Text size="sm" fw={700} lineClamp={2}>{post.title}</Text></div>
      <div className={styles.postCount}><strong>{number(post[metric])}</strong><span>{metric}</span></div>
      {post.href && <FiExternalLink className={styles.openIcon} aria-hidden="true" />}
    </>;
    return post.href ? <a className={styles.postCard} key={post.id} href={`https://backpagenew.com${post.href}`} target="_blank" rel="noopener noreferrer" aria-label={`Open post #${post.id}: ${post.title}`}>{content}</a> : <div className={styles.postCard} key={post.id}>{content}</div>;
  })}</div>;
}

export function ViewsCenter() {
  const [period, setPeriod] = useState('7d');
  const [data, setData] = useState<ViewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const result = await adminApi<ViewData>(`/admin/views?period=${period}`);
        if (!cancelled) { setData(result); setError(''); }
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : 'Views could not load.'); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 20000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [period, revision]);
  return <Stack gap="md">
    <Group justify="space-between" align="center"><SegmentedControl value={period} onChange={value => { setLoading(true); setPeriod(value); }} data={[{ label: '24h', value: '24h' }, { label: '7 days', value: '7d' }, { label: '30 days', value: '30d' }, { label: '90 days', value: '90d' }]} size="xs" /><Button size="xs" variant="light" leftSection={<FiRefreshCw />} onClick={() => { setLoading(true); setRevision(value => value + 1); }}>Refresh</Button></Group>
    {error && <EmptyState title="Views could not load" description={error} action="Retry" onAction={() => setRevision(value => value + 1)} />}
    {loading && !data ? <SimpleGrid cols={{ base: 2, md: 4 }}>{[0,1,2,3].map(key => <Paper key={key} withBorder p="md" radius="md"><Skeleton height={15} width="60%" /><Skeleton height={32} mt="sm" /></Paper>)}</SimpleGrid> : data && <>
      {!data.configured && <Paper withBorder p="lg" radius="md"><Title order={3} size="h4">Connect Views</Title><Text size="sm" c="dimmed" mt="xs">Analytics will appear after the website ID and private API key are saved on the VPS. Saved posts below are already tracked.</Text></Paper>}
      {data.configured && <><SimpleGrid cols={{ base: 2, md: 4 }}>
        {[[<FiActivity key="live" />, 'On the site now', data.active], [<FiEye key="views" />, 'Pages opened', data.stats?.pageviews], [<FiUsers key="visitors" />, 'Visitors', data.stats?.visitors], [<FiRefreshCw key="visits" />, 'Visits', data.stats?.visits]].map(([icon, title, value]) => <Paper key={String(title)} withBorder p="md" radius="md"><Group gap="xs"><span className={styles.statIcon}>{icon}</span><Text size="sm" c="dimmed">{title}</Text></Group><Title order={2} mt={6}>{number(value as number)}</Title></Paper>)}
      </SimpleGrid><Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="xs">Page views over time</Title><Text size="xs" c="dimmed" mb="md">Public site visits across the selected dates</Text>{data.series?.length ? <AreaChart h={230} data={data.series.map(point => ({ label: trendLabel(point.time, period), views: point.views }))} dataKey="label" series={[{ name: 'views', color: 'indigo.6' }]} withDots={false} withLegend={false} /> : <Text size="sm" c="dimmed">The trend will appear when page visits are recorded.</Text>}</Paper><SimpleGrid cols={{ base: 1, lg: 2 }}>
        <Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">Most visited pages</Title><RankedList kind="pages" rows={data.pages?.slice(0, 15) || []} empty="Page visits will appear here." /></Paper>
        <Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">Most viewed posts</Title><PostCards posts={data.postViews || []} metric="views" empty="Post views will appear here." /></Paper>
      </SimpleGrid><SimpleGrid cols={{ base: 1, md: 2, xl: 4 }}>
        <Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">What visitors did</Title><RankedList kind="actions" rows={data.events || []} empty="Visitor actions will appear here." /></Paper>
        <Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">Where visitors came from</Title><RankedList kind="referrers" rows={data.referrers || []} empty="Traffic sources will appear here." /></Paper>
        <Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">Devices</Title><RankedList kind="devices" rows={data.devices || []} empty="Device data will appear here." /></Paper>
        <Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">Countries</Title><RankedList kind="countries" rows={data.countries || []} empty="Country data will appear here." /></Paper>
      </SimpleGrid></>}
      <Paper withBorder p="md" radius="md"><Group mb="md" gap="xs"><FiHeart className={styles.heart} /><Title order={3} size="h4">Most saved posts</Title></Group><PostCards posts={data.favoriteLeaders || []} metric="saves" empty="Posts saved by members will appear here." /></Paper>
    </>}
  </Stack>;
}
