import type { ReviewConfig } from '../Review/ReviewSummary';

// Shared by the article page (visible review summary) and app/[slug]/page.tsx
// (Review JSON-LD pros/cons), so the pros/cons are parsed in exactly one place.

// Extract optional embedded review config from HTML comments
export function extractReviewConfig(html: string): { config?: ReviewConfig; cleaned: string } {
  if (!html) return { cleaned: html };
  // 1) JSON-in-comment method
  const jsonRegex = /<!--\s*(?:fb-)?review\s*:?\s*(\{[\s\S]*?\})\s*-->/i;
  const jsonMatch = html.match(jsonRegex);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]) as ReviewConfig;
      const cleaned = html.replace(jsonMatch[0], '');
      return { config: parsed, cleaned };
    } catch {
      // fall through
    }
  }

  // 2) fb-review HTML block method
  const blockRegex = /<div[^>]*class=["'][^"']*fb-review[^"']*["'][^>]*>([\s\S]*?)<\/div>/i;
  const blockMatch = html.match(blockRegex);
  if (blockMatch) {
    const wholeDiv = blockMatch[0];
    const inner = blockMatch[1];
    const openTagMatch = wholeDiv.match(/<div[^>]*>/i);
    const openTag = openTagMatch ? openTagMatch[0] : '';
    const getAttr = (name: string) => {
      const m = openTag.match(new RegExp(`data-${name}=["']([^"']*)["']`, 'i'));
      return m ? m[1] : undefined;
    };
    const scoreStr = getAttr('score');
    const score = scoreStr != null ? Number(scoreStr) : undefined;
    const backgroundImage = getAttr('bg') || getAttr('background') || getAttr('backgroundImage');
    const verdictTitle = getAttr('verdict');

    const extractList = (className: string): string[] => {
      const ulMatch = inner.match(new RegExp(`<ul[^>]*class=["'][^"']*${className}[^"']*["'][^>]*>([\\s\\S]*?)<\\/ul>`, 'i'));
      if (!ulMatch) return [];
      const items = Array.from(ulMatch[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi));
      return items.map((m) => m[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    };

    const pros = extractList('fb-pros');
    const cons = extractList('fb-cons');

    // ratings as <ul class="fb-ratings"><li data-label="Gameplay" data-score="8.5"></li>...</ul>
    const ratings: ReviewConfig['ratings'] = [];
    const ratingsUl = inner.match(/<ul[^>]*class=["'][^"']*fb-ratings[^"']*["'][^>]*>([\s\S]*?)<\/ul>/i);
    if (ratingsUl) {
      const liMatches = Array.from(ratingsUl[1].matchAll(/<li([^>]*)>([\s\S]*?)<\/li>/gi));
      for (const m of liMatches) {
        const attrs = m[1] || '';
        const labelMatch = attrs.match(/data-label=["']([^"']*)["']/i);
        const scoreMatch = attrs.match(/data-score=["']([^"']*)["']/i);
        const label = labelMatch ? labelMatch[1] : m[2].replace(/<[^>]*>/g, ' ').trim().split(':')[0];
        const s = scoreMatch ? Number(scoreMatch[1]) : Number((m[2].match(/([0-9]+(?:\.[0-9]+)?)/) || [])[1]);
        if (label && !Number.isNaN(s)) ratings.push({ label, score: s });
      }
    }

    // conclusion paragraph: <p class="fb-conclusion">...</p>
    const conclMatch = inner.match(/<p[^>]*class=["'][^"']*fb-conclusion[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    const conclusion = conclMatch ? conclMatch[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : undefined;

    const config: ReviewConfig = {
      score,
      backgroundImage,
      verdictTitle,
      pros,
      cons,
      ratings,
      ...(conclusion ? { conclusion } : {}),
    };
    const cleaned = html.replace(wholeDiv, '');
    return { config, cleaned };
  }

  // 3) Auto-extract from content patterns: Verdict heading + Score + TL;DR
  const scoreRegex = /(?:Score|Provisional\s+score)\s*:?\s*(\d+(?:[.,]\d+)?)\s*\/\s*10/i;
  const scoreMatchGlobal = html.match(scoreRegex);

  // Find h2 heading containing "verdict"
  const h2Regex = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
  let verdictMatch: RegExpExecArray | null = null;
  let h2Match: RegExpExecArray | null;
  while ((h2Match = h2Regex.exec(html)) !== null) {
    const headingText = h2Match[1].replace(/<[^>]*>/g, '').trim();
    if (/verdict/i.test(headingText)) {
      verdictMatch = h2Match;
      break;
    }
  }

  if (verdictMatch || scoreMatchGlobal) {
    let verdictTitle: string | undefined;
    let conclusion: string | undefined;
    let score: number | undefined;
    const pros: string[] = [];
    const cons: string[] = [];
    let cleanedHtml = html;

    if (scoreMatchGlobal) {
      score = parseFloat(scoreMatchGlobal[1].replace(',', '.'));
    }

    if (verdictMatch) {
      const verdictIdx = verdictMatch.index;

      // Extract verdict title (strip "Verdict:" prefix and score suffix)
      const rawHeadingText = verdictMatch[1].replace(/<[^>]*>/g, '').trim();
      // Fallback: extract score from heading if not found in body (e.g. "Verdict: ... – 8/10")
      if (score === undefined) {
        const headingScoreMatch = rawHeadingText.match(/(\d+(?:[.,]\d+)?)\s*\/\s*10/);
        if (headingScoreMatch) score = parseFloat(headingScoreMatch[1].replace(',', '.'));
      }
      let rawTitle = rawHeadingText;
      rawTitle = rawTitle.replace(/^(?:FinalBoss\s+)?Verdict\s*(?:\([^)]*\))?\s*[:–—-]\s*/i, '').trim();
      rawTitle = rawTitle.replace(/\s*[-–—]\s*\d+(?:[.,]\d+)?\s*\/\s*10\s*$/, '').trim();
      if (rawTitle) verdictTitle = rawTitle;

      const afterVerdict = html.slice(verdictIdx + verdictMatch[0].length);

      // Find TL;DR heading
      const tldrRegex = /<h2[^>]*>[\s\S]*?TL;?\s*DR[\s\S]*?<\/h2>/i;
      const tldrMatch = afterVerdict.match(tldrRegex);

      // Conclusion = paragraphs between verdict heading and TL;DR (or end)
      const conclusionHtml = tldrMatch
        ? afterVerdict.slice(0, afterVerdict.indexOf(tldrMatch[0]))
        : afterVerdict;

      const paragraphs: string[] = [];
      const pMatches = Array.from(conclusionHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi));
      for (const m of pMatches) {
        const text = m[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        if (scoreRegex.test(text)) continue; // skip score paragraph
        if (text) paragraphs.push(text);
      }
      conclusion = paragraphs.join('\n\n');

      // Extract pros/cons from TL;DR bullets
      if (tldrMatch) {
        const tldrIdx = afterVerdict.indexOf(tldrMatch[0]);
        const afterTldr = afterVerdict.slice(tldrIdx + tldrMatch[0].length);
        const ulMatch = afterTldr.match(/<ul[^>]*>([\s\S]*?)<\/ul>/i);
        if (ulMatch) {
          const items = Array.from(ulMatch[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi));
          for (const item of items) {
            const text = item[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
            if (/^[+✓✔]/.test(text) || /^Pros?\s*:/i.test(text)) {
              pros.push(text.replace(/^(?:[+✓✔]\s*|Pros?\s*:\s*)/i, ''));
            } else if (/^[-–—✗✘]/.test(text) || /^Cons?\s*:/i.test(text)) {
              cons.push(text.replace(/^(?:[-–—✗✘]\s*|Cons?\s*:\s*)/i, ''));
            }
          }
        }
      }

      // Strip everything from verdict heading onwards
      cleanedHtml = html.slice(0, verdictIdx);
    } else {
      // Only score found, no verdict heading — remove the score paragraph
      cleanedHtml = html.replace(
        /<p\b[^>]*>(?:(?!<\/p>)[\s\S])*(?:Score|Provisional\s+score)\s*:?\s*\d+(?:[.,]\d+)?\s*\/\s*10(?:(?!<\/p>)[\s\S])*<\/p>/gi,
        ''
      );
    }

    const config: ReviewConfig = {
      score,
      verdictTitle,
      conclusion: conclusion || undefined,
      ...(pros.length > 0 ? { pros } : {}),
      ...(cons.length > 0 ? { cons } : {}),
    };

    return { config, cleaned: cleanedHtml };
  }

  return { cleaned: html };
}
