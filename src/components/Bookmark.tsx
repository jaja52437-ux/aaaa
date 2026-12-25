import { useId } from 'react';
import type { BookmarkConfig, CoverPalette } from '../types/book';

interface BookmarkProps {
  config: BookmarkConfig;
  palette: CoverPalette;
  label?: string;
  interactive?: boolean;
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
  onSelect,
}: BookmarkProps) {
  const uid = useId().replace(/:/g, '');
  const fullFilterId = `bookmark-full-${uid}`;
  const pos = Math.min(84, Math.max(16, config.position));
  const outlineWidth = Math.min(12, Math.max(1.5, config.outlineWidth || 5));
  const edge = config.edge === 'left' || config.edge === 'right' ? config.edge : 'top';
  const ribbonColor = config.ribbonColor || palette.ribbon;
  const isClickable = interactive && Boolean(onSelect);
  const ariaLabel = label ?? (config.pageId === 0 ? 'Go to Cover' : `Go to Page ${config.pageId}`);

  const isTop = edge === 'top';
  const isLeft = edge === 'left';

  const anchorStyle: React.CSSProperties = isTop
    ? { left: `${pos}%`, transform: 'translateX(-50%)' }
    : { top: `${pos}%`, transform: 'translateY(-50%)' };

  const ribbonWrapperClass = isTop
    ? 'pointer-events-none absolute -top-7 transition-[left] duration-300'
    : isLeft
    ? 'pointer-events-none absolute -left-8 origin-right transition-[top] duration-300'
    : 'pointer-events-none absolute -right-8 origin-left transition-[top] duration-300';

  const imageWrapperClass = isTop
    ? 'pointer-events-none absolute -top-12 sm:-top-14 transition-[left] duration-300'
    : isLeft
    ? 'pointer-events-none absolute -left-12 sm:-left-14 origin-right transition-[top] duration-300'
    : 'pointer-events-none absolute -right-12 sm:-right-14 origin-left transition-[top] duration-300';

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
            className={`${buttonClass} block origin-bottom animate-bookmark-sway`}
          >
            <div
              className="relative w-6 h-20 transition-colors duration-300"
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
            className="relative w-16 h-6 transition-colors duration-300"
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

  return (
    <div className={imageWrapperClass} style={anchorStyle}>
      <div className={isTop ? 'origin-bottom animate-bookmark-sway' : ''}>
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
            referrerPolicy="no-referrer"
            className="max-h-24 sm:max-h-28 max-w-[96px] sm:max-w-[112px] w-auto h-auto object-contain select-none"
            style={{
              filter: `url(#${fullFilterId})`,
            }}
          />
        </button>
      </div>
    </div>
  );
}
