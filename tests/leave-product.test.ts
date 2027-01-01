import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HOME_TITLE, leaveProduct } from '../src/lib/leave-product';

interface FakeDomOptions {
  datasetProduct?: string;
  pathname?: string;
  hasHomeSeo?: boolean;
  title?: string;
}

function setupFakeDom({
  datasetProduct,
  pathname = '/',
  hasHomeSeo = false,
  title = DEFAULT_HOME_TITLE,
}: FakeDomOptions) {
  const dataset: Record<string, string | undefined> = {};
  if (datasetProduct !== undefined) dataset.product = datasetProduct;

  const removedNodes: string[] = [];
  const replacedWith = vi.fn();
  const replaceState = vi.fn();

  const homeTemplate = hasHomeSeo
    ? {
        content: { kind: 'home-seo-fragment' },
        replaceWith: replacedWith,
      }
    : null;

  const fakeDoc = {
    title,
    getElementById: (id: string) => (id === 'root' ? { dataset } : null),
    querySelector: (selector: string) => (selector === '#home-seo' ? homeTemplate : null),
    head: {
      querySelectorAll: () => [
        { remove: () => removedNodes.push('title') },
        { remove: () => removedNodes.push('canonical') },
      ],
    },
  };

  const fakeWin = {
    location: { pathname },
    history: { replaceState },
  };

  vi.stubGlobal('document', fakeDoc);
  vi.stubGlobal('window', fakeWin);

  return { dataset, fakeDoc, removedNodes, replacedWith, replaceState };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('leaveProduct', () => {
  it('clears root.dataset.product, restores home title, and resets URL on SPA navigation without #home-seo', () => {
    const { dataset, fakeDoc, replaceState } = setupFakeDom({
      datasetProduct: 'prod-123',
      pathname: '/produk/mika-lampu-corolla-ke70',
      hasHomeSeo: false,
      title: 'Mika Lampu Corolla KE70 | NakulaGarage',
    });

    leaveProduct();

    expect(dataset.product).toBeUndefined();
    expect(fakeDoc.title).toBe(DEFAULT_HOME_TITLE);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/');
  });

  it('restores SSR #home-seo head tags and clears dataset when landing directly on /produk/:id', () => {
    const { dataset, removedNodes, replacedWith, replaceState } = setupFakeDom({
      datasetProduct: 'prod-ssr',
      pathname: '/produk/spion-chrome-fj40',
      hasHomeSeo: true,
      title: 'Spion Chrome FJ40 | NakulaGarage',
    });

    leaveProduct();

    expect(dataset.product).toBeUndefined();
    expect(removedNodes).toEqual(['title', 'canonical']);
    expect(replacedWith).toHaveBeenCalledWith({ kind: 'home-seo-fragment' });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/');
  });

  it('preserves current URL when resetUrl=false (e.g. popstate back to filtered catalog or product switch)', () => {
    const { dataset, fakeDoc, replaceState } = setupFakeDom({
      datasetProduct: 'prod-456',
      pathname: '/katalog',
      hasHomeSeo: false,
      title: 'Old Product | NakulaGarage',
    });

    leaveProduct(false);

    expect(dataset.product).toBeUndefined();
    expect(fakeDoc.title).toBe(DEFAULT_HOME_TITLE);
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('does not touch title or history when already on a non-product catalog page', () => {
    const { fakeDoc, replaceState } = setupFakeDom({
      pathname: '/katalog',
      hasHomeSeo: false,
      title: 'Eksterior | NakulaGarage',
    });

    leaveProduct();

    expect(fakeDoc.title).toBe('Eksterior | NakulaGarage');
    expect(replaceState).not.toHaveBeenCalled();
  });
});
