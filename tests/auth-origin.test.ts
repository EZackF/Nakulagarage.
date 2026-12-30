import { describe, expect, it } from 'vitest';
import { previewAuthOrigin } from '../auth-origin';

describe('previewAuthOrigin', () => {
  it('uses the deployment host as an HTTPS origin', () => {
    expect(previewAuthOrigin('nakulagarage-abc-ezackfs-projects.vercel.app'))
      .toBe('https://nakulagarage-abc-ezackfs-projects.vercel.app');
  });

  it.each([undefined, '', 'localhost:3000', 'shop.example', 'site.vercel.app.evil.com', 'site.vercel.app/path'])
    ('rejects unsafe preview host %s', host => {
      expect(() => previewAuthOrigin(host)).toThrow('Preview Better Auth requires a valid Vercel deployment URL.');
    });
});
