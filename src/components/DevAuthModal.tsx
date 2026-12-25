import { useEffect, useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { fetchAuthStatus, unlockDeveloperMode } from '../utils/api';

interface DevAuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string) => void;
}

export function DevAuthModal({ open, onClose, onAuthenticated }: DevAuthModalProps) {
  const [passcode, setPasscode] = useState('');
  const [configured, setConfigured] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setPasscode('');
      setError(null);
      setSubmitting(false);
      return;
    }
    fetchAuthStatus().then(setConfigured);
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { token } = await unlockDeveloperMode(passcode);
      setPasscode('');
      onAuthenticated(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect passcode');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Developer Access"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[300px] rounded-2xl bg-[#FAF8F4]/95 backdrop-blur-xl text-[#1D1B18] border border-black/10 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#5A544D]" />
            <span className="text-sm font-semibold tracking-tight">
              {configured ? 'Developer' : 'Set Passcode'}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#6B645C] hover:bg-black/6 hover:text-black transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={inputRef}
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          placeholder="Passcode"
          autoComplete="current-password"
          className="w-full h-10 px-3.5 rounded-lg bg-white border border-black/12 text-sm text-[#1D1B18] placeholder:text-[#9A9288] focus:outline-none focus:ring-2 focus:ring-[#1D1B18]/25"
        />

        {error && <div className="text-xs font-medium text-red-700">{error}</div>}

        <button
          type="submit"
          disabled={submitting || passcode.length < 4}
          className="w-full h-10 rounded-lg bg-[#1D1B18] text-white text-xs font-semibold tracking-wide hover:bg-black transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default"
        >
          {submitting ? 'Checking...' : configured ? 'Unlock' : 'Save & Unlock'}
        </button>
      </form>
    </div>
  );
}
