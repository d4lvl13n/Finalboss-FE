// The structured gameplay hub body, rendered inside /game/[slug] for local
// blueprint games (e.g. Crystal of Atlan). Same visual language as GameDetails
// (gradient bg, cover hero, yellow accents, bg-gray-800 cards) so it reads as a
// native FinalBoss game page. Server component; the page fetches `readNext`.

import Image from 'next/image';

import { igdbImage } from '@/app/lib/knowledge/client';
import type { GameHub, CoveragePoint, TopicSnapshot, ContentItem } from '@/app/lib/game-hub/types';
import type { HubArticle } from '@/app/lib/game-hub/related-articles';
import { getBlueprint } from '@/app/lib/game-hub/blueprints';
import { videoGameJsonLd, itemListJsonLd, breadcrumbJsonLd, faqJsonLd, graph } from '@/app/lib/jsonld';

import TrackViewContent from '@/app/components/TrackViewContent';
import AdSlot from '@/app/components/Section/AdSlot';
import Gta6MapHubLink from '@/app/components/gta6-map/Gta6MapHubLink';
import ArticleGridMore from '@/app/components/game-hub/ArticleGridMore';
import GettingStarted from '@/app/components/game-hub/GettingStarted';
import FaqSection from '@/app/components/game-hub/FaqSection';
import TeamsSection from '@/app/components/game-hub/TeamsSection';
import KGNews from '@/app/components/game-hub/KGNews';
import Countdown from '@/app/components/game-hub/Countdown';
import InfoGrid from '@/app/components/game-hub/InfoGrid';
import { SectionHeading, Panel, Pill, FieldLabel } from '@/app/components/game-hub/ui';

export interface HubNews {
  coverage: CoveragePoint[];
  latestTopicSnapshot: TopicSnapshot | null;
  content: ContentItem[];
}

import ClassRoster from '@/app/components/game-hub/ClassRoster';
import TierListView from '@/app/components/game-hub/TierListView';
import CodesTracker from '@/app/components/game-hub/CodesTracker';
import DungeonsGrid from '@/app/components/game-hub/DungeonsGrid';
import SystemsGrid from '@/app/components/game-hub/SystemsGrid';
import HubTimeline from '@/app/components/game-hub/HubTimeline';
import HubNav from '@/app/components/game-hub/HubNav';

export default function GameplayHub({
  hub,
  slug,
  readNext,
  news,
}: {
  hub: GameHub;
  slug: string;
  readNext: HubArticle[];
  news?: HubNews | null;
}) {
  const gp = hub.gameplay!;
  const bp = getBlueprint(hub.blueprint || 'action_rpg');
  const labels = bp.labels;
  const unitType = bp.unitType;
  const intros = gp.intros || {};
  const e = hub.entity;
  const a = e.attributes || {};
  const cover = e.imageUrl || igdbImage(a.cover_image_id) || null;
  const description = e.description || null;
  const ratingRaw = (a as Record<string, unknown>).igdb_rating;
  const rating = typeof ratingRaw === 'number' ? Math.round(ratingRaw) : null;
  const platforms = (a.platforms as string[] | undefined) || [];
  const genres = (a.genres as string[] | undefined) || [];
  const screenshots = (((a as Record<string, unknown>).screenshots as string[] | undefined) || [])
    .map((id) => igdbImage(id, 't_screenshot_big'))
    .filter((u): u is string => Boolean(u));
  const companies: string[] = [];
  const tierArticle = gp.articles.find((art) => art.kind === 'tier_list')?.url;

  const tierAxes = gp.tierAxes ?? bp.tierAxes;
  const hasTiers = tierAxes.length > 0 && gp.units.length > 0;
  const hasCodes = bp.entityTypes.includes('code');
  const hasNews = !!(news && (news.coverage.length > 0 || news.content.length > 0));
  const releaseDate = a.release_date as string | null | undefined;
  const systemsLabel = labels.systemsHeading || 'Systems';

  const navItems = [
    gp.beginner && { label: 'Getting Started', href: '#getting-started' },
    hasTiers && { label: 'Tier List', href: '#tier-list' },
    gp.units.length > 0 && { label: labels.unitPlural, href: '#classes' },
    gp.teams.length > 0 && { label: 'Teams', href: '#teams' },
    hasCodes && { label: 'Codes', href: '#codes' },
    gp.dungeons.length > 0 && { label: 'Dungeons', href: '#dungeons' },
    gp.systems.length > 0 && { label: systemsLabel, href: '#systems' },
    ...gp.collections.map((c) => ({ label: c.label, href: `#collection-${c.key}` })),
    hasNews && { label: 'News', href: '#news' },
    gp.timeline.length > 0 && { label: 'Updates', href: '#updates' },
    gp.faq.length > 0 && { label: 'FAQ', href: '#faq' },
    screenshots.length > 0 && { label: 'Screenshots', href: '#screenshots' },
    readNext.length > 0 && { label: 'Articles', href: '#read-next' },
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 text-white">
      <TrackViewContent name={e.canonicalName} category="Games" type="game" />

      {/* Hero */}
      <div className="relative h-[56vh] min-h-[360px] w-full">
        {cover ? (
          <>
            <div className="absolute inset-0 overflow-hidden">
              <Image src={cover} alt="" fill sizes="100vw" className="object-cover blur-xl opacity-30" priority />
              <div className="absolute inset-0 bg-gradient-to-b from-gray-900/40 to-gray-900" />
            </div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative h-[360px] w-[270px] overflow-hidden rounded-lg shadow-2xl">
                <Image src={cover} alt={e.canonicalName} fill sizes="270px" className="object-cover" priority />
              </div>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-gray-800 to-gray-900" />
        )}
      </div>

      <div className="container mx-auto px-4 py-8">
        <nav className="mb-4 text-sm text-gray-400">
          <a href="/games" className="hover:text-yellow-400">Games</a>
          <span className="px-2">/</span>
          <span className="text-gray-300">{e.canonicalName}</span>
        </nav>

        <header className="mb-8 text-center">
          <h1 className="mb-3 text-4xl font-bold text-white md:text-6xl">{e.canonicalName}</h1>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {rating != null && (
              <span className="rounded-full bg-yellow-400 px-4 py-2 font-bold text-gray-900">{rating}/100</span>
            )}
            {platforms.map((p) => (
              <span key={p} className="rounded-full bg-gray-700 px-4 py-2 text-gray-200">{p}</span>
            ))}
          </div>
        </header>

        {releaseDate && new Date(releaseDate).getTime() > Date.now() && (
          <div className="mb-8">
            <Countdown target={releaseDate} />
          </div>
        )}

        {description && (
          <Panel className="mb-8">
            <p className="leading-relaxed text-gray-300">{description}</p>
          </Panel>
        )}

        {slug === 'gta-6' && <Gta6MapHubLink locale="en" />}
        <HubNav items={navItems} />

        <div className="space-y-12">
          {gp.beginner && (
            <div id="getting-started" className="scroll-mt-28">
              <GettingStarted guide={gp.beginner} />
            </div>
          )}
          {hasTiers && (
            <div id="tier-list" className="scroll-mt-28">
              <TierListView
                gameSlug={slug}
                classes={gp.units}
                axes={tierAxes}
                articleUrl={tierArticle}
                unitType={unitType}
                heading={labels.tierHeading}
                intro={intros.tierList}
              />
            </div>
          )}
          {gp.units.length > 0 && (
            <div id="classes" className="scroll-mt-28">
              <ClassRoster
                gameSlug={slug}
                classes={gp.units}
                unitType={unitType}
                label={labels.unitPlural}
                intro={intros.units}
                axes={tierAxes}
              />
            </div>
          )}
          <AdSlot id="hub-mid-1" format="feed" />
          {gp.teams.length > 0 && (
            <div id="teams" className="scroll-mt-28">
              <TeamsSection gameSlug={slug} teams={gp.teams} unitType={unitType} intro={intros.teams} />
            </div>
          )}
          {hasCodes && (
            <div id="codes" className="scroll-mt-28">
              <CodesTracker
                lastVerified={gp.codes.lastVerified}
                active={gp.codes.active}
                expired={gp.codes.expired}
                intro={intros.codes}
              />
            </div>
          )}
          {gp.dungeons.length > 0 && (
            <div id="dungeons" className="scroll-mt-28">
              <DungeonsGrid gameSlug={slug} dungeons={gp.dungeons} intro={intros.dungeons} />
            </div>
          )}
          {gp.systems.length > 0 && (
            <div id="systems" className="scroll-mt-28">
              <SystemsGrid gameSlug={slug} systems={gp.systems} intro={intros.systems} label={systemsLabel} />
            </div>
          )}
          {gp.collections.map((c) => (
            <div key={c.key} id={`collection-${c.key}`} className="scroll-mt-28">
              <InfoGrid collection={c} />
            </div>
          ))}
          {hasNews && news && (
            <div id="news" className="scroll-mt-28">
              <KGNews
                coverage={news.coverage}
                topic={news.latestTopicSnapshot}
                content={news.content}
                keywords={[e.canonicalName, ...((a.aliases as string[] | undefined) || [])]}
              />
            </div>
          )}
          {gp.timeline.length > 0 && (
            <div id="updates" className="scroll-mt-28">
              <HubTimeline events={gp.timeline} intro={intros.updates} />
            </div>
          )}

          <AdSlot id="hub-mid-2" format="feed" />

          {gp.faq.length > 0 && (
            <div id="faq" className="scroll-mt-28">
              <FaqSection items={gp.faq} />
            </div>
          )}

          {(genres.length > 0 || platforms.length > 0 || companies.length > 0) && (
            <section id="facts" className="scroll-mt-28">
              <SectionHeading>Game Facts</SectionHeading>
              <Panel>
                <div className="grid gap-6 md:grid-cols-2">
                  {[
                    { label: 'Genres', items: genres },
                    { label: 'Platforms', items: platforms },
                    { label: 'Studios', items: companies },
                  ]
                    .filter((b) => b.items && b.items.length > 0)
                    .map((b) => (
                      <div key={b.label}>
                        <FieldLabel>{b.label}</FieldLabel>
                        <div className="flex flex-wrap gap-2">
                          {b.items!.map((it) => (
                            <Pill key={`${b.label}-${it}`}>{it}</Pill>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              </Panel>
            </section>
          )}

          {screenshots.length > 0 && (
            <section id="screenshots" className="scroll-mt-28">
              <SectionHeading>Screenshots</SectionHeading>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {screenshots.map((src, i) => (
                  <div key={i} className="group relative h-48 overflow-hidden rounded-lg">
                    <Image
                      src={src}
                      alt={`${e.canonicalName} screenshot ${i + 1}`}
                      fill
                      className="object-cover transition-transform duration-300 group-hover:scale-110"
                      unoptimized
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {readNext.length > 0 && (
            <>
              <AdSlot id="hub-bottom" format="feed" />
              <section id="read-next" className="scroll-mt-28">
                <SectionHeading>Read next on FinalBoss</SectionHeading>
                <ArticleGridMore articles={readNext} pageSize={6} />
              </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

/** JSON-LD for a local blueprint hub at /game/<slug>. */
export function buildGameplayJsonLd(hub: GameHub, slug: string) {
  const e = hub.entity;
  const a = e.attributes || {};
  const path = `/game/${slug}`;
  const image = e.imageUrl || igdbImage(a.cover_image_id) || undefined;
  const game = videoGameJsonLd({
    name: e.canonicalName,
    path,
    description: e.description,
    image,
    developer: a.developer,
    publisher: a.publisher,
    genres: a.genres,
    platforms: a.platforms,
    datePublished: a.release_date,
  });
  const crumbs = breadcrumbJsonLd([
    { name: 'Games', path: '/games' },
    { name: e.canonicalName, path },
  ]);
  const nodes = [game, crumbs];
  if (hub.gameplay && hub.gameplay.units.length > 0) {
    nodes.push(
      itemListJsonLd({
        name: `${e.canonicalName} Classes`,
        items: hub.gameplay.units.map((c) => ({ name: c.canonicalName, path: `${path}/class/${c.slug}` })),
      }),
    );
  }
  if (hub.gameplay?.faq?.length) {
    nodes.push(faqJsonLd(hub.gameplay.faq.map((f) => ({ question: f.question, answer: f.answer }))));
  }
  return graph(nodes);
}
