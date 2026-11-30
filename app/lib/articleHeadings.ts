import { Element, htmlToDOM, type DOMNode } from 'html-react-parser';
import { render } from 'dom-serializer';

export function headingText(node: DOMNode): string {
  if (node.type === 'text') return node.data;
  return 'children' in node ? (node.children as DOMNode[]).map(headingText).join('') : '';
}

export function headingId(node: Element): string {
  return node.attribs.id || headingText(node).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export function articleHeadings(content: string) {
  const result: { id: string; text: string; level: number }[] = [];
  function visit(nodes: DOMNode[]) {
    for (const node of nodes) {
      if (!(node instanceof Element)) continue;
      if (/^h[2-4]$/.test(node.name)) {
        const text = headingText(node).trim();
        if (text) result.push({ id: headingId(node), text, level: Number(node.name[1]) });
      }
      visit(node.children as DOMNode[]);
    }
  }
  visit(htmlToDOM(content));
  return result;
}

/**
 * Gives every h2-h4 of the article a unique `id`, so two headings with the same
 * text no longer share an anchor (invalid HTML, and the table of contents would
 * jump to the first one twice).
 *
 * Runs once on the WHOLE article, before the table of contents and the body
 * sections are built: the body renders each section in a separate pass, so a
 * counter there could not see earlier sections. Once the id is an attribute,
 * headingId() reads it everywhere and all consumers agree.
 *
 * The first heading of each name keeps exactly the id headingId() gives it today,
 * so existing #anchors keep working. Repeats get -2, -3...; a heading whose text
 * slugs to nothing (accents only, non-latin) gets section-<position>. The HTML is
 * only re-serialized when at least one id had to change.
 */
export function withUniqueHeadingIds(html: string): string {
  if (!html) return html;
  try {
    const headings: Element[] = [];
    const visit = (nodes: DOMNode[]) => {
      for (const node of nodes) {
        if (!(node instanceof Element)) continue;
        if (/^h[2-4]$/.test(node.name)) headings.push(node);
        visit(node.children as DOMNode[]);
      }
    };
    const dom = htmlToDOM(html);
    visit(dom);

    const wanted = headings.map((heading, index) => headingId(heading) || `section-${index + 1}`);
    // A repeat must never take an id that a later first-occurrence owns.
    const claimed = new Set(wanted);
    const used = new Set<string>();
    let changed = false;
    headings.forEach((heading, index) => {
      const base = wanted[index];
      let id = base;
      if (used.has(id)) {
        let n = 2;
        while (used.has(`${base}-${n}`) || claimed.has(`${base}-${n}`)) n++;
        id = `${base}-${n}`;
      }
      used.add(id);
      if (id !== headingId(heading)) {
        heading.attribs.id = id;
        changed = true;
      }
    });

    return changed ? render(dom, { encodeEntities: 'utf8' }) : html;
  } catch {
    // Never take an article down over anchors.
    return html;
  }
}
