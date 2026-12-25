import { useId } from 'react';
import type { BookmarkConfig, CoverPalette } from '../types/book';

interface BookmarkProps {
  config: BookmarkConfig;
  palette: CoverPalette;
  label?: string;
  interactive?: boolean;
  compact?: boolean;
  fastRender?: boolean;
  onSelect?: () => void;
}

/**
 * Physical bookmark stuck directly to its own page edge (`top`, `left`, or `right`).
 * Moves, flips, and mirrors with its page in 3D; when subsequent pages turn over it,
 * those pages naturally overlay the inner portion while the protruding tab stays visible
 * and clickable to jump straight to that page.
 */
export function Bookmark({
  config,
  palette,
  label,
  interactive = true,
  compact = false,
  fastRender = false,
  onSelect,
}: BookmarkProps) {
  const uid = useId().replace(/:/g, '');
  const fullFilterId = `bookmark-full-${uid}`;
  const pos = Math.min(92, Math.max(8, config.position));
  const rawOffset = typeof config.offset === 'number' && Number.isFinite(config.offset) ? config.offset : 0;
  const offset = Math.min(88, Math.max(-88, rawOffset));
  const outlineWidth = Math.min(12, Math.max(1.5, config.outlineWidth || 5));
  const edge = config.edge === 'left' || config.edge === 'right' ? config.edge : 'top';
  const ribbonColor = config.ribbonColor || palette.ribbon;
  const isClickable = interactive && Boolean(onSelect);
  const ariaLabel = label ?? (config.pageId === 0 ? 'Go to Cover' : `Go to Page ${config.pageId}`);

  const isTop = edge === 'top';
  const isLeft = edge === 'left';
  const hasImage = Boolean(config.image);
  const baseTop = hasImage ? (compact ? '-2.1rem' : '-3.25rem') : compact ? '-1.3rem' : '-1.75rem';
  const baseSide = hasImage ? (compact ? '-1.85rem' : '-3.25rem') : compact ? '-1.35rem' : '-2rem';

  const anchorStyle: React.CSSProperties = isTop
    ? {
        left: `${pos}%`,
        top: `calc(${baseTop} + ${offset}%)`,
        transform: 'translateX(-50%)',
      }
    : isLeft
    ? {
        top: `${pos}%`,
        left: `calc(${baseSide} + ${offset}%)`,
        transform: 'translateY(-50%)',
      }
    : {
        top: `${pos}%`,
        right: `calc(${baseSide} - ${offset}%)`,
        transform: 'translateY(-50%)',
      };

  const ribbonWrapperClass = isTop
    ? 'pointer-events-none absolute transition-[left,top] duration-150'
    : isLeft
    ? 'pointer-events-none absolute origin-right transition-[top,left] duration-150'
    : 'pointer-events-none absolute origin-left transition-[top,right] duration-150';

  const imageWrapperClass = isTop
    ? 'pointer-events-none absolute transition-[left,top] duration-150'
    : isLeft
    ? 'pointer-events-none absolute origin-right transition-[top,left] duration-150'
    : 'pointer-events-none absolute origin-left transition-[top,right] duration-150';

  const handlePointerStop = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isClickable) return;
    e.stopPropagation();
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!isClickable) return;
    e.stopPropagation();
    onSelect?.();
  };

  const buttonClass = isClickable
    ? 'pointer-events-auto cursor-pointer border-0 bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 transition-[filter,transform] duration-150 hover:brightness-110 active:scale-95'
    : 'pointer-events-none border-0 bg-transparent p-0';

  // Default woven silk ribbon / side index tab
  if (!config.image) {
    if (isTop) {
      return (
        <div className={ribbonWrapperClass} style={anchorStyle}>
          <button
            type="button"
            tabIndex={isClickable ? 0 : -1}
            title={isClickable ? ariaLabel : undefined}
            aria-label={ariaLabel}
            onPointerDown={handlePointerStop}
            onPointerUp={handlePointerStop}
            onClick={handleClick}
            className={`${buttonClass} block origin-bottom ${
              fastRender ? '' : 'animate-bookmark-sway'
            }`}
          >
            <div
              className={`relative transition-colors duration-300 ${
                compact ? 'w-5 h-16' : 'w-6 h-20'
              }`}
              style={{
                background: `linear-gradient(90deg, ${ribbonColor}CC 0%, ${ribbonColor} 36%, rgba(255,244,212,0.42) 52%, ${ribbonColor} 76%, rgba(0,0,0,0.22) 100%)`,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
                boxShadow: '2px 5px 10px rgba(0,0,0,0.28)',
              }}
            >
              <div
                className="absolute inset-0 opacity-30"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(255,255,255,0.2) 0px, rgba(255,255,255,0.2) 1px, transparent 1px, transparent 3px)',
                }}
              />
              <div className="absolute inset-y-0 left-1 w-px bg-black/15" />
              <div className="absolute inset-y-0 right-1 w-px bg-black/15" />
            </div>
          </button>
        </div>
      );
    }

    // Side ribbon tab extending horizontally outward from left or right edge
    return (
      <div className={ribbonWrapperClass} style={anchorStyle}>
        <button
          type="button"
          tabIndex={isClickable ? 0 : -1}
          title={isClickable ? ariaLabel : undefined}
          aria-label={ariaLabel}
          onPointerDown={handlePointerStop}
          onPointerUp={handlePointerStop}
          onClick={handleClick}
          className={`${buttonClass} block`}
        >
          <div
            className={`relative transition-colors duration-300 ${
              compact ? 'w-12 h-5' : 'w-16 h-6'
            }`}
            style={{
              background: `linear-gradient(180deg, ${ribbonColor}CC 0%, ${ribbonColor} 36%, rgba(255,244,212,0.4) 52%, ${ribbonColor} 76%, rgba(0,0,0,0.22) 100%)`,
              clipPath: isLeft
                ? 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 18% 50%)'
                : 'polygon(0 0, 100% 0, 82% 50%, 100% 100%, 0 100%)',
              boxShadow: isLeft
                ? '-4px 3px 10px rgba(0,0,0,0.26)'
                : '4px 3px 10px rgba(0,0,0,0.26)',
            }}
          >
            <div
              className="absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, rgba(255,255,255,0.2) 0px, rgba(255,255,255,0.2) 1px, transparent 1px, transparent 3px)',
              }}
            />
            <div className="absolute inset-x-0 top-1 h-px bg-black/15" />
            <div className="absolute inset-x-0 bottom-1 h-px bg-black/15" />
          </div>
        </button>
      </div>
    );
  }

  const cssStickerFilter = (() => {
    const color = config.outlineColor || '#FFFFFF';
    const w = Math.max(2, Math.round(outlineWidth * 0.82 * 10) / 10);
    const d = Math.round(w * 0.72 * 10) / 10;
    const shadow = `drop-shadow(${isLeft ? -2 : isTop ? 1.5 : 2}px ${isTop ? 3 : 2}px 4px rgba(13,10,6,0.34))`;
    if (!config.outlineEnabled) return shadow;
    return [
      `drop-shadow(${w}px 0 0 ${color})`,
      `drop-shadow(${-w}px 0 0 ${color})`,
      `drop-shadow(0 ${w}px 0 ${color})`,
      `drop-shadow(0 ${-w}px 0 ${color})`,
      `drop-shadow(${d}px ${d}px 0 ${color})`,
      `drop-shadow(${-d}px ${d}px 0 ${color})`,
      `drop-shadow(${d}px ${-d}px 0 ${color})`,
      `drop-shadow(${-d}px ${-d}px 0 ${color})`,
      shadow,
    ].join(' ');
  })();

  return (
    <div className={imageWrapperClass} style={anchorStyle}>
      <div className={isTop && !fastRender ? 'origin-bottom animate-bookmark-sway' : ''}>
        {!fastRender && (
          <svg
            className="absolute w-0 h-0 pointer-events-none overflow-hidden"
            width="0"
            height="0"
            aria-hidden="true"
          >
            <defs>
              <filter
                id={fullFilterId}
                x="-45%"
                y="-45%"
                width="190%"
                height="190%"
                colorInterpolationFilters="sRGB"
              >
                {config.outlineEnabled && (
                  <>
                    <feMorphology
                      in="SourceAlpha"
                      result="dilated"
                      operator="dilate"
                      radius={outlineWidth}
                    />
                    <feGaussianBlur in="dilated" stdDeviation="0.55" result="softDilated" />
                    <feComponentTransfer in="softDilated" result="crispDilated">
                      <feFuncA type="linear" slope="2.8" intercept="-0.25" />
                    </feComponentTransfer>
                    <feFlood
                      floodColor={config.outlineColor || '#FFFFFF'}
                      result="outlineColor"
                    />
                    <feComposite
                      in="outlineColor"
                      in2="crispDilated"
                      operator="in"
                      result="outline"
                    />
                  </>
                )}
                <feDropShadow
                  dx={isLeft ? -3 : isTop ? 2 : 3}
                  dy={isTop ? 5 : 3}
                  stdDeviation="4"
                  floodColor="#0D0A06"
                  floodOpacity="0.34"
                />
                <feMerge>
                  {config.outlineEnabled && <feMergeNode in="outline" />}
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
          </svg>
        )}

        <button
          type="button"
          tabIndex={isClickable ? 0 : -1}
          title={isClickable ? ariaLabel : undefined}
          aria-label={ariaLabel}
          onPointerDown={handlePointerStop}
          onPointerUp={handlePointerStop}
          onClick={handleClick}
          className={`${buttonClass} block`}
        >
          <img
            src={config.image}
            alt=""
            draggable={false}
            decoding="async"
            referrerPolicy="no-referrer"
            className={`${
              compact
                ? 'max-h-[72px] max-w-[68px]'
                : 'max-h-24 sm:max-h-28 max-w-[96px] sm:max-w-[112px]'
            } w-auto h-auto object-contain select-none`}
            style={{
              filter: fastRender ? cssStickerFilter : `url(#${fullFilterId})`,
            }}
          />
        </button>
      </div>
    </div>
  );
}
