// The cart and other tabs share the homepage's client-side navigation.
export function leaveProduct(resetUrl = true) {
  const root = document.getElementById('root');
  const home = document.querySelector<HTMLTemplateElement>('#home-seo');
  if (!root?.dataset.product || !home) return;
  delete root.dataset.product;
  document.head
    .querySelectorAll('title, link[rel="canonical"], meta[name="description"], meta[name="robots"], meta[name="theme-color"], meta[property^="og:"], meta[name^="twitter:"], script[type="application/ld+json"]')
    .forEach(node => node.remove());
  home.replaceWith(home.content);
  if (resetUrl) window.history.replaceState(null, '', '/');
}
