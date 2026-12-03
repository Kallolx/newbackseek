'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FiEye } from 'react-icons/fi';
import { adminApi } from './live-api';
import { adminRoutes } from './admin-routes';
import styles from './admin.module.css';

export function LiveVisitorPill() {
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const result = await adminApi<{ active: number | null }>('/admin/views/active');
        if (mounted) setActive(result.active);
      } catch {
        if (mounted) setActive(null);
      }
    }
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 30000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, []);

  return <Link href={adminRoutes.Views} className={styles.liveVisitorPill} aria-label={active === null ? 'Live visitor count unavailable; open Views' : `${active} visitors on the site now; open Views`}>
    <FiEye aria-hidden="true" />
    <strong>{active === null ? '—' : active.toLocaleString()}</strong>
    <span>live visitors</span>
  </Link>;
}
