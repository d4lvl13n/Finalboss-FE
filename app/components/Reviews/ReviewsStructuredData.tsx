import SectionStructuredData from '../Section/SectionStructuredData';
import { sectionInfo } from '../../lib/sections';

// The listing page is a collection of reviews. Each review's own page carries
// the Review markup with its rating; repeating a rating here would misstate it.
export default function ReviewsStructuredData({ reviews }: { reviews: { title: string; slug: string }[] }) {
  const section = sectionInfo('reviews');
  return (
    <SectionStructuredData
      name={section.title}
      description={section.description}
      path={section.path}
      crumbs={[{ name: section.label, path: section.path }]}
      posts={reviews}
    />
  );
}
