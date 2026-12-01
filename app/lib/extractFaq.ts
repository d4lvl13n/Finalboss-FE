import { Element, htmlToDOM, type DOMNode } from 'html-react-parser';
import { decodeEntities } from './categoryHref';

export interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_HEADING_RE =
  /^(?:frequently\s+asked\s+questions|faq|quick\s+faq|questions\s+fr[ée]quentes|foire\s+aux\s+questions)\b/i;

function nodeText(node: DOMNode): string {
  if (node.type === 'text') return node.data;
  if ('children' in node) {
    const children = node.children as DOMNode[];
    if (node instanceof Element && (node.name === 'br' || node.name === 'li')) {
      const inner = children.map(nodeText).join('');
      return node.name === 'br' ? ' ' : `${inner} `;
    }
    return children.map(nodeText).join('');
  }
  return '';
}

function cleanText(raw: string): string {
  return decodeEntities(raw).replace(/\s+/g, ' ').trim();
}

function hasClass(el: Element, cls: string): boolean {
  const value = el.attribs?.class;
  if (!value) return false;
  return value.split(/\s+/).includes(cls);
}

function isFooterNode(el: Element): boolean {
  return (
    hasClass(el, 'fb-hub-footer') ||
    hasClass(el, 'media-credits') ||
    hasClass(el, 'fb-related') ||
    el.name === 'hr'
  );
}

/**
 * Extract Q&A pairs from a sequence of sibling DOM nodes:
 * - Supports `<details><summary>Q</summary><p>A</p></details>`
 * - Supports `<div class="fb-faq-item"><h3>Q</h3><p>A</p></div>`
 * - Supports flat `<h3>Q</h3><p>A</p>...` sequences
 */
function extractFromNodes(nodes: DOMNode[], stopAtH2: boolean): FaqItem[] {
  const items: FaqItem[] = [];
  let currentQ: string | null = null;
  let answerParts: string[] = [];

  const flush = () => {
    if (!currentQ) return;
    const answer = cleanText(answerParts.join(' '));
    if (currentQ.length >= 6 && answer.length >= 15) {
      items.push({ question: currentQ, answer });
    }
    currentQ = null;
    answerParts = [];
  };

  for (const node of nodes) {
    if (!(node instanceof Element)) continue;

    if (stopAtH2 && (node.name === 'h2' || isFooterNode(node))) {
      flush();
      break;
    }
    if (isFooterNode(node)) {
      flush();
      continue;
    }

    if (node.name === 'details') {
      flush();
      const children = node.children as DOMNode[];
      const summary = children.find((c): c is Element => c instanceof Element && c.name === 'summary');
      if (!summary) continue;
      const q = cleanText(nodeText(summary));
      const a = cleanText(
        children
          .filter((c) => c !== summary)
          .map(nodeText)
          .join(' '),
      );
      if (q.length >= 6 && a.length >= 15) {
        items.push({ question: q, answer: a });
      }
      continue;
    }

    if (hasClass(node, 'fb-faq-item')) {
      flush();
      const nested = extractFromNodes(node.children as DOMNode[], false);
      items.push(...nested);
      continue;
    }

    if (node.name === 'h3' || node.name === 'h4') {
      flush();
      const q = cleanText(nodeText(node));
      if (q) currentQ = q;
      continue;
    }

    if (currentQ && /^(p|ul|ol|div|blockquote)$/.test(node.name)) {
      const part = cleanText(nodeText(node));
      if (part) answerParts.push(part);
    }
  }

  flush();
  return items;
}

/**
 * Extracts verified on-page FAQ pairs from WordPress article HTML so
 * `app/[slug]/page.tsx` can emit matching `FAQPage` JSON-LD automatically.
 *
 * Returns at least 2 Q&A pairs or an empty array (never emits thin 1-item FAQ schema).
 */
export function extractArticleFaq(html: string | undefined): FaqItem[] {
  if (!html) return [];
  try {
    const dom = htmlToDOM(html);

    // 1. Prefer an explicit `.fb-faq` container anywhere in the article.
    const findFaqContainer = (nodes: DOMNode[]): Element | null => {
      for (const node of nodes) {
        if (!(node instanceof Element)) continue;
        if (hasClass(node, 'fb-faq')) return node;
        const found = findFaqContainer(node.children as DOMNode[]);
        if (found) return found;
      }
      return null;
    };

    const faqContainer = findFaqContainer(dom);
    if (faqContainer) {
      const items = extractFromNodes(faqContainer.children as DOMNode[], false);
      return items.length >= 2 ? items : [];
    }

    // 2. Fallback: a top-level `<h2>Frequently Asked Questions</h2>` (EN/FR)
    //    followed by `<h3>` + `<p>` sibling pairs.
    for (let i = 0; i < dom.length; i++) {
      const node = dom[i];
      if (node instanceof Element && node.name === 'h2') {
        const heading = cleanText(nodeText(node));
        if (FAQ_HEADING_RE.test(heading)) {
          const items = extractFromNodes(dom.slice(i + 1), true);
          return items.length >= 2 ? items : [];
        }
      }
    }

    return [];
  } catch {
    return [];
  }
}
