# NakulaGarage eBay-Inspired UI Redesign

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Transform NakulaGarage UI from current red-gradient-heavy design to a clean, professional eBay-inspired marketplace layout that looks 10x more polished.

**Architecture:** Keep React 19 + Tailwind 4 stack. Refactor App.tsx (1742 lines) into focused components. Apply eBay design principles: white backgrounds, generous whitespace, clean typography hierarchy, minimal shadows, blue/neutral tones with strategic brand color usage.

**Tech Stack:** React 19, Tailwind CSS 4, Lucide Icons, existing Express+Prisma backend (no changes needed)

---

## Current State Analysis

### Problems with current UI:
1. **App.tsx is 1742 lines** - all state, logic, and JSX in one file
2. **Header** uses red gradient (`bg-gradient-to-r from-[#900C10] via-[#D11A2A] to-[#80080C]`) - too heavy
3. **Product cards** use `.ebay-card` class but aren't truly eBay-style (no ratings, seller info, clean price display)
4. **Product detail** page already has eBay layout but needs polish (spacing, typography)
5. **Footer** is minimal - needs structured links like eBay
6. **Search bar** in header is good but needs category dropdown like eBay
7. **No "Today's Deals"** horizontal scroll section prominently displayed
8. **Mobile nav** is bare minimum

### Design Principles (from eBay):
- White/light gray backgrounds, NOT colored gradients
- Clean two-tier header: utility bar (white, small) + main bar (logo + search + cart)
- Product cards: white bg, image focus, clean price, minimal decoration
- Generous whitespace between sections
- Typography: bold headings, regular body, light metadata
- Brand color used sparingly for CTAs, not backgrounds

---

## Task 1: Redesign Header (eBay Two-Tier Style)

**Objective:** Replace current red gradient header with eBay-style two-tier white header.

**Files:**
- Modify: `src/App.tsx` (header JSX section, lines ~780-950 approx)
- Modify: `src/index.css` (update navbar-glass styles)

**Approach:**
Replace the current `bg-gradient-to-r from-[#900C10]...` header with:

**Tier 1 - Utility Bar** (tiny, light gray bg):
```
[NakulaGarage logo]  [Telepon] [Email] | [Hi, Name | Masuk] [Keranjang(3)]
```

**Tier 2 - Main Navigation** (white bg, thicker):
```
[NG logo] [Search bar with category dropdown ===] [Search button blue]
```

**Tier 3 - Category Nav** (white bg, horizontal scroll):
```
[Semua] [Mesin] [Kaki-kaki] [Pendingin] [Eksterior] [Kelistrikan] [JDM] [Deals]
```

**Key CSS changes in `index.css`:**
```css
/* eBay-style clean header */
.ebay-header-top {
  background: #F7F7F7;
  border-bottom: 1px solid #E5E5E5;
  font-size: 11px;
}
.ebay-header-main {
  background: white;
  border-bottom: 1px solid #E5E5E5;
  box-shadow: 0 1px 3px rgba(0,0,0,0.05);
}
.ebay-header-nav {
  background: white;
  border-bottom: 2px solid #E5E5E5;
}
.ebay-search-input {
  border: 2px solid #767676;
  border-right: none;
  border-radius: 8px 0 0 8px;
  height: 44px;
  font-size: 14px;
}
.ebay-search-input:focus {
  border-color: #3665F3;
}
.ebay-search-btn {
  background: #3665F3;
  color: white;
  border-radius: 0 8px 8px 0;
  height: 44px;
  padding: 0 24px;
  font-weight: bold;
}
.ebay-search-btn:hover {
  background: #382FEF;
}
.ebay-category-nav-item {
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 600;
  color: #767676;
  border-bottom: 3px solid transparent;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s;
}
.ebay-category-nav-item:hover {
  color: #333;
}
.ebay-category-nav-item.active {
  color: #333;
  border-bottom-color: #3665F3;
}
```

**Search bar** gets a category dropdown on the left (like eBay's "All Categories" dropdown) + text input + blue search button.

**Verification:**
- Run `npm run dev` and verify header renders correctly
- Check desktop layout (1200px+)
- Check tablet layout (768px)
- Check mobile layout (375px)

---

## Task 2: Redesign Product Card Grid

**Objective:** Transform product cards from current style to clean eBay-style cards.

**Files:**
- Modify: `src/components/ProductCatalog.tsx` (ProductCard component)
- Modify: `src/index.css` (new card styles)

**Approach:**
Replace `.ebay-card` with true eBay-style cards:

**Card Layout:**
```
┌──────────────────────────┐
│  [Image - white bg]      │  ← Clean white bg, no border
│  [Discount badge top-R]  │
├──────────────────────────┤
│  Part Number (gray)      │  ← 10px, gray
│  Product Name            │  ← 13px, bold, 2 line clamp
│  ★★★★☆ (12)             │  ← Star ratings (fake/placeholder)
│  Brand: Toyota Corolla   │  ← Compatibility
│                          │
│  Rp 450.000              │  ← Bold price, larger
│  Rp 600.000 ~~           │  ← Strikethrough original
│  -25%                    │  ← Discount badge
│                          │
│  [Add to cart] [Buy Now] │  ← Two buttons, outline + solid
└──────────────────────────┘
```

**Key CSS:**
```css
.product-card {
  background: white;
  border: 1px solid #E5E5E5;
  border-radius: 12px;
  overflow: hidden;
  transition: box-shadow 0.2s, border-color 0.2s;
  cursor: pointer;
}
.product-card:hover {
  border-color: #3665F3;
  box-shadow: 0 2px 12px rgba(0,0,0,0.08);
}
.product-card-img {
  aspect-ratio: 1;
  background: #FAFAFA;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.product-card-img img {
  max-height: 100%;
  object-fit: contain;
  transition: transform 0.3s;
}
.product-card:hover .product-card-img img {
  transform: scale(1.05);
}
```

**Product Grid** layout changes:
- Desktop: 4 columns (keep current)
- Cards get more padding, less gap (gap-3 → gap-4)
- Add sort dropdown ("Sort: Featured | Price Low-High | Price High-Low | Newest")

**Verification:**
- Cards render correctly with all product data
- Hover effects work
- Discount badges display properly
- "Out of Stock" overlay renders
- Empty state shows when no products match filter

---

## Task 3: Redesign Product Detail Page (eBay PDP Style)

**Objective:** Polish the product detail page to match eBay's Product Detail Page layout.

**Files:**
- Modify: `src/components/ProductCatalog.tsx` (detail view section)

**Approach:**
The current detail view already has eBay-like structure. Enhance it:

1. **Breadcrumb** - make it cleaner with "/" separators and blue hover links
2. **Image Gallery** - larger main image, better thumbnails with active indicator
3. **Seller Info Box** - add a "Dijual oleh NakulaGarage" seller box (like eBay seller info)
4. **Buy Box** - cleaner layout:
   - Price (large, bold)
   - Condition badge
   - Stock info
   - Quantity selector (rounded, clean)
   - "Add to Cart" (outline) + "Buy It Now" (solid blue/red)
   - Shipping info with icons
   - Return policy badge
5. **Item Specifics Table** - proper table layout like eBay
6. **Description Section** - clean bordered section
7. **Related Items** - horizontal scroll carousel instead of grid

**Key visual changes:**
- Main image gets rounded corners (12px)
- Thumbnails get blue border when active (not red)
- Price section gets subtle bg (#FAFAFA)
- "Buy It Now" button uses brand red (keep #EB1C24 for CTA)

**Verification:**
- Click a product → detail view renders correctly
- Image gallery navigation works (click thumbnails)
- Quantity selector works
- Add to cart shows success message
- Related products show below
- Breadcrumb navigation works (back to results)

---

## Task 4: Redesign Cart Sidebar

**Objective:** Clean up cart sidebar to feel like eBay's cart experience.

**Files:**
- Modify: `src/App.tsx` (cart sidebar JSX section)

**Approach:**
Current cart sidebar needs cleanup:
1. **Header**: "Keranjang Belanja (N item)" with X close button
2. **Items**: Each item shows image thumbnail, name, price, qty +/- controls, remove button
3. **Subtotal section**: Subtotal, Shipping estimate, Total
4. **Checkout CTA**: Full-width "Checkout" button (brand red)
5. **Empty state**: Shopping bag icon + "Keranjang kosong" message

**Key changes:**
- Better spacing between cart items
- Image thumbnails (smaller, rounded)
- Cleaner remove button (icon only, subtle)
- Total section with clear visual hierarchy
- Checkout button matches eBay's "Proceed to checkout" style

**Verification:**
- Add items to cart → sidebar opens
- Quantity +/- works
- Remove item works
- Subtotal calculates correctly
- Checkout button navigates to checkout

---

## Task 5: Enhanced Footer (eBay-Style Multi-Column)

**Objective:** Replace minimal footer with structured eBay-style multi-column footer.

**Files:**
- Modify: `src/App.tsx` (footer JSX section)

**Approach:**
Replace current 3-section footer with eBay-style 5-column layout:

```
┌─────────────────────────────────────────────────────────┐
│  NAKULAGARAGE                                           │
│  Spesialis sparepart klasik Toyota JDM                   │
│                                                          │
│  [Belanja]      [Bantuan]        [Tentang Kami]          │
│  Katalog        Hubungi Kami     Tentang NakulaGarage    │
│  Special Deals  FAQ              Kebijakan Privasi       │
│  Parts Baru     Pengiriman       Syarat & Ketentuan      │
│  Parts Bekas    Pengembalian     Karir                  │
│                                                          │
│  [Ikuti Kami]                                            │
│  Instagram | WhatsApp | Facebook                         │
│                                                          │
│  ───────────────────────────────────────────────         │
│  © 2026 NakulaGarage. Semua hak dilindungi.              │
│  Metode Pembayaran: [VA Icons] [QRIS]                    │
└─────────────────────────────────────────────────────────┘
```

**Key styling:**
- Background: white (not gray)
- Top border: light gray line
- Column headers: bold, 12px
- Links: 12px, gray, hover turns red
- Payment icons row at bottom
- Copyright in small text

**Verification:**
- Footer renders on all pages
- Links are properly spaced
- Mobile: columns stack vertically
- Admin logout button still works in footer

---

## Task 6: Add "Today's Deals" & Promo Banner Sections

**Objective:** Add eBay-style promotional sections to the catalog page.

**Files:**
- Modify: `src/components/ProductCatalog.tsx` (catalog view, after hero)

**Approach:**
Add these eBay-inspired sections after the hero banner:

1. **Promo Banner Strip** - wide banner with gradient, "🔥 Flash Sale: Diskon s/d 30% untuk semua Toyota Corolla Parts"
2. **Category Quick Links** - row of circular category icons (like eBay's home page)
3. **"Today's Deals"** horizontal scroll section (enhance existing Special Deals)
4. **"Popular Near Bekasi"** section showing location-based items
5. **"Recently Viewed"** placeholder section (for future localStorage tracking)

**Key CSS:**
```css
.deals-scroll {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  padding-bottom: 8px;
}
.deals-scroll > * {
  scroll-snap-align: start;
  flex-shrink: 0;
}
```

**Verification:**
- Hero banner still renders
- Promo banner shows below hero
- Category quick links are clickable
- Today's Deals section scrolls horizontally on mobile
- Empty deals section hidden when no discounted products

---

## Task 7: Mobile Navigation Enhancement

**Objective:** Improve mobile bottom nav and overall mobile experience.

**Files:**
- Modify: `src/App.tsx` (bottom nav section)

**Approach:**
Replace current minimal mobile nav with eBay-style bottom bar:

```
┌─────────┬─────────┬─────────┬─────────┬─────────┐
│  Home   │  Search │  Deals  │  Cart   │  Akun   │
│   🏠    │   🔍    │   🔥    │  🛒(3)  │  👤    │
└─────────┴─────────┴─────────┴─────────┴─────────┘
```

**Key changes:**
- 5 tabs instead of current 2 (Katalog + Admin)
- Add Search tab (scrolls to search bar)
- Add Deals tab (filters to Special Deals)
- Add Akun tab (opens profile or login modal)
- Cart tab shows item count badge
- Active tab has blue underline indicator
- Add safe area padding for iPhone notch

**Verification:**
- Mobile nav shows on screens < 768px
- All 5 tabs are tappable and functional
- Cart badge shows correct count
- Active state indicator works
- Safe area padding works on iOS

---

## Task 8: CSS Utility Overhaul

**Objective:** Update index.css to support new eBay-inspired design system.

**Files:**
- Modify: `src/index.css`

**Approach:**
Add new utility classes while keeping existing ones (for backward compatibility):

**New classes to add:**
```css
/* eBay Design System Utilities */
.ebay-section { margin-bottom: 32px; }
.ebay-section-title { 
  font-size: 20px; font-weight: 700; color: #191919; 
  margin-bottom: 16px; 
}
.ebay-divider { border-top: 1px solid #E5E5E5; margin: 24px 0; }
.ebay-badge {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600;
}
.ebay-badge-new { background: #E6F2E6; color: #1E7F1E; }
.ebay-badge-used { background: #FFF3E0; color: #B5651D; }
.ebay-badge-nos { background: #F3E5F5; color: #7B1FA2; }
.ebay-badge-discount { background: #EB1C24; color: white; }

/* Star Rating */
.star-rating { display: inline-flex; gap: 1px; color: #F5AF02; }
.star-rating .star-empty { color: #CCCCCC; }

/* Clean price display */
.ebay-price-main { font-size: 24px; font-weight: 700; color: #191919; }
.ebay-price-original { font-size: 14px; color: #767676; text-decoration: line-through; }
.ebay-price-discount { font-size: 11px; color: #EB1C24; font-weight: 700; }
```

**Update existing classes:**
- `.navbar-glass` → white bg with subtle border
- `.gradient-brand` → keep but use less frequently
- `.category-pill` → add eBay-style variant

**Verification:**
- `npm run build` completes without CSS errors
- All new classes render correctly
- Existing classes still work (no regressions)

---

## Task 9: Loading States & Skeleton Screens

**Objective:** Add eBay-style skeleton loading screens.

**Files:**
- Modify: `src/index.css` (skeleton animations)
- Modify: `src/components/ProductCatalog.tsx` (add loading skeleton)

**Approach:**
Add skeleton placeholders that show while products load:

```
┌────────────────┐
│  [Skeleton]    │  ← Gray pulsing rectangle (image)
│  ████          │  ← Line skeleton (part number)
│  ██████████    │  ← Line skeleton (title)
│  ██████        │  ← Line skeleton (price)
└────────────────┘
```

**CSS:**
```css
.skeleton {
  background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
  background-size: 200% 100%;
  animation: skeleton-pulse 1.5s ease-in-out infinite;
  border-radius: 4px;
}
@keyframes skeleton-pulse {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
```

**Verification:**
- Loading skeletons show during initial data fetch
- Skeletons disappear when products load
- Skeleton grid matches product grid layout

---

## Task 10: Final Polish & Responsive Testing

**Objective:** Final pass for consistency, responsive behavior, and edge cases.

**Files:**
- Review all modified files
- Test on multiple viewport sizes

**Approach:**
1. Check all color consistency (red for CTAs, blue for links like eBay)
2. Verify all modals (admin login, user auth, checkout success) match new design
3. Test edge cases: empty cart, no products, loading states
4. Verify toast notifications still work
5. Run `npm run build` to ensure no build errors
6. Check that all existing functionality is preserved

**Verification:**
- `npm run build` succeeds
- Desktop (1440px): all sections render properly
- Tablet (768px): responsive breakpoints work
- Mobile (375px): bottom nav, stacked layouts work
- All existing features (cart, checkout, admin, auth) still functional

---

## Files Changed Summary

| File | Changes |
|------|---------|
| `src/App.tsx` | Header redesign, cart sidebar polish, footer redesign, mobile nav enhancement |
| `src/components/ProductCatalog.tsx` | Card redesign, detail page polish, deals sections, skeleton loading |
| `src/index.css` | New eBay design system utilities, updated existing classes, skeleton styles |

## Risk Assessment

- **Low Risk:** CSS-only changes, existing utility classes preserved
- **Medium Risk:** Header refactor touches many JSX lines in App.tsx
- **Mitigation:** Keep all existing state/logic unchanged, only modify JSX layout and classes
- **No backend changes needed** - this is purely frontend UI

## Open Questions

1. Should we use eBay's blue (#3665F3) for links/search, or keep everything red (#EB1C24)?
   → Recommendation: Use blue for links/search (like eBay), keep red for CTA buttons (brand identity)
2. Star ratings - use placeholder 4-5 star ratings on all products?
   → Recommendation: Yes, placeholder ratings for visual completeness
3. Keep ClaudeChat floating button?
   → Recommendation: Yes, keep it as-is (functional feature)
