'use client';

import { FeedbackToast } from './toast';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FiArrowLeft, FiEye, FiHeart } from 'react-icons/fi';
import { EmptyState } from './page-state';
import { DetailSkeleton } from './skeletons';
import { PhotoGallery } from './photo-gallery';
import { AdActions } from '../member/ad-actions';
import { Turnstile } from './turnstile';
import { useMember } from '../member/session';

type Place = { name: string; href: string };
type Variants = { full?: { url: string }; card?: { url: string }; thumb?: { url: string } };
type Post = { id: string; title: string; description: string; age: number; location: string; phone?: string; contact_email?: string; status?: string; created_at: string; category_slug: string; image?: Variants | null };
type Photo = { id: string; variants: Variants };
type RecentPost = { id: string; title: string; age: number; location?: string; image?: Variants | null };

type Initial = { post: Post; images: Photo[]; recent: RecentPost[] } | { missing: true };

export function PostDetail({ city, region, service, postId, account = false, initial, refreshInitial = false }: { city: Place; region?: Place; service: { name: string; slug: string }; postId: string; account?: boolean; initial?: Initial; /** The initial data is partial (from a list): show it at once, then load the full details quietly. */ refreshInitial?: boolean }) {
  const ready = initial && 'post' in initial ? initial : null;
  const [post, setPost] = useState<Post | null>(ready?.post ?? null);
  const [photos, setPhotos] = useState<Photo[]>(ready?.images ?? []);
  const [recent, setRecent] = useState<RecentPost[]>(ready?.recent ?? []);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState(initial && 'missing' in initial ? 'This ad is no longer available.' : '');
  // Rendered by the server with its data: skip the first browser fetch.
  const usedInitial = useRef(Boolean(initial) && !refreshInitial);
  // The ad whose details are on screen: refreshing the SAME ad (after pause, edit...) keeps showing it.
  const shownAd = useRef(initial && 'post' in initial ? `${account}:${postId}` : '');
  const { member, ready: sessionReady } = useMember();
  const [favoriteState, setFavoriteState] = useState<{ postId: string; userId: string; saved: boolean } | null>(null);
  const favorite = Boolean(member && favoriteState?.postId === postId && favoriteState.userId === member.id && favoriteState.saved);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [phoneState, setPhoneState] = useState<{ postId: string; number: string } | null>(null);
  const revealedPhone = phoneState?.postId === postId;
  const phone = revealedPhone ? phoneState.number : '';
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneChallengePostId, setPhoneChallengePostId] = useState('');
  const phoneChallenge = phoneChallengePostId === postId;
  const [captchaToken, setCaptchaToken] = useState('');
  const [message, setMessage] = useState('');
  const [shared, setShared] = useState(false);
  const [revision, setRevision] = useState(0);
  const [renderedAt] = useState(() => Date.now());
  const Container = account ? 'section' : 'main';
  useEffect(() => {
    if (account || !member) return;
    const controller = new AbortController();
    fetch(`/api/account/favorites/${postId}`, { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(result => { if (!controller.signal.aborted && result) setFavoriteState({ postId, userId: member.id, saved: Boolean(result.saved) }); })
      .catch(() => {});
    return () => controller.abort();
  }, [account, member, postId]);
  useEffect(() => {
    if (usedInitial.current) { usedInitial.current = false; return; }
    const controller = new AbortController();
    const adKey = `${account}:${postId}`;
    if (shownAd.current !== adKey) setLoading(true);
    fetch(`/api/${account ? 'account/ads' : 'ads'}/${postId}`, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error(response.status === 404 ? 'This ad is no longer available.' : 'Unable to load this ad.');
      const data = await response.json();
      if (!account && (data.post.category_slug !== service.slug || !data.cities.some((place: Place) => place.href === city.href))) throw new Error('This ad is not available in this category or city.');
      setPost(data.post); setPhotos(data.images); shownAd.current = adKey; setError('');
      const feed = await fetch(`/api/ads?cityHref=${encodeURIComponent(city.href)}&category=${encodeURIComponent(service.slug)}`, { signal: controller.signal, cache: 'no-store' });
      if (feed.ok) setRecent((await feed.json()).posts.filter((item: RecentPost) => String(item.id) !== postId).slice(0, 8));
    }).catch(cause => { if (cause.name !== 'AbortError') setError(cause.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [postId, city.href, service.slug, account, revision]);
  if (loading) return <Container className={account ? 'post-detail' : 'shell browse-page post-detail'}><DetailSkeleton crumbs={!account} /></Container>;
  if (!post || error) return <Container className={account ? '' : 'shell browse-page'}><EmptyState title="Ad unavailable" description={error || 'This ad is no longer available.'} href={account ? '/myaccount' : city.href + '/' + service.slug} action={account ? 'My ads' : 'Browse ads'} /></Container>;
  const hours = Math.max(0, Math.floor((renderedAt - Date.parse(post.created_at)) / 3600000));
  async function toggleFavorite() {
    if (!member) { window.location.assign('/auth?next=' + encodeURIComponent(window.location.pathname)); return; }
    setFavoriteBusy(true);
    try {
      const response = await fetch(`/api/account/favorites/${postId}`, { method: favorite ? 'DELETE' : 'PUT', credentials: 'same-origin' });
      if (response.status === 401) { window.location.assign('/auth?next=' + encodeURIComponent(window.location.pathname)); return; }
      if (!response.ok) throw new Error('Could not update Favorites. Try again.');
      setFavoriteState({ postId, userId: member.id, saved: Boolean((await response.json()).saved) });
      window.umami?.track(favorite ? 'favorite_removed' : 'favorite_added', { postId });
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not update Favorites.'); }
    finally { setFavoriteBusy(false); }
  }
  async function revealPhone(token = '') {
    setPhoneBusy(true);
    try {
      const response = await fetch(`/api/ads/${postId}/reveal-phone`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ captchaToken: token }) });
      const result = await response.json();
      if (result.code === 'CHALLENGE_REQUIRED') { setPhoneChallengePostId(postId); setCaptchaToken(''); return; }
      if (!response.ok) throw new Error(result.error || 'Could not show the number.');
      setPhoneState({ postId, number: result.phone || '' }); setPhoneChallengePostId('');
      window.umami?.track('phone_reveal', { postId });
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not show the number.'); }
    finally { setPhoneBusy(false); }
  }
  return <Container id={account ? undefined : 'main'} className={account ? 'post-detail' : 'shell browse-page post-detail'}>
    {account
      ? <Link className="post-back-link" href="/myaccount"><FiArrowLeft aria-hidden="true" /> My ads</Link>
      : <nav className="browse-crumbs" aria-label="Breadcrumb"><Link href={city.href}>{city.name}</Link> › <Link href={city.href + '/' + service.slug}>{service.name}</Link></nav>}
    <div className="post-title-row">
      <h1>{post.title}</h1>
      {account && <AdActions id={postId} status={post.status || 'pending'} onChange={() => setRevision(value => value + 1)} />}
    </div>
    <div className="post-meta">
      <p suppressHydrationWarning>Posted: {hours === 1 ? '1 hour ago' : `${hours} hours ago`}</p>
      {!account && <button className="favorite-button" type="button" aria-pressed={favorite} disabled={!sessionReady || favoriteBusy} onClick={()=>void toggleFavorite()}><FiHeart aria-hidden="true" fill={favorite ? 'currentColor' : 'none'} />{favorite ? 'Saved to Favorites' : 'Save to Favorites'}</button>}
    </div>
    <PhotoGallery title={post.title} photos={photos.filter(photo => photo.variants.full?.url || photo.variants.card?.url).map(photo => ({ src: (photo.variants.full?.url || photo.variants.card?.url)!, thumbnail: photo.variants.thumb?.url || photo.variants.card?.url, preview: photo.variants.card?.url }))} />
    <dl className="post-facts"><div><dt>Age</dt><dd>{post.age}</dd></div><div><dt>Location</dt><dd>{post.location || (region && region.name !== city.name ? `${city.name}, ${region.name}` : city.name)}</dd></div><div><dt>Phone</dt><dd>{account ? post.phone || 'Not provided' : phone ? <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} onClick={()=>window.umami?.track('phone_click',{postId})}>{phone}</a> : revealedPhone ? 'Not provided' : <span className="phone-hidden"><span className="phone-hidden-dots" aria-label="Phone number hidden">●●●●●●</span><button type="button" className="phone-reveal" disabled={phoneBusy || phoneChallenge} onClick={()=>void revealPhone()} aria-label={phoneBusy ? 'Revealing phone number' : 'Show phone number'} aria-busy={phoneBusy}>{phoneBusy ? <span className="phone-reveal-spinner" aria-hidden="true" /> : <><FiEye aria-hidden="true" />Show number</>}</button></span>}</dd></div><div><dt>Contact email</dt><dd>{post.contact_email ? <a href={`mailto:${post.contact_email}`} onClick={()=>window.umami?.track('email_click',{postId})}>{post.contact_email}</a> : 'Not provided'}</dd></div></dl>
    {phoneChallenge && !revealedPhone && <div className="phone-challenge"><p>Complete the check to show this number.</p><Turnstile onToken={setCaptchaToken} onError={()=>setMessage('Security check could not load. Try again.')} /><button type="button" disabled={!captchaToken || phoneBusy} aria-label={phoneBusy ? 'Revealing phone number' : 'Show phone number'} aria-busy={phoneBusy} onClick={()=>void revealPhone(captchaToken)}>{phoneBusy ? <span className="phone-reveal-spinner" aria-hidden="true" /> : 'Show number'}</button></div>}
    <section className="post-description"><h2>About this post</h2><p style={{ whiteSpace: 'pre-wrap' }}>{post.description}</p></section>
    <div className="post-actions">
      <span>[AD ID: {postId}]</span>
      <button type="button" onClick={async () => { try { if (navigator.share) await navigator.share({ title: post.title, url: window.location.href }); else { await navigator.clipboard.writeText(window.location.href); setShared(true); setMessage('Link copied.'); } window.umami?.track('post_share', { postId }); } catch {} }}>{shared ? '[Link copied]' : '[Share]'}</button>
      {!account && <button className="report-ad" type="button" onClick={async () => { const reason = window.prompt('Why are you reporting this ad?'); if (!reason) return; const response = await fetch('/api/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ adId: Number(postId), reason }) }); if (response.ok) window.umami?.track('post_report', { postId }); setMessage(response.ok ? 'Report submitted.' : 'Please sign in to report this ad.'); }}>[Report this ad]</button>}
    </div>
    <FeedbackToast message={message} type="info" />
    {recent.length > 0 && <section className="recent-posts">
      <h2>Recent Ads by Other Users</h2>
      {recent.map(item => {
        const thumb = item.image?.thumb?.url || item.image?.card?.url;
        const href = `${city.href}/${service.slug}/${item.id}`;
        return <article key={item.id}>
          <Link className="recent-post-thumbnail" href={href} prefetch={false} tabIndex={-1} aria-hidden="true">{thumb && <img src={thumb} alt="" width={44} height={44} loading="lazy" decoding="async" />}</Link>
          <div><Link className="recent-post-title" href={href} prefetch={false}>{item.title}</Link><small>{item.age}yo · {item.location || city.name}</small></div>
        </article>;
      })}
      <Link href={city.href + '/' + service.slug}>More ads around {city.name} ›</Link>
    </section>}
  </Container>;
}
