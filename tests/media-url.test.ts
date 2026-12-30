import { describe, expect, it } from 'vitest';
import { SAFE_MEDIA_FILENAME, toStorefrontImageUrl } from '../src/lib/media-url.js';

describe('media-url', () => {
  it('rewrites Cloudflare r2.dev product URLs to same-origin media proxy paths', () => {
    expect(
      toStorefrontImageUrl('https://pub-2097121287aa4b9e97540cddbfc6d47e.r2.dev/products/1785050185390-e51901b233affb72.jpg')
    ).toBe('/api/media/products/1785050185390-e51901b233affb72.jpg');
  });

  it('leaves custom HTTPS domains, relative paths, and traversal paths untouched', () => {
    expect(toStorefrontImageUrl('https://cdn.example.com/products/part.jpg')).toBe('https://cdn.example.com/products/part.jpg');
    expect(toStorefrontImageUrl('/logo.png')).toBe('/logo.png');
    expect(toStorefrontImageUrl('https://pub-abc123.r2.dev/products/../secret.jpg')).toBe('https://pub-abc123.r2.dev/products/../secret.jpg');
  });

  it('accepts only safe image filenames and blocks traversal or non-image extensions', () => {
    expect(SAFE_MEDIA_FILENAME.test('1785050185390-e51901b233affb72.jpg')).toBe(true);
    expect(SAFE_MEDIA_FILENAME.test('044b18aa-be91-4482-9d18-9cc43fd02e1c.webp')).toBe(true);
    expect(SAFE_MEDIA_FILENAME.test('../secret.jpg')).toBe(false);
    expect(SAFE_MEDIA_FILENAME.test('foo..bar.jpg')).toBe(false);
    expect(SAFE_MEDIA_FILENAME.test('payload.svg')).toBe(false);
    expect(SAFE_MEDIA_FILENAME.test('index.html')).toBe(false);
  });
});
