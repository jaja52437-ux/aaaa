import { useRef, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  Check,
  ImagePlus,
  Images,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  COVER_ORDER,
  COVER_PALETTES,
  MAX_PAGES,
  MIN_PAGES,
  OUTLINE_PRESETS,
  PAGE_THEMES,
  TABLE_SURFACES,
  THEME_ORDER,
} from '../data/themes';
import type {
  BookmarkConfig,
  BookmarkEdge,
  BookState,
  CoverColorId,
  ImageFitMode,
  PageConfig,
  PageMediaMode,
  PageThemeId,
  TableSurfaceId,
} from '../types/book';
import { processUploadedImage } from '../utils/image';

interface CustomizeDrawerProps {
  open: boolean;
  onClose: () => void;
  book: BookState;
  selectedPageId: number;
  activePageSheetCount: number;
  onSelectPageId: (pageId: number) => void;
  onAddPage: () => void;
  onRemovePage: (pageId: number) => void;
  onCoverTitleChange: (title: string) => void;
  onCoverSubtitleChange: (subtitle: string) => void;
  onCoverColorChange: (color: CoverColorId) => void;
  onTableSurfaceChange: (surface: TableSurfaceId) => void;
  onBookmarkUpsert: (pageId: number, patch: Partial<BookmarkConfig>) => void;
  onBookmarkRemove: (pageId: number) => void;
  onPageUpdate: (pageId: number, patch: Partial<PageConfig>) => void;
  onSaveGlobal: () => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveError: string | null;
  dirty: boolean;
  onLock: () => void;
  onReset: () => void;
}

export function CustomizeDrawer({
  open,
  onClose,
  book,
  selectedPageId,
  activePageSheetCount,
  onSelectPageId,
  onAddPage,
  onRemovePage,
  onCoverTitleChange,
  onCoverSubtitleChange,
  onCoverColorChange,
  onTableSurfaceChange,
  onBookmarkUpsert,
  onBookmarkRemove,
  onPageUpdate,
  onSaveGlobal,
  saveStatus,
  saveError,
  dirty,
  onLock,
  onReset,
}: CustomizeDrawerProps) {
  const bookmarkInputRef = useRef<HTMLInputElement | null>(null);
  const pageImageInputRef = useRef<HTMLInputElement | null>(null);
  const collageInputRef = useRef<HTMLInputElement | null>(null);

  const [editingCover, setEditingCover] = useState(false);

  const activePage = book.pages.find((p) => p.id === selectedPageId) ?? book.pages[0];
  const targetBmPageId = editingCover ? 0 : activePage.id;
  const activeBookmark = book.bookmarks.find((b) => b.pageId === targetBmPageId) ?? null;

  const handleBookmarkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processUploadedImage(file, { maxDim: 480, preserveAlpha: true });
      onBookmarkUpsert(targetBmPageId, { image: processed });
    } catch {
      // ignore invalid file
    }
  };

  const handlePageImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processUploadedImage(file, { maxDim: 960, preserveAlpha: false });
      onPageUpdate(activePage.id, { customImage: processed, mediaMode: 'single' });
    } catch {
      // ignore invalid file
    }
  };

  const handleCollageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = Math.max(0, 6 - activePage.collageImages.length);
    const chosen = files.slice(0, remaining);
    if (chosen.length === 0) return;

    const processed: string[] = [];
    for (const file of chosen) {
      try {
        const dataUrl = await processUploadedImage(file, { maxDim: 720, preserveAlpha: false });
        processed.push(dataUrl);
      } catch {
        // skip invalid file
      }
    }
    if (processed.length > 0) {
      onPageUpdate(activePage.id, {
        mediaMode: 'collage',
        collageImages: [...activePage.collageImages, ...processed].slice(0, 6),
      });
    }
  };

  const handleRemoveCollagePhoto = (index: number) => {
    const next = activePage.collageImages.filter((_, i) => i !== index);
    onPageUpdate(activePage.id, { collageImages: next });
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/22 backdrop-blur-[2px] transition-opacity duration-300 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden="true"
      />

      <aside
        aria-label="Customize book"
        className={`fixed top-0 right-0 h-[100dvh] z-50 w-full max-w-[348px] flex flex-col bg-[#FAF8F4]/96 backdrop-blur-xl text-[#1D1B18] border-l border-black/10 shadow-2xl transition-transform duration-300 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-black/8">
          <span className="text-sm font-semibold tracking-tight">Customize</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#5A544D] hover:bg-black/6 hover:text-black transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto drawer-scroll px-5 py-5 space-y-6">
          {/* Cover Title, Subtitle & Colors */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#6B645C]">Cover</span>
              <span className="text-[11px] text-[#7A7269]">
                {COVER_PALETTES[book.coverColor].label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                aria-label="Cover title"
                value={book.coverTitle}
                maxLength={40}
                onChange={(e) => onCoverTitleChange(e.target.value)}
                placeholder="Cover name"
                className="w-full h-8 px-2.5 rounded-lg bg-white border border-black/10 text-xs font-medium text-[#1D1B18] placeholder:text-[#9A9288] focus:outline-none focus:ring-2 focus:ring-[#1D1B18]/20"
              />
              <input
                type="text"
                aria-label="Cover subtitle"
                value={book.coverSubtitle}
                maxLength={40}
                onChange={(e) => onCoverSubtitleChange(e.target.value)}
                placeholder="Subtitle (optional)"
                className="w-full h-8 px-2.5 rounded-lg bg-white border border-black/10 text-xs text-[#1D1B18] placeholder:text-[#9A9288] focus:outline-none focus:ring-2 focus:ring-[#1D1B18]/20"
              />
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {COVER_ORDER.map((colorId) => {
                const pal = COVER_PALETTES[colorId];
                const selected = book.coverColor === colorId;
                return (
                  <button
                    key={colorId}
                    type="button"
                    aria-label={pal.label}
                    title={pal.label}
                    onClick={() => onCoverColorChange(colorId)}
                    className={`h-10 w-10 rounded-full transition-transform cursor-pointer border border-black/15 cloth-texture ${
                      selected
                        ? 'scale-105 ring-2 ring-[#1D1B18] ring-offset-2 ring-offset-[#FAF8F4]'
                        : 'hover:scale-105'
                    }`}
                    style={{
                      background: `linear-gradient(145deg, ${pal.highlight}, ${pal.deep})`,
                    }}
                  />
                );
              })}
            </div>
          </section>

          <hr className="border-black/8" />

          {/* Dynamic Pages + Letter + Media */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#6B645C]">
                Pages · <span className="font-mono tabular-nums">{book.pages.length}</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onRemovePage(activePage.id)}
                  disabled={book.pages.length <= MIN_PAGES}
                  aria-label="Remove page"
                  className="h-7 w-7 rounded-md flex items-center justify-center bg-black/[0.06] hover:bg-red-500/15 hover:text-red-700 text-[#4E4842] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onAddPage}
                  disabled={book.pages.length >= MAX_PAGES}
                  aria-label="Add page"
                  className="h-7 px-2 rounded-md flex items-center gap-1 bg-[#1D1B18] text-white text-[11px] font-medium hover:bg-black transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {/* Scrollable page selector supporting up to 40 pages */}
            <div className="grid grid-cols-8 gap-1 max-h-[104px] overflow-y-auto drawer-scroll pr-0.5">
              {book.pages.map((p) => {
                const active = p.id === activePage.id;
                const hasPin = book.bookmarks.some((b) => b.pageId === p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setEditingCover(false);
                      onSelectPageId(p.id);
                    }}
                    className={`relative h-7 rounded-md font-mono text-[11px] font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1D1B18] text-white'
                        : 'bg-black/[0.05] text-[#4E4842] hover:bg-black/[0.1]'
                    }`}
                  >
                    {p.id}
                    {hasPin && (
                      <span
                        className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#C9473A] ring-1 ring-white"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Background theme selector */}
            <div className="grid grid-cols-2 gap-1.5 max-h-[172px] overflow-y-auto drawer-scroll pr-0.5">
              {THEME_ORDER.map((themeId: PageThemeId) => {
                const theme = PAGE_THEMES[themeId];
                const active = activePage.theme === themeId;
                return (
                  <button
                    key={themeId}
                    type="button"
                    onClick={() =>
                      onPageUpdate(activePage.id, { theme: themeId, customColors: undefined })
                    }
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1D1B18] text-white'
                        : 'bg-black/[0.04] text-[#35312D] hover:bg-black/[0.08]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm shrink-0 border border-black/15 relative overflow-hidden"
                      style={{ backgroundColor: theme.swatchBg }}
                    >
                      <span
                        className="absolute bottom-0 right-0 w-1.5 h-1.5"
                        style={{ backgroundColor: theme.swatchAccent }}
                      />
                    </span>
                    <span className="truncate">{theme.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Per-page custom colors */}
            {(() => {
              const activeTheme = PAGE_THEMES[activePage.theme];
              const custom = activePage.customColors ?? {};
              const hasCustom = Boolean(custom.bg || custom.text || custom.accent || custom.border);
              const fallbackHex = (val: string | undefined, fb: string) =>
                val && /^#[0-9a-fA-F]{6}$/.test(val) ? val : fb;

              const colorItems: {
                key: 'bg' | 'text' | 'accent' | 'border';
                label: string;
                value: string;
              }[] = [
                { key: 'bg', label: 'Bg', value: fallbackHex(custom.bg, activeTheme.swatchBg) },
                { key: 'text', label: 'Text', value: fallbackHex(custom.text, activeTheme.textColor) },
                {
                  key: 'accent',
                  label: 'Accent',
                  value: fallbackHex(custom.accent, activeTheme.accentColor),
                },
                {
                  key: 'border',
                  label: 'Border',
                  value: fallbackHex(custom.border, activeTheme.swatchAccent),
                },
              ];

              return (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#6B645C]">Colors</span>
                    {hasCustom && (
                      <button
                        type="button"
                        onClick={() => onPageUpdate(activePage.id, { customColors: undefined })}
                        className="text-[10px] font-medium text-[#7A7269] hover:text-[#1D1B18] cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {colorItems.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg bg-black/[0.04] hover:bg-black/[0.08] cursor-pointer transition-colors"
                      >
                        <span className="text-[10px] font-medium text-[#4E4842]">{item.label}</span>
                        <input
                          type="color"
                          aria-label={`Page ${activePage.id} ${item.label} color`}
                          value={item.value}
                          onChange={(e) =>
                            onPageUpdate(activePage.id, {
                              customColors: { ...custom, [item.key]: e.target.value },
                            })
                          }
                          className="w-4 h-4 rounded-full cursor-pointer border-0 bg-transparent p-0 shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Letter Title / Body / Signature */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#6B645C]">Letter</span>
                {activePageSheetCount > 1 && (
                  <span className="font-mono text-[10px] text-[#7A7269] tabular-nums">
                    {activePageSheetCount} sheets
                  </span>
                )}
              </div>
              <input
                type="text"
                value={activePage.title}
                maxLength={120}
                onChange={(e) => onPageUpdate(activePage.id, { title: e.target.value })}
                placeholder="Title"
                className="w-full h-9 px-3 rounded-lg bg-white border border-black/10 text-xs text-[#1D1B18] placeholder:text-[#9A9288] focus:outline-none focus:ring-2 focus:ring-[#1D1B18]/20"
              />
              <textarea
                rows={5}
                value={activePage.body}
                maxLength={12000}
                onChange={(e) => onPageUpdate(activePage.id, { body: e.target.value })}
                placeholder="Letter"
                className="w-full px-3 py-2 rounded-lg bg-white border border-black/10 text-xs leading-relaxed text-[#1D1B18] placeholder:text-[#9A9288] resize-none focus:outline-none focus:ring-2 focus:ring-[#1D1B18]/20"
              />
              <input
                type="text"
                value={activePage.signature}
                maxLength={80}
                onChange={(e) => onPageUpdate(activePage.id, { signature: e.target.value })}
                placeholder="Signature"
                className="w-full h-8 px-3 rounded-lg bg-white border border-black/10 text-xs italic text-[#1D1B18] placeholder:text-[#9A9288] focus:outline-none focus:ring-2 focus:ring-[#1D1B18]/20"
              />
              {/* Per-page text layout: Top-to-bottom vs Centered, and ruled Lines toggle */}
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <div className="grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-black/[0.05]">
                  {(['top', 'center'] as const).map((align) => {
                    const active = (activePage.textAlign ?? 'top') === align;
                    return (
                      <button
                        key={align}
                        type="button"
                        onClick={() => onPageUpdate(activePage.id, { textAlign: align })}
                        className={`h-6 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#1D1B18] shadow-xs'
                            : 'text-[#625B54] hover:text-[#1D1B18]'
                        }`}
                      >
                        {align}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-black/[0.05]">
                  {([
                    { value: true, label: 'Lines' },
                    { value: false, label: 'Plain' },
                  ] as const).map((opt) => {
                    const active = (activePage.showLines !== false) === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onPageUpdate(activePage.id, { showLines: opt.value })}
                        className={`h-6 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#1D1B18] shadow-xs'
                            : 'text-[#625B54] hover:text-[#1D1B18]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Page Media Mode: Letter only / Single Photo / Collage */}
            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-black/[0.05]">
                {(
                  [
                    { id: 'none', label: 'Letter' },
                    { id: 'single', label: 'Photo' },
                    { id: 'collage', label: 'Collage' },
                  ] as { id: PageMediaMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onPageUpdate(activePage.id, { mediaMode: m.id })}
                    className={`h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activePage.mediaMode === m.id
                        ? 'bg-white text-[#1D1B18] shadow-xs'
                        : 'text-[#625B54] hover:text-[#1D1B18]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {activePage.mediaMode === 'single' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={pageImageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePageImageUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => pageImageInputRef.current?.click()}
                      className="flex-1 flex items-center justify-center gap-2 h-8 px-3 rounded-lg bg-black/[0.06] hover:bg-black/[0.11] text-xs font-medium text-[#1D1B18] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{activePage.customImage ? 'Replace' : 'Upload'}</span>
                    </button>
                    {activePage.customImage && (
                      <button
                        type="button"
                        aria-label="Remove photo"
                        onClick={() => onPageUpdate(activePage.id, { customImage: null })}
                        className="h-8 w-8 rounded-lg flex items-center justify-center bg-black/[0.06] hover:bg-red-500/15 hover:text-red-700 text-[#5A544D] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-black/[0.05]">
                    {(['framed', 'full'] as ImageFitMode[]).map((fit) => (
                      <button
                        key={fit}
                        type="button"
                        onClick={() => onPageUpdate(activePage.id, { imageFit: fit })}
                        className={`h-6 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          activePage.imageFit === fit
                            ? 'bg-white text-[#1D1B18] shadow-xs'
                            : 'text-[#625B54] hover:text-[#1D1B18]'
                        }`}
                      >
                        {fit === 'framed' ? 'Framed' : 'Full Page'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activePage.mediaMode === 'collage' && (
                <div className="space-y-2">
                  <input
                    ref={collageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleCollageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={activePage.collageImages.length >= 6}
                    onClick={() => collageInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 h-8 px-3 rounded-lg bg-black/[0.06] hover:bg-black/[0.11] text-xs font-medium text-[#1D1B18] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    <Images className="w-3.5 h-3.5" />
                    <span>Add Photos ({activePage.collageImages.length}/6)</span>
                  </button>

                  {activePage.collageImages.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {activePage.collageImages.map((src, idx) => (
                        <div
                          key={idx}
                          className="relative aspect-square rounded-md overflow-hidden border border-black/10"
                        >
                          <img
                            src={src}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label="Remove"
                            onClick={() => handleRemoveCollagePhoto(idx)}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <hr className="border-black/8" />

          {/* Per-page Bookmarks (Top / Left / Right edges, multiple allowed) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#6B645C]">
                Bookmarks ·{' '}
                <span className="font-mono tabular-nums">{book.bookmarks.length}</span>
              </span>
              {activeBookmark ? (
                <button
                  type="button"
                  onClick={() => {
                    onBookmarkRemove(targetBmPageId);
                    if (targetBmPageId === 0) setEditingCover(false);
                  }}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[10px] font-medium bg-red-500/10 text-red-700 hover:bg-red-500/20 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove {targetBmPageId === 0 ? 'Cover' : `P${targetBmPageId}`}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onBookmarkUpsert(targetBmPageId, {})}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[10px] font-medium bg-[#1D1B18] text-white hover:bg-black transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookmarkIcon className="w-3 h-3" />
                  <span>Add {targetBmPageId === 0 ? 'Cover' : `Page ${targetBmPageId}`}</span>
                </button>
              )}
            </div>

            {/* Active bookmarks list */}
            <div className="flex flex-wrap gap-1.5">
              {book.bookmarks
                .slice()
                .sort((a, b) => a.pageId - b.pageId)
                .map((bm) => {
                  const isSelected = bm.pageId === targetBmPageId;
                  return (
                    <button
                      key={bm.pageId}
                      type="button"
                      onClick={() => {
                        if (bm.pageId === 0) {
                          setEditingCover(true);
                        } else {
                          setEditingCover(false);
                          onSelectPageId(bm.pageId);
                        }
                      }}
                      className={`inline-flex items-center gap-1 h-6 px-2 rounded-md font-mono text-[10px] tabular-nums transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#1D1B18] text-white'
                          : 'bg-black/[0.06] text-[#4E4842] hover:bg-black/[0.12]'
                      }`}
                    >
                      <span>{bm.pageId === 0 ? 'Cover' : `P${bm.pageId}`}</span>
                      <span className="opacity-65 uppercase text-[9px]">{bm.edge[0]}</span>
                    </button>
                  );
                })}
              {!book.bookmarks.some((b) => b.pageId === 0) && (
                <button
                  type="button"
                  onClick={() => {
                    onBookmarkUpsert(0, { edge: 'top', position: 74 });
                    setEditingCover(true);
                  }}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[10px] font-medium bg-black/[0.04] text-[#6B645C] hover:bg-black/[0.1] cursor-pointer"
                >
                  + Cover
                </button>
              )}
            </div>

            {activeBookmark && (
              <>
                <div className="flex items-center gap-2">
                  <input
                    ref={bookmarkInputRef}
                    type="file"
                    accept="image/png,image/webp,image/gif,image/*"
                    onChange={handleBookmarkUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bookmarkInputRef.current?.click()}
                    className="flex-1 flex items-center justify-center gap-2 h-8 px-3 rounded-lg bg-black/[0.06] hover:bg-black/[0.11] text-xs font-medium text-[#1D1B18] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{activeBookmark.image ? 'Replace PNG' : 'Upload PNG'}</span>
                  </button>
                  {activeBookmark.image ? (
                    <button
                      type="button"
                      aria-label="Remove image"
                      onClick={() => onBookmarkUpsert(targetBmPageId, { image: null })}
                      className="h-8 w-8 rounded-lg flex items-center justify-center bg-black/[0.06] hover:bg-red-500/15 hover:text-red-700 text-[#5A544D] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <label
                      title="Ribbon color"
                      className="h-8 px-2 rounded-lg flex items-center gap-1.5 bg-black/[0.06] hover:bg-black/[0.1] cursor-pointer"
                    >
                      <input
                        type="color"
                        aria-label="Ribbon color"
                        value={activeBookmark.ribbonColor || COVER_PALETTES[book.coverColor].ribbon}
                        onChange={(e) =>
                          onBookmarkUpsert(targetBmPageId, { ribbonColor: e.target.value })
                        }
                        className="w-5 h-5 rounded-full cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  )}
                </div>

                {/* Placement edge selector: Top / Left / Right */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[#6B645C]">Edge</span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-black/[0.05]">
                    {(['top', 'left', 'right'] as BookmarkEdge[]).map((edgeId) => (
                      <button
                        key={edgeId}
                        type="button"
                        onClick={() =>
                          onBookmarkUpsert(targetBmPageId, { edge: edgeId, offset: 0 })
                        }
                        className={`h-7 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                          activeBookmark.edge === edgeId
                            ? 'bg-white text-[#1D1B18] shadow-xs'
                            : 'text-[#625B54] hover:text-[#1D1B18]'
                        }`}
                      >
                        {edgeId}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Outline Color & Thickness (for uploaded PNG) */}
                {activeBookmark.image && (
                  <div className="space-y-2.5 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#6B645C]">Outline</span>
                      <div className="flex items-center gap-1.5">
                        {OUTLINE_PRESETS.map((hex) => {
                          const active =
                            activeBookmark.outlineEnabled &&
                            activeBookmark.outlineColor.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              aria-label={hex}
                              onClick={() =>
                                onBookmarkUpsert(targetBmPageId, {
                                  outlineEnabled: true,
                                  outlineColor: hex,
                                })
                              }
                              className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                                active
                                  ? 'scale-110 ring-2 ring-[#1D1B18] ring-offset-1 ring-offset-[#FAF8F4]'
                                  : 'border-black/20 hover:scale-105'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          );
                        })}
                        <input
                          type="color"
                          aria-label="Custom outline color"
                          value={activeBookmark.outlineColor}
                          onChange={(e) =>
                            onBookmarkUpsert(targetBmPageId, {
                              outlineEnabled: true,
                              outlineColor: e.target.value,
                            })
                          }
                          className="w-6 h-6 rounded-full cursor-pointer border-0 bg-transparent p-0"
                        />
                        <button
                          type="button"
                          aria-label="Toggle outline"
                          onClick={() =>
                            onBookmarkUpsert(targetBmPageId, {
                              outlineEnabled: !activeBookmark.outlineEnabled,
                            })
                          }
                          className={`h-6 px-1.5 rounded text-[10px] font-medium cursor-pointer ${
                            !activeBookmark.outlineEnabled
                              ? 'bg-[#1D1B18] text-white'
                              : 'bg-black/[0.06] text-[#5A544D]'
                          }`}
                        >
                          Off
                        </button>
                      </div>
                    </div>

                    {activeBookmark.outlineEnabled && (
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-[#6B645C] shrink-0">Width</span>
                        <input
                          type="range"
                          min={2}
                          max={10}
                          step={0.5}
                          value={activeBookmark.outlineWidth}
                          onChange={(e) =>
                            onBookmarkUpsert(targetBmPageId, {
                              outlineWidth: Number(e.target.value),
                            })
                          }
                          className="w-full accent-[#1D1B18] h-1.5 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                )}

                {(() => {
                  const isTopEdge = activeBookmark.edge === 'top';
                  const isRightEdge = activeBookmark.edge === 'right';
                  const offsetVal =
                    typeof activeBookmark.offset === 'number' && Number.isFinite(activeBookmark.offset)
                      ? activeBookmark.offset
                      : 0;
                  const horizontalSlider = isTopEdge ? (
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-[#6B645C] w-[66px] shrink-0">
                        Left / Right
                      </span>
                      <input
                        type="range"
                        aria-label="Bookmark left or right"
                        min={8}
                        max={92}
                        value={activeBookmark.position}
                        onChange={(e) =>
                          onBookmarkUpsert(targetBmPageId, { position: Number(e.target.value) })
                        }
                        className="w-full accent-[#1D1B18] h-1.5 cursor-pointer"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-[#6B645C] w-[66px] shrink-0">
                        Left / Right
                      </span>
                      <input
                        type="range"
                        aria-label="Bookmark left or right"
                        min={isRightEdge ? -88 : -12}
                        max={isRightEdge ? 12 : 88}
                        value={offsetVal}
                        onChange={(e) =>
                          onBookmarkUpsert(targetBmPageId, { offset: Number(e.target.value) })
                        }
                        className="w-full accent-[#1D1B18] h-1.5 cursor-pointer"
                      />
                    </div>
                  );

                  const verticalSlider = isTopEdge ? (
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-[#6B645C] w-[66px] shrink-0">
                        Up / Down
                      </span>
                      <input
                        type="range"
                        aria-label="Bookmark up or down"
                        min={-12}
                        max={88}
                        value={offsetVal}
                        onChange={(e) =>
                          onBookmarkUpsert(targetBmPageId, { offset: Number(e.target.value) })
                        }
                        className="w-full accent-[#1D1B18] h-1.5 cursor-pointer"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-[#6B645C] w-[66px] shrink-0">
                        Up / Down
                      </span>
                      <input
                        type="range"
                        aria-label="Bookmark up or down"
                        min={8}
                        max={92}
                        value={activeBookmark.position}
                        onChange={(e) =>
                          onBookmarkUpsert(targetBmPageId, { position: Number(e.target.value) })
                        }
                        className="w-full accent-[#1D1B18] h-1.5 cursor-pointer"
                      />
                    </div>
                  );

                  return (
                    <div className="space-y-2">
                      {horizontalSlider}
                      {verticalSlider}
                      {offsetVal !== 0 && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => onBookmarkUpsert(targetBmPageId, { offset: 0 })}
                            className="text-[10px] font-medium text-[#7A7269] hover:text-[#1D1B18] cursor-pointer"
                          >
                            Reset edge offset
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
          </section>

          <hr className="border-black/8" />

          {/* Table Surface */}
          <section className="space-y-2.5">
            <div className="text-xs font-medium text-[#6B645C]">Table</div>
            <div className="grid grid-cols-3 gap-1.5">
              {TABLE_SURFACES.map((surface) => {
                const active = book.tableSurface === surface.id;
                return (
                  <button
                    key={surface.id}
                    type="button"
                    onClick={() => onTableSurfaceChange(surface.id)}
                    className={`flex items-center justify-center gap-2 h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1D1B18] text-white'
                        : 'bg-black/[0.05] text-[#35312D] hover:bg-black/[0.1]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: surface.swatch }}
                    />
                    <span>{surface.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer actions */}
        <div className="px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-black/8 space-y-2">
          {saveError && (
            <div className="text-[11px] font-medium text-red-700 truncate">{saveError}</div>
          )}
          <button
            type="button"
            onClick={onSaveGlobal}
            disabled={saveStatus === 'saving'}
            className="w-full h-10 rounded-lg flex items-center justify-center gap-2 text-xs font-semibold tracking-wide bg-[#1D1B18] text-white hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
          >
            {saveStatus === 'saved' && !dirty ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>{saveStatus === 'saving' ? 'Saving...' : 'Publish'}</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onReset}
              className="h-8 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium text-[#5A544D] hover:text-[#1D1B18] hover:bg-black/[0.06] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onLock}
              className="h-8 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium text-[#5A544D] hover:text-[#1D1B18] hover:bg-black/[0.06] transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
