import type { BookState } from '../types/book';

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') ?? '';

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function fetchGlobalBook(): Promise<BookState | null> {
  const res = await fetch(apiUrl('/api/book'), { cache: 'no-store' });
  if (!res.ok) return null;
  const data = (await res.json()) as { book?: BookState | null };
  return data.book ?? null;
}

export async function fetchAuthStatus(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/api/auth/status'), { cache: 'no-store' });
    if (!res.ok) return true;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return true;
  }
}

export async function unlockDeveloperMode(
  passcode: string
): Promise<{ token: string; claimed?: boolean }> {
  const res = await fetch(apiUrl('/api/auth'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    claimed?: boolean;
    error?: string;
  };

  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Incorrect passcode');
  }

  return { token: data.token, claimed: data.claimed };
}

export async function saveGlobalBook(book: BookState, token: string): Promise<BookState> {
  const res = await fetch(apiUrl('/api/book'), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ book }),
  });

  const data = (await res.json().catch(() => ({}))) as { book?: BookState; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to save');
  }
  return data.book ?? book;
}

export async function resetGlobalBook(token: string): Promise<void> {
  const res = await fetch(apiUrl('/api/book/reset'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to reset');
  }
}
