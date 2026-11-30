import { t } from '../lib/i18n';

// YouTube embeds: a plain iframe downloads ~850 KB of player JavaScript on page
// load, whether or not anyone presses play. `srcdoc` shows a thumbnail and a
// play button instead (no JavaScript at all); the click navigates the iframe to
// the real player with autoplay. Same technique as the article body
// (ProcessedContent.tsx), for the video page and the game page.

interface YouTubeFacadeProps {
  /** YouTube video id */
  id: string;
  title: string;
  className?: string;
  /** Load the facade right away (above the fold). Default: lazy. */
  eager?: boolean;
}

export default function YouTubeFacade({ id: rawId, title: rawTitle, className, eager = false }: YouTubeFacadeProps) {
  const id = (rawId || '').replace(/[^\w-]/g, '');
  if (!id) return null;
  const title = (rawTitle || t('seoHome.youtubeVideo')).replace(/[<>"]/g, '');
  const playLabel = t('seoHome.playVideo', { title }).replace(/[<>"]/g, '');
  const player = `https://www.youtube.com/embed/${id}?autoplay=1`;
  const srcDoc =
    '<style>*{margin:0;padding:0;overflow:hidden}html,body{height:100%;background:#0e0a1c}' +
    'a{position:absolute;inset:0}img{width:100%;height:100%;object-fit:cover}' +
    'span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:84px;height:60px;background:#ffcf24}' +
    'span:after{content:"";position:absolute;left:33px;top:16px;border:14px solid transparent;border-left:22px solid #150f24;border-right:0}</style>' +
    `<a href="${player}" aria-label="${playLabel}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt=""><span></span></a>`;
  return (
    <iframe
      className={className}
      title={title}
      src={player}
      srcDoc={srcDoc}
      loading={eager ? 'eager' : 'lazy'}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
    />
  );
}
