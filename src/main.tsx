import { Component, StrictMode, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import Lenis from 'lenis';
import App from './App.tsx';
import './index.css';
import 'lenis/dist/lenis.css';

class StorefrontErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch() { /* Suppress raw stack trace rendering in UI. */ }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="min-h-[100dvh] bg-paper text-ink grid place-items-center p-6 font-sans">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-3">
          <h1 className="text-lg font-bold text-slate-900">Terjadi gangguan tampilan</h1>
          <p className="text-sm text-slate-600">Halaman tidak dapat ditampilkan sementara. Muat ulang untuk melanjutkan belanja.</p>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary min-h-11 px-5 text-sm">
            Muat ulang halaman
          </button>
        </div>
      </main>
    );
  }
}

function StorefrontMotion() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ autoRaf: true, smoothWheel: true });
    return () => lenis.destroy();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <StorefrontErrorBoundary>
        <App />
      </StorefrontErrorBoundary>
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StorefrontMotion />
  </StrictMode>,
);
