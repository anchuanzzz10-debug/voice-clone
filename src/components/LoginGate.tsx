import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { postJson } from '../lib/api';

type Status = 'checking' | 'signed-out' | 'signed-in';

export function LoginGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/session')
      .then((r) => r.json())
      .then((data: { signedIn: boolean; configured: boolean }) => {
        setStatus(data.signedIn ? 'signed-in' : 'signed-out');
        if (!data.configured) setError('APP_PASSWORD is not set on the server (at least 12 characters).');
      })
      .catch(() => {
        setStatus('signed-out');
        setError('Could not reach the server. Reload to try again.');
      });
    const onSignedOut = () => setStatus('signed-out');
    window.addEventListener('swara:signed-out', onSignedOut);
    return () => window.removeEventListener('swara:signed-out', onSignedOut);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await postJson('/api/login', { password }, 'Could not sign in.');
      setPassword('');
      setStatus('signed-in');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  if (status === 'signed-in') return <>{children}</>;
  if (status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-label="Loading">
        <Loader2 className="h-5 w-5 animate-spin text-[#A3F026]" />
      </div>
    );
  }
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-xl border border-white/[0.08] bg-[#12161F] p-6">
        <h1 className="text-xl font-semibold text-[#F2F4F8]">Swara Studio</h1>
        <label htmlFor="app-password" className="block text-sm text-[#9AA3B5]">
          Password
        </label>
        <input
          id="app-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-11 w-full rounded-lg border border-white/[0.1] bg-[#0B0E14] px-3 text-base text-[#F2F4F8] focus:border-[#A3F026] focus:outline-none"
        />
        {error && (
          <p role="alert" className="text-xs leading-relaxed text-red-400">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !password}
          className="h-11 w-full rounded-lg bg-[#A3F026] text-sm font-semibold text-[#0B0E14] hover:bg-[#B2F542] disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
