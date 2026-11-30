import SectionStructuredData from '../Section/SectionStructuredData';
import { t } from '../../lib/i18n';
import { gameNameFromCategory, sectionInfo } from '../../lib/sections';
import { decodeEntities } from '../../lib/categoryHref';

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface Guide {
  id: string;
  title: string;
  slug: string;
}

interface GuidesStructuredDataProps {
  categories: Category[];
  guides: Guide[];
}

// The guides listing is a collection of guides and of the per-game pages under
// it. Those game pages are category listings, not articles: they are listed
// by address and name only, with no Article type.
export default function GuidesStructuredData({ categories, guides }: GuidesStructuredDataProps) {
  const section = sectionInfo('guides');
  return (
    <SectionStructuredData
      name={section.title}
      description={section.description}
      path={section.path}
      crumbs={[{ name: section.label, path: section.path }]}
      links={categories.map((category) => ({
        name: t('seoSections.guideGameTitle', { game: gameNameFromCategory(decodeEntities(category.name)) }),
        path: `${section.path}/${category.slug}`,
      }))}
      posts={guides}
    />
  );
}
