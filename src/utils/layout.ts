export interface BookLayout {
  isMobile: boolean;
  width: number;
  height: number;
  pageWidth: number;
  pageHeight: number;
  padX: number;
  padY: number;
  fontSize: number;
  lineHeight: number;
  framedFontSize: number;
  framedLineHeight: number;
  notebookPadLeft: number;
  borderInset: number;
  framedPhotoMaxHeight: number;
}

export function computeBookLayout(viewportW: number, viewportH: number): BookLayout {
  const safeW = Math.max(280, viewportW || 1280);
  const safeH = Math.max(360, viewportH || 800);
  const isMobile = safeW < 768;

  if (isMobile) {
    const maxByWidth = safeW * 0.80;
    const maxByHeight = (safeH - 128) * 0.74;
    const width = Math.round(Math.max(224, Math.min(344, maxByWidth, maxByHeight)));
    const height = Math.round(width / 0.74);

    return {
      isMobile: true,
      width,
      height,
      pageWidth: width,
      pageHeight: height,
      padX: 16,
      padY: 14,
      fontSize: 11.5,
      lineHeight: 20,
      framedFontSize: 11,
      framedLineHeight: 19,
      notebookPadLeft: 20,
      borderInset: 8,
      framedPhotoMaxHeight: Math.round(Math.min(148, height * 0.33)),
    };
  }

  const maxSpreadWidth = Math.max(480, Math.min(880, safeW * 0.74, safeW - 152));
  const spreadWidth = Math.round(Math.max(480, maxSpreadWidth));
  const pageWidth = spreadWidth / 2;

  const maxHeight = Math.max(360, Math.min(575, safeH * 0.70, safeH - 130));
  const height = Math.round(maxHeight);

  const isCompactDesktop = pageWidth < 370 || height < 470;

  return {
    isMobile: false,
    width: spreadWidth,
    height,
    pageWidth,
    pageHeight: height,
    padX: isCompactDesktop ? 18 : 24,
    padY: isCompactDesktop ? 14 : 16,
    fontSize: isCompactDesktop ? 12 : 13,
    lineHeight: isCompactDesktop ? 22 : 24,
    framedFontSize: isCompactDesktop ? 11 : 11.5,
    framedLineHeight: isCompactDesktop ? 20 : 22,
    notebookPadLeft: isCompactDesktop ? 22 : 24,
    borderInset: 12,
    framedPhotoMaxHeight: Math.round(Math.min(175, height * 0.34)),
  };
}
