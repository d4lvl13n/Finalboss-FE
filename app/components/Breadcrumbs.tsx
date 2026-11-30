import Link from 'next/link';
import { ChevronRight, Home } from 'lucide-react';
import { breadcrumbJsonLd } from '../lib/jsonld';
import { t } from '../lib/i18n';

interface BreadcrumbItem {
  label: string;
  href?: string;
  /** The page itself: shown as plain text, but still listed with its URL in the structured data. */
  current?: boolean;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

// The one BreadcrumbList of the article page. Built from the same items as the
// visible trail, so the two can never disagree.
export default function Breadcrumbs({ items, className = '' }: BreadcrumbsProps) {
  const breadcrumbSchema = breadcrumbJsonLd([
    { name: t('breadcrumb.home'), path: '/' },
    ...items.filter((item) => item.href).map((item) => ({ name: item.label, path: item.href as string })),
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <nav
        aria-label={t('a11y.breadcrumb')}
        className={`flex items-center gap-1 text-sm text-gray-400 ${className}`}
      >
        <Link
          href="/"
          className="flex items-center gap-1 hover:text-yellow-400 transition-colors"
          aria-label={t('a11y.home')}
        >
          <Home className="w-4 h-4" />
        </Link>

        {items.map((item, index) => (
          <span key={index} className="flex items-center gap-1">
            <ChevronRight className="w-4 h-4 text-gray-600" />
            {item.href && !item.current ? (
              <Link
                href={item.href}
                className="hover:text-yellow-400 transition-colors"
              >
                {item.label}
              </Link>
            ) : (
              <span
                className="text-gray-300 truncate max-w-[200px] md:max-w-[300px]"
                {...(item.current ? { 'aria-current': 'page' as const } : {})}
              >
                {item.label}
              </span>
            )}
          </span>
        ))}
      </nav>
    </>
  );
}
