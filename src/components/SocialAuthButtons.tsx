import { useEffect, useState } from 'react';
import { betterAuthClient } from '../lib/better-auth-client';

const providers = [
  { id: 'google', name: 'Google' },
] as const;

export default function SocialAuthButtons({ mode, disabled }: {
  mode: 'login' | 'register' | 'link';
  disabled?: boolean;
}) {
  const [enabled, setEnabled] = useState<string[]>([]);
  const [linked, setLinked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const isLinking = mode === 'link';

  useEffect(() => {
    const controller = new AbortController();
    const config = fetch('/api/auth/social/config', { signal: controller.signal }).then(res => res.json());
    const accounts = isLinking ? betterAuthClient.listAccounts({ query: {}, fetchOptions: { signal: controller.signal } }) : null;
    Promise.all([config, accounts]).then(([data, result]) => {
      if (controller.signal.aborted || !Array.isArray(data.providers)) return;
      setEnabled(data.providers);
      setLinked(result?.data?.map(account => account.providerId) ?? []);
    }).catch(() => {});
    return () => controller.abort();
  }, [isLinking]);

  async function start(provider: typeof providers[number]) {
    setPending(true);
    setError('');
    try {
      const linkURL = '/?social-link=1';
      const result = isLinking
        ? await betterAuthClient.linkSocial({ provider: provider.id, callbackURL: linkURL, errorCallbackURL: linkURL })
        : await betterAuthClient.signIn.social({ provider: provider.id, requestSignUp: mode === 'register', callbackURL: '/', errorCallbackURL: '/?social-login=1' });
      if (result.data?.url) return;
    } catch {
      // The same retry message also covers network failures.
    }
    setError(isLinking
      ? `Belum bisa menghubungkan ${provider.name}. Masuk ulang lalu coba lagi.`
      : `Belum bisa masuk dengan ${provider.name}. Coba lagi atau gunakan email.`);
    setPending(false);
  }

  const available = providers.filter(provider => enabled.includes(provider.id));
  if (!available.length) return null;

  return (
    <div className={isLinking ? 'mt-7 border-t border-slate-100 pt-5' : 'mb-5'}>
      {isLinking && (
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-800">Akun tertaut</h3>
          <p className="mt-1 text-xs text-slate-600">Gunakan email yang sama dengan akun Nakula Garage.</p>
        </div>
      )}
      <div className="grid gap-2">
        {available.map(provider => (
          <button
            key={provider.id}
            type="button"
            disabled={disabled || pending || (isLinking && linked.includes(provider.id))}
            onClick={() => void start(provider)}
            className="button-feedback flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:border-slate-500 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60"
          >
            <img src={`/auth/${provider.id}.svg`} className="size-5 shrink-0" alt="" />
            {isLinking
              ? linked.includes(provider.id) ? `${provider.name} tertaut` : `Hubungkan ${provider.name}`
              : `${mode === 'register' ? 'Daftar' : 'Masuk'} dengan ${provider.name}`}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {!isLinking && (
        <div className="mt-4 flex items-center gap-3 text-xs text-slate-500">
          <span className="h-px flex-1 bg-slate-200" />
          {mode === 'register' ? 'Daftar dengan email' : 'atau masuk dengan email'}
          <span className="h-px flex-1 bg-slate-200" />
        </div>
      )}
    </div>
  );
}
