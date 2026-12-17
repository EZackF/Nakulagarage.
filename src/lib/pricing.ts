// Shared by the cart (src/App.tsx) and the order endpoint (app.ts) so both compute the same total.
export const MEMBER_DISCOUNT_RATE = 0.05;

type Priced = { price: number; discountPercent?: number };

export function getUnitPrice(product: Priced, isMember: boolean): number {
  const afterDiscount = product.price * (1 - (product.discountPercent ?? 0) / 100);
  return Math.round(afterDiscount * (isMember ? 1 - MEMBER_DISCOUNT_RATE : 1));
}

export function calculateSubtotal(items: { product: Priced; quantity: number }[], isMember: boolean): number {
  return items.reduce((sum, item) => sum + getUnitPrice(item.product, isMember) * item.quantity, 0);
}
