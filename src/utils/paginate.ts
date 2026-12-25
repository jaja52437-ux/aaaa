import { PAGE_THEMES } from '../data/themes';
import type { PageConfig } from '../types/book';
import { computeBookLayout, type BookLayout } from './layout';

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

function getDefaultLayout(isMobile: boolean): BookLayout {
  return isMobile ? computeBookLayout(390, 800) : computeBookLayout(1280, 820);
}

/**
 * Computes exact line width & line count capacity directly from the real
 * rendered pixel box of the page so zero lines clip on any phone or PC.
 */
function estimateMaxUnits(
  page: PageConfig,
  fontClass: string,
  kind: 'first-letter' | 'first-framed' | 'first-full' | 'continuation',
  hasTitle: boolean,
  layout: BookLayout
): { maxWidth: number; maxLines: number; isMono: boolean } {
  const isMono = fontClass === 'font-mono';
  const isFramed = kind === 'first-framed';
  const fontSize = isFramed ? layout.framedFontSize : layout.fontSize;
  const lineHeight = isFramed ? layout.framedLineHeight : layout.lineHeight;

  const isNotebookRuled =
    page.theme === 'notebook' && page.showLines !== false && page.textAlign !== 'center';
  const isCentered = page.textAlign === 'center';
  const centerPadPx = isCentered ? 8 : 0; // px-1 each side on centered paragraph
  const innerWidthPx = Math.max(
    120,
    layout.pageWidth - layout.padX * 2 - (isNotebookRuled ? layout.notebookPadLeft : 0) - centerPadPx
  );

  // Calibrated to Lora serif & JetBrains Mono rendered widths with slight safety cushion
  // so OS fallback fonts never force an unexpected extra wrap that clips the bottom line.
  const unitPx = fontSize * (isMono ? 0.63 : 0.605);
  const maxWidth = Math.max(18, innerWidthPx / unitPx);

  if (kind === 'first-full') {
    const approxChars = Math.max(20, Math.floor(innerWidthPx / (fontSize * 0.56)));
    return {
      maxWidth: approxChars,
      maxLines: layout.isMobile ? 3 : 5,
      isMono,
    };
  }

  // Fixed chrome matching PageCanvas.tsx:
  // padY*2 + folio header (~22px) + content pt-1.5 pb-1 (10px) + signature footer (~28px)
  const fixedChromePx = layout.padY * 2 + 60;
  let availablePx = layout.pageHeight - fixedChromePx;

  if (isFramed) {
    const photoHeight = Math.min(layout.framedPhotoMaxHeight, layout.pageHeight * 0.36);
    availablePx -= photoHeight + 8; // mb-2
  }

  if (hasTitle && kind !== 'continuation') {
    const titleText = page.title.trim();
    const titleFontPx = isFramed
      ? layout.isMobile
        ? 16
        : 18
      : layout.isMobile
      ? 18
      : 21;
    const estTitleLineChars = Math.max(12, Math.floor((layout.pageWidth - layout.padX * 2) / (titleFontPx * 0.55)));
    const titleLines = Math.min(2, Math.max(1, Math.ceil(titleText.length / estTitleLineChars)));
    const titleHeightPx = titleLines * (titleFontPx * 1.25) + 6; // pb-1.5
    availablePx -= titleHeightPx;
  }

  // Reserve a tiny 2px guard so the bottom descender stays completely inside the border
  const maxLines = Math.max(2, Math.floor((availablePx - 2) / lineHeight));

  return { maxWidth, maxLines, isMono };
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
      linesUsed += 1;
      if (linesUsed > maxLines) {
        if (lastBreakIndex > chunkStart) {
          return {
            chunk: text.slice(chunkStart, lastBreakIndex).trimEnd(),
            nextIndex: lastBreakIndex + 1,
          };
        }
        return {
          chunk: text.slice(chunkStart, i).trimEnd(),
          nextIndex: i,
        };
      }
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
export function paginateSinglePage(
  page: PageConfig,
  layoutOrMobile: BookLayout | boolean = false
): RenderedSheet[] {
  const layout =
    typeof layoutOrMobile === 'boolean' ? getDefaultLayout(layoutOrMobile) : layoutOrMobile;
  const meta = PAGE_THEMES[page.theme];
  const rawBody = (page.body || '').replace(/\r\n/g, '\n');
  const trimmedBody = rawBody.trim();
  const hasTitle = Boolean(page.title && page.title.trim().length > 0);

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
    const captionUnits = Math.max(20, (layout.pageWidth - layout.padX * 2) / 6.8);
    const captionFit = takeFittingChunk(trimmedBody, 0, captionUnits, 2, isMono);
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

    const chunks: string[] = [''];
    let idx = 0;
    const contSpec = estimateMaxUnits(page, meta.fontClass, 'continuation', false, layout);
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

  const firstSpec = estimateMaxUnits(page, meta.fontClass, firstKind, hasTitle, layout);
  const contSpec = estimateMaxUnits(page, meta.fontClass, 'continuation', false, layout);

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
export function buildRenderedSheets(
  pages: PageConfig[],
  layoutOrMobile: BookLayout | boolean = false
): RenderedSheet[] {
  const all: RenderedSheet[] = [];
  for (const page of pages) {
    all.push(...paginateSinglePage(page, layoutOrMobile));
  }
  return all;
}
