import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import client from '../../lib/apolloClient';
import { GET_ALL_AUTHORS, getAuthorBySlug, fetchAuthorPosts, type Author, type AuthorSocial } from '../../lib/queries/getAuthor';
import AuthorLoadMore from '../../components/Author/AuthorLoadMore';
import PostRow from '../../components/Section/PostRow';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import siteConfig from '../../lib/siteConfig';
import { buildPageMetadata, publisherRef, WEBSITE_ID } from '../../lib/seo';
import { breadcrumbJsonLd } from '../../lib/jsonld';
import { t } from '../../lib/i18n';

// One hour, like every content route. Freshness of the article list comes from
// the 5-minute revalidation cron, not from a short window.
export const revalidate = 3600;

interface AuthorPageProps {
  params: Promise<{ slug: string }>;
}

// Generate static params for all authors
export async function generateStaticParams() {
  try {
    const { data } = await client.query({
      query: GET_ALL_AUTHORS,
    });

    return data?.users?.nodes?.map((author: { slug: string }) => ({
      slug: author.slug,
    })) || [];
  } catch {
    return [];
  }
}

/** Public profile addresses from the WordPress user, empty ones dropped. */
function socialProfiles(social?: AuthorSocial | null): string[] {
  if (!social) return [];
  const asUrl = (value?: string | null): string | null => {
    const v = value?.trim();
    if (!v) return null;
    if (/^https?:\/\//i.test(v)) return v;
    if (/^www\./i.test(v)) return `https://${v}`;
    return null;
  };
  // The Twitter/X field is often a bare handle ("finalbossio" or "@finalbossio").
  const handle = social.twitter?.trim();
  const twitter = handle
    ? asUrl(handle) ?? (/^@?[A-Za-z0-9_]{1,15}$/.test(handle) ? `https://x.com/${handle.replace(/^@/, '')}` : null)
    : null;
  const links = [
    twitter,
    asUrl(social.linkedIn),
    asUrl(social.facebook),
    asUrl(social.instagram),
    asUrl(social.youTube),
    asUrl(social.wikipedia),
  ].filter((link): link is string => Boolean(link));
  return Array.from(new Set(links));
}

// Generate metadata for SEO
export async function generateMetadata({ params }: AuthorPageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const author = await getAuthorBySlug(slug);

    if (!author) {
      return {
        title: t('seoPeople.author.notFound'),
        robots: { index: false, follow: false },
      };
    }

    const description = author.description || t('seoPeople.author.metaDescription', { name: author.name, site: siteConfig.name });
    const metadata = buildPageMetadata({
      title: t('seoPeople.author.metaTitle', { name: author.name }),
      description,
      path: `/author/${author.slug}`,
      image: author.avatar?.url,
    });

    // No hreflang: the lists of authors differ between the two sites.
    // buildPageMetadata does not know the "profile" Open Graph type.
    return {
      ...metadata,
      openGraph: { ...metadata.openGraph, type: 'profile' },
      twitter: { ...metadata.twitter, card: author.avatar?.url ? 'summary' : 'summary_large_image' },
    };
  } catch {
    return {
      title: t('seoPeople.author.fallbackTitle'),
    };
  }
}

export default async function AuthorPage({ params }: AuthorPageProps) {
  const { slug } = await params;

  // Backend unreachable: let this throw so the last good page stays up
  // instead of caching a 404 for an hour.
  const author: Author | null = await getAuthorBySlug(slug);

  if (!author) {
    notFound();
  }

  const articles = await fetchAuthorPosts(author.databaseId);

  const url = `${siteConfig.url}/author/${author.slug}`;
  const description = author.description || t('seoPeople.author.fallbackBio', { site: siteConfig.name });
  const sameAs = socialProfiles(author.seo?.social);

  // One ProfilePage; the Person is its main entity. The article pages point at
  // this same person by id (`<author url>#person`), so keep the id stable.
  const profilePageSchema = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: t('seoPeople.author.profileName', { name: author.name }),
    description,
    url,
    inLanguage: siteConfig.lang,
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: {
      '@type': 'Person',
      '@id': `${url}#person`,
      name: author.name,
      url,
      description,
      ...(author.avatar?.url ? { image: author.avatar.url } : {}),
      ...(sameAs.length ? { sameAs } : {}),
      jobTitle: t('pages.authors.writerRole'),
      worksFor: publisherRef,
    },
  };

  const breadcrumbSchema = breadcrumbJsonLd([
    { name: t('breadcrumb.home'), path: '/' },
    { name: t('seoPeople.breadcrumbAuthors'), path: '/authors' },
    { name: author.name, path: `/author/${author.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(profilePageSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <Header />

      <main className="min-h-screen bg-gray-900 text-white">
        {/* Hero Section */}
        <section className="relative py-20 px-4 bg-gradient-to-b from-gray-800 to-gray-900">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-yellow-400/10 via-transparent to-transparent" />

          <div className="relative max-w-4xl mx-auto text-center">
            {/* Avatar */}
            <div className="mb-6">
              {author.avatar?.url ? (
                <Image
                  src={author.avatar.url}
                  alt={author.name}
                  width={120}
                  height={120}
                  className="rounded-full mx-auto border-4 border-yellow-400/30 shadow-xl"
                />
              ) : (
                <div className="w-30 h-30 mx-auto rounded-full bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center text-4xl font-bold text-gray-900 shadow-xl">
                  {author.name.charAt(0)}
                </div>
              )}
            </div>

            {/* Name */}
            <h1 className="text-4xl md:text-5xl font-bold mb-4 bg-gradient-to-r from-yellow-400 to-yellow-200 bg-clip-text text-transparent">
              {author.name}
            </h1>

            {/* Bio */}
            {author.description && (
              <p className="text-lg text-gray-300 max-w-2xl mx-auto mb-6">
                {author.description}
              </p>
            )}
          </div>
        </section>

        {/* Articles: the first page is plain HTML; "load more" fetches the rest */}
        <section className="py-16 px-4">
          <div className="fb-feed fb-feed-narrow mx-auto">
            <h2 className="text-2xl font-bold mb-8 text-center">
              {t('seoPeople.author.articlesBy', { name: author.name })}
            </h2>

            {articles.posts.length > 0 ? (
              <>
                {articles.posts.map((post) => (
                  <PostRow key={post.id} post={post} />
                ))}
                {articles.hasNextPage && <AuthorLoadMore authorId={author.databaseId} endCursor={articles.endCursor} />}
              </>
            ) : (
              <p className="text-center text-gray-500">{t('seoPeople.author.noArticles')}</p>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
