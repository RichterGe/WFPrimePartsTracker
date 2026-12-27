export interface WikiAcquisitionResult {
  title: string;
  section: 'Acquisition' | 'Summary';
  paragraphs: string[];
}

const SESSION_PREFIX = 'wf-wiki-acq:v1:';
const MAX_PARAGRAPHS = 3;
const MAX_TOTAL_CHARS = 650;

const BOILERPLATE_RE =
  /^(?:all drop rates data is obtained|see mission rewards|for more detailed definitions|this page is a stub)/i;

const memoryCache = new Map<string, WikiAcquisitionResult>();
const inFlight = new Map<string, Promise<WikiAcquisitionResult>>();

export function getWikiTitleFromUrl(wikiUrl: string): string | null {
  try {
    const parsed = new URL(wikiUrl);
    const idx = parsed.pathname.indexOf('/w/');
    if (idx === -1) return null;
    const raw = parsed.pathname.slice(idx + 3);
    if (!raw) return null;
    return decodeURIComponent(raw).replace(/_/g, ' ').trim() || null;
  } catch {
    return null;
  }
}

export function getCachedWikiAcquisition(wikiUrl: string): WikiAcquisitionResult | null {
  const title = getWikiTitleFromUrl(wikiUrl);
  if (!title) return null;
  const mem = memoryCache.get(title);
  if (mem) return mem;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_PREFIX}${title}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WikiAcquisitionResult;
    if (parsed && Array.isArray(parsed.paragraphs)) {
      memoryCache.set(title, parsed);
      return parsed;
    }
  } catch {
    // sessionStorage unavailable or corrupted
  }
  return null;
}

function saveCache(title: string, result: WikiAcquisitionResult): void {
  memoryCache.set(title, result);
  try {
    window.sessionStorage.setItem(`${SESSION_PREFIX}${title}`, JSON.stringify(result));
  } catch {
    // Ignore storage quota errors
  }
}

function cleanParagraphElement(p: Element): string {
  const clone = p.cloneNode(true) as Element;

  // Drop citation superscripts, scripts, styles
  for (const junk of clone.querySelectorAll('sup.reference, sup, style, script, .mw-editsection')) {
    junk.remove();
  }

  // Warframe Wiki renders currency values as:
  // <span style="display:none" class="sortkey">500 Standing</span>
  // <span class="mobile-hidden">[icon] 500</span>
  // Keep the readable sortkey text and remove the icon-only mobile-hidden duplicate.
  for (const sortkey of clone.querySelectorAll('.sortkey')) {
    const parent = sortkey.parentElement;
    const mobileHidden = parent?.querySelector('.mobile-hidden');
    if (mobileHidden) {
      mobileHidden.remove();
      sortkey.removeAttribute('style');
    } else {
      sortkey.remove();
    }
  }

  // Remove any remaining hidden elements
  for (const hidden of clone.querySelectorAll('[style*="display:none"], [style*="display: none"]')) {
    hidden.remove();
  }

  // Replace icon-only links that have a useful non-file title (e.g., Standing / Credits / Platinum)
  for (const link of clone.querySelectorAll('a[title]')) {
    if (link.textContent?.trim() === '') {
      const linkTitle = link.getAttribute('title')?.trim() ?? '';
      if (linkTitle && !/^File:/i.test(linkTitle)) {
        const nextText = link.nextSibling?.textContent?.trim() ?? '';
        // Only insert if the next text doesn't already start with the same label
        if (!nextText.toLowerCase().startsWith(linkTitle.toLowerCase())) {
          link.replaceWith(` ${linkTitle} `);
          continue;
        }
      }
      link.remove();
    }
  }

  // Remove any remaining images so alt filenames don't leak
  for (const img of clone.querySelectorAll('img')) {
    img.remove();
  }

  let text = (clone.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+/g, ' ')
    .trim();

  // Deduplicate accidental doubled currency/word tokens (e.g. "Standing Standing")
  text = text.replace(/\b(\w+(?:\s+\w+)?)\s+\1\b/gi, '$1');

  return text;
}

function isHeadingLevel(el: Element, level: 2 | 3): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag === `h${level}`) return true;
  if (el.classList.contains(`mw-heading${level}`)) return true;
  if (el.classList.contains('mw-heading') && el.querySelector(`h${level}`)) return true;
  return false;
}

function collectParagraphs(candidates: Element[]): string[] {
  const paragraphs: string[] = [];
  let totalChars = 0;

  for (const p of candidates) {
    const text = cleanParagraphElement(p);
    if (text.length < 18) continue;
    if (BOILERPLATE_RE.test(text)) continue;

    // Always allow the first paragraph; allow subsequent paragraphs up to the char cap
    if (paragraphs.length > 0 && totalChars + text.length > MAX_TOTAL_CHARS) {
      break;
    }

    paragraphs.push(text);
    totalChars += text.length;

    if (paragraphs.length >= MAX_PARAGRAPHS || totalChars >= MAX_TOTAL_CHARS) {
      break;
    }
  }

  return paragraphs;
}

/**
 * Extract the Acquisition prose paragraphs (never tables or lists) from MediaWiki parsed HTML.
 * Falls back to the article's lead summary paragraphs when no Acquisition heading exists.
 */
export function extractWikiAcquisitionFromHtml(html: string, title: string): WikiAcquisitionResult {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.querySelector('.mw-parser-output') ?? doc.body;

  // Locate the Acquisition heading (h2/h3 with id="Acquisition" or matching text)
  let acqHeading: Element | null = root.querySelector('#Acquisition');
  if (!acqHeading) {
    for (const h of root.querySelectorAll('h2, h3')) {
      if (h.textContent?.trim().toLowerCase() === 'acquisition') {
        acqHeading = h;
        break;
      }
    }
  }

  if (acqHeading) {
    const startEl = acqHeading.closest('.mw-heading') ?? acqHeading;
    const paragraphEls: Element[] = [];
    let el = startEl.nextElementSibling;

    while (el) {
      if (isHeadingLevel(el, 2)) break;
      if (isHeadingLevel(el, 3) && paragraphEls.length > 0) break;

      const tag = el.tagName.toLowerCase();
      if (tag === 'p') {
        paragraphEls.push(el);
      }
      // Explicitly skip <table>, <ul>, <ol>, <div> (drop tables, collapsibles, tabbers, galleries)
      el = el.nextElementSibling;
    }

    const paragraphs = collectParagraphs(paragraphEls);
    if (paragraphs.length > 0) {
      return { title, section: 'Acquisition', paragraphs };
    }
  }

  // Fallback: lead paragraphs before the first major heading
  const leadEls: Element[] = [];
  for (const child of Array.from(root.children)) {
    if (isHeadingLevel(child, 2) || isHeadingLevel(child, 3)) break;
    if (child.tagName.toLowerCase() === 'p') {
      leadEls.push(child);
    }
  }

  return {
    title,
    section: 'Summary',
    paragraphs: collectParagraphs(leadEls),
  };
}

export async function fetchWikiAcquisition(wikiUrl: string): Promise<WikiAcquisitionResult> {
  const title = getWikiTitleFromUrl(wikiUrl);
  if (!title) {
    throw new Error('Invalid Warframe Wiki URL');
  }

  const cached = getCachedWikiAcquisition(wikiUrl);
  if (cached) return cached;

  const existing = inFlight.get(title);
  if (existing) return existing;

  const promise = (async () => {
    const apiUrl = `https://wiki.warframe.com/api.php?action=parse&page=${encodeURIComponent(
      title,
    )}&prop=text&redirects=1&disabletoc=1&disableeditsection=1&format=json&origin=*`;

    const res = await fetch(apiUrl);
    if (!res.ok) {
      throw new Error(`Wiki API HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      error?: { info?: string };
      parse?: { title?: string; text?: { '*'?: string } };
    };
    if (json.error) {
      throw new Error(json.error.info || 'Wiki page not found');
    }
    const html = json.parse?.text?.['*'] ?? '';
    const resolvedTitle = json.parse?.title || title;
    const result = extractWikiAcquisitionFromHtml(html, resolvedTitle);
    saveCache(title, result);
    return result;
  })();

  inFlight.set(title, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(title);
  }
}
