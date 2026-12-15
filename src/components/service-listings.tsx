'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { EmptyState } from './page-state';
import { ListingSkeleton } from './skeletons';
import { FeedbackToast } from './toast';
import { PostCard } from './post-card';
import { PostPagination } from './post-pagination';
import { isBoldGroup, isBoldService } from '../directory/emphasis';
import { listingHref } from '../lib/listing-query';

type Service = { name: string; slug: string };
type Post = { id: string; title: string; description: string; age: number; created_at: string; ranked_at?: string; location?: string; verified?: boolean; image?: { card?: { url: string } } | null };
const listingDate = (post: Post) => post.ranked_at || post.created_at;
const postDate = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  const parts = postDate.formatToParts(date);
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return `${part('day')} ${part('month')}, ${part('year')}`;
}
type Props = {
  city: { name: string; href: string };
  service: Service;
  groups: { name: string; services: Service[] }[];
  dating: boolean;
  /** Current result page, rendered on the server. */
  initial?: { posts: Post[]; hasMore: boolean };
  initialPage?: number;
  initialSearch?: string;
  /** Replaces the default page heading (set in Admin → SEO). */
  heading?: string;
};

export function ServiceListings({ city, service, groups, dating, initial, initialPage = 1, initialSearch = '', heading }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const dropdown = useRef<HTMLDivElement>(null);
  const [accepted, setAccepted] = useState(false);
  const [ageReady, setAgeReady] = useState(false);
  const [posts, setPosts] = useState<Post[]>(initial?.posts ?? []);
  const [hasMore, setHasMore] = useState(initial?.hasMore ?? false);
  const [loading, setLoading] = useState(!initial);
  const usedInitial = useRef(Boolean(initial));
  const [error, setError] = useState('');
  const [gallery, setGallery] = useState(false);
  const [query, setQuery] = useState(initialSearch);
  const search = initialSearch;
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const page = initialPage;
  const path = city.href + '/' + service.slug;
  const locked = dating && !accepted;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setAccepted(sessionStorage.getItem('bpn-adult-21-confirmed') === 'yes'); } catch {}
      setAgeReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    // Use the server-rendered result, with a browser fallback if the API was unavailable.
    if (usedInitial.current) { usedInitial.current = false; return; }
    const controller = new AbortController();
    setLoading(true); setError('');
    fetch(`/api/ads?cityHref=${encodeURIComponent(city.href)}&category=${encodeURIComponent(service.slug)}&search=${encodeURIComponent(search)}&page=${page}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error('Unable to load listings. Please try again.'); return response.json(); })
      .then(data => { setPosts(data.posts); setHasMore(data.hasMore); })
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [city.href, service.slug, search, page]);

  useEffect(() => {
    if (ageReady && locked) dialog.current?.showModal();
  }, [locked, ageReady]);

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (!dropdown.current?.contains(event.target as Node)) setDropdownOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setDropdownOpen(false);
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const pageCount = page + (hasMore ? 1 : 0);

  return (
    <>
      <h1 className="sr-only">{heading ?? `${service.name} in ${city.name}`}</h1>
      {ageReady && locked && (
        <dialog ref={dialog} className="dating-warning" aria-labelledby="dating-warning-title" aria-describedby="dating-warning-description"
          onCancel={(event) => { event.preventDefault(); router.push(city.href); }}>
          <span className="dating-age-badge" aria-hidden="true">21+</span>
          <h2 id="dating-warning-title">Adults 21+ only</h2>
          <p id="dating-warning-description">You are entering an age-restricted section. Listings may include adult themes, mature language and photos that are not suitable for everyone.</p>
          <div className="dating-notice">
            <strong>Please read before continuing</strong>
            <ul>
              <li>You must be at least 21 and legally permitted to view this content where you are.</li>
              <li>Minors, trafficking, coercion, exploitation and illegal services are strictly prohibited.</li>
              <li>Listings are posted by members. Stay alert to scams, never send advance payments, and report suspicious or harmful content.</li>
            </ul>
          </div>
          <nav className="dating-policy-links" aria-label="Content rules and help">
            <Link href="/guidelines">Community Guidelines</Link>
            <Link href="/terms">Terms of Service</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/contact">Report a concern</Link>
          </nav>
          <p className="dating-confirmation">By continuing, you confirm you are 21 or older and agree to follow our Terms and Community Guidelines.</p>
          <button type="button" onClick={() => { try { sessionStorage.setItem('bpn-adult-21-confirmed', 'yes'); } catch {} document.documentElement.dataset.adult = 'yes'; dialog.current?.close(); setAccepted(true); }}>
            I am 21 or older — Continue
          </button>
          <Link className="dating-exit" href={city.href}>Leave this section</Link>
        </dialog>
      )}
      {/* Adult listings are in the page but stay hidden (CSS) until the visitor has confirmed 21+.
          A tiny script in <head> marks returning visitors before the first paint. */}
      {/* Keep links in the DOM after hydration; CSS still enforces the age gate. */}
        <section className={dating ? 'listings adult-gated' : 'listings'} aria-label="Posts">
          <div className="listing-tools">
            <div className="service-dropdown" ref={dropdown}>
              <button
                type="button"
                className="service-dropdown-trigger"
                aria-haspopup="listbox"
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen((open) => !open)}
              >
                <span>{service.name}</span>
                <svg aria-hidden="true" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4" /></svg>
              </button>
              {dropdownOpen && (
                <div className="service-dropdown-menu" role="listbox" aria-label="Service category">
                  {groups.map((group) => (
                    <section key={group.name}>
                      <h2 data-bold={isBoldGroup(group.name) || undefined}>{group.name}</h2>
                      {group.services.map((item) => (
                        <button
                          key={item.slug}
                          type="button"
                          role="option"
                          aria-selected={item.slug === service.slug}
                          onClick={() => {
                            setDropdownOpen(false);
                            router.push(city.href + '/' + item.slug);
                          }}
                        >
                          {isBoldService(item.slug) ? <strong>{item.name}</strong> : item.name}
                        </button>
                      ))}
                    </section>
                  ))}
                </div>
              )}
            </div>
            <div className="listing-views" role="group" aria-label="Post layout">
              <button type="button" aria-pressed={!gallery} onClick={() => setGallery(false)}>List</button>
              <button type="button" aria-pressed={gallery} onClick={() => setGallery(true)}>Gallery</button>
            </div>
          </div>
          <form className="listing-search" action={path} method="get" onSubmit={(event) => { event.preventDefault(); router.push(listingHref(path, 1, query.trim().slice(0, 120))); }}>
            <input type="search" name="q" aria-label="Search posts" placeholder="Search title or keyword…" value={query} maxLength={120}
              onChange={(event) => { setQuery(event.target.value); if (!event.target.value && search) router.push(path); }} />
            <button type="submit">Search</button>
          </form>
          {loading ? <ListingSkeleton gallery={gallery} /> : error ? <><FeedbackToast message={error} /><EmptyState title="Listings could not load" description="Please refresh to try again." /></> : posts.length ? (
            <ul className={gallery ? 'post-list post-gallery' : 'post-list'}>
              {posts.map((post, index) => (
                <Fragment key={post.id}>
                  {(index === 0 || dateLabel(listingDate(posts[index - 1])) !== dateLabel(listingDate(post))) &&
                    <li className="post-date-divider"><time dateTime={listingDate(post).slice(0, 10)}>{dateLabel(listingDate(post))}</time></li>}
                  <PostCard title={post.title} label={post.location || city.name} description={post.description}
                    thumbnail={post.image?.card?.url ? <img src={post.image.card.url} alt={post.title} width={480} height={320} loading={index < 4 ? 'eager' : 'lazy'} fetchPriority={index < 2 ? 'high' : 'auto'} decoding="async" /> : undefined}
                    details={'Age: ' + post.age} verified={post.verified} href={city.href + '/' + service.slug + '/' + post.id} />
                </Fragment>
              ))}
            </ul>
          ) : <EmptyState title={search ? 'No matching ads' : 'No ads here yet'} description={search ? 'Try another keyword.' : 'Published ads in this city and category will appear here.'} />}
          {!loading && (posts.length > 0 || page > 1) && <PostPagination page={page} total={pageCount} href={(value) => listingHref(path, value, search)} />}
        </section>
    </>
  );
}
