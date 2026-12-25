import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 6;
const EPHEMERAL_SECRET = crypto.randomBytes(32);

const VALID_COVERS = new Set([
  'cobalt',
  'forest',
  'burgundy',
  'obsidian',
  'cognac',
  'espresso',
  'terracotta',
  'plum',
  'navy',
  'ivory',
]);
const VALID_TABLES = new Set(['oak', 'linen', 'slate']);
const VALID_THEMES = new Set([
  'pixel',
  'christmas',
  'botanical',
  'cosmic',
  'minimal',
  'blueprint',
  'riso',
  'chrome',
  'notebook',
  'sunset',
  'sakura',
  'matcha',
  'lavender',
  'vintage',
]);
const VALID_FITS = new Set(['framed', 'full']);
const VALID_MEDIA_MODES = new Set(['none', 'single', 'collage']);
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

let globalBookState: unknown = null;
let claimedPasscodeHash: string | null = null;

function isSafeImage(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string') return false;
  if (value.length > 4_000_000) return false;
  if (SAFE_DATA_IMAGE_RE.test(value)) return true;
  try {
    const u = new URL(value);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function validateBookState(input: unknown) {
  if (!input || typeof input !== 'object') return null;
  const data = input as Record<string, unknown>;
  if (typeof data.coverColor !== 'string' || !VALID_COVERS.has(data.coverColor)) return null;
  if (typeof data.tableSurface !== 'string' || !VALID_TABLES.has(data.tableSurface)) return null;

  if (!Array.isArray(data.pages) || data.pages.length < 2 || data.pages.length > 40) return null;
  const pages = [];
  for (let i = 0; i < data.pages.length; i++) {
    const p = data.pages[i] as Record<string, unknown> | undefined;
    if (!p || typeof p !== 'object') return null;
    if (typeof p.theme !== 'string' || !VALID_THEMES.has(p.theme)) return null;
    if (typeof p.imageFit !== 'string' || !VALID_FITS.has(p.imageFit)) return null;
    const mediaMode =
      typeof p.mediaMode === 'string' && VALID_MEDIA_MODES.has(p.mediaMode) ? p.mediaMode : 'none';
    if (!isSafeImage(p.customImage)) return null;

    const collageImages: string[] = [];
    if (Array.isArray(p.collageImages)) {
      const limit = Math.min(6, p.collageImages.length);
      for (let j = 0; j < limit; j++) {
        const img = p.collageImages[j];
        if (!isSafeImage(img)) return null;
        if (typeof img === 'string' && img) collageImages.push(img);
      }
    }

    const rawColors = p.customColors as Record<string, unknown> | undefined;
    const customColors: Record<string, string> = {};
    if (rawColors && typeof rawColors === 'object') {
      for (const k of ['bg', 'text', 'accent', 'border'] as const) {
        if (typeof rawColors[k] === 'string' && HEX_COLOR_RE.test(rawColors[k] as string)) {
          customColors[k] = rawColors[k] as string;
        }
      }
    }

    pages.push({
      id: i + 1,
      theme: p.theme,
      title: typeof p.title === 'string' ? p.title.slice(0, 120) : '',
      body: typeof p.body === 'string' ? p.body.slice(0, 12000) : '',
      signature: typeof p.signature === 'string' ? p.signature.slice(0, 80) : '',
      mediaMode,
      customImage: typeof p.customImage === 'string' && p.customImage ? p.customImage : null,
      imageFit: p.imageFit,
      collageImages,
      ...(Object.keys(customColors).length > 0 ? { customColors } : {}),
      textAlign: p.textAlign === 'center' ? 'center' : 'top',
      showLines: typeof p.showLines === 'boolean' ? p.showLines : true,
    });
  }

  const sanitizeBookmark = (bm: Record<string, unknown>) => {
    if (!isSafeImage(bm.image)) return null;
    const position = Number(bm.position);
    if (!Number.isFinite(position)) return null;
    const outlineWidth = Number(bm.outlineWidth);
    const pageId = Number(bm.pageId);
    const outlineColor =
      typeof bm.outlineColor === 'string' && HEX_COLOR_RE.test(bm.outlineColor)
        ? bm.outlineColor
        : '#FFFFFF';
    const edge = bm.edge === 'left' || bm.edge === 'right' ? bm.edge : 'top';
    const ribbonColor =
      typeof bm.ribbonColor === 'string' && HEX_COLOR_RE.test(bm.ribbonColor)
        ? bm.ribbonColor
        : undefined;

    const offset = Number(bm.offset);
    return {
      image: typeof bm.image === 'string' && bm.image ? bm.image : null,
      outlineColor,
      outlineEnabled: typeof bm.outlineEnabled === 'boolean' ? bm.outlineEnabled : true,
      outlineWidth: Number.isFinite(outlineWidth) ? Math.min(10, Math.max(2, outlineWidth)) : 5,
      position: Math.min(92, Math.max(8, Math.round(position))),
      offset: Number.isFinite(offset) ? Math.min(88, Math.max(-88, Math.round(offset))) : 0,
      pageId: Number.isFinite(pageId)
        ? Math.min(pages.length, Math.max(0, Math.round(pageId)))
        : 1,
      edge,
      ...(ribbonColor ? { ribbonColor } : {}),
    };
  };

  const bookmarks = [];
  if (Array.isArray(data.bookmarks)) {
    const limit = Math.min(pages.length + 1, data.bookmarks.length);
    for (let i = 0; i < limit; i++) {
      const raw = data.bookmarks[i] as Record<string, unknown> | undefined;
      if (!raw || typeof raw !== 'object') return null;
      const clean = sanitizeBookmark(raw);
      if (!clean) return null;
      bookmarks.push(clean);
    }
  } else if (data.bookmark && typeof data.bookmark === 'object') {
    const clean = sanitizeBookmark(data.bookmark as Record<string, unknown>);
    if (!clean) return null;
    bookmarks.push(clean);
  } else {
    return null;
  }

  const coverTitle =
    typeof data.coverTitle === 'string' ? data.coverTitle.slice(0, 40) : "LLOYD'S";
  const coverSubtitle =
    typeof data.coverSubtitle === 'string' ? data.coverSubtitle.slice(0, 40) : 'Book';

  return {
    coverTitle,
    coverSubtitle,
    coverColor: data.coverColor,
    tableSurface: data.tableSurface,
    bookmarks,
    ...(bookmarks[0] ? { bookmark: bookmarks[0] } : {}),
    pages,
  };
}

function getSigningKey(): Buffer {
  const envSecret = process.env.SESSION_SECRET;
  if (envSecret && envSecret.trim()) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return EPHEMERAL_SECRET;
}

function hashPasscode(passcode: string, salt?: string): string {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 32).toString('hex');
  return `${actualSalt}:${derived}`;
}

function verifyHashedPasscode(passcode: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvPasscode(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function createToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ exp: Date.now() + SESSION_TTL_MS, role: 'dev' })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function requireDevAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const token = header.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payload)
    .digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expectedSig, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
      role?: string;
    };
    if (decoded.role !== 'dev' || typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      res.status(401).json({ error: 'Session expired' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

async function start() {
  const app = express();
  app.use(express.json({ limit: '22mb' }));

  app.get('/api/book', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ book: globalBookState });
  });

  app.get('/api/auth/status', (_req, res) => {
    const hasEnv = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    res.setHeader('Cache-Control', 'no-store');
    res.json({ configured: hasEnv || Boolean(claimedPasscodeHash) });
  });

  app.post('/api/auth', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode || passcode.length < 4 || passcode.length > 128) {
      res.status(400).json({ error: 'Invalid passcode' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      if (!verifyEnvPasscode(passcode, envPasscode)) {
        res.status(401).json({ error: 'Incorrect passcode' });
        return;
      }
      res.json({ token: createToken() });
      return;
    }

    if (!claimedPasscodeHash) {
      claimedPasscodeHash = hashPasscode(passcode);
      res.json({ token: createToken(), claimed: true });
      return;
    }

    if (!verifyHashedPasscode(passcode, claimedPasscodeHash)) {
      res.status(401).json({ error: 'Incorrect passcode' });
      return;
    }
    res.json({ token: createToken() });
  });

  app.put('/api/book', requireDevAuth, (req, res) => {
    const validated = validateBookState(req.body?.book ?? req.body);
    if (!validated) {
      res.status(400).json({ error: 'Invalid book configuration' });
      return;
    }
    globalBookState = validated;
    res.json({ ok: true, book: validated });
  });

  app.post('/api/book/reset', requireDevAuth, (_req, res) => {
    globalBookState = null;
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lloyd's Book server running on http://localhost:${PORT}`);
  });
}

start();
