import { PAGE_THEMES } from '../data/themes';
import type { PageConfig } from '../types/book';

export interface RenderedSheet {
  /** Unique React key for this physical sheet */
  key: string;
  /** The logical page this sheet belongs to (stays the same across overflow sheets!) */
  page: PageConfig;
  /** Logical page number (1, 2, 3...) */
  logicalPageId: number;
  /** 0-based index within this logical page's overflow chain */
  partIndex: number;
  /** Total physical sheets created from this single logical page */
  partCount: number;
  /** The exact chunk of body text rendered on this sheet */
  bodyChunk: string;
  /** True only for the first physical sheet of a logical page */
  isFirstPart: boolean;
  /** True only for the final physical sheet of a logical page */
  isLastPart: boolean;
}

/**
 * Estimates visual line cost of a text segment accounting for explicit newlines
 * and font character width (monospace is slightly wider than serif/sans).
 */
function estimateMaxUnits(
  fontClass: string,
  kind: 'first-letter' | 'first-framed' | 'first-full' | 'continuation',
  isMobile: boolean
): { maxCharsPerLine: number; maxLines: number } {
  const isMono = fontClass === 'font-mono';
  const charsPerLine = isMobile
    ? isMono
      ? 31
      : 40
    : isMono
    ? 40
    : 52;

  if (kind === 'first-framed') {
    return { maxCharsPerLine: charsPerLine, maxLines: isMobile ? 5 : 8 };
  }
  if (kind === 'first-full') {
    return { maxCharsPerLine: charsPerLine, maxLines: isMobile ? 4 : 5 };
  }
  if (kind === 'first-letter') {
    return { maxCharsPerLine: charsPerLine, maxLines: isMobile ? 11 : 16 };
  }
  // Pure continuation sheet fills the full vertical ruled page from top to bottom
  return { maxCharsPerLine: charsPerLine, maxLines: isMobile ? 13 : 18 };
}

/**
 * Takes a word-safe chunk from `text` starting at `startIndex` that fits cleanly
 * inside `(maxCharsPerLine, maxLines)` preserving paragraph breaks.
 */
function takeFittingChunk(
  text: string,
  startIndex: number,
  maxCharsPerLine: number,
  maxLines: number
): { chunk: string; nextIndex: number } {
  let i = startIndex;
  // Skip leading whitespace at the start of a continuation sheet
  while (i < text.length && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r')) {
    i++;
  }
  const chunkStart = i;
  if (chunkStart >= text.length) {
    return { chunk: '', nextIndex: text.length };
  }

  let linesUsed = 1;
  let col = 0;
  let lastBreakIndex = -1;

  while (i < text.length) {
    const ch = text[i];

    if (ch === '\r') {
      i++;
      continue;
    }

    if (ch === '\n') {
      lastBreakIndex = i;
      linesUsed += 1;
      col = 0;
      if (linesUsed > maxLines) {
        return {
          chunk: text.slice(chunkStart, i).trimEnd(),
          nextIndex: i + 1,
        };
      }
      i++;
      continue;
    }

    if (ch === ' ' || ch === '\t') {
      lastBreakIndex = i;
    }

    col += 1;
    if (col > maxCharsPerLine) {
      // Line wraps: try to break cleanly at the previous word boundary
      linesUsed += 1;
      if (linesUsed > maxLines) {
        if (lastBreakIndex > chunkStart) {
          return {
            chunk: text.slice(chunkStart, lastBreakIndex).trimEnd(),
            nextIndex: lastBreakIndex + 1,
          };
        }
        // Single extra-long word fallback: hard break only if necessary
        return {
          chunk: text.slice(chunkStart, i).trimEnd(),
          nextIndex: i,
        };
      }
      // Estimate characters carried onto the wrapped line
      if (lastBreakIndex > chunkStart && i - lastBreakIndex < maxCharsPerLine) {
        col = i - lastBreakIndex;
      } else {
        col = 1;
      }
    }

    i++;
  }

  return {
    chunk: text.slice(chunkStart).trimEnd(),
    nextIndex: text.length,
  };
}

/**
 * Splits a single logical page into 1, 2, 3, ... physical sheets whenever its
 * letter text overflows, keeping the entire chain tied to the same logical page.
 */
export function paginateSinglePage(page: PageConfig, isMobile = false): RenderedSheet[] {
  const meta = PAGE_THEMES[page.theme];
  const rawBody = (page.body || '').replace(/\r\n/g, '\n');
  const trimmedBody = rawBody.trim();

  // If no body text, always a single clean physical sheet
  if (!trimmedBody) {
    return [
      {
        key: `p${page.id}-0`,
        page,
        logicalPageId: page.id,
        partIndex: 0,
        partCount: 1,
        bodyChunk: '',
        isFirstPart: true,
        isLastPart: true,
      },
    ];
  }

  // Collage mode: keep short caption under collage; push longer letter text onto continuation sheets
  if (page.mediaMode === 'collage' && page.collageImages.length > 0) {
    const captionFit = takeFittingChunk(trimmedBody, 0, isMobile ? 32 : 42, 2);
    if (captionFit.nextIndex >= trimmedBody.length) {
      return [
        {
          key: `p${page.id}-0`,
          page,
          logicalPageId: page.id,
          partIndex: 0,
          partCount: 1,
          bodyChunk: captionFit.chunk,
          isFirstPart: true,
          isLastPart: true,
        },
      ];
    }

    // Collage fills sheet 1; full letter overflows cleanly onto sheet 2, 3...
    const chunks: string[] = [''];
    let idx = 0;
    const contSpec = estimateMaxUnits(meta.fontClass, 'continuation', isMobile);
    let safety = 0;
    while (idx < trimmedBody.length && safety < 24) {
      const { chunk, nextIndex } = takeFittingChunk(
        trimmedBody,
        idx,
        contSpec.maxCharsPerLine,
        contSpec.maxLines
      );
      if (chunk) chunks.push(chunk);
      idx = nextIndex > idx ? nextIndex : trimmedBody.length;
      safety++;
    }

    return chunks.map((chunk, i) => ({
      key: `p${page.id}-${i}`,
      page,
      logicalPageId: page.id,
      partIndex: i,
      partCount: chunks.length,
      bodyChunk: chunk,
      isFirstPart: i === 0,
      isLastPart: i === chunks.length - 1,
    }));
  }

  const firstKind =
    page.mediaMode === 'single'
      ? page.imageFit === 'full'
        ? 'first-full'
        : 'first-framed'
      : 'first-letter';

  const firstSpec = estimateMaxUnits(meta.fontClass, firstKind, isMobile);
  const contSpec = estimateMaxUnits(meta.fontClass, 'continuation', isMobile);

  const chunks: string[] = [];
  let idx = 0;
  let safety = 0;

  while (idx < trimmedBody.length && safety < 24) {
    const spec = chunks.length === 0 ? firstSpec : contSpec;
    const { chunk, nextIndex } = takeFittingChunk(
      trimmedBody,
      idx,
      spec.maxCharsPerLine,
      spec.maxLines
    );
    chunks.push(chunk);
    idx = nextIndex > idx ? nextIndex : trimmedBody.length;
    safety++;
  }

  if (chunks.length === 0) chunks.push('');

  return chunks.map((chunk, i) => ({
    key: `p${page.id}-${i}`,
    page,
    logicalPageId: page.id,
    partIndex: i,
    partCount: chunks.length,
    bodyChunk: chunk,
    isFirstPart: i === 0,
    isLastPart: i === chunks.length - 1,
  }));
}

/**
 * Flattens all logical pages into the full sequence of physical rendered sheets.
 */
export function buildRenderedSheets(pages: PageConfig[], isMobile = false): RenderedSheet[] {
  const all: RenderedSheet[] = [];
  for (const page of pages) {
    all.push(...paginateSinglePage(page, isMobile));
  }
  return all;
}
