'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Group, Paper, SegmentedControl, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core';
import { FiActivity, FiRefreshCw, FiHeart, FiEye, FiMousePointer } from 'react-icons/fi';
import { adminApi } from './live-api';
import { EmptyState } from '../../components/page-state';
import styles from './views.module.css';

type Ranked = { name: string; count: number };
type ViewData = { configured: boolean; active?: number; stats?: { pageviews: number; visitors: number; visits: number; bounces: number }; pages?: Ranked[]; referrers?: Ranked[]; devices?: Ranked[]; countries?: Ranked[]; events?: Ranked[]; postViews?: { id: string; title: string; views: number }[]; favoriteLeaders: { id: string; title: string; saves: number }[] };
const number = (value: number | undefined) => (value || 0).toLocaleString();

function RankedList({ rows, empty }: { rows: Ranked[]; empty: string }) {
  if (!rows.length) return <Text size="sm" c="dimmed">{empty}</Text>;
  const highest = Math.max(1, rows[0].count);
  return <div className={styles.ranked}>{rows.map((row, index) => <div className={styles.row} key={row.name + index}><div className={styles.rowHead}><Text size="sm" lineClamp={1} title={row.name}>{row.name}</Text><Text size="sm" fw={700}>{number(row.count)}</Text></div><div className={styles.track}><span style={{ width: `${Math.max(3, row.count / highest * 100)}%` }} /></div></div>)}</div>;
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
      {!data.configured && <Paper withBorder p="lg" radius="md"><Title order={3} size="h4">Connect Views</Title><Text size="sm" c="dimmed" mt="xs">Umami is ready to connect after its website ID and private API key are saved on the VPS. Favorites below are already stored in BackpageNew.</Text></Paper>}
      {data.configured && <><SimpleGrid cols={{ base: 2, md: 4 }}>
        {[[<FiActivity key="live" />, 'Live now', data.active], [<FiEye key="views" />, 'Page views', data.stats?.pageviews], [<FiMousePointer key="visitors" />, 'Visitors', data.stats?.visitors], [<FiRefreshCw key="visits" />, 'Visits', data.stats?.visits]].map(([icon, title, value]) => <Paper key={String(title)} withBorder p="md" radius="md"><Group gap="xs"><span className={styles.statIcon}>{icon}</span><Text size="sm" c="dimmed">{title}</Text></Group><Title order={2} mt={6}>{number(value as number)}</Title></Paper>)}
      </SimpleGrid><SimpleGrid cols={{ base: 1, lg: 2 }}>
        <Paper withBorder p="md" radius="md"><Group justify="space-between" mb="md"><Title order={3} size="h4">Most visited pages</Title><Badge variant="light">URLs</Badge></Group><RankedList rows={data.pages?.slice(0, 15) || []} empty="Page views will appear after visitors open the site." /></Paper>
        <Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">Most viewed posts</Title><RankedList rows={(data.postViews || []).map(post => ({ name: `#${post.id} · ${post.title}`, count: post.views }))} empty="Post views will appear here." /></Paper>
      </SimpleGrid><SimpleGrid cols={{ base: 1, md: 2, xl: 4 }}>
        {([['Clicks and actions', data.events], ['Referrers', data.referrers], ['Devices', data.devices], ['Countries', data.countries]] as const).map(([title, rows]) => <Paper key={title} withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">{title}</Title><RankedList rows={rows || []} empty="No data yet." /></Paper>)}
      </SimpleGrid></>}
      <Paper withBorder p="md" radius="md"><Group mb="md" gap="xs"><FiHeart className={styles.heart} /><Title order={3} size="h4">Most saved posts</Title></Group><RankedList rows={(data.favoriteLeaders || []).map(post => ({ name: `#${post.id} · ${post.title}`, count: Number(post.saves) }))} empty="Posts saved by members will appear here." /></Paper>
    </>}
  </Stack>;
}
