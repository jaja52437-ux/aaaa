import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { BookScene } from './components/BookScene';
import { CustomizeDrawer } from './components/CustomizeDrawer';
import { DevAuthModal } from './components/DevAuthModal';
import {
  COVER_ORDER,
  createBlankPage,
  DEFAULT_BOOK_STATE,
  MAX_PAGES,
  MIN_PAGES,
  TABLE_OAK_IMAGE,
  THEME_ORDER,
} from './data/themes';
import type {
  BookmarkConfig,
  BookState,
  CoverColorId,
  PageConfig,
  TableSurfaceId,
} from './types/book';
import { fetchGlobalBook, resetGlobalBook, saveGlobalBook } from './utils/api';
import { computeBookLayout } from './utils/layout';
import { buildRenderedSheets } from './utils/paginate';

function normalizeBook(input: Partial<BookState> | null): BookState {
  if (!input || !Array.isArray(input.pages) || input.pages.length < MIN_PAGES) {
    return DEFAULT_BOOK_STATE;
  }

  const coverColor = COVER_ORDER.includes(input.coverColor as CoverColorId)
    ? (input.coverColor as CoverColorId)
    : DEFAULT_BOOK_STATE.coverColor;

  const isHex = (v: unknown): v is string =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

  const pages: PageConfig[] = input.pages.slice(0, MAX_PAGES).map((p, i) => {
    const rawColors = p.customColors;
    const customColors =
      rawColors && typeof rawColors === 'object'
        ? {
            ...(isHex(rawColors.bg) ? { bg: rawColors.bg } : {}),
            ...(isHex(rawColors.text) ? { text: rawColors.text } : {}),
            ...(isHex(rawColors.accent) ? { accent: rawColors.accent } : {}),
            ...(isHex(rawColors.border) ? { border: rawColors.border } : {}),
          }
        : undefined;
    const hasCustomColors = Boolean(customColors && Object.keys(customColors).length > 0);

    return {
      id: i + 1,
      theme: THEME_ORDER.includes(p.theme) ? p.theme : DEFAULT_BOOK_STATE.pages[i % 8].theme,
      title: typeof p.title === 'string' ? p.title : '',
      body: typeof p.body === 'string' ? p.body : '',
      signature: typeof p.signature === 'string' ? p.signature : '',
      mediaMode:
        p.mediaMode === 'single' || p.mediaMode === 'collage' || p.mediaMode === 'none'
          ? p.mediaMode
          : p.customImage
          ? 'single'
          : 'none',
      customImage: typeof p.customImage === 'string' ? p.customImage : null,
      imageFit: p.imageFit === 'full' ? 'full' : 'framed',
      collageImages: Array.isArray(p.collageImages)
        ? p.collageImages.filter((s): s is string => typeof s === 'string').slice(0, 6)
        : [],
      ...(hasCustomColors ? { customColors } : {}),
      textAlign: p.textAlign === 'center' ? 'center' : 'top',
      showLines: typeof p.showLines === 'boolean' ? p.showLines : true,
    };
  });

  const normalizeBm = (raw: Partial<BookmarkConfig>): BookmarkConfig => ({
    image: typeof raw.image === 'string' && raw.image ? raw.image : null,
    outlineColor: isHex(raw.outlineColor) ? raw.outlineColor : '#FFFFFF',
    outlineEnabled: typeof raw.outlineEnabled === 'boolean' ? raw.outlineEnabled : true,
    outlineWidth:
      typeof raw.outlineWidth === 'number'
        ? Math.min(10, Math.max(2, raw.outlineWidth))
        : 5,
    position:
      typeof raw.position === 'number'
        ? Math.min(92, Math.max(8, raw.position))
        : 74,
    offset:
      typeof raw.offset === 'number' && Number.isFinite(raw.offset)
        ? Math.min(88, Math.max(-88, Math.round(raw.offset)))
        : 0,
    pageId:
      typeof raw.pageId === 'number'
        ? Math.min(pages.length, Math.max(0, Math.round(raw.pageId)))
        : 1,
    edge: raw.edge === 'left' || raw.edge === 'right' ? raw.edge : 'top',
    ...(isHex(raw.ribbonColor) ? { ribbonColor: raw.ribbonColor } : {}),
  });

  let bookmarks: BookmarkConfig[] = [];
  if (Array.isArray(input.bookmarks)) {
    bookmarks = input.bookmarks
      .filter((b): b is BookmarkConfig => Boolean(b && typeof b === 'object'))
      .slice(0, pages.length + 1)
      .map(normalizeBm);
  } else if (input.bookmark && typeof input.bookmark === 'object') {
    bookmarks = [normalizeBm(input.bookmark)];
  }

  return {
    coverTitle:
      typeof input.coverTitle === 'string'
        ? input.coverTitle.slice(0, 40)
        : DEFAULT_BOOK_STATE.coverTitle,
    coverSubtitle:
      typeof input.coverSubtitle === 'string'
        ? input.coverSubtitle.slice(0, 40)
        : DEFAULT_BOOK_STATE.coverSubtitle,
    coverColor,
    tableSurface:
      input.tableSurface === 'oak' || input.tableSurface === 'linen' || input.tableSurface === 'slate'
        ? input.tableSurface
        : DEFAULT_BOOK_STATE.tableSurface,
    bookmarks,
    bookmark: bookmarks[0],
    pages,
  };
}

export default function App() {
  const [book, setBook] = useState<BookState>(DEFAULT_BOOK_STATE);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 820,
  }));
  const bookLayout = useMemo(
    () => computeBookLayout(viewport.w, viewport.h),
    [viewport.w, viewport.h]
  );
  const isNarrowViewport = bookLayout.isNarrowViewport;
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);

  // Developer session token held strictly in memory (never stored in localStorage/sessionStorage)
  const [devToken, setDevToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [selectedPageId, setSelectedPageId] = useState<number>(1);
  const [tableImgError, setTableImgError] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dirty, setDirty] = useState<boolean>(false);

  // Paginate logical pages into physical sheets matching the canonical desktop spread
  const sheets = useMemo(
    () => buildRenderedSheets(book.pages, bookLayout),
    [book.pages, bookLayout]
  );

  const totalDesktopLeaves = useMemo(
    () => Math.ceil(sheets.length / 2) + 1,
    [sheets.length]
  );
  const maxStep = totalDesktopLeaves;

  const activePageSheetCount = useMemo(
    () => sheets.filter((s) => s.logicalPageId === selectedPageId).length,
    [selectedPageId, sheets]
  );

  const jumpToLogicalPage = useCallback(
    (pageId: number, sheetList = sheets) => {
      const sheetIdx = sheetList.findIndex(
        (s) => s.logicalPageId === pageId && s.isFirstPart
      );
      if (sheetIdx < 0) return;
      const physicalPageNum = sheetIdx + 1;
      setCurrentStep(Math.ceil(physicalPageNum / 2));
    },
    [sheets]
  );

  useEffect(() => {
    setCurrentStep((prev) => Math.min(prev, maxStep));
  }, [maxStep]);

  useEffect(() => {
    const label = [book.coverTitle.trim(), book.coverSubtitle.trim()].filter(Boolean).join(' ');
    if (label) document.title = label;
  }, [book.coverTitle, book.coverSubtitle]);

  useEffect(() => {
    let active = true;
    fetchGlobalBook()
      .then((remote) => {
        if (active && remote) {
          setBook(normalizeBook(remote));
        }
      })
      .catch(() => {
        // Keep default book if Worker isn't connected yet
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const handleStepChange = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(maxStep, next));
      setCurrentStep(clamped);
      if (clamped >= 1 && clamped < totalDesktopLeaves) {
        const leftIdx = (clamped - 1) * 2;
        if (leftIdx < sheets.length) {
          setSelectedPageId(sheets[leftIdx].logicalPageId);
        }
      }
    },
    [maxStep, sheets, totalDesktopLeaves]
  );

  // Global keyboard shortcuts: Ctrl+Shift+Alt+D opens Developer Options, Arrows turn pages
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.ctrlKey && e.shiftKey && e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (devToken) setDrawerOpen((prev) => !prev);
        else setAuthModalOpen(true);
        return;
      }

      if (authModalOpen) {
        if (e.key === 'Escape') setAuthModalOpen(false);
        return;
      }

      if (drawerOpen) {
        if (e.key === 'Escape') setDrawerOpen(false);
        return;
      }

      if (isTyping) return;
      if (e.key === 'ArrowRight') handleStepChange(currentStep + 1);
      if (e.key === 'ArrowLeft') handleStepChange(currentStep - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, currentStep, devToken, drawerOpen, handleStepChange]);

  const mutateBook = (updater: (prev: BookState) => BookState) => {
    setBook(updater);
    setDirty(true);
    setSaveStatus('idle');
    setSaveError(null);
  };

  const handleSelectPageInDrawer = (pageId: number) => {
    setSelectedPageId(pageId);
    jumpToLogicalPage(pageId);
  };

  const handleAddPage = () => {
    if (book.pages.length >= MAX_PAGES) return;
    const nextId = book.pages.length + 1;
    const nextTheme = THEME_ORDER[(nextId - 1) % THEME_ORDER.length];
    const nextPages = [...book.pages, createBlankPage(nextId, nextTheme)];
    const nextSheets = buildRenderedSheets(nextPages, bookLayout);
    mutateBook((prev) => ({
      ...prev,
      pages: nextPages,
    }));
    setSelectedPageId(nextId);
    jumpToLogicalPage(nextId, nextSheets);
  };

  const handleRemovePage = (pageId: number) => {
    if (book.pages.length <= MIN_PAGES) return;
    mutateBook((prev) => {
      const filtered = prev.pages
        .filter((p) => p.id !== pageId)
        .map((p, i) => ({ ...p, id: i + 1 }));
      const nextBookmarks = prev.bookmarks
        .filter((b) => b.pageId !== pageId)
        .map((b) => (b.pageId > pageId ? { ...b, pageId: b.pageId - 1 } : b));
      return {
        ...prev,
        pages: filtered,
        bookmarks: nextBookmarks,
        bookmark: nextBookmarks[0],
      };
    });
    const nextSelected = Math.max(1, Math.min(book.pages.length - 1, pageId));
    setSelectedPageId(nextSelected);
  };

  const handleCoverTitleChange = (coverTitle: string) => {
    mutateBook((prev) => ({ ...prev, coverTitle }));
  };

  const handleCoverSubtitleChange = (coverSubtitle: string) => {
    mutateBook((prev) => ({ ...prev, coverSubtitle }));
  };

  const handleCoverColorChange = (coverColor: CoverColorId) => {
    mutateBook((prev) => ({ ...prev, coverColor }));
  };

  const handleTableSurfaceChange = (tableSurface: TableSurfaceId) => {
    mutateBook((prev) => ({ ...prev, tableSurface }));
  };

  const handleBookmarkUpsert = (pageId: number, patch: Partial<BookmarkConfig>) => {
    mutateBook((prev) => {
      const idx = prev.bookmarks.findIndex((b) => b.pageId === pageId);
      let nextBookmarks: BookmarkConfig[];
      if (idx >= 0) {
        nextBookmarks = prev.bookmarks.map((b, i) =>
          i === idx ? { ...b, ...patch, pageId } : b
        );
      } else {
        const defaultEdge = pageId === 0 ? 'top' : pageId % 2 === 1 ? 'top' : 'top';
        nextBookmarks = [
          ...prev.bookmarks,
          {
            image: null,
            outlineColor: '#FFFFFF',
            outlineEnabled: true,
            outlineWidth: 5,
            position: 74,
            offset: 0,
            pageId,
            edge: defaultEdge,
            ...patch,
          },
        ];
      }
      return { ...prev, bookmarks: nextBookmarks, bookmark: nextBookmarks[0] };
    });
  };

  const handleBookmarkRemove = (pageId: number) => {
    mutateBook((prev) => {
      const nextBookmarks = prev.bookmarks.filter((b) => b.pageId !== pageId);
      return { ...prev, bookmarks: nextBookmarks, bookmark: nextBookmarks[0] };
    });
  };

  const handlePageUpdate = (pageId: number, patch: Partial<PageConfig>) => {
    mutateBook((prev) => ({
      ...prev,
      pages: prev.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)),
    }));
  };

  const handleSaveGlobal = async () => {
    if (!devToken) {
      setAuthModalOpen(true);
      return;
    }
    setSaveStatus('saving');
    setSaveError(null);
    try {
      const saved = await saveGlobalBook(book, devToken);
      setBook(normalizeBook(saved));
      setDirty(false);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleReset = async () => {
    if (!devToken) return;
    setSaveStatus('saving');
    setSaveError(null);
    try {
      await resetGlobalBook(devToken);
      setBook(DEFAULT_BOOK_STATE);
      setCurrentStep(0);
      setSelectedPageId(1);
      setDirty(false);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  const handleLock = () => {
    setDevToken(null);
    setDrawerOpen(false);
    setSaveStatus('idle');
    setSaveError(null);
  };

  const handleAuthenticated = (token: string) => {
    setDevToken(token);
    setAuthModalOpen(false);
    setDrawerOpen(true);
  };

  const isDarkTable = book.tableSurface === 'slate';
  const uiButtonBase = isDarkTable
    ? 'bg-white/12 text-white border-white/18 hover:bg-white/22'
    : 'bg-[#FAF8F4]/78 text-[#1E1A16] border-black/10 hover:bg-[#FAF8F4]';

  const useCompactProgress = isNarrowViewport ? maxStep > 6 : maxStep > 10;

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden flex flex-col">
      {/* Studio tabletop backdrop */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        {book.tableSurface === 'oak' && !tableImgError ? (
          <>
            <img
              src={TABLE_OAK_IMAGE}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setTableImgError(true)}
              className="h-full w-full object-cover object-[50%_76%] scale-[1.18]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/8 via-transparent to-black/22" />
          </>
        ) : book.tableSurface === 'linen' ? (
          <div
            className="h-full w-full"
            style={{
              background:
                'radial-gradient(circle at 24% 18%, #F1ECE3 0%, #DFD8CB 55%, #C8BFB0 100%)',
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(80,68,54,0.03) 0px, rgba(80,68,54,0.03) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(80,68,54,0.03) 0px, rgba(80,68,54,0.03) 1px, transparent 1px, transparent 4px)',
            }}
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background:
                'radial-gradient(circle at 28% 20%, #373C46 0%, #23272E 58%, #16181D 100%)',
            }}
          />
        )}

        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, transparent 46%, rgba(0,0,0,0.22) 100%)',
          }}
        />
      </div>

      {/* Developer Options / Customize open exclusively via Ctrl+Shift+Alt+D */}

      {/* Centered Book Stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2 sm:px-14 pt-6 sm:pt-4">
        <button
          type="button"
          aria-label="Previous page"
          onClick={() => handleStepChange(currentStep - 1)}
          disabled={currentStep === 0}
          className={`hidden md:flex absolute left-5 z-30 w-11 h-11 rounded-full border backdrop-blur-md items-center justify-center transition-all shadow-sm cursor-pointer disabled:opacity-25 disabled:cursor-default ${uiButtonBase}`}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="w-full h-full flex items-center justify-center">
          <BookScene
            book={book}
            sheets={sheets}
            currentStep={currentStep}
            maxStep={maxStep}
            layout={bookLayout}
            zoom={zoom}
            onZoomChange={setZoom}
            onStepChange={handleStepChange}
          />
        </div>

        <button
          type="button"
          aria-label="Next page"
          onClick={() => handleStepChange(currentStep + 1)}
          disabled={currentStep === maxStep}
          className={`hidden md:flex absolute right-5 z-30 w-11 h-11 rounded-full border backdrop-blur-md items-center justify-center transition-all shadow-sm cursor-pointer disabled:opacity-25 disabled:cursor-default ${uiButtonBase}`}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Minimal bottom pagination indicator (with non-overlapping mobile arrows) */}
      <div className="relative z-30 flex items-center justify-center gap-3 px-4 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          aria-label="Previous page"
          onClick={() => handleStepChange(currentStep - 1)}
          disabled={currentStep === 0}
          className={`flex md:hidden shrink-0 w-9 h-9 rounded-full border backdrop-blur-md items-center justify-center transition-all shadow-sm cursor-pointer disabled:opacity-25 disabled:cursor-default ${uiButtonBase}`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center justify-center gap-2 min-w-0">
          {useCompactProgress ? (
            <div className="flex items-center gap-2.5">
              <div
                className={`w-28 sm:w-36 h-1 rounded-full overflow-hidden ${
                  isDarkTable ? 'bg-white/20' : 'bg-[#1E1A16]/18'
                }`}
              >
                <div
                  className={`h-full transition-all duration-300 ${
                    isDarkTable ? 'bg-white' : 'bg-[#1E1A16]'
                  }`}
                  style={{ width: `${(currentStep / Math.max(1, maxStep)) * 100}%` }}
                />
              </div>
              <span
                className={`font-mono text-[11px] tabular-nums whitespace-nowrap ${
                  isDarkTable ? 'text-white/75' : 'text-[#1E1A16]/70'
                }`}
              >
                {currentStep === 0
                  ? 'Cover'
                  : currentStep === maxStep
                  ? 'Back'
                  : `${currentStep}/${maxStep - 1}`}
              </span>
            </div>
          ) : (
            Array.from({ length: maxStep + 1 }).map((_, step) => {
              const active = step === currentStep;
              return (
                <button
                  key={step}
                  type="button"
                  aria-label={step === 0 ? 'Cover' : step === maxStep ? 'Back' : `Spread ${step}`}
                  onClick={() => handleStepChange(step)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    active
                      ? isDarkTable
                        ? 'w-7 bg-white'
                        : 'w-7 bg-[#1E1A16]'
                      : isDarkTable
                      ? 'w-1.5 bg-white/35 hover:bg-white/60'
                      : 'w-1.5 bg-[#1E1A16]/28 hover:bg-[#1E1A16]/55'
                  }`}
                />
              );
            })
          )}
        </div>

        <button
          type="button"
          aria-label="Next page"
          onClick={() => handleStepChange(currentStep + 1)}
          disabled={currentStep === maxStep}
          className={`flex md:hidden shrink-0 w-9 h-9 rounded-full border backdrop-blur-md items-center justify-center transition-all shadow-sm cursor-pointer disabled:opacity-25 disabled:cursor-default ${uiButtonBase}`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-label={zoom > 1.05 ? 'Zoom out' : 'Zoom in'}
          onClick={() => setZoom((z) => (z > 1.05 ? 1 : 2))}
          className={`${
            zoom > 1.05 ? 'flex' : 'flex md:hidden'
          } shrink-0 w-9 h-9 rounded-full border backdrop-blur-md items-center justify-center transition-all shadow-sm cursor-pointer ${uiButtonBase}`}
        >
          {zoom > 1.05 ? (
            <ZoomOut className="w-4 h-4" />
          ) : (
            <ZoomIn className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Developer Passcode Modal (Ctrl+Shift+Alt+D) */}
      <DevAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* Customization Drawer */}
      <CustomizeDrawer
        open={drawerOpen && Boolean(devToken)}
        onClose={() => setDrawerOpen(false)}
        book={book}
        selectedPageId={selectedPageId}
        activePageSheetCount={activePageSheetCount}
        onSelectPageId={handleSelectPageInDrawer}
        onAddPage={handleAddPage}
        onRemovePage={handleRemovePage}
        onCoverTitleChange={handleCoverTitleChange}
        onCoverSubtitleChange={handleCoverSubtitleChange}
        onCoverColorChange={handleCoverColorChange}
        onTableSurfaceChange={handleTableSurfaceChange}
        onBookmarkUpsert={handleBookmarkUpsert}
        onBookmarkRemove={handleBookmarkRemove}
        onPageUpdate={handlePageUpdate}
        onSaveGlobal={handleSaveGlobal}
        saveStatus={saveStatus}
        saveError={saveError}
        dirty={dirty}
        onLock={handleLock}
        onReset={handleReset}
      />
    </main>
  );
}
