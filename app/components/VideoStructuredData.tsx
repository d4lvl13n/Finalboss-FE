import { YouTubeVideo } from '../lib/youtube/config';
import { WEBSITE_ID, publisherRef } from '../lib/seo';

interface VideoStructuredDataProps {
  video: YouTubeVideo;
  baseUrl: string;
}

// VideoObject for Google video results. Required: name, thumbnailUrl,
// uploadDate. The video lives on YouTube, so only embedUrl is given: contentUrl
// must point at the media file itself, and a YouTube watch page is not one.
export default function VideoStructuredData({ video, baseUrl }: VideoStructuredDataProps) {
  const uploaded = new Date(video.publishedAt);
  const views = Number(video.viewCount);

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: video.title,
    description: video.description?.trim() || video.title,
    thumbnailUrl: video.thumbnail.url,
    // ISO 8601 with timezone, e.g. 2026-11-30T09:15:00.000Z
    uploadDate: Number.isNaN(uploaded.getTime()) ? video.publishedAt : uploaded.toISOString(),
    ...(video.duration ? { duration: video.duration } : {}),
    embedUrl: `https://www.youtube.com/embed/${video.id}`,
    url: `${baseUrl}/videos/${video.id}`,
    isPartOf: { '@id': WEBSITE_ID },
    publisher: publisherRef,
    ...(Number.isFinite(views)
      ? {
          interactionStatistic: {
            '@type': 'InteractionCounter',
            interactionType: { '@type': 'WatchAction' },
            userInteractionCount: views,
          },
        }
      : {}),
  };

  return (
    <script
      type="application/ld+json"
      // "<" escaped so a title or description can never close the script tag
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
    />
  );
}
