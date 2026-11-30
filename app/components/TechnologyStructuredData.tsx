import SectionStructuredData from './Section/SectionStructuredData';
import { sectionInfo } from '../lib/sections';

export default function TechnologyStructuredData({ articles }: { articles: { title: string; slug: string }[] }) {
  const section = sectionInfo('technology');
  return (
    <SectionStructuredData
      name={section.title}
      description={section.description}
      path={section.path}
      crumbs={[{ name: section.label, path: section.path }]}
      posts={articles}
    />
  );
}
