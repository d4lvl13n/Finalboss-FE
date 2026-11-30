import Link from 'next/link';
import SocialShare from './SocialShare';
import YouTubeFacade from './YouTubeFacade';
import { processTextWithLinks } from '../utils/linkProcessor';
import siteConfig from '../lib/siteConfig';
import { t } from '../lib/i18n';

// Server component: the page header and footer come from app/videos/[id]/page.tsx,
// and the only client part is the share buttons.

interface VideoContentProps {
  title: string;
  author: string;
  date: string;
  videoId: string;
  description: string;
  viewCount: string;
  thumbnail: {
    url: string;
    width: number;
    height: number;
  };
}

export default function VideoContent({
  title,
  author,
  date,
  videoId,
  description,
  viewCount,
}: VideoContentProps) {
  const shareUrl = `${siteConfig.url}/videos/${videoId}`;

  return (
    <main className="min-h-screen bg-gray-900 text-white pt-24">
      <div className="max-w-4xl mx-auto px-4 py-16">
        {/* Same trail as the BreadcrumbList in the page's structured data */}
        <nav aria-label={t('a11y.breadcrumb')} className="mb-6 flex items-center gap-2 text-sm text-gray-400">
          <Link prefetch={false} href="/" className="hover:text-yellow-400 transition-colors">
            {t('breadcrumb.home')}
          </Link>
          <span aria-hidden="true">/</span>
          <Link prefetch={false} href="/videos" className="hover:text-yellow-400 transition-colors">
            {t('nav.videos')}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-gray-300" aria-current="page">{title}</span>
        </nav>

        <h1 className="text-5xl font-bold mb-4">{title}</h1>
        <div className="flex items-center justify-between mb-8">
          <div>
            <p className="text-yellow-400">{author}</p>
            <p className="text-sm text-gray-400">{date}</p>
          </div>
          <div className="text-gray-400">
            {t('video.views', { count: viewCount })}
          </div>
        </div>

        {/* Video Player: a thumbnail first, the real player loads on click */}
        <div className="relative w-full aspect-video mb-8">
          <YouTubeFacade
            id={videoId}
            title={title}
            eager
            className="absolute inset-0 h-full w-full rounded-lg border-0"
          />
        </div>

        {/* Social Share Buttons */}
        <div className="mb-8">
          <SocialShare url={shareUrl} title={title} />
        </div>

        {/* Video description */}
        <div className="leading-relaxed text-lg bg-gray-800 p-6 rounded-lg mb-8">
          <div className="whitespace-pre-wrap">
            {processTextWithLinks(description)}
          </div>
        </div>
      </div>
    </main>
  );
}
