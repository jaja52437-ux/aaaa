export type PageThemeId =
  | 'pixel'
  | 'christmas'
  | 'botanical'
  | 'cosmic'
  | 'minimal'
  | 'blueprint'
  | 'riso'
  | 'chrome'
  | 'notebook'
  | 'sunset'
  | 'sakura'
  | 'matcha'
  | 'lavender'
  | 'vintage';

export type CoverColorId =
  | 'cobalt'
  | 'forest'
  | 'burgundy'
  | 'obsidian'
  | 'cognac'
  | 'espresso'
  | 'terracotta'
  | 'plum'
  | 'navy'
  | 'ivory';

export type TableSurfaceId = 'oak' | 'linen' | 'slate';

export type ImageFitMode = 'framed' | 'full';

export type PageMediaMode = 'none' | 'single' | 'collage';

export interface CoverPalette {
  id: CoverColorId;
  label: string;
  base: string;
  deep: string;
  highlight: string;
  foilBase: string;
  foilBright: string;
  foilShadow: string;
  spineTint: string;
  stitch: string;
  ribbon: string;
}

export interface PageThemeMeta {
  id: PageThemeId;
  label: string;
  swatchBg: string;
  swatchAccent: string;
  defaultImage?: string;
  fontClass: 'font-serif' | 'font-mono' | 'font-display';
  headingClass: string;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  borderColor: string;
  paperOverlay: string;
  isDark: boolean;
}

export interface PageCustomColors {
  bg?: string;
  text?: string;
  accent?: string;
  border?: string;
}

export type PageTextAlign = 'top' | 'center';

export interface PageConfig {
  id: number;
  theme: PageThemeId;
  title: string;
  body: string;
  signature: string;
  mediaMode: PageMediaMode;
  customImage: string | null;
  imageFit: ImageFitMode;
  collageImages: string[];
  customColors?: PageCustomColors;
  textAlign?: PageTextAlign;
  showLines?: boolean;
}

export type BookmarkEdge = 'top' | 'left' | 'right';

export interface BookmarkConfig {
  image: string | null;
  outlineColor: string;
  outlineEnabled: boolean;
  outlineWidth: number; // 2..10 px
  position: number; // 8..92 (% along the chosen edge)
  offset?: number; // -88..88 (% perpendicular to the chosen edge; 0 = default)
  pageId: number; // 0 = cover, 1..N = pinned to that specific page
  edge: BookmarkEdge;
  ribbonColor?: string;
}

export interface BookState {
  coverTitle: string;
  coverSubtitle: string;
  coverColor: CoverColorId;
  tableSurface: TableSurfaceId;
  bookmarks: BookmarkConfig[];
  /** Legacy single-bookmark field kept synced for backwards compatibility */
  bookmark?: BookmarkConfig;
  pages: PageConfig[];
}
