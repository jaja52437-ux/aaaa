import { useEffect, useMemo, useRef, useState } from 'react';
import { COVER_PALETTES, PAGE_THEMES } from '../data/themes';
import type { BookmarkConfig, BookState } from '../types/book';
import type { BookLayout } from '../utils/layout';
import type { RenderedSheet } from '../utils/paginate';
import { Bookmark } from './Bookmark';
import { LloydsLogo } from './LloydsLogo';
import { PageCanvas } from './PageCanvas';

interface BookSceneProps {
  book: BookState;
  sheets: RenderedSheet[];
  currentStep: number;
  maxStep: number;
  isMobile: boolean;
  layout: BookLayout;
  onStepChange: (nextStep: number) => void;
}

const PAGE_TURN_DURATION_MS = 820;
const PAGE_TURN_EASING = 'cubic-bezier(0.645, 0.045, 0.355, 1)';
const PAGE_TURN_TRANSITION = `transform ${PAGE_TURN_DURATION_MS}ms ${PAGE_TURN_EASING}`;

/**
 * Returns the opening and closing physical sheet indices for a logical page.
 * A multi-sheet logical page (even 24 sheets!) shows its full bookmark ONLY on
 * its first sheet and its final sheet; all other pages leave a crisp white outline.
 */
function getBookmarkSheetIndices(
  pageId: number,
  sheets: RenderedSheet[]
): { firstIdx: number; lastIdx: number } {
  if (pageId <= 0) return { firstIdx: -1, lastIdx: -1 };
  const firstIdx = sheets.findIndex((s) => s.logicalPageId === pageId && s.isFirstPart);
  if (firstIdx < 0) return { firstIdx: 0, lastIdx: 0 };
  let lastIdx = firstIdx;
  while (lastIdx + 1 < sheets.length && sheets[lastIdx + 1].logicalPageId === pageId) {
    lastIdx++;
  }
  return { firstIdx, lastIdx };
}

function physicalSheetToLeaf(sheetIdx: number): { leafIndex: number; side: 'front' | 'back' } {
  if (sheetIdx < 0) return { leafIndex: 0, side: 'front' };
  const physicalPageNumber = sheetIdx + 1;
  if (physicalPageNumber % 2 === 1) {
    return { leafIndex: (physicalPageNumber - 1) / 2, side: 'back' };
  }
  return { leafIndex: physicalPageNumber / 2, side: 'front' };
}

/**
 * Builds a realistic layered sprayed-edge gradient matching the exact theme color
 * of every physical sheet in the given stack (top-to-bottom along Z).
 */
function buildEdgeGradient(
  stackSheets: RenderedSheet[],
  direction: 'left-to-right' | 'right-to-left' | 'top-to-bottom' | 'bottom-to-top'
): string {
  const dirCss =
    direction === 'left-to-right'
      ? '90deg'
      : direction === 'right-to-left'
      ? '270deg'
      : direction === 'top-to-bottom'
      ? '180deg'
      : '0deg';

  if (stackSheets.length === 0) {
    return `linear-gradient(${dirCss}, #efe9dc 0%, #d4cab7 100%)`;
  }

  const stops: string[] = [];
  const step = 100 / stackSheets.length;
  stackSheets.forEach((s, i) => {
    const start = (i * step).toFixed(2);
    const mid = (i * step + step * 0.86).toFixed(2);
    const end = ((i + 1) * step).toFixed(2);
    const color = s.page.customColors?.bg ?? PAGE_THEMES[s.page.theme].swatchBg;
    stops.push(`${color} ${start}%`, `${color} ${mid}%`, `rgba(0,0,0,0.22) ${end}%`);
  });

  return `linear-gradient(${dirCss}, ${stops.join(', ')})`;
}

export function BookScene({
  book,
  sheets,
  currentStep,
  maxStep,
  isMobile,
  layout,
  onStepChange,
}: BookSceneProps) {
  const palette = COVER_PALETTES[book.coverColor];

  // Dynamic leaf count follows the actual paginated physical sheets (including overflow sheets!)
  const totalLeaves = useMemo(
    () => Math.ceil(sheets.length / 2) + 1,
    [sheets.length]
  );

  // Realistic book block thickness scales dynamically with physical sheet count
  const totalThicknessPx = useMemo(
    () => Math.round(Math.min(48, Math.max(7, 5 + sheets.length * 1.15))),
    [sheets.length]
  );

  const [turningLeaf, setTurningLeaf] = useState<number | null>(null);
  const [leftBlockVisible, setLeftBlockVisible] = useState(currentStep > 0);
  const [rightBlockVisible, setRightBlockVisible] = useState(currentStep < maxStep);
  const prevStepRef = useRef(currentStep);
  const turnTimerRef = useRef<number | null>(null);
  const leftBlockTimerRef = useRef<number | null>(null);
  const rightBlockTimerRef = useRef<number | null>(null);

  const pointerStartX = useRef<number | null>(null);
  const pointerStartY = useRef<number | null>(null);
  const pointerStartTime = useRef<number>(0);
  const activePointerId = useRef<number | null>(null);
  const bookRectRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prev = prevStepRef.current;
    if (prev !== currentStep) {
      const leaf = currentStep > prev ? prev : currentStep;
      setTurningLeaf(leaf);
      prevStepRef.current = currentStep;
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = window.setTimeout(() => {
        setTurningLeaf(null);
      }, PAGE_TURN_DURATION_MS + 80);

      // Keep the left hardcover block off the empty table until the front cover lands flat
      if (leftBlockTimerRef.current) {
        window.clearTimeout(leftBlockTimerRef.current);
        leftBlockTimerRef.current = null;
      }
      if (currentStep === 0) {
        setLeftBlockVisible(false);
      } else if (prev === 0 && currentStep > 0) {
        setLeftBlockVisible(false);
        leftBlockTimerRef.current = window.setTimeout(() => {
          setLeftBlockVisible(true);
        }, PAGE_TURN_DURATION_MS - 30);
      } else {
        setLeftBlockVisible(true);
      }

      // Mirror logic for the right hardcover block when opening/closing the back cover
      if (rightBlockTimerRef.current) {
        window.clearTimeout(rightBlockTimerRef.current);
        rightBlockTimerRef.current = null;
      }
      if (currentStep >= maxStep) {
        setRightBlockVisible(false);
      } else if (prev >= maxStep && currentStep < maxStep) {
        setRightBlockVisible(false);
        rightBlockTimerRef.current = window.setTimeout(() => {
          setRightBlockVisible(true);
        }, PAGE_TURN_DURATION_MS - 30);
      } else {
        setRightBlockVisible(true);
      }
    }
  }, [currentStep, maxStep]);

  useEffect(() => {
    return () => {
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
      if (leftBlockTimerRef.current) window.clearTimeout(leftBlockTimerRef.current);
      if (rightBlockTimerRef.current) window.clearTimeout(rightBlockTimerRef.current);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerStartX.current = e.clientX;
    pointerStartY.current = e.clientY;
    pointerStartTime.current = performance.now();
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null || activePointerId.current !== e.pointerId) return;
    const dx = e.clientX - pointerStartX.current;
    const dy = e.clientY - (pointerStartY.current ?? e.clientY);
    const elapsed = Math.max(1, performance.now() - pointerStartTime.current);
    const velocity = Math.abs(dx) / elapsed;
    const dist = Math.hypot(dx, dy);

    pointerStartX.current = null;
    pointerStartY.current = null;
    activePointerId.current = null;

    if (dist < 10) {
      const rect = bookRectRef.current?.getBoundingClientRect();
      if (!rect) return;
      const isInsideBook =
        e.clientX >= rect.left - 12 &&
        e.clientX <= rect.right + 12 &&
        e.clientY >= rect.top - 12 &&
        e.clientY <= rect.bottom + 12;
      if (!isInsideBook) return;

      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (currentStep === 0) {
        onStepChange(1);
      } else if (currentStep === maxStep) {
        onStepChange(maxStep - 1);
      } else if (isMobile) {
        if (relX < 0.36) onStepChange(currentStep - 1);
        else onStepChange(currentStep + 1);
      } else {
        if (relX < 0.5) onStepChange(currentStep - 1);
        else onStepChange(currentStep + 1);
      }
      return;
    }

    // Ignore predominantly vertical scroll gestures
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dx) < 28) return;

    // Swipe triggers the exact same full-duration 3D turn animation as clicking/arrows
    const committedNext = dx < 0 && (Math.abs(dx) > 45 || velocity > 0.35) && currentStep < maxStep;
    const committedPrev = dx > 0 && (Math.abs(dx) > 45 || velocity > 0.35) && currentStep > 0;

    if (committedNext) onStepChange(currentStep + 1);
    else if (committedPrev) onStepChange(currentStep - 1);
  };

  const spineShiftStyle = useMemo(() => {
    if (currentStep === 0) return 'translateX(-25%)';
    if (currentStep === totalLeaves) return 'translateX(25%)';
    return 'translateX(0%)';
  }, [currentStep, totalLeaves]);

  const isClosedFront = currentStep === 0;
  const isClosedBack = currentStep === maxStep;
  const isOpen = !isClosedFront && !isClosedBack;

  const allBookmarks = useMemo(() => {
    if (Array.isArray(book.bookmarks)) return book.bookmarks;
    return book.bookmark ? [book.bookmark] : [];
  }, [book.bookmark, book.bookmarks]);

  // Realistic 3D spacing per leaf so bookmarks sit strictly behind the next leaf and in front of the back board
  const leafZStep = useMemo(
    () => Math.min(0.8, Math.max(0.28, (totalThicknessPx - 2) / Math.max(1, totalLeaves))),
    [totalThicknessPx, totalLeaves]
  );
  const bookmarkZ = Number(Math.min(0.16, leafZStep * 0.25).toFixed(3));

  // Map each physical desktop leaf face to the bookmarks stuck to it (with their exact jump step)
  const desktopFaceBookmarks = useMemo(() => {
    type AttachedBookmark = { config: BookmarkConfig; targetStep: number; label: string };
    const front = new Map<number, AttachedBookmark[]>();
    const back = new Map<number, AttachedBookmark[]>();
    const push = (
      map: Map<number, AttachedBookmark[]>,
      leafIdx: number,
      entry: AttachedBookmark
    ) => {
      const list = map.get(leafIdx);
      if (list) list.push(entry);
      else map.set(leafIdx, [entry]);
    };

    for (const bm of allBookmarks) {
      if (bm.pageId === 0) {
        push(front, 0, { config: bm, targetStep: 0, label: 'Go to Cover' });
        continue;
      }
      const { firstIdx, lastIdx } = getBookmarkSheetIndices(bm.pageId, sheets);
      const firstLoc = physicalSheetToLeaf(firstIdx);
      const firstStep = Math.min(
        maxStep,
        Math.max(0, firstLoc.side === 'front' ? firstLoc.leafIndex : firstLoc.leafIndex + 1)
      );
      push(firstLoc.side === 'front' ? front : back, firstLoc.leafIndex, {
        config: bm,
        targetStep: firstStep,
        label: `Go to Page ${bm.pageId}`,
      });

      if (lastIdx !== firstIdx) {
        const firstSpread = Math.ceil((firstIdx + 1) / 2);
        const lastSpread = Math.ceil((lastIdx + 1) / 2);
        if (firstSpread !== lastSpread) {
          const lastLoc = physicalSheetToLeaf(lastIdx);
          const lastStep = Math.min(
            maxStep,
            Math.max(0, lastLoc.side === 'front' ? lastLoc.leafIndex : lastLoc.leafIndex + 1)
          );
          push(lastLoc.side === 'front' ? front : back, lastLoc.leafIndex, {
            config: bm,
            targetStep: lastStep,
            label: `Go to Page ${bm.pageId} (end)`,
          });
        }
      }
    }

    return { front, back };
  }, [allBookmarks, sheets, maxStep]);

  const mobileCardBookmarks = useMemo(() => {
    type AttachedBookmark = { config: BookmarkConfig; targetStep: number; label: string };
    const map = new Map<number, AttachedBookmark[]>();
    const add = (cardIdx: number, entry: AttachedBookmark) => {
      const list = map.get(cardIdx);
      if (list) list.push(entry);
      else map.set(cardIdx, [entry]);
    };

    for (const bm of allBookmarks) {
      if (bm.pageId === 0) {
        add(0, { config: bm, targetStep: 0, label: 'Go to Cover' });
        continue;
      }
      const { firstIdx, lastIdx } = getBookmarkSheetIndices(bm.pageId, sheets);
      add(firstIdx + 1, {
        config: bm,
        targetStep: Math.min(maxStep, firstIdx + 1),
        label: `Go to Page ${bm.pageId}`,
      });
      if (lastIdx !== firstIdx) {
        add(lastIdx + 1, {
          config: bm,
          targetStep: Math.min(maxStep, lastIdx + 1),
          label: `Go to Page ${bm.pageId} (end)`,
        });
      }
    }
    return map;
  }, [allBookmarks, sheets, maxStep]);

  const renderFrontCover = () => (
    <div
      className="relative h-full w-full overflow-hidden flex flex-col items-center justify-center"
      style={{
        borderRadius: '3px 12px 12px 3px',
        background: `linear-gradient(146deg, ${palette.highlight} 0%, ${palette.base} 52%, ${palette.deep} 100%)`,
        boxShadow:
          'inset 10px 0 20px rgba(0,0,0,0.22), inset -1px 0 2px rgba(255,255,255,0.18), inset 0 1.5px 2px rgba(255,255,255,0.2), inset 0 -3px 8px rgba(0,0,0,0.24)',
      }}
    >
      {/* Smooth velvety satin sheen */}
      <div className="pointer-events-none absolute inset-0 cloth-texture" />
      <div className="pointer-events-none absolute inset-0 leather-overlay" />

      {/* Clean, precision debossed spine hinge groove */}
      <div
        className="pointer-events-none absolute inset-y-0 left-7 w-[2px]"
        style={{
          background: `linear-gradient(90deg, ${palette.foilShadow}77, ${palette.foilBright}2E)`,
        }}
      />

      {/* Animated soft studio daylight sweep across smooth cover */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -inset-y-1/2 w-1/2 animate-cover-sweep"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.22) 50%, transparent 100%)',
          }}
        />
      </div>

      {/* Main tone-on-tone shiny foil emblem */}
      <LloydsLogo
        palette={palette}
        title={book.coverTitle}
        subtitle={book.coverSubtitle}
        variant="cover"
      />

      {/* Crisp subtle bevel highlight along outer right edge */}
      <div
        className="pointer-events-none absolute inset-y-0 right-0 w-[3px] opacity-28"
        style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.65))' }}
      />
    </div>
  );

  const renderBackCover = () => (
    <div
      className="relative h-full w-full overflow-hidden flex flex-col items-center justify-center"
      style={{
        borderRadius: '12px 3px 3px 12px',
        background: `linear-gradient(214deg, ${palette.highlight} 0%, ${palette.base} 52%, ${palette.deep} 100%)`,
        boxShadow:
          'inset -10px 0 20px rgba(0,0,0,0.22), inset 1px 0 2px rgba(255,255,255,0.16), inset 0 1.5px 2px rgba(255,255,255,0.18)',
      }}
    >
      <div className="pointer-events-none absolute inset-0 cloth-texture" />
      <div className="pointer-events-none absolute inset-0 leather-overlay" />
      <div
        className="pointer-events-none absolute inset-y-0 right-7 w-[2px]"
        style={{
          background: `linear-gradient(270deg, ${palette.foilShadow}77, ${palette.foilBright}2E)`,
        }}
      />
      <LloydsLogo
        palette={palette}
        title={book.coverTitle}
        subtitle={book.coverSubtitle}
        variant="back"
      />
    </div>
  );

  const renderEndpaper = () => (
    <div
      className="relative h-full w-full paper-grain"
      style={{ background: 'linear-gradient(135deg, #EFE9DC 0%, #E3DAC8 100%)' }}
    />
  );

  // Mobile single-sheet real 3D flip mode
  if (isMobile) {
    const totalMobileCards = sheets.length + 2;

    return (
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="relative flex items-center justify-center w-full h-full touch-pan-y cursor-pointer book-stage"
      >
        <div
          ref={bookRectRef}
          className="relative animate-book-drift"
          style={{
            width: `${layout.width}px`,
            height: `${layout.height}px`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Grounded shadow deepening with real 3D thickness */}
          <div
            className="pointer-events-none absolute inset-0 rounded-[12px] blur-2xl animate-shadow-drift"
            style={{
              background: `rgba(14, 9, 5, ${Math.min(0.68, 0.42 + totalThicknessPx * 0.005)})`,
              transform: `translateZ(${-totalThicknessPx - 14}px) translate3d(10px, ${16 + totalThicknessPx * 0.25}px, 0)`,
            }}
          />

          {/* Solid back leather board recessed to z = -T */}
          <div
            className="absolute inset-0 rounded-[3px_12px_12px_3px] cloth-texture"
            style={{
              background: `linear-gradient(146deg, ${palette.base}, ${palette.deep})`,
              transform: `translateZ(${-totalThicknessPx}px)`,
              boxShadow: '0 22px 44px rgba(0,0,0,0.48)',
            }}
          />

          {/* True 3D Spine face (left edge extruded backward into -Z) */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 left-0 cloth-texture"
            style={{
              width: `${totalThicknessPx}px`,
              transformOrigin: 'left center',
              transform: 'rotateY(90deg)',
              background: `linear-gradient(90deg, ${palette.deep} 0%, ${palette.highlight} 48%, ${palette.base} 82%, ${palette.deep} 100%)`,
              boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.35), inset 0 -2px 6px rgba(0,0,0,0.35)',
            }}
          />

          {/* True 3D Right fore-edge paper block tinted to match every page theme inside */}
          <div
            className="pointer-events-none absolute top-[3px] bottom-[3px] right-[3px]"
            style={{
              width: `${totalThicknessPx}px`,
              transformOrigin: 'right center',
              transform: 'rotateY(-90deg)',
              backgroundImage: buildEdgeGradient(sheets, 'right-to-left'),
              boxShadow: 'inset 0 0 10px rgba(0,0,0,0.28)',
            }}
          />

          {/* True 3D Bottom paper block tinted to match every page theme inside */}
          <div
            className="pointer-events-none absolute left-[3px] right-[3px] bottom-[3px]"
            style={{
              height: `${totalThicknessPx}px`,
              transformOrigin: 'bottom center',
              transform: 'rotateX(90deg)',
              backgroundImage: buildEdgeGradient(sheets, 'bottom-to-top'),
              boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.28)',
            }}
          />

          {/* True 3D Top paper block tinted to match every page theme inside */}
          <div
            className="pointer-events-none absolute left-[3px] right-[3px] top-[3px]"
            style={{
              height: `${totalThicknessPx}px`,
              transformOrigin: 'top center',
              transform: 'rotateX(-90deg)',
              backgroundImage: buildEdgeGradient(sheets, 'top-to-bottom'),
              boxShadow: 'inset 0 -6px 14px rgba(0,0,0,0.24)',
            }}
          />

          {Array.from({ length: totalMobileCards }).map((_, idx) => {
            const isPast = idx < currentStep;
            const rotateY = isPast ? -135 : 0;
            const opacity = isPast ? 0 : 1;
            const zIndex = turningLeaf === idx ? totalMobileCards + 8 : totalMobileCards - idx;

            const cardBookmarks = mobileCardBookmarks.get(idx) ?? [];
            const mobileZStep = Math.min(
              0.8,
              Math.max(0.28, (totalThicknessPx - 2) / Math.max(1, totalMobileCards))
            );
            const mobileBookmarkZ = Number(Math.min(0.16, mobileZStep * 0.25).toFixed(3));
            // True 3D layer step ensures each card cleanly overlays bookmarks on cards behind it
            const cardZ = (totalMobileCards - idx) * mobileZStep;

            const transition = `${PAGE_TURN_TRANSITION}, opacity ${PAGE_TURN_DURATION_MS}ms ${PAGE_TURN_EASING}`;

            return (
              <div
                key={idx === 0 ? 'cover' : idx === totalMobileCards - 1 ? 'back' : sheets[idx - 1].key}
                className="absolute inset-0 preserve-3d"
                style={{
                  transformOrigin: 'left center',
                  transform: `translateZ(${cardZ}px) rotateY(${rotateY}deg)`,
                  opacity,
                  zIndex,
                  transition,
                  pointerEvents: 'none',
                }}
              >
                <div
                  className={`absolute inset-0 overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.18)] ${
                    isPast ? 'pointer-events-none' : 'pointer-events-auto'
                  }`}
                  style={{
                    borderRadius:
                      idx === 0 || idx === totalMobileCards - 1
                        ? '3px 12px 12px 3px'
                        : '2px 8px 8px 2px',
                    backfaceVisibility: 'hidden',
                  }}
                >
                  {idx === 0 ? (
                    renderFrontCover()
                  ) : idx === totalMobileCards - 1 ? (
                    renderBackCover()
                  ) : (
                    <PageCanvas sheet={sheets[idx - 1]} side="right" layout={layout} />
                  )}

                  {idx > 0 && idx < totalMobileCards - 1 && (
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 w-7"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(0,0,0,0.24) 0%, rgba(0,0,0,0.07) 45%, transparent 100%)',
                      }}
                    />
                  )}
                </div>

                {/* Bookmarks stay physically stuck to this card; cards ahead overlay the inner portion */}
                {cardBookmarks.length > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ transform: `translateZ(${mobileBookmarkZ}px)` }}
                  >
                    {cardBookmarks.map((bm, bi) => (
                      <Bookmark
                        key={`mbm-${bm.config.pageId}-${bm.config.edge}-${bi}`}
                        config={bm.config}
                        palette={palette}
                        label={bm.label}
                        compact
                        interactive={!isPast}
                        onSelect={() => onStepChange(bm.targetStep)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Desktop double-sided hardcover spread with TRUE 3D extruded book blocks
  const leaves = Array.from({ length: totalLeaves }).map((_, leafIndex) => {
    const isFirst = leafIndex === 0;
    const isLast = leafIndex === totalLeaves - 1;
    const frontSheet = isFirst ? null : sheets[leafIndex * 2 - 1] ?? null;
    const backSheet = isLast ? null : sheets[leafIndex * 2] ?? null;

    return {
      key: `leaf-${leafIndex}-${frontSheet?.key ?? 'f'}-${backSheet?.key ?? 'b'}`,
      front: isFirst
        ? renderFrontCover()
        : frontSheet
        ? <PageCanvas sheet={frontSheet} side="right" layout={layout} />
        : renderEndpaper(),
      back: isLast
        ? renderBackCover()
        : backSheet
        ? <PageCanvas sheet={backSheet} side="left" layout={layout} />
        : renderEndpaper(),
      isFrontCover: isFirst,
      isBackCover: isLast,
    };
  });

  // Split physical sheets into turned (left stack) and remaining (right stack) so edge colors stay accurate!
  const splitSheetIdx = isClosedFront ? 0 : isClosedBack ? sheets.length : Math.max(0, Math.min(sheets.length, currentStep * 2 - 1));
  const leftStackSheets = useMemo(
    () => sheets.slice(0, splitSheetIdx).reverse(),
    [sheets, splitSheetIdx]
  );
  const rightStackSheets = useMemo(
    () => sheets.slice(splitSheetIdx),
    [sheets, splitSheetIdx]
  );

  // Real extruded thicknesses for left & right stacks (each stack drops down straight along -Z)
  const leftStackThickness =
    currentStep === 0
      ? 0
      : isClosedBack
      ? totalThicknessPx
      : Math.max(4, Math.round((currentStep / totalLeaves) * totalThicknessPx));
  const rightStackThickness =
    currentStep === totalLeaves
      ? 0
      : isClosedFront
      ? totalThicknessPx
      : Math.max(4, Math.round(((totalLeaves - currentStep) / totalLeaves) * totalThicknessPx));

  const shadowDepth = isOpen ? Math.max(leftStackThickness, rightStackThickness) : totalThicknessPx;
  const leftTopZ = Math.max(0, currentStep - 1) * leafZStep;
  const rightTopZ = (totalLeaves - currentStep) * leafZStep;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className="relative flex items-center justify-center w-full h-full touch-pan-y cursor-pointer book-stage"
    >
      <div
        className={`relative ${isOpen ? 'animate-book-drift-open' : 'animate-book-drift'}`}
        style={{
          width: `${layout.width}px`,
          height: `${layout.height}px`,
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          className="relative w-full h-full preserve-3d"
          style={{
            transform: spineShiftStyle,
            transition: PAGE_TURN_TRANSITION,
          }}
        >
          {/* Hitbox ref synced to active book footprint */}
          <div
            ref={bookRectRef}
            className="pointer-events-none absolute top-0 bottom-0"
            style={{
              left: isClosedFront ? '50%' : '0%',
              right: isClosedBack ? '50%' : '0%',
            }}
          />

          {/* Grounded realistic 3D contact shadow under the back board */}
          <div
            className="pointer-events-none absolute top-[2%] bottom-[-3%] rounded-[14px] blur-2xl transition-all duration-700"
            style={{
              left: isClosedFront ? '50%' : '0%',
              right: isClosedBack ? '50%' : '0%',
              background: `rgba(14, 9, 5, ${Math.min(0.68, 0.44 + shadowDepth * 0.005)})`,
              transform: `translateZ(${-shadowDepth - 14}px) translate3d(12px, ${20 + shadowDepth * 0.35}px, 0)`,
            }}
          />

          {/* =================================================================
              TRUE 3D LEFT BOOK BLOCK (Back cover + Left stack colored by turned sheets)
             ================================================================= */}
          {leftStackThickness > 0 && leftBlockVisible && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 right-[50%] preserve-3d"
              style={{ transform: `translateZ(${leftTopZ.toFixed(2)}px)` }}
            >
              <div
                className="absolute inset-0 rounded-l-[12px] cloth-texture"
                style={{
                  background: `linear-gradient(214deg, ${palette.base}, ${palette.deep})`,
                  transform: `translateZ(${-leftStackThickness}px)`,
                }}
              />
              {isClosedBack ? (
                <div
                  className="absolute top-0 bottom-0 right-0 cloth-texture"
                  style={{
                    width: `${leftStackThickness}px`,
                    transformOrigin: 'right center',
                    transform: 'rotateY(-90deg)',
                    background: `linear-gradient(90deg, ${palette.deep} 0%, ${palette.highlight} 48%, ${palette.deep} 100%)`,
                  }}
                />
              ) : (
                <div
                  className="absolute top-[3px] bottom-[3px] left-[3px]"
                  style={{
                    width: `${leftStackThickness}px`,
                    transformOrigin: 'left center',
                    transform: 'rotateY(90deg)',
                    backgroundImage: buildEdgeGradient(leftStackSheets, 'left-to-right'),
                    boxShadow: 'inset 0 0 10px rgba(0,0,0,0.28)',
                  }}
                />
              )}
              {isClosedBack && (
                <div
                  className="absolute top-[3px] bottom-[3px] left-[3px]"
                  style={{
                    width: `${leftStackThickness}px`,
                    transformOrigin: 'left center',
                    transform: 'rotateY(90deg)',
                    backgroundImage: buildEdgeGradient(leftStackSheets, 'left-to-right'),
                    boxShadow: 'inset 0 0 10px rgba(0,0,0,0.28)',
                  }}
                />
              )}
              <div
                className="absolute left-[3px] right-[0px] bottom-[3px]"
                style={{
                  height: `${leftStackThickness}px`,
                  transformOrigin: 'bottom center',
                  transform: 'rotateX(90deg)',
                  backgroundImage: buildEdgeGradient(leftStackSheets, 'bottom-to-top'),
                  boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.28)',
                }}
              />
              <div
                className="absolute left-[3px] right-[0px] top-[3px]"
                style={{
                  height: `${leftStackThickness}px`,
                  transformOrigin: 'top center',
                  transform: 'rotateX(-90deg)',
                  backgroundImage: buildEdgeGradient(leftStackSheets, 'top-to-bottom'),
                  boxShadow: 'inset 0 -6px 14px rgba(0,0,0,0.22)',
                }}
              />
            </div>
          )}

          {/* =================================================================
              TRUE 3D RIGHT BOOK BLOCK (Back cover + Spine + Fore-edge colored by remaining sheets)
             ================================================================= */}
          {rightStackThickness > 0 && rightBlockVisible && (
            <div
              className="pointer-events-none absolute inset-y-0 left-[50%] right-0 preserve-3d"
              style={{ transform: `translateZ(${rightTopZ.toFixed(2)}px)` }}
            >
              <div
                className="absolute inset-0 rounded-r-[12px] cloth-texture"
                style={{
                  background: `linear-gradient(146deg, ${palette.base}, ${palette.deep})`,
                  transform: `translateZ(${-rightStackThickness}px)`,
                }}
              />

              {isClosedFront && (
                <div
                  className="absolute top-0 bottom-0 left-0 cloth-texture"
                  style={{
                    width: `${rightStackThickness}px`,
                    transformOrigin: 'left center',
                    transform: 'rotateY(90deg)',
                    background: `linear-gradient(90deg, ${palette.deep} 0%, ${palette.highlight} 45%, ${palette.base} 78%, ${palette.deep} 100%)`,
                    boxShadow: 'inset 0 3px 8px rgba(0,0,0,0.34), inset 0 -3px 8px rgba(0,0,0,0.34)',
                  }}
                />
              )}

              <div
                className="absolute top-[3px] bottom-[3px] right-[3px]"
                style={{
                  width: `${rightStackThickness}px`,
                  transformOrigin: 'right center',
                  transform: 'rotateY(-90deg)',
                  backgroundImage: buildEdgeGradient(rightStackSheets, 'right-to-left'),
                  boxShadow: 'inset 0 0 10px rgba(0,0,0,0.28)',
                }}
              />

              <div
                className="absolute left-[0px] right-[3px] bottom-[3px]"
                style={{
                  height: `${rightStackThickness}px`,
                  transformOrigin: 'bottom center',
                  transform: 'rotateX(90deg)',
                  backgroundImage: buildEdgeGradient(rightStackSheets, 'bottom-to-top'),
                  boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.28)',
                }}
              />

              <div
                className="absolute left-[0px] right-[3px] top-[3px]"
                style={{
                  height: `${rightStackThickness}px`,
                  transformOrigin: 'top center',
                  transform: 'rotateX(-90deg)',
                  backgroundImage: buildEdgeGradient(rightStackSheets, 'top-to-bottom'),
                  boxShadow: 'inset 0 -6px 14px rgba(0,0,0,0.22)',
                }}
              />
            </div>
          )}

          {/* 3D Double-Sided Physical Leaves */}
          {leaves.map((leaf, idx) => {
            const isTurned = idx < currentStep;
            const angle = isTurned ? -180 : 0;
            const zIndex =
              turningLeaf === idx
                ? totalLeaves + 12
                : isTurned
                ? idx + 1
                : totalLeaves - idx;

            const frontBookmarks = desktopFaceBookmarks.front.get(idx) ?? [];
            const backBookmarks = desktopFaceBookmarks.back.get(idx) ?? [];

            const zOffset = isTurned ? idx * leafZStep : (totalLeaves - idx) * leafZStep;

            return (
              <div
                key={leaf.key}
                className="absolute top-0 bottom-0 left-[50%] w-[50%] preserve-3d"
                style={{
                  transformOrigin: 'left center',
                  transform: `translateZ(${zOffset}px) rotateY(${angle}deg)`,
                  transition: PAGE_TURN_TRANSITION,
                  zIndex,
                  pointerEvents: 'none',
                }}
              >
                <div
                  className="pointer-events-auto absolute inset-0 overflow-hidden backface-hidden"
                  style={{
                    borderRadius: leaf.isFrontCover ? '3px 12px 12px 3px' : '1px 8px 8px 1px',
                    boxShadow: 'inset 1px 0 0 rgba(255,255,255,0.2)',
                  }}
                >
                  {leaf.front}
                  {!leaf.isFrontCover && (
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 w-10"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(12,9,6,0.26) 0%, rgba(12,9,6,0.09) 34%, transparent 100%)',
                      }}
                    />
                  )}
                </div>

                {/* Front-face bookmarks stay visible from both sides (mirrored behind the leaf when turned) */}
                {frontBookmarks.length > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ transform: `translateZ(${bookmarkZ}px)` }}
                  >
                    {frontBookmarks.map((bm, bi) => (
                      <Bookmark
                        key={`fbm-${bm.config.pageId}-${bm.config.edge}-${bi}`}
                        config={bm.config}
                        palette={palette}
                        label={bm.label}
                        onSelect={() => onStepChange(bm.targetStep)}
                      />
                    ))}
                  </div>
                )}

                <div
                  className="pointer-events-auto absolute inset-0 overflow-hidden backface-hidden"
                  style={{
                    transform: 'rotateY(180deg)',
                    borderRadius: leaf.isBackCover ? '12px 3px 3px 12px' : '8px 1px 1px 8px',
                    boxShadow: 'inset -1px 0 0 rgba(255,255,255,0.2)',
                  }}
                >
                  {leaf.back}
                  {!leaf.isBackCover && (
                    <div
                      className="pointer-events-none absolute inset-y-0 right-0 w-10"
                      style={{
                        background:
                          'linear-gradient(270deg, rgba(12,9,6,0.28) 0%, rgba(12,9,6,0.09) 34%, transparent 100%)',
                      }}
                    />
                  )}
                </div>

                {/* Back-face bookmarks stay visible from both sides (mirrored behind the leaf/cover when unturned) */}
                {backBookmarks.length > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ transform: `rotateY(180deg) translateZ(${bookmarkZ}px)` }}
                  >
                    {backBookmarks.map((bm, bi) => (
                      <Bookmark
                        key={`bbm-${bm.config.pageId}-${bm.config.edge}-${bi}`}
                        config={bm.config}
                        palette={palette}
                        label={bm.label}
                        onSelect={() => onStepChange(bm.targetStep)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {isOpen && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-[50%] w-6 -translate-x-1/2"
              style={{
                transform: `translateZ(${(totalLeaves * leafZStep + 1).toFixed(2)}px)`,
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.2) 46%, rgba(255,255,255,0.14) 50%, rgba(0,0,0,0.2) 54%, transparent 100%)',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
