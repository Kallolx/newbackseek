import Link from 'next/link';
import Image from 'next/image';
import { HeaderQr } from './header-qr';
import { MemberNavigation } from './member-navigation';

export function SiteHeader() {
  return (
    <header className="header" id="top"><div className="shell bar">
      <Link className="brand" href="/" aria-label="BackpageNew home" prefetch={false}>
        <Image src="/brand/backpage-new-year.png" alt="BackpageNew" width={2172} height={724}
          sizes="(max-width: 600px) 240px, 280px" quality={80} className="brand-wordmark" priority />
      </Link>
      <HeaderQr />
      <MemberNavigation />
    </div></header>
  );
}
