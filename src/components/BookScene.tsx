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
  layout: BookLayout;
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  onStepChange: (nextStep: number) => void;
}

const PAGE_TURN_DURATION_MS = 820;
const PAGE_TURN_EASING = 'cubic-bezier(0.645, 0.045, 0.355, 1)';
const PAGE_TURN_TRANSITION = `transform ${PAGE_TURN_DURATION_MS}ms ${PAGE_TURN_EASING}`;

/**
 * Returns the opening physical sheet index for a logical page so each
 * logical page displays strictly one bookmark even across overflow sheets.
 */
function getBookmarkFirstSheetIndex(pageId: number, sheets: RenderedSheet[]): number {
  if (pageId <= 0) return -1;
  const firstIdx = sheets.findIndex((s) => s.logicalPageId === pageId && s.isFirstPart);
  return firstIdx < 0 ? 0 : firstIdx;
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
  layout,
  zoom,
  onZoomChange,
  onStepChange,
}: BookSceneProps) {
  const palette = COVER_PALETTES[book.coverColor];
  const isTouchDevice = useMemo(
    () =>
      layout.isNarrowViewport ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches),
    [layout.isNarrowViewport]
  );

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
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isInteractingZoom, setIsInteractingZoom] = useState(false);

  const prevStepRef = useRef(currentStep);
  const turnTimerRef = useRef<number | null>(null);
  const leftBlockTimerRef = useRef<number | null>(null);
  const rightBlockTimerRef = useRef<number | null>(null);

  const activePointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pointerStartX = useRef<number | null>(null);
  const pointerStartY = useRef<number | null>(null);
  const pointerStartTime = useRef<number>(0);
  const activePointerId = useRef<number | null>(null);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const wasPinchingRef = useRef(false);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const bookRectRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  const clampPan = (x: number, y: number, z: number) => {
    if (z <= 1.02) return { x: 0, y: 0 };
    const maxX = Math.max(40, layout.width * layout.scale * (z - 0.6) * 0.55);
    const maxY = Math.max(40, layout.height * layout.scale * (z - 0.6) * 0.55);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  useEffect(() => {
    if (zoom <= 1.02) {
      setPan({ x: 0, y: 0 });
    } else {
      setPan((prev) => clampPan(prev.x, prev.y, zoom));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, layout.scale]);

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
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues on older mobile webviews
    }

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        startDist: Math.max(10, dist),
        startZoom: zoomRef.current,
        startMidX: (pts[0].x + pts[1].x) / 2,
        startMidY: (pts[0].y + pts[1].y) / 2,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
      };
      wasPinchingRef.current = true;
      setIsInteractingZoom(true);
      pointerStartX.current = null;
      pointerStartY.current = null;
      activePointerId.current = null;
      return;
    }

    if (activePointersRef.current.size === 1) {
      wasPinchingRef.current = false;
      pointerStartX.current = e.clientX;
      pointerStartY.current = e.clientY;
      pointerStartTime.current = performance.now();
      activePointerId.current = e.pointerId;
      panStartRef.current = { ...panRef.current };
      if (zoomRef.current > 1.04) setIsInteractingZoom(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = Math.min(
        3.2,
        Math.max(1, pinchRef.current.startZoom * (dist / pinchRef.current.startDist))
      );
      onZoomChange(Math.round(nextZoom * 100) / 100);
      setPan(
        clampPan(
          pinchRef.current.startPanX + (midX - pinchRef.current.startMidX),
          pinchRef.current.startPanY + (midY - pinchRef.current.startMidY),
          nextZoom
        )
      );
      return;
    }

    if (
      activePointersRef.current.size === 1 &&
      activePointerId.current === e.pointerId &&
      pointerStartX.current !== null &&
      zoomRef.current > 1.04
    ) {
      const dx = e.clientX - pointerStartX.current;
      const dy = e.clientY - (pointerStartY.current ?? e.clientY);
      setPan(clampPan(panStartRef.current.x + dx, panStartRef.current.y + dy, zoomRef.current));
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (wasPinchingRef.current) {
      if (activePointersRef.current.size === 0) {
        wasPinchingRef.current = false;
        setIsInteractingZoom(false);
      }
      return;
    }

    if (pointerStartX.current === null || activePointerId.current !== e.pointerId) return;
    const dx = e.clientX - pointerStartX.current;
    const dy = e.clientY - (pointerStartY.current ?? e.clientY);
    const elapsed = Math.max(1, performance.now() - pointerStartTime.current);
    const velocity = Math.abs(dx) / elapsed;
    const dist = Math.hypot(dx, dy);

    pointerStartX.current = null;
    pointerStartY.current = null;
    activePointerId.current = null;
    setIsInteractingZoom(false);

    // While zoomed in, allow smooth panning and double-tap to zoom back out (no accidental page flips)
    if (zoomRef.current > 1.04) {
      if (dist < 10) {
        const now = performance.now();
        const prev = lastTapRef.current;
        if (now - prev.time < 320 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 44) {
          onZoomChange(1);
          setPan({ x: 0, y: 0 });
          lastTapRef.current = { time: 0, x: 0, y: 0 };
        } else {
          lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }
      return;
    }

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

    const seenPages = new Set<number>();
    for (const bm of allBookmarks) {
      if (seenPages.has(bm.pageId)) continue;
      seenPages.add(bm.pageId);
      if (bm.pageId === 0) {
        push(front, 0, { config: bm, targetStep: 0, label: 'Go to Cover' });
        continue;
      }
      const firstIdx = getBookmarkFirstSheetIndex(bm.pageId, sheets);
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
    }

    return { front, back };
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

  // Canonical double-sided hardcover spread scaled proportionally to match Phone and PC identically.
  // Virtualize buried page faces (keep solid tinted backing + all bookmarks mounted) so mobile loads fast.
  const leaves = Array.from({ length: totalLeaves }).map((_, leafIndex) => {
    const isFirst = leafIndex === 0;
    const isLast = leafIndex === totalLeaves - 1;
    const frontSheet = isFirst ? null : sheets[leafIndex * 2 - 1] ?? null;
    const backSheet = isLast ? null : sheets[leafIndex * 2] ?? null;

    const showFront =
      isFirst ||
      leafIndex === currentStep ||
      leafIndex === currentStep + 1 ||
      leafIndex === turningLeaf;
    const showBack =
      isLast ||
      leafIndex === currentStep - 1 ||
      leafIndex === currentStep - 2 ||
      leafIndex === turningLeaf;

    const renderPlaceholder = (bg?: string) => (
      <div className="h-full w-full" style={{ backgroundColor: bg ?? '#EFE9DC' }} />
    );

    return {
      key: `leaf-${leafIndex}-${frontSheet?.key ?? 'f'}-${backSheet?.key ?? 'b'}`,
      front: isFirst
        ? renderFrontCover()
        : frontSheet
        ? showFront
          ? <PageCanvas sheet={frontSheet} side="right" layout={layout} />
          : renderPlaceholder(frontSheet.page.customColors?.bg ?? PAGE_THEMES[frontSheet.page.theme].swatchBg)
        : renderEndpaper(),
      back: isLast
        ? renderBackCover()
        : backSheet
        ? showBack
          ? <PageCanvas sheet={backSheet} side="left" layout={layout} />
          : renderPlaceholder(backSheet.page.customColors?.bg ?? PAGE_THEMES[backSheet.page.theme].swatchBg)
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

  const effectiveScale = layout.scale * zoom;
  const disableIdleDrift = isTouchDevice || zoom > 1.04;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className="relative flex items-center justify-center w-full h-full touch-none cursor-pointer overflow-hidden"
    >
      {/* Proportional scale + pinch-zoom wrapper sits OUTSIDE .book-stage so 3D flips stay crisp */}
      <div
        className="relative shrink-0 flex items-center justify-center"
        style={{
          width: `${layout.width}px`,
          height: `${layout.height}px`,
          transform:
            effectiveScale === 1 && pan.x === 0 && pan.y === 0
              ? undefined
              : `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${effectiveScale})`,
          transformOrigin: 'center center',
          transition: isInteractingZoom ? 'none' : 'transform 180ms ease-out',
        }}
      >
        <div className="relative w-full h-full flex items-center justify-center book-stage">
          <div
            className={`relative ${
              disableIdleDrift
                ? ''
                : isOpen
                ? 'animate-book-drift-open'
                : 'animate-book-drift'
            }`}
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

          {/* Grounded realistic 3D contact shadow (GPU-light gradient, no expensive blur filter) */}
          <div
            className="pointer-events-none absolute top-[2%] bottom-[-4%] rounded-[18px] transition-all duration-700"
            style={{
              left: isClosedFront ? '48%' : '-2%',
              right: isClosedBack ? '48%' : '-2%',
              background: `radial-gradient(ellipse at center, rgba(14,9,5,${Math.min(
                0.56,
                0.34 + shadowDepth * 0.005
              )}) 0%, rgba(14,9,5,0.18) 62%, transparent 82%)`,
              transform: `translateZ(${-shadowDepth - 14}px) translate3d(10px, ${
                18 + shadowDepth * 0.3
              }px, 0)`,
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
                        fastRender={isTouchDevice}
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
                        fastRender={isTouchDevice}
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
      </div>
    </div>
  );
}
