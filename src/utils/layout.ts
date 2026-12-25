export interface BookLayout {
  /** Always false for book geometry so phones and PCs share the exact same spread & pagination */
  isMobile: boolean;
  /** True only for UI chrome (placing < / > buttons cleanly below the book on narrow screens) */
  isNarrowViewport: boolean;
  /** Proportional scale applied to the canonical 880x575 3D spread so it fits every screen */
  scale: number;
  /** Canonical overall book spread width in px */
  width: number;
  /** Canonical overall book spread height in px */
  height: number;
  /** Canonical width of a single rendered page in px */
  pageWidth: number;
  /** Canonical height of a single rendered page in px */
  pageHeight: number;
  /** Horizontal page padding on each side in px */
  padX: number;
  /** Vertical page padding on top/bottom in px */
  padY: number;
  /** Body font size in px for standard letter sheets */
  fontSize: number;
  /** Body line height in px for standard letter sheets (matches ruled lines) */
  lineHeight: number;
  /** Body font size in px when a framed photo shares the sheet */
  framedFontSize: number;
  /** Body line height in px when a framed photo shares the sheet */
  framedLineHeight: number;
  /** Extra left padding in px when Notebook theme shows its red margin rule */
  notebookPadLeft: number;
  /** Inner theme border inset in px */
  borderInset: number;
  /** Height cap for framed photo in px */
  framedPhotoMaxHeight: number;
}

const CANONICAL_WIDTH = 880;
const CANONICAL_HEIGHT = 575;
// Extra envelope around the 880x575 spread so protruding top & side bookmarks stay visible
const SAFE_SCENE_WIDTH = 940;
const SAFE_SCENE_HEIGHT = 665;

/**
 * Single canonical desktop-spread geometry used on BOTH phones and PCs.
 * Every device renders the exact same pages, line breaks, and bookmark positions,
 * scaled proportionally to fit the screen without needing "Desktop site" mode.
 */
export function computeBookLayout(viewportW: number, viewportH: number): BookLayout {
  const safeW = Math.max(280, viewportW || 1280);
  const safeH = Math.max(320, viewportH || 820);
  const isNarrowViewport = safeW < 768;

  // Reserve space for bottom nav bar and (on wider screens) floating left/right arrows
  const horizontalReserve = isNarrowViewport ? 10 : 144;
  const verticalReserve = isNarrowViewport ? (safeH < 500 ? 72 : 108) : 100;

  const availW = Math.max(240, safeW - horizontalReserve);
  const availH = Math.max(220, safeH - verticalReserve);

  const rawScale = Math.min(availW / SAFE_SCENE_WIDTH, availH / SAFE_SCENE_HEIGHT);
  // Keep PC crisp at 1:1 desktop size; gently enlarge very tall/wide screens up to 1.08x
  const scale = Math.round(Math.min(1.0, Math.max(0.28, rawScale)) * 1000) / 1000;

  return {
    isMobile: false,
    isNarrowViewport,
    scale,
    width: CANONICAL_WIDTH,
    height: CANONICAL_HEIGHT,
    pageWidth: CANONICAL_WIDTH / 2,
    pageHeight: CANONICAL_HEIGHT,
    padX: 24,
    padY: 16,
    fontSize: 13,
    lineHeight: 24,
    framedFontSize: 11.5,
    framedLineHeight: 22,
    notebookPadLeft: 24,
    borderInset: 12,
    framedPhotoMaxHeight: 175,
  };
}
