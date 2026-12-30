import { describe, expect, it } from 'vitest';
import vercel from '../vercel.json' with { type: 'json' };

describe('vercel.json static routes and security headers', () => {
  it('sets required security headers on all routes including static assets', () => {
    const headerRoute = vercel.routes.find(route => route.headers?.['Content-Security-Policy']);
    expect(headerRoute).toBeDefined();
    expect(headerRoute?.headers).toMatchObject({
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    });
  });

  it('routes /models/*, /auth/*, and /og-banner.jpg to /dist before the 404 API catch-all', () => {
    const catchAllIdx = vercel.routes.findIndex(route => route.src === '/.*' && route.dest === '/dist/api.mjs');
    const modelsIdx = vercel.routes.findIndex(route => route.src === '/models/(.*)' && route.dest === '/dist/models/$1');
    const authIdx = vercel.routes.findIndex(route => route.src === '/auth/(.*)' && route.dest === '/dist/auth/$1');
    const ogIdx = vercel.routes.findIndex(route => route.src === '/og-banner\\.jpg' && route.dest === '/dist/og-banner.jpg');
    expect(vercel.routes.some(route => route.dest === '/dist/index.html')).toBe(false);
    expect(catchAllIdx).toBe(vercel.routes.length - 1);
    expect(modelsIdx).toBeGreaterThan(-1);
    expect(authIdx).toBeGreaterThan(-1);
    expect(ogIdx).toBeGreaterThan(-1);
    expect(modelsIdx).toBeLessThan(catchAllIdx);
    expect(authIdx).toBeLessThan(catchAllIdx);
    expect(ogIdx).toBeLessThan(catchAllIdx);
  });

  it('routes /llms.txt to the SSR API handler', () => {
    const seoRoute = vercel.routes.find(route => route.dest === '/dist/api.mjs' && route.src?.includes('robots'));
    expect(seoRoute?.src).toContain('llms');
  });
});
