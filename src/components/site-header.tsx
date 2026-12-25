import Link from 'next/link';
import Image from 'next/image';
import { HeaderQr } from './header-qr';
import { MemberNavigation } from './member-navigation';

export function SiteHeader() {
  const shared = {
    alt: 'BackpageNew',
    width: 2172,
    height: 724,
    sizes: '(max-width: 600px) 240px, 280px',
    quality: 80,
  };
  return (
    <header className="header" id="top"><div className="shell bar">
      <Link className="brand" href="/" aria-label="BackpageNew home" prefetch={false}>
        <span className="brand-images">
          <Image {...shared} src="/brand/backpage-christmas-light.png" className="brand-wordmark brand-wordmark-light" priority />
          <Image {...shared} src="/brand/backpage-christmas-dark.png" alt="" className="brand-wordmark brand-wordmark-dark" />
        </span>
      </Link>
      <HeaderQr />
      <MemberNavigation />
    </div></header>
  );
}
