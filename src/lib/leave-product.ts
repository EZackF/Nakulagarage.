export const DEFAULT_HOME_TITLE = 'NakulaGarage | Toko Suku Cadang Mobil Baru, OEM, NOS & Bekas';

const SEO_HEAD_SELECTOR =
  'title, link[rel="canonical"], meta[name="description"], meta[name="robots"], meta[name="theme-color"], meta[property^="og:"], meta[name^="twitter:"], script[type="application/ld+json"]';

// The cart and other tabs share the homepage's client-side navigation.
export function leaveProduct(resetUrl = true) {
  const root = document.getElementById('root');
  const hadProductDataset = Boolean(root?.dataset.product);
  const onProductPath = window.location.pathname.startsWith('/produk/');

  if (root?.dataset.product) {
    delete root.dataset.product;
  }

  const home = document.querySelector<HTMLTemplateElement>('#home-seo');
  if (home) {
    document.head
      .querySelectorAll(SEO_HEAD_SELECTOR)
      .forEach(node => node.remove());
    home.replaceWith(home.content);
  } else if (hadProductDataset || onProductPath) {
    document.title = DEFAULT_HOME_TITLE;
  }

  if (resetUrl && (hadProductDataset || onProductPath)) {
    window.history.replaceState(null, '', '/');
  }
}
