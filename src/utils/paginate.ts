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

function charWidth(ch: string, isMono: boolean): number {
  if (isMono) return 1;
  if (ch === ' ' || ch === '\t') return 0.5;
  if ('ilIjtfr.,:;!\'`|1'.includes(ch)) return 0.58;
  if ('mwMWQGO'.includes(ch)) return 1.38;
  if (ch >= 'A' && ch <= 'Z') return 1.15;
  return 0.94;
}

/**
 * Estimates visual line capacity of a sheet accounting for font width,
 * whether a title is present, and full-height ruled notes layout.
 */
function estimateMaxUnits(
  fontClass: string,
  kind: 'first-letter' | 'first-framed' | 'first-full' | 'continuation',
  hasTitle: boolean,
  isMobile: boolean
): { maxWidth: number; maxLines: number; isMono: boolean } {
  const isMono = fontClass === 'font-mono';
  // Calibrated to the full ruled text area inside the page border
  const maxWidth = isMobile
    ? isMono
      ? 31
      : 38
    : isMono
    ? 46
    : 51.5;

  if (kind === 'first-framed') {
    return { maxWidth, maxLines: isMobile ? (hasTitle ? 5 : 6) : hasTitle ? 9 : 11, isMono };
  }
  if (kind === 'first-full') {
    return { maxWidth, maxLines: isMobile ? 4 : 5, isMono };
  }
  if (kind === 'first-letter') {
    // No title reclaims ~2 full extra lines so the page fills completely top to bottom
    return {
      maxWidth,
      maxLines: isMobile ? (hasTitle ? 12 : 14) : hasTitle ? 18 : 20,
      isMono,
    };
  }
  // Pure continuation sheet has no title/photo so it fills every single ruled line
  return { maxWidth, maxLines: isMobile ? 14 : 20, isMono };
}

/**
 * Takes a word-safe chunk from `text` starting at `startIndex` that fits cleanly
 * inside `(maxWidth, maxLines)` preserving paragraph breaks.
 */
function takeFittingChunk(
  text: string,
  startIndex: number,
  maxWidth: number,
  maxLines: number,
  isMono: boolean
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
  let widthSinceBreak = 0;

  while (i < text.length) {
    const ch = text[i];

    if (ch === '\r') {
      i++;
      continue;
    }

    if (ch === '\n') {
      lastBreakIndex = i;
      widthSinceBreak = 0;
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

    const w = charWidth(ch, isMono);

    if (ch === ' ' || ch === '\t') {
      lastBreakIndex = i;
      widthSinceBreak = 0;
    } else {
      widthSinceBreak += w;
    }

    col += w;
    if (col > maxWidth) {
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
      // Carry the current word's proportional width onto the wrapped line
      if (lastBreakIndex > chunkStart && widthSinceBreak < maxWidth) {
        col = widthSinceBreak;
      } else {
        col = w;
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
  const hasTitle = Boolean(page.title && page.title.trim().length > 0);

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
    const isMono = meta.fontClass === 'font-mono';
    const captionFit = takeFittingChunk(trimmedBody, 0, isMobile ? 32 : 46, 2, isMono);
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
    const contSpec = estimateMaxUnits(meta.fontClass, 'continuation', false, isMobile);
    let safety = 0;
    while (idx < trimmedBody.length && safety < 24) {
      const { chunk, nextIndex } = takeFittingChunk(
        trimmedBody,
        idx,
        contSpec.maxWidth,
        contSpec.maxLines,
        contSpec.isMono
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

  const firstSpec = estimateMaxUnits(meta.fontClass, firstKind, hasTitle, isMobile);
  const contSpec = estimateMaxUnits(meta.fontClass, 'continuation', false, isMobile);

  const chunks: string[] = [];
  let idx = 0;
  let safety = 0;

  while (idx < trimmedBody.length && safety < 24) {
    const spec = chunks.length === 0 ? firstSpec : contSpec;
    const { chunk, nextIndex } = takeFittingChunk(
      trimmedBody,
      idx,
      spec.maxWidth,
      spec.maxLines,
      spec.isMono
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
