/**
 * Cloudflare Worker — Global KV storage API for Lloyd's Book.
 * Paste this entire file directly into the Cloudflare Dashboard Worker editor.
 *
 * Required Worker Bindings & Secrets (Cloudflare Dashboard -> Worker -> Settings):
 *   - KV Namespace Binding:   BOOK_KV
 *   - Secret:                 ADMIN_PASSCODE    (passcode used for Ctrl+Shift+Alt+D)
 *   - Secret (recommended):   SESSION_SECRET    (random secret for signing session tokens)
 *   - Variable (recommended): ALLOWED_ORIGIN    (your exact Pages URL, e.g. https://lloyds-book.pages.dev)
 */

const BOOK_KEY = 'global_book_state';
const PASSCODE_HASH_KEY = 'admin_passcode_hash';
const SESSION_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const MAX_BODY_BYTES = 22 * 1024 * 1024; // safe cap under Cloudflare KV 25 MB value limit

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

function isSafeImage(value) {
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

function validateBookState(input) {
  if (!input || typeof input !== 'object') return null;
  if (!VALID_COVERS.has(input.coverColor)) return null;
  if (!VALID_TABLES.has(input.tableSurface)) return null;

  if (!Array.isArray(input.pages) || input.pages.length < 2 || input.pages.length > 40) {
    return null;
  }

  const pages = [];
  for (let i = 0; i < input.pages.length; i++) {
    const p = input.pages[i];
    if (!p || typeof p !== 'object') return null;
    if (!VALID_THEMES.has(p.theme)) return null;
    if (!VALID_FITS.has(p.imageFit)) return null;
    const mediaMode = VALID_MEDIA_MODES.has(p.mediaMode) ? p.mediaMode : 'none';
    if (!isSafeImage(p.customImage)) return null;

    const collageImages = [];
    if (Array.isArray(p.collageImages)) {
      const limit = Math.min(6, p.collageImages.length);
      for (let j = 0; j < limit; j++) {
        const img = p.collageImages[j];
        if (!isSafeImage(img)) return null;
        if (img) collageImages.push(img);
      }
    }

    const rawColors = p.customColors;
    const customColors = {};
    if (rawColors && typeof rawColors === 'object') {
      for (const k of ['bg', 'text', 'accent', 'border']) {
        if (typeof rawColors[k] === 'string' && HEX_COLOR_RE.test(rawColors[k])) {
          customColors[k] = rawColors[k];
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
      customImage: p.customImage || null,
      imageFit: p.imageFit,
      collageImages,
      ...(Object.keys(customColors).length > 0 ? { customColors } : {}),
      textAlign: p.textAlign === 'center' ? 'center' : 'top',
      showLines: typeof p.showLines === 'boolean' ? p.showLines : true,
    });
  }

  const sanitizeBookmark = (bm) => {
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
      image: bm.image || null,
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
  if (Array.isArray(input.bookmarks)) {
    const limit = Math.min(pages.length + 1, input.bookmarks.length);
    for (let i = 0; i < limit; i++) {
      const raw = input.bookmarks[i];
      if (!raw || typeof raw !== 'object') return null;
      const clean = sanitizeBookmark(raw);
      if (!clean) return null;
      bookmarks.push(clean);
    }
  } else if (input.bookmark && typeof input.bookmark === 'object') {
    const clean = sanitizeBookmark(input.bookmark);
    if (!clean) return null;
    bookmarks.push(clean);
  } else {
    return null;
  }

  const coverTitle =
    typeof input.coverTitle === 'string' ? input.coverTitle.slice(0, 40) : "LLOYD'S";
  const coverSubtitle =
    typeof input.coverSubtitle === 'string' ? input.coverSubtitle.slice(0, 40) : 'Book';

  return {
    coverTitle,
    coverSubtitle,
    coverColor: input.coverColor,
    tableSurface: input.tableSurface,
    bookmarks,
    ...(bookmarks[0] ? { bookmark: bookmarks[0] } : {}),
    pages,
  };
}

function getCorsHeaders(request, env) {
  const reqOrigin = request.headers.get('Origin') || '';
  const allowedOrigin = (env.ALLOWED_ORIGIN || '').trim();
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };

  if (allowedOrigin && reqOrigin === allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  } else if (!allowedOrigin && reqOrigin) {
    try {
      const u = new URL(reqOrigin);
      if (u.protocol === 'https:' && (u.hostname.endsWith('.pages.dev') || u.hostname.endsWith('.run.app'))) {
        headers['Access-Control-Allow-Origin'] = reqOrigin;
      } else if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        headers['Access-Control-Allow-Origin'] = reqOrigin;
      }
    } catch {
      // leave unset
    }
  }

  return headers;
}

function jsonResponse(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    },
  });
}

function bufToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bufToHex(digest);
}

async function getSigningKey(env) {
  const seed = env.SESSION_SECRET || (env.ADMIN_PASSCODE ? `lloyd-session-${env.ADMIN_PASSCODE}` : '');
  if (!seed) return null;
  const keyData = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed));
  return crypto.subtle.importKey('raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function createToken(env, dynamicSeed) {
  const key = dynamicSeed
    ? await crypto.subtle.importKey(
        'raw',
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lloyd-dyn-${dynamicSeed}`)),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      )
    : await getSigningKey(env);
  if (!key) throw new Error('Signing secret unavailable');

  const payload = btoa(JSON.stringify({ exp: Date.now() + SESSION_TTL_MS, role: 'dev' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const sig = bufToHex(sigBuf);
  return `${payload}.${sig}`;
}

async function verifyToken(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;

  let key = await getSigningKey(env);
  if (!key) {
    const savedHash = await env.BOOK_KV.get(PASSCODE_HASH_KEY);
    if (!savedHash) return false;
    key = await crypto.subtle.importKey(
      'raw',
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lloyd-dyn-${savedHash}`)),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
  }

  const expectedSig = bufToHex(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  );
  if (!timingSafeEqual(sig, expectedSig)) return false;

  try {
    const padded = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(atob(padded));
    return decoded && decoded.role === 'dev' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    const corsHeaders = getCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (!env.BOOK_KV) {
      return jsonResponse({ error: 'BOOK_KV binding is not configured' }, 500, corsHeaders);
    }

    try {
      if (path === '/api/book' && request.method === 'GET') {
        const stored = await env.BOOK_KV.get(BOOK_KEY, { type: 'json' });
        return jsonResponse({ book: stored || null }, 200, corsHeaders);
      }

      if (path === '/api/auth/status' && request.method === 'GET') {
        const hasEnvSecret = Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim().length > 0);
        const hasStoredHash = hasEnvSecret ? true : Boolean(await env.BOOK_KV.get(PASSCODE_HASH_KEY));
        return jsonResponse({ configured: hasEnvSecret || hasStoredHash }, 200, corsHeaders);
      }

      if (path === '/api/auth' && request.method === 'POST') {
        const body = await request.json().catch(() => null);
        const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
        if (!passcode || passcode.length < 4 || passcode.length > 128) {
          return jsonResponse({ error: 'Invalid passcode' }, 400, corsHeaders);
        }

        const envPasscode = (env.ADMIN_PASSCODE || '').trim();
        if (envPasscode) {
          const [givenHash, expectedHash] = await Promise.all([
            sha256Hex(passcode),
            sha256Hex(envPasscode),
          ]);
          if (!timingSafeEqual(givenHash, expectedHash)) {
            return jsonResponse({ error: 'Incorrect passcode' }, 401, corsHeaders);
          }
          const token = await createToken(env, null);
          return jsonResponse({ token }, 200, corsHeaders);
        }

        const savedHash = await env.BOOK_KV.get(PASSCODE_HASH_KEY);
        const candidateHash = await sha256Hex(`lloyd-salt:${passcode}`);
        if (!savedHash) {
          await env.BOOK_KV.put(PASSCODE_HASH_KEY, candidateHash);
          const token = await createToken(env, candidateHash);
          return jsonResponse({ token, claimed: true }, 200, corsHeaders);
        }

        if (!timingSafeEqual(candidateHash, savedHash)) {
          return jsonResponse({ error: 'Incorrect passcode' }, 401, corsHeaders);
        }
        const token = await createToken(env, savedHash);
        return jsonResponse({ token }, 200, corsHeaders);
      }

      if (path === '/api/book' && request.method === 'PUT') {
        const ok = await verifyToken(request, env);
        if (!ok) return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);

        const raw = await request.text();
        if (raw.length > MAX_BODY_BYTES) {
          return jsonResponse({ error: 'Payload too large' }, 413, corsHeaders);
        }

        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return jsonResponse({ error: 'Invalid JSON' }, 400, corsHeaders);
        }

        const validated = validateBookState(parsed?.book ?? parsed);
        if (!validated) {
          return jsonResponse({ error: 'Invalid book configuration' }, 400, corsHeaders);
        }

        await env.BOOK_KV.put(BOOK_KEY, JSON.stringify(validated));
        return jsonResponse({ ok: true, book: validated }, 200, corsHeaders);
      }

      if (path === '/api/book/reset' && request.method === 'POST') {
        const ok = await verifyToken(request, env);
        if (!ok) return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);

        await env.BOOK_KV.delete(BOOK_KEY);
        return jsonResponse({ ok: true }, 200, corsHeaders);
      }

      return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
    } catch {
      return jsonResponse({ error: 'Server error' }, 500, corsHeaders);
    }
  },
};
