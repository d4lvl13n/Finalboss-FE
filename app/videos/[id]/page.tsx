import { notFound } from 'next/navigation';
import { youtubeService } from '../../lib/youtube/service';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import VideoContent from '../../components/VideoContent';
import { Metadata } from 'next';
import { buildPageMetadata } from '../../lib/seo';
import { breadcrumbJsonLd } from '../../lib/jsonld';
import VideoStructuredData from '../../components/VideoStructuredData';
import siteConfig from '../../lib/siteConfig';
import { t } from '../../lib/i18n';
import { formatDate, formatNumber } from '../../utils/formatDate';

interface VideoPageProps {
  params: { id: string };
}

export const revalidate = 3600; // 1 hour

export async function generateStaticParams() {
  const videos = await youtubeService.getChannelUploads(50);
  return videos.items.map((video) => ({
    id: video.id,
  }));
}

/**
 * Meta description from the YouTube description: links removed, spaces
 * collapsed, cut on a word boundary. Descriptions that are only links fall
 * back to a sentence built from the title.
 */
function describe(raw: string, title: string): string {
  const text = (raw || '').replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length < 20) return t('seoHome.videoMetaFallback', { title, name: siteConfig.name });
  if (text.length <= 155) return text;
  const cut = text.slice(0, 155);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.-]+$/, '')}…`;
}

export async function generateMetadata({ params }: VideoPageProps): Promise<Metadata> {
  try {
    const video = await youtubeService.getVideoById(params.id);
    const baseMetadata = buildPageMetadata({
      title: video.title,
      description: describe(video.description, video.title),
      path: `/videos/${video.id}`,
      image: video.thumbnail.url,
      type: 'video.other',
    });

    // The card stays "summary_large_image" from buildPageMetadata: a "player"
    // card is only valid with twitter:player URLs, which this page does not set.
    return {
      ...baseMetadata,
      openGraph: {
        ...baseMetadata.openGraph,
        videos: [
          {
            url: `https://www.youtube.com/watch?v=${video.id}`,
            secureUrl: `https://www.youtube.com/watch?v=${video.id}`,
            type: 'text/html',
            width: 1280,
            height: 720,
          },
        ],
      },
    };
  } catch (error) {
    console.error('Unable to build video metadata:', error);
    return {
      title: t('seoHome.videoNotFound'),
    };
  }
}

export default async function VideoPage({ params }: VideoPageProps) {
  try {
    const video = await youtubeService.getVideoById(params.id);
    const baseUrl = siteConfig.url;
    const breadcrumbs = breadcrumbJsonLd([
      { name: t('breadcrumb.home'), path: '/' },
      { name: t('nav.videos'), path: '/videos' },
      { name: video.title, path: `/videos/${video.id}` },
    ]);

    return (
      <>
        <Header />
        <VideoStructuredData video={video} baseUrl={baseUrl} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, '\\u003c') }}
        />
        <VideoContent
          title={video.title}
          author={video.channelTitle}
          date={formatDate(video.publishedAt)}
          videoId={video.id}
          description={video.description}
          viewCount={formatNumber(parseInt(video.viewCount))}
          thumbnail={video.thumbnail}
        />
        <Footer />
      </>
    );
  } catch (error) {
    console.error('Unable to fetch video:', error);
    notFound();
  }
}
