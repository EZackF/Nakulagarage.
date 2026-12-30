import {StrictMode} from 'react';
import { useEffect } from 'react';
import {createRoot} from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import Lenis from 'lenis';
import App from './App.tsx';
import './index.css';
import 'lenis/dist/lenis.css';

function StorefrontMotion() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ autoRaf: true, smoothWheel: true });
    return () => lenis.destroy();
  }, []);

  return <MotionConfig reducedMotion="user"><App /></MotionConfig>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StorefrontMotion />
  </StrictMode>,
);
