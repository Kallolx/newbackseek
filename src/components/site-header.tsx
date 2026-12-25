import Link from 'next/link';
import { getImageProps } from 'next/image';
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
  const { props: lightLogo } = getImageProps({ ...shared, src: '/brand/backpage-christmas-light.png' });
  const { props: darkLogo } = getImageProps({ ...shared, src: '/brand/backpage-christmas-dark.png' });
  return (
    <header className="header" id="top"><div className="shell bar">
      <Link className="brand" href="/" aria-label="BackpageNew home" prefetch={false}>
        <picture>
          <source media="(prefers-color-scheme: dark)" srcSet={darkLogo.srcSet} sizes={darkLogo.sizes} />
          {/* getImageProps supplies the optimized image attributes for both themes. */}
          <img {...lightLogo} alt="BackpageNew" className="brand-wordmark" loading="eager" fetchPriority="high" />
        </picture>
      </Link>
      <HeaderQr />
      <MemberNavigation />
    </div></header>
  );
}
