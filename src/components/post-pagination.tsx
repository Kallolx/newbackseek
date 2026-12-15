'use client';

type PageItem = number | 'start-ellipsis' | 'end-ellipsis';

function visiblePages(page: number, total: number): PageItem[] {
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1);
  if (page <= 3) return [1, 2, 3, 'end-ellipsis', total];
  if (page >= total - 2) return [1, 'start-ellipsis', total - 2, total - 1, total];
  return [1, 'start-ellipsis', page, 'end-ellipsis', total];
}

export function PostPagination({ page, total, onChange, href }: {
  page: number;
  total: number;
  onChange?: (page: number) => void;
  href?: (page: number) => string;
}) {
  if (total < 1) return null;
  return (
    <nav className="pagination" aria-label="Post pages">
      {href && page > 1 ? <a href={href(page - 1)} aria-label="Previous page">‹</a> : <button type="button" disabled={page === 1} aria-label="Previous page" onClick={() => onChange?.(page - 1)}>‹</button>}
      {visiblePages(page, total).map((item) => typeof item === 'number' ? (
        href ? <a key={item} href={href(item)} aria-current={item === page ? 'page' : undefined} aria-label={`Page ${item}`}>{item}</a> : <button key={item} type="button" aria-current={item === page ? 'page' : undefined} aria-label={`Page ${item}`} onClick={() => onChange?.(item)}>{item}</button>
      ) : <span key={item} className="pagination-ellipsis" aria-hidden="true">…</span>)}
      {href && page < total ? <a href={href(page + 1)} aria-label="Next page">›</a> : <button type="button" disabled={page === total} aria-label="Next page" onClick={() => onChange?.(page + 1)}>›</button>}
    </nav>
  );
}
