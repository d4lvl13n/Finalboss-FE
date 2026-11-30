// app/write-for-us/page.tsx

import Header from '../components/Header';
import Footer from '../components/Footer';
import { buildPageMetadata } from '../lib/seo';
import siteConfig from '../lib/siteConfig';
import { t } from '../lib/i18n';
import { en } from '../lib/i18n/translations/en';
import { fr } from '../lib/i18n/translations/fr';

export const metadata = buildPageMetadata({
  title: t('pages.writeForUs.heading'),
  description: t('seoPeople.writeForUs.metaDescription', { name: siteConfig.name }),
  path: '/write-for-us',
  translated: true,
});

// t() only returns strings; the two bullet lists are arrays in the translations.
const lists = (siteConfig.locale === 'fr' ? fr : en).pages.writeForUs;
const topics: readonly string[] = lists.topics;
const requirements: readonly string[] = lists.requirements;

export default function WriteForUsPage() {
  return (
    <>
      <Header />
      <div className="min-h-screen bg-gray-900 text-white px-4 py-24">
        <div className="container mx-auto">
          <h1 className="text-5xl font-bold mb-12 text-center">{t('pages.writeForUs.heading')}</h1>
          
          <div className="text-lg leading-relaxed mb-16">
            <h2 className="text-4xl font-bold mb-8 text-center">{t('pages.writeForUs.section1Heading')}</h2>
            <p className="mb-4">{t('pages.writeForUs.section1Content')}</p>
          </div>

          <div className="text-lg leading-relaxed mb-16">
            <h2 className="text-4xl font-bold mb-8 text-center">{t('pages.writeForUs.section2Heading')}</h2>
            <p className="mb-4">{t('pages.writeForUs.section2Content', { name: siteConfig.name })}</p>
          </div>
          
          <div className="text-lg leading-relaxed mb-16">
            <h2 className="text-4xl font-bold mb-8 text-center">{t('pages.writeForUs.section3Heading')}</h2>
            <p className="mb-4">{t('pages.writeForUs.section3Intro')}</p>
            <ul className="list-disc list-inside mb-4">
              {topics.map((topic) => (
                <li key={topic}>{topic}</li>
              ))}
            </ul>
            <p className="mb-4">{t('pages.writeForUs.section3Outro')}</p>
          </div>

          <div className="text-lg leading-relaxed mb-16">
            <h2 className="text-4xl font-bold mb-8 text-center">{t('pages.writeForUs.section4Heading')}</h2>
            <p className="mb-4">{t('pages.writeForUs.section4Intro')}</p>
            <ul className="list-disc list-inside mb-4">
              {requirements.map((requirement) => (
                <li key={requirement}>{requirement}</li>
              ))}
            </ul>
            <p className="mb-4">{t('pages.writeForUs.section4Outro1')}<a href={`mailto:${siteConfig.contactEmail}`} className="text-yellow-400">{siteConfig.contactEmail}</a>{t('pages.writeForUs.section4Outro2')}</p>
          </div>

          <div className="text-lg leading-relaxed mb-16">
            <h2 className="text-4xl font-bold mb-8 text-center">{t('pages.writeForUs.section5Heading', { name: siteConfig.name })}</h2>
            <p className="mb-4">{t('pages.writeForUs.section5Content', { name: siteConfig.name })}</p>
          </div>

          <div className="text-lg leading-relaxed mb-16">
            <h2 className="text-4xl font-bold mb-8 text-center">{t('pages.writeForUs.section6Heading')}</h2>
            <p className="mb-4">{t('pages.writeForUs.section6Content')}</p>
          </div>

          <div className="text-center">
            <a href={`mailto:${siteConfig.contactEmail}`} className="inline-block bg-yellow-400 text-black font-bold py-3 px-8 rounded-full hover:bg-yellow-300 transition-colors">
              <span>{t('pages.writeForUs.submitButton')}</span>
            </a>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}
