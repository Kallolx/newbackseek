'use client';

import { useEffect, useState } from 'react';
import { FiHeart, FiTrash2 } from 'react-icons/fi';
import { EmptyState, PageLoader } from '../components/page-state';
import { PostCard } from '../components/post-card';
import { toast } from '../components/toast';

type Favorite = { id: string; title: string; description: string; age: number; location: string; category_slug: string; city_name: string | null; city_href: string | null; image?: { card?: { url: string }; thumb?: { url: string } }; saved_at: string };

export function Favorites() {
  const [posts, setPosts] = useState<Favorite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  async function load() {
    try {
      const response = await fetch('/api/account/favorites', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error();
      setPosts((await response.json()).posts);
    } catch { setError(true); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/account/favorites', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(result => { if (!controller.signal.aborted) setPosts(result.posts); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  async function remove(id: string) {
    try {
      const response = await fetch(`/api/account/favorites/${id}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!response.ok) throw new Error();
      setPosts(items => items.filter(item => String(item.id) !== id));
      window.umami?.track('favorite_removed', { postId: id });
      toast.success('Removed from Favorites.');
    } catch { toast.error('Could not remove this post. Try again.'); }
  }
  return <section aria-label="Favorites">
    <h1>Favorites</h1>
    {loading ? <PageLoader label="Loading Favorites" /> : error ? <EmptyState title="Favorites could not load" description="Please try again." action="Retry" onAction={() => { setLoading(true); setError(false); void load(); }} /> : posts.length === 0 ? <EmptyState title="No favorites yet" description="Save a post you like and it will appear here." href="/" action="Browse posts" /> : <ul className="post-list">{posts.map(post => <PostCard key={post.id} title={post.title} label={post.city_name || post.location || 'Location unavailable'} description={post.description} href={post.city_href ? `${post.city_href}/${post.category_slug}/${post.id}` : undefined} thumbnail={post.image?.card?.url || post.image?.thumb?.url ? <img src={post.image.card?.url || post.image.thumb?.url} alt="" loading="lazy" /> : undefined} details={<span><FiHeart aria-hidden="true" /> Saved {new Date(post.saved_at).toLocaleDateString()}</span>} actions={<button className="favorite-remove" type="button" onClick={() => void remove(String(post.id))} aria-label={`Remove ${post.title} from Favorites`}><FiTrash2 aria-hidden="true" /></button>} />)}</ul>}
  </section>;
}
