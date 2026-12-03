'use client';

import { AreaChart } from '@mantine/charts';
import { Avatar, Badge, Button, Group, Paper, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core';
import { FiArrowRight, FiCheckCircle, FiEye, FiFileText, FiFlag, FiMapPin, FiPauseCircle, FiShield, FiUserPlus, FiUsers } from 'react-icons/fi';
import { EmptyState } from '../../components/page-state';
import styles from './admin.module.css';

type Destination = 'Views' | 'Ads' | 'Users' | 'Reports' | 'Verification';
export type OverviewSummary = {
  counts: {
    users: number; active_users: number; suspended_users: number; verified_users: number; new_users_7d: number; new_users_today: number;
    ads: number; published: number; pending: number; paused: number; new_ads_7d: number; new_ads_today: number; placements: number;
    media: number; reports: number; verifications: number;
  };
  daily: { day: string; ads: number; users: number }[];
  recentAds: { id: string; title: string; status: string; category_slug: string; created_at: string; owner: string; target: string | null; destination_count: number; image: string | null }[];
  recentUsers: { id: string; username: string; email: string; status: string; created_at: string; email_verified: boolean; verified: boolean; ad_count: number }[];
};
export type OverviewTraffic = { configured: boolean; stats?: { pageviews: number; visitors: number; visits: number }; active?: number };

const compact = (value?: number) => Number(value || 0).toLocaleString('en', { notation: value && value >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 });
const date = (value: string) => new Date(value).toLocaleDateString('en', { month: 'short', day: 'numeric' });

function StatCard({ icon, label, value, note, onClick }: { icon: React.ReactNode; label: string; value?: number; note: string; onClick?: () => void }) {
  return <Paper component={onClick ? 'button' : 'div'} type={onClick ? 'button' : undefined} withBorder p="md" radius="md" className={onClick ? styles.overviewStat : styles.overviewStatStatic} onClick={onClick}>
    <Group justify="space-between" wrap="nowrap"><span className={styles.overviewStatIcon}>{icon}</span>{onClick && <FiArrowRight className={styles.overviewArrow} />}</Group>
    <Title order={2} mt="sm">{compact(value)}</Title><Text size="sm" fw={650}>{label}</Text><Text size="xs" c="dimmed" mt={3}>{note}</Text>
  </Paper>;
}

export function OverviewDashboard({ summary, traffic, loading, error, can, onOpen, onRetry }: {
  summary?: OverviewSummary; traffic?: OverviewTraffic; loading: boolean; error?: string;
  can: (destination: Destination) => boolean; onOpen: (destination: Destination, search?: string) => void; onRetry: () => void;
}) {
  if (loading && !summary) return <Stack gap="md"><SimpleGrid cols={{ base: 2, lg: 4 }}>{[0,1,2,3].map(key => <Skeleton key={key} height={150} radius="md" />)}</SimpleGrid><Skeleton height={260} radius="md" /></Stack>;
  if (!summary) return <EmptyState title="Overview could not load" description={error || 'Current activity is unavailable.'} action="Retry" onAction={onRetry} />;
  const c = summary.counts;
  return <Stack gap="md">
    <SimpleGrid cols={{ base: 2, lg: 4 }}>
      <StatCard icon={<FiEye />} label="Page views" value={traffic?.stats?.pageviews} note={traffic?.configured ? `${compact(traffic.stats?.visitors)} visitors · last 7 days` : 'Analytics is not connected'} onClick={can('Views') ? () => onOpen('Views') : undefined} />
      <StatCard icon={<FiFileText />} label="Published posts" value={c.published} note={`${compact(c.new_ads_7d)} new in 7 days`} onClick={can('Ads') ? () => onOpen('Ads') : undefined} />
      <StatCard icon={<FiUsers />} label="Members" value={c.users} note={`${compact(c.new_users_7d)} joined in 7 days`} onClick={can('Users') ? () => onOpen('Users') : undefined} />
      <StatCard icon={<FiMapPin />} label="Live placements" value={c.placements} note={`${compact(c.ads)} posts across city pages`} onClick={can('Ads') ? () => onOpen('Ads') : undefined} />
    </SimpleGrid>

    <SimpleGrid cols={{ base: 2, sm: 3, xl: 6 }}>
      <Paper withBorder p="sm" radius="md" className={styles.overviewMini}><FiFileText /><div><strong>{compact(c.new_ads_today)}</strong><span>Posts today</span></div></Paper>
      <Paper withBorder p="sm" radius="md" className={styles.overviewMini}><FiUserPlus /><div><strong>{compact(c.new_users_today)}</strong><span>Users today</span></div></Paper>
      <Paper withBorder p="sm" radius="md" className={styles.overviewMini}><FiPauseCircle /><div><strong>{compact(c.paused)}</strong><span>Paused posts</span></div></Paper>
      <Paper withBorder p="sm" radius="md" className={styles.overviewMini}><FiCheckCircle /><div><strong>{compact(c.verified_users)}</strong><span>Verified emails</span></div></Paper>
      <Paper withBorder p="sm" radius="md" className={styles.overviewMini}><FiFlag /><div><strong>{compact(c.reports)}</strong><span>Open reports</span></div></Paper>
      <Paper withBorder p="sm" radius="md" className={styles.overviewMini}><FiShield /><div><strong>{compact(c.verifications)}</strong><span>Verifications</span></div></Paper>
    </SimpleGrid>

    <SimpleGrid cols={{ base: 1, xl: 3 }} className={styles.overviewMainGrid}>
      <Paper withBorder p="md" radius="md" className={styles.overviewTrend}><Group justify="space-between" mb="sm"><div><Title order={3} size="h4">Growth trend</Title><Text size="xs" c="dimmed">New posts and members · last 14 days</Text></div></Group><AreaChart h={250} data={summary.daily.map(row => ({ ...row, label: date(row.day) }))} dataKey="label" series={[{ name: 'ads', label: 'Posts', color: 'indigo.6' }, { name: 'users', label: 'Members', color: 'teal.6' }]} withLegend curveType="monotone" /></Paper>
      <Paper withBorder p="md" radius="md"><Group justify="space-between" mb="sm"><div><Title order={3} size="h4">Needs attention</Title><Text size="xs" c="dimmed">Current moderation workload</Text></div></Group><Stack gap="xs">
        {[
          { icon: <FiFileText />, label: 'Pending posts', value: c.pending, destination: 'Ads' as const },
          { icon: <FiFlag />, label: 'Open reports', value: c.reports, destination: 'Reports' as const },
          { icon: <FiShield />, label: 'Verification requests', value: c.verifications, destination: 'Verification' as const },
          { icon: <FiPauseCircle />, label: 'Suspended members', value: c.suspended_users, destination: 'Users' as const },
        ].map(item => <button className={styles.attentionRow} key={item.label} onClick={() => can(item.destination) && onOpen(item.destination)} disabled={!can(item.destination)}><span>{item.icon}{item.label}</span><Badge variant="light" color={item.value ? 'orange' : 'gray'}>{compact(item.value)}</Badge></button>)}
      </Stack></Paper>
    </SimpleGrid>

    <SimpleGrid cols={{ base: 1, lg: 2 }}>
      <Paper withBorder p="md" radius="md"><Group justify="space-between" mb="sm"><div><Title order={3} size="h4">Recent posts</Title><Text size="xs" c="dimmed">Newest listings across all statuses</Text></div>{can('Ads') && <Button variant="subtle" size="compact-xs" onClick={() => onOpen('Ads')}>View all</Button>}</Group><div className={styles.overviewList}>{summary.recentAds.map(post => <button key={post.id} className={styles.overviewPost} onClick={() => can('Ads') && onOpen('Ads', String(post.id))} disabled={!can('Ads')}><div className={styles.overviewPostImage}>{post.image ? <img src={post.image} alt="" loading="lazy" /> : <FiFileText />}</div><div className={styles.overviewItemCopy}><strong>{post.title}</strong><span>#{post.id} · @{post.owner} · {post.destination_count} {post.destination_count === 1 ? 'city' : 'cities'}</span></div><div className={styles.overviewItemEnd}><Badge size="xs" variant="light" color={post.status === 'published' ? 'teal' : post.status === 'pending' ? 'orange' : 'gray'}>{post.status}</Badge><span>{date(post.created_at)}</span></div></button>)}</div></Paper>
      <Paper withBorder p="md" radius="md"><Group justify="space-between" mb="sm"><div><Title order={3} size="h4">Recent users</Title><Text size="xs" c="dimmed">Newest member accounts</Text></div>{can('Users') && <Button variant="subtle" size="compact-xs" onClick={() => onOpen('Users')}>View all</Button>}</Group><div className={styles.overviewList}>{summary.recentUsers.map(user => <button key={user.id} className={styles.overviewUser} onClick={() => can('Users') && onOpen('Users', user.username)} disabled={!can('Users')}><Avatar size={38} radius="xl" color="indigo">{user.username.slice(0,2).toUpperCase()}</Avatar><div className={styles.overviewItemCopy}><strong>@{user.username}{user.verified && <FiCheckCircle className={styles.verifiedMark} />}</strong><span>{user.email}</span></div><div className={styles.overviewItemEnd}><strong>{user.ad_count} posts</strong><span>{date(user.created_at)}</span></div></button>)}</div></Paper>
    </SimpleGrid>
  </Stack>;
}
