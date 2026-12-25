import { useEffect, useState } from 'react';
import { PAGE_THEMES } from '../data/themes';
import type { PageConfig } from '../types/book';
import type { BookLayout } from '../utils/layout';
import type { RenderedSheet } from '../utils/paginate';

interface PageCanvasProps {
  sheet: RenderedSheet;
  side: 'left' | 'right';
  layout?: BookLayout;
}

const SNOWFLAKES = [
  { left: '12%', top: '8%', size: 4, delay: '0s', dur: '7s' },
  { left: '28%', top: '18%', size: 3, delay: '1.8s', dur: '8.5s' },
  { left: '52%', top: '6%', size: 4.5, delay: '0.6s', dur: '6.8s' },
  { left: '74%', top: '15%', size: 3.5, delay: '2.4s', dur: '9s' },
  { left: '88%', top: '26%', size: 4, delay: '3.2s', dur: '7.5s' },
];

const STARS = [
  { left: '12%', top: '14%', size: 2.2, delay: '0s' },
  { left: '26%', top: '8%', size: 1.6, delay: '1.2s' },
  { left: '78%', top: '12%', size: 2.5, delay: '0.5s' },
  { left: '86%', top: '28%', size: 1.6, delay: '2.1s' },
  { left: '16%', top: '78%', size: 1.8, delay: '1.7s' },
  { left: '84%', top: '84%', size: 2, delay: '0.9s' },
];

const PETALS = [
  { left: '14%', top: '10%', size: 6, delay: '0s', dur: '8.2s' },
  { left: '36%', top: '6%', size: 5, delay: '2.1s', dur: '9.4s' },
  { left: '62%', top: '14%', size: 6.5, delay: '0.8s', dur: '7.8s' },
  { left: '82%', top: '8%', size: 5.5, delay: '3.4s', dur: '8.9s' },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0,0,0,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolvePageColors(page: PageConfig) {
  const meta = PAGE_THEMES[page.theme];
  const custom = page.customColors;
  return {
    bg: custom?.bg ?? meta.swatchBg,
    hasCustomBg: Boolean(custom?.bg),
    text: custom?.text ?? meta.textColor,
    muted: custom?.text ? hexToRgba(custom.text, 0.72) : meta.mutedColor,
    accent: custom?.accent ?? meta.accentColor,
    border: custom?.border ?? meta.borderColor,
    hasCustomBorder: Boolean(custom?.border),
    overlay: custom?.bg ? hexToRgba(custom.bg, 0.78) : meta.paperOverlay,
  };
}

function renderThemeBackdrop(
  themeId: PageConfig['theme'],
  colors: ReturnType<typeof resolvePageColors>,
  showBorder = true
) {
  const meta = PAGE_THEMES[themeId];

  return (
    <>
      {colors.hasCustomBg ? (
        <div className="absolute inset-0 paper-grain" style={{ backgroundColor: colors.bg }} />
      ) : themeId === 'pixel' ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: '#191B36',
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
            backgroundSize: '14px 14px',
          }}
        />
      ) : themeId === 'christmas' ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 28%, #1F513A 0%, #102B1F 66%, #081810 100%)',
          }}
        />
      ) : themeId === 'botanical' ? (
        <div className="absolute inset-0 paper-grain" style={{ backgroundColor: '#F5EFE3' }} />
      ) : themeId === 'cosmic' ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 60% 24%, #1A2E57 0%, #0D172C 66%, #070D1B 100%)',
          }}
        />
      ) : themeId === 'blueprint' ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: '#133A73',
            backgroundImage:
              'linear-gradient(rgba(220,235,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(220,235,255,0.12) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />
      ) : themeId === 'riso' ? (
        <div className="absolute inset-0 paper-grain" style={{ backgroundColor: '#F6F0E4' }} />
      ) : themeId === 'chrome' ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(148deg, #F3F5F8 0%, #D9DEE7 48%, #ECEFF4 74%, #C7CFDC 100%)',
          }}
        />
      ) : themeId === 'notebook' ? (
        <div className="absolute inset-0 paper-grain" style={{ backgroundColor: '#FCF9F1' }} />
      ) : themeId === 'sunset' ? (
        <div
          className="absolute inset-0 paper-grain"
          style={{
            background:
              'linear-gradient(168deg, #FFF3E8 0%, #FBD9C5 52%, #F3BFA8 100%)',
          }}
        />
      ) : themeId === 'sakura' ? (
        <div
          className="absolute inset-0 paper-grain"
          style={{
            background:
              'linear-gradient(165deg, #FFF7F9 0%, #FCE5EC 58%, #F8D4DF 100%)',
          }}
        />
      ) : themeId === 'matcha' ? (
        <div
          className="absolute inset-0 paper-grain"
          style={{
            background:
              'linear-gradient(165deg, #F4F7EE 0%, #E7EFE0 60%, #DAE6CF 100%)',
          }}
        />
      ) : themeId === 'lavender' ? (
        <div
          className="absolute inset-0 paper-grain"
          style={{
            background:
              'linear-gradient(165deg, #F7F4FC 0%, #EAE2F6 60%, #DED4F0 100%)',
          }}
        />
      ) : themeId === 'vintage' ? (
        <div
          className="absolute inset-0 paper-grain"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, #F4E9D4 0%, #E7D6B6 72%, #D7C19A 100%)',
          }}
        />
      ) : (
        <div className="absolute inset-0 paper-grain" style={{ backgroundColor: '#FAF8F4' }} />
      )}

      {meta.defaultImage && (
        <img
          src={meta.defaultImage}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`pointer-events-none absolute inset-0 w-full h-full object-cover opacity-30 ${
            themeId === 'pixel' ? 'pixelated' : ''
          }`}
        />
      )}

      <div
        className="pointer-events-none absolute inset-0"
        style={{ backgroundColor: colors.overlay }}
      />

      {themeId === 'christmas' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {SNOWFLAKES.map((flake, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-[#FFFDF6]/80"
              style={{
                left: flake.left,
                top: flake.top,
                width: flake.size,
                height: flake.size,
                animation: `snow-fall ${flake.dur} linear ${flake.delay} infinite`,
              }}
            />
          ))}
        </div>
      )}

      {themeId === 'cosmic' && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {STARS.map((s, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-[#F5E4BC]"
              style={{
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                animation: `star-twinkle 4.5s ease-in-out ${s.delay} infinite`,
              }}
            />
          ))}
        </div>
      )}

      {themeId === 'sakura' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {PETALS.map((p, i) => (
            <span
              key={i}
              className="absolute rounded-[50%_0_50%_50%] bg-[#E9A3B8]/65"
              style={{
                left: p.left,
                top: p.top,
                width: p.size,
                height: p.size * 0.72,
                animation: `snow-fall ${p.dur} linear ${p.delay} infinite`,
              }}
            />
          ))}
        </div>
      )}

      {showBorder && (
        themeId === 'pixel' ? (
          <div
            className="pointer-events-none absolute inset-2.5 sm:inset-3"
            style={{
              border: `2px solid ${colors.border}`,
              boxShadow: `inset 0 0 0 2px ${colors.bg}, inset 0 0 0 4px ${
                colors.hasCustomBorder ? hexToRgba(colors.border, 0.45) : 'rgba(105,114,178,0.65)'
              }`,
            }}
          />
        ) : themeId === 'christmas' ? (
          <>
            <div
              className="pointer-events-none absolute inset-2.5 sm:inset-3 border"
              style={{ borderColor: colors.hasCustomBorder ? colors.border : 'rgba(223,190,115,0.55)' }}
            />
            <div
              className="pointer-events-none absolute inset-3.5 sm:inset-4 border"
              style={{ borderColor: colors.hasCustomBorder ? hexToRgba(colors.border, 0.42) : 'rgba(223,190,115,0.25)' }}
            />
          </>
        ) : themeId === 'blueprint' ? (
          <>
            <div
              className="pointer-events-none absolute inset-3 border"
              style={{ borderColor: colors.hasCustomBorder ? hexToRgba(colors.border, 0.65) : 'rgba(220,235,255,0.4)' }}
            />
            <span className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
            <span className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
            <span className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
            <span className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
          </>
        ) : themeId === 'riso' ? (
          <div
            className="pointer-events-none absolute inset-3 border"
            style={{ borderColor: colors.hasCustomBorder ? colors.border : 'rgba(201,71,58,0.35)' }}
          />
        ) : themeId === 'vintage' ? (
          <>
            <div
              className="pointer-events-none absolute inset-2.5 sm:inset-3 border"
              style={{ borderColor: colors.hasCustomBorder ? colors.border : 'rgba(122,82,48,0.48)' }}
            />
            <div
              className="pointer-events-none absolute inset-3.5 sm:inset-4 border"
              style={{ borderColor: colors.hasCustomBorder ? hexToRgba(colors.border, 0.36) : 'rgba(122,82,48,0.22)' }}
            />
          </>
        ) : (
          <div
            className="pointer-events-none absolute inset-2.5 sm:inset-3"
            style={{ border: `1px solid ${colors.border}` }}
          />
        )
      )}
    </>
  );
}

function CollageGrid({
  images,
  pixelated,
  borderColor,
}: {
  images: string[];
  pixelated: boolean;
  borderColor: string;
}) {
  const count = Math.min(6, images.length);
  const shown = images.slice(0, count);
  const imgCls = `w-full h-full object-cover ${pixelated ? 'pixelated' : ''}`;

  if (count === 1) {
    return (
      <div
        className="w-full h-full overflow-hidden rounded-[2px]"
        style={{ border: `1px solid ${borderColor}` }}
      >
        <img src={shown[0]} alt="" referrerPolicy="no-referrer" className={imgCls} />
      </div>
    );
  }

  if (count === 2) {
    return (
      <div className="grid grid-rows-2 gap-1.5 w-full h-full">
        {shown.map((src, i) => (
          <div
            key={i}
            className="overflow-hidden rounded-[2px]"
            style={{ border: `1px solid ${borderColor}` }}
          >
            <img src={src} alt="" referrerPolicy="no-referrer" className={imgCls} />
          </div>
        ))}
      </div>
    );
  }

  if (count === 3) {
    return (
      <div className="grid grid-rows-2 gap-1.5 w-full h-full">
        <div
          className="overflow-hidden rounded-[2px]"
          style={{ border: `1px solid ${borderColor}` }}
        >
          <img src={shown[0]} alt="" referrerPolicy="no-referrer" className={imgCls} />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {shown.slice(1).map((src, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-[2px]"
              style={{ border: `1px solid ${borderColor}` }}
            >
              <img src={src} alt="" referrerPolicy="no-referrer" className={imgCls} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (count === 4) {
    return (
      <div className="grid grid-cols-2 grid-rows-2 gap-1.5 w-full h-full">
        {shown.map((src, i) => (
          <div
            key={i}
            className="overflow-hidden rounded-[2px]"
            style={{ border: `1px solid ${borderColor}` }}
          >
            <img src={src} alt="" referrerPolicy="no-referrer" className={imgCls} />
          </div>
        ))}
      </div>
    );
  }

  if (count === 5) {
    return (
      <div className="grid grid-rows-3 gap-1.5 w-full h-full">
        <div className="grid grid-cols-2 gap-1.5 row-span-1">
          {shown.slice(0, 2).map((src, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-[2px]"
              style={{ border: `1px solid ${borderColor}` }}
            >
              <img src={src} alt="" referrerPolicy="no-referrer" className={imgCls} />
            </div>
          ))}
        </div>
        <div
          className="row-span-1 overflow-hidden rounded-[2px]"
          style={{ border: `1px solid ${borderColor}` }}
        >
          <img src={shown[2]} alt="" referrerPolicy="no-referrer" className={imgCls} />
        </div>
        <div className="grid grid-cols-2 gap-1.5 row-span-1">
          {shown.slice(3, 5).map((src, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-[2px]"
              style={{ border: `1px solid ${borderColor}` }}
            >
              <img src={src} alt="" referrerPolicy="no-referrer" className={imgCls} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 grid-rows-3 gap-1.5 w-full h-full">
      {shown.map((src, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-[2px]"
          style={{ border: `1px solid ${borderColor}` }}
        >
          <img src={src} alt="" referrerPolicy="no-referrer" className={imgCls} />
        </div>
      ))}
    </div>
  );
}

/**
 * Renders a single physical sheet belonging to a logical page.
 * Multi-sheet overflowing letters share the exact same logical page number and theme.
 */
export function PageCanvas({ sheet, side, layout }: PageCanvasProps) {
  const { page, logicalPageId, partIndex, partCount, bodyChunk, isFirstPart, isLastPart } = sheet;
  const meta = PAGE_THEMES[page.theme];
  const colors = resolvePageColors(page);
  const singleSrc = page.customImage ?? meta.defaultImage ?? null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [singleSrc]);

  const pageNumberLabel =
    partCount > 1
      ? `${String(logicalPageId).padStart(2, '0')} · ${partIndex + 1}/${partCount}`
      : String(logicalPageId).padStart(2, '0');

  // Opening sheet in full-page single photo mode — photo fills right up to the page theme barrier/border
  if (isFirstPart && page.mediaMode === 'single' && page.imageFit === 'full' && singleSrc && !imgFailed) {
    return (
      <div
        className="relative h-full w-full overflow-hidden"
        style={{ backgroundColor: colors.bg }}
      >
        {renderThemeBackdrop(page.theme, colors, false)}

        {/* Photo clipped cleanly up to the inner theme border barrier */}
        <div
          className="absolute inset-2.5 sm:inset-3 overflow-hidden"
          style={{
            border:
              page.theme === 'pixel'
                ? `2px solid ${colors.border}`
                : `1px solid ${colors.border}`,
          }}
        >
          <img
            src={singleSrc}
            alt={page.title || meta.label}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`h-full w-full object-cover ${page.theme === 'pixel' ? 'pixelated' : ''}`}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/74 via-black/14 to-transparent" />
          <div className="relative z-10 h-full w-full flex flex-col justify-end p-4 sm:p-5 text-white">
            {page.title && (
              <h2 className={`${meta.headingClass} text-lg sm:text-xl leading-tight drop-shadow-sm`}>
                {page.title}
              </h2>
            )}
            {bodyChunk && (
              <p
                className={`${meta.fontClass} whitespace-pre-wrap text-[11.5px] sm:text-[12.5px] leading-[1.6] text-white/92 mt-1.5`}
              >
                {bodyChunk}
              </p>
            )}
            <div
              className={`mt-2.5 flex items-baseline justify-between text-white/88 ${
                side === 'left' ? 'flex-row' : 'flex-row-reverse'
              }`}
            >
              <span className={`${meta.fontClass} text-[10px] italic truncate`}>
                {isLastPart ? page.signature : ''}
              </span>
              <span className="font-mono text-[10px] tracking-[0.18em] tabular-nums">
                {pageNumberLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Crisp blueprint corner ticks over the barrier */}
        {page.theme === 'blueprint' && (
          <>
            <span className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
            <span className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
            <span className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
            <span className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2" style={{ borderColor: colors.hasCustomBorder ? colors.border : '#DCEBFF' }} />
          </>
        )}
      </div>
    );
  }

  // Opening sheet in full-page photo collage mode
  if (isFirstPart && page.mediaMode === 'collage' && page.collageImages.length > 0) {
    return (
      <div
        className="relative h-full w-full overflow-hidden flex flex-col justify-between"
        style={{
          color: colors.text,
          paddingLeft: layout ? layout.padX : 20,
          paddingRight: layout ? layout.padX : 20,
          paddingTop: layout ? layout.padY : 16,
          paddingBottom: layout ? layout.padY : 16,
        }}
      >
        {renderThemeBackdrop(page.theme, colors)}

        <div
          className={`relative z-10 flex items-baseline justify-between gap-2 mb-2 ${
            side === 'left' ? 'flex-row' : 'flex-row-reverse'
          }`}
        >
          <span
            className={`${meta.headingClass} text-sm sm:text-base truncate`}
            style={{ color: colors.text }}
          >
            {page.title || meta.label}
          </span>
          <span
            className="font-mono text-[10px] tracking-[0.18em] tabular-nums shrink-0"
            style={{ color: colors.accent }}
          >
            {pageNumberLabel}
          </span>
        </div>

        <div className="relative z-10 flex-1 min-h-0">
          <CollageGrid
            images={page.collageImages}
            pixelated={page.theme === 'pixel'}
            borderColor={colors.border}
          />
        </div>

        {(bodyChunk || (isLastPart && page.signature.trim())) && (
          <div className="relative z-10 mt-2.5 flex items-end justify-between gap-3">
            {bodyChunk && (
              <p
                className={`${meta.fontClass} text-[10.5px] leading-[1.45] flex-1 whitespace-pre-wrap`}
                style={{ color: colors.muted }}
              >
                {bodyChunk}
              </p>
            )}
            {isLastPart && page.signature.trim() && (
              <span
                className={`${meta.fontClass} text-[10px] italic shrink-0`}
                style={{ color: colors.accent }}
              >
                {page.signature}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Standard themed Letter sheet — supports Top vs Center alignment and ruled Notes lines
  const showFramedPhoto = isFirstPart && page.mediaMode === 'single' && singleSrc && !imgFailed;
  const isMobileLayout = Boolean(layout?.isMobile);
  const padX = layout ? layout.padX : 20;
  const padY = layout ? layout.padY : 16;
  const fontSizePx = layout
    ? showFramedPhoto
      ? layout.framedFontSize
      : layout.fontSize
    : showFramedPhoto
    ? 11.5
    : 13;
  const lineHeightPx = layout
    ? showFramedPhoto
      ? layout.framedLineHeight
      : layout.lineHeight
    : showFramedPhoto
    ? 22
    : 24;
  const notebookPadLeft = layout ? layout.notebookPadLeft : 24;
  const framedPhotoMaxH = layout ? layout.framedPhotoMaxHeight : 175;
  const isCentered = page.textAlign === 'center';
  const showLines = page.showLines !== false;
  const noteLineColor =
    page.theme === 'notebook'
      ? 'rgba(91, 136, 189, 0.32)'
      : meta.isDark
      ? hexToRgba(colors.hasCustomBorder ? colors.border : meta.textColor, 0.16)
      : hexToRgba(colors.hasCustomBorder ? colors.border : meta.accentColor, 0.22);

  return (
    <div
      className="relative h-full w-full overflow-hidden flex flex-col justify-between"
      style={{
        color: colors.text,
        paddingLeft: padX,
        paddingRight: padX,
        paddingTop: padY,
        paddingBottom: padY,
      }}
    >
      {renderThemeBackdrop(page.theme, colors)}

      {/* Folio header with logical page number (+ part index if overflowed) */}
      <div
        className={`relative z-10 flex items-center justify-between pb-1.5 border-b text-[9.5px] tracking-[0.2em] uppercase shrink-0 ${
          side === 'left' ? 'flex-row' : 'flex-row-reverse'
        }`}
        style={{
          color: colors.accent,
          borderColor: colors.border,
        }}
      >
        <span className="truncate">{meta.label}</span>
        <span className="font-mono tabular-nums">{pageNumberLabel}</span>
      </div>

      {/* Full-height ruled Notes content (Top-to-bottom or Vertically/Horizontally Centered) */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-start pt-1.5 pb-1 overflow-hidden">
        {showFramedPhoto && (
          <div
            className="w-full h-[36%] shrink-0 overflow-hidden rounded-[2px] mb-2"
            style={{
              maxHeight: `${framedPhotoMaxH}px`,
              border: `1px solid ${colors.border}`,
              boxShadow: meta.isDark
                ? '0 8px 20px rgba(0,0,0,0.4)'
                : '0 6px 16px rgba(0,0,0,0.12)',
            }}
          >
            <img
              src={singleSrc}
              alt={page.title || meta.label}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`w-full h-full object-cover ${page.theme === 'pixel' ? 'pixelated' : ''}`}
            />
          </div>
        )}

        {isFirstPart && page.title && (
          <h2
            className={`${meta.headingClass} ${
              isCentered ? 'text-center' : ''
            } leading-tight pb-1.5 shrink-0 break-words line-clamp-2`}
            style={{
              color: colors.text,
              fontSize: showFramedPhoto
                ? isMobileLayout
                  ? 16
                  : 18
                : isMobileLayout
                ? 18
                : 21,
            }}
          >
            {page.title}
          </h2>
        )}

        {/* Ruled Notes area spanning full remaining height down to the signature line */}
        <div
          className={`relative flex-1 min-h-0 w-full overflow-hidden flex flex-col ${
            isCentered ? 'justify-center' : 'justify-start'
          }`}
          style={
            showLines
              ? {
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${lineHeightPx - 1}px, ${noteLineColor} ${lineHeightPx - 1}px, ${noteLineColor} ${lineHeightPx}px)`,
                  backgroundSize: `100% ${lineHeightPx}px`,
                  backgroundPosition: '0 0',
                }
              : undefined
          }
        >
          {/* Classic subtle vertical margin rule on the Notebook theme (top-to-bottom mode) */}
          {page.theme === 'notebook' && showLines && !isCentered && (
            <div
              className="pointer-events-none absolute inset-y-0 w-px"
              style={{
                left: Math.max(8, notebookPadLeft - 10),
                backgroundColor: 'rgba(210, 96, 90, 0.34)',
              }}
              aria-hidden="true"
            />
          )}

          {bodyChunk ? (
            <p
              className={`${meta.fontClass} whitespace-pre-wrap break-words overflow-hidden ${
                isCentered ? 'text-center px-1' : 'h-full'
              }`}
              style={{
                color: colors.text,
                fontSize: `${fontSizePx}px`,
                lineHeight: `${lineHeightPx}px`,
                paddingLeft:
                  page.theme === 'notebook' && showLines && !isCentered
                    ? `${notebookPadLeft}px`
                    : undefined,
                opacity: 0.96,
              }}
            >
              {bodyChunk}
            </p>
          ) : null}
        </div>
      </div>

      {/* Closing signature renders only on the final physical sheet of this logical page */}
      <div
        className={`relative z-10 flex items-center pt-1.5 border-t min-h-[22px] shrink-0 ${
          side === 'left' ? 'justify-start' : 'justify-end'
        }`}
        style={{ borderColor: colors.border }}
      >
        <span
          className={`${meta.fontClass} text-[10.5px] italic tracking-wide truncate`}
          style={{ color: colors.muted }}
        >
          {isLastPart ? page.signature || '' : ''}
        </span>
      </div>
    </div>
  );
}
