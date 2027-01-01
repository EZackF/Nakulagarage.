export type PolicyTabId = 'shipping' | 'returns' | 'privacy';

export interface PolicySection {
  heading: string;
  points: string[];
}

export interface StorePolicy {
  id: PolicyTabId;
  shortLabel: string;
  title: string;
  summary: string;
  updatedAt: string;
  sections: PolicySection[];
}

export const STORE_POLICIES: Record<PolicyTabId, StorePolicy> = {
  shipping: {
    id: 'shipping',
    shortLabel: 'Pengiriman',
    title: 'Kebijakan Pengiriman (Domestik & Internasional)',
    summary:
      'Pengiriman ke seluruh Indonesia (JNE, POS, Lion Parcel) serta ekspor luar negeri via DHL, FedEx, atau Pos EMS.',
    updatedAt: 'Diperbarui 2026',
    sections: [
      {
        heading: 'Pengiriman Domestik (Seluruh Indonesia)',
        points: [
          'Kurir resmi yang tersedia: JNE (Reguler & JTR Kargo), POS Indonesia (Reguler & POS Kargo), serta Lion Parcel.',
          'Estimasi pengiriman 2–5 hari kerja untuk layanan reguler dan 4–10 hari kerja untuk layanan kargo / part berbobot besar.',
          'Perhitungan ongkir mengikuti berat aktual atau berat volumetrik (P × L × T) / 6000, dipilih mana yang lebih besar. Admin memverifikasi dimensi paket sebelum tautan bayar QRIS aktif.',
          'Nomor resi dikirim otomatis ke email Anda dan langsung tercatat di halaman Riwayat Pesanan.',
        ],
      },
      {
        heading: 'Pengiriman Internasional (US, Eropa, Australia, Asia)',
        points: [
          'Dikirim langsung dari gudang NakulaGarage di Indonesia melalui DHL Express, FedEx, atau Pos Indonesia EMS / Pos Ekspor.',
          'Estimasi tiba 3–7 hari kerja (ekspres) atau 7–14 hari kerja (EMS), bergantung pada negara tujuan dan pemeriksaan bea cukai setempat.',
          'Berat tagih ekspres internasional mengikuti rumus volumetrik (P × L × T) / 5000. Untuk part besar atau oversized (bemper, fender, panel bodi, knalpot, velg), silakan minta estimasi ongkir resmi (International Shipping Quote) lewat WhatsApp Admin atau email sebelum pembayaran.',
          'Bea masuk, pajak impor, PPN/VAT, dan biaya kepabeanan negara tujuan (customs duties & taxes) menjadi tanggungan pembeli sesuai regulasi negara penerima.',
          'Ekspor hanya melayani suku cadang kering non-cairan & non-baterai (logam, plastik, karet, lampu, spion, kelistrikan kering). Oli, cairan rem, coolant, dan aki khusus pengiriman domestik.',
        ],
      },
      {
        heading: 'Standar Pengemasan Suku Cadang',
        points: [
          'Setiap paket dikemas menggunakan bubble wrap berlapis dan kardus ganda untuk meminimalkan benturan selama transit.',
          'Komponen pecah belah (lampu kaca, mika sein, spion, atau panel bodi) dapat ditambah packing kayu sesuai kesepakatan saat konfirmasi ongkir.',
        ],
      },
    ],
  },
  returns: {
    id: 'returns',
    shortLabel: 'Retur & Garansi',
    title: 'Kebijakan Garansi, Retur & Pengembalian Dana',
    summary:
      'Klaim salah kirim atau rusak di perjalanan maks. 2×24 jam (domestik) / 5×24 jam (global) dengan video unboxing utuh.',
    updatedAt: 'Diperbarui 2026',
    sections: [
      {
        heading: 'Cakupan & Batas Waktu Klaim',
        points: [
          'Retur berlaku apabila barang yang diterima salah kirim, tidak sesuai spesifikasi/foto di halaman produk, atau rusak selama pengiriman.',
          'Pengajuan klaim dilakukan maksimal 2×24 jam (pengiriman domestik) atau 5×24 jam (pengiriman internasional) sejak status resi dinyatakan diterima.',
        ],
      },
      {
        heading: 'Bukti Video Unboxing & Kondisi Barang',
        points: [
          'Wajib menyertakan video unboxing utuh tanpa jeda/edit mulai dari paket tersegel, label resi terlihat jelas, hingga fisik suku cadang saat dikeluarkan.',
          'Barang retur harus dikembalikan dalam kondisi utuh beserta kemasan/label aslinya serta belum pernah dipasang atau dimodifikasi.',
          'Khusus barang NOS (New Old Stock) dan Bekas/Copotan, tanda usia wajar (seperti dus lama atau goresan halus yang sudah difoto dan dijelaskan di halaman produk) bukan termasuk cacat klaim.',
        ],
      },
      {
        heading: 'Resolusi Tukar Unit, Refund & Batas Bayar',
        points: [
          'Setelah barang retur diterima dan diverifikasi tim NakulaGarage, kami memproses pengiriman unit pengganti (bila stok tersedia) atau pengembalian dana (refund) dalam 2–5 hari kerja.',
          'Stok pada pesanan checkout ditahan maksimal 24 jam. Pesanan yang melewati batas bayar QRIS akan dibatalkan otomatis dan stok kembali ke katalog.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    shortLabel: 'Privasi Data',
    title: 'Kebijakan Privasi Data (UU PDP)',
    summary:
      'Data pribadi hanya dipakai untuk proses pesanan, pengiriman, dan layanan pelanggan sesuai UU PDP No. 27 Tahun 2022.',
    updatedAt: 'Diperbarui 2026',
    sections: [
      {
        heading: 'Data yang Kami Kumpulkan',
        points: [
          'Nama lengkap, alamat email, nomor telepon/WhatsApp, alamat pengiriman (kota/negara tujuan), riwayat transaksi, ulasan terverifikasi, dan detail permintaan pencarian part (Request Part).',
        ],
      },
      {
        heading: 'Tujuan Penggunaan Data',
        points: [
          'Memproses pesanan, menghitung ongkir, menerbitkan tagihan melalui payment gateway resmi (Midtrans), meneruskan label pengiriman ke kurir domestik/internasional, mengirim notifikasi resi, serta melayani konsultasi kecocokan part.',
        ],
      },
      {
        heading: 'Keamanan Akun & Transaksi',
        points: [
          'Kata sandi akun dienkripsi secara satu arah dan sesi login dilindungi cookie HttpOnly & Secure.',
          'Seluruh proses pembayaran ditangani langsung oleh kanal resmi payment gateway — NakulaGarage tidak pernah menyimpan nomor kartu, kode CVV, PIN, atau kredensial perbankan Anda.',
        ],
      },
      {
        heading: 'Hak Pemilik Data (UU PDP No. 27 Tahun 2022)',
        points: [
          'Kami tidak menjual atau menyewakan data pribadi Anda kepada pihak ketiga mana pun untuk keperluan pemasaran.',
          'Anda berhak mengakses, memperbarui, atau meminta penghapusan data akun kapan saja melalui email nakulagarage8@gmail.com atau WhatsApp Admin.',
        ],
      },
    ],
  },
};

export const POLICY_ORDER: PolicyTabId[] = ['shipping', 'returns', 'privacy'];

export const STORE_POLICIES_EN: Record<PolicyTabId, StorePolicy> = {
  shipping: {
    id: 'shipping',
    shortLabel: 'Shipping',
    title: 'Shipping Policy (Domestic & Worldwide)',
    summary:
      'Nationwide Indonesia delivery (JNE, POS, Lion Parcel) and worldwide export via DHL Express, FedEx, or Pos EMS.',
    updatedAt: 'Updated 2026',
    sections: [
      {
        heading: 'Domestic Indonesia Shipping',
        points: [
          'Supported couriers: JNE (Regular & JTR Cargo), POS Indonesia (Regular & POS Cargo), and Lion Parcel.',
          'Estimated transit: 2–5 business days (regular) or 4–10 business days (cargo / heavy parts).',
          'Rates use actual weight or volumetric weight (L × W × H) / 6000, whichever is higher. Admin verifies final package dimensions before activating the Midtrans QRIS link.',
          'Tracking numbers are emailed automatically and displayed in your Order History.',
        ],
      },
      {
        heading: 'International Shipping (US, Europe, Australia, Asia)',
        points: [
          'Dispatched directly from NakulaGarage warehouse in Indonesia via DHL Express, FedEx, or Pos Indonesia EMS.',
          'Estimated transit: 3–7 business days (express) or 7–14 business days (EMS), depending on destination and local customs clearance.',
          'Express international chargeable weight follows (L × W × H) / 5000. For oversized items (bumpers, fenders, body panels, exhausts, wheel sets), request an official International Shipping Quote via WhatsApp or email before payment.',
          'Import duties, VAT/sales tax, and destination customs brokerage fees are the responsibility of the buyer.',
          'International export covers dry parts only (metal, plastic, rubber, lighting, mirrors, dry electrical). Oils, brake fluids, coolants, and batteries are domestic Indonesia only.',
        ],
      },
      {
        heading: 'Spare Parts Packaging Standards',
        points: [
          'All orders ship in multi-layer bubble wrap and reinforced double-wall cartons.',
          'Fragile items (glass lamps, signal lenses, mirrors, body panels) can be upgraded with wooden crating upon shipping confirmation.',
        ],
      },
    ],
  },
  returns: {
    id: 'returns',
    shortLabel: 'Returns & Warranty',
    title: 'Warranty, Returns & Refund Policy',
    summary:
      'Claims for wrong items or transit damage within 48 hours (domestic) / 5 days (international) with an uncut unboxing video.',
    updatedAt: 'Updated 2026',
    sections: [
      {
        heading: 'Eligibility & Claim Window',
        points: [
          'Returns apply if you receive the wrong item, an item that does not match the listing photos/specs, or a part damaged in transit.',
          'Claims must be reported within 48 hours (domestic) or 5 days (international) of courier delivery confirmation.',
        ],
      },
      {
        heading: 'Unboxing Video & Condition Requirements',
        points: [
          'Provide a continuous, unedited unboxing video starting from the sealed parcel and shipping label through inspection of the part.',
          'Returned parts must remain unused, uninstalled, unmodified, and in their original packaging/labels.',
          'For NOS (New Old Stock) and Used/vintage pull-off parts, normal age signs (aged boxes or minor blemishes already photographed and noted in the listing) are not eligible defects.',
        ],
      },
      {
        heading: 'Replacement, Refund & Stock Hold',
        points: [
          'Once the returned item is received and inspected, we issue a replacement unit (subject to stock) or refund within 2–5 business days.',
          'Checkout holds stock for up to 24 hours; unpaid orders past the expiry window are cancelled automatically.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    shortLabel: 'Privacy Policy',
    title: 'Data Privacy Policy (Indonesia PDP Law)',
    summary:
      'Customer data is strictly used for order fulfillment, shipping, and support under Indonesian Personal Data Protection Law (UU PDP).',
    updatedAt: 'Updated 2026',
    sections: [
      {
        heading: 'Information We Collect',
        points: [
          'Full name, email address, phone/WhatsApp number, shipping destination, order history, verified product reviews, and Part Request inquiries.',
        ],
      },
      {
        heading: 'How We Use Your Data',
        points: [
          'To fulfill orders, calculate domestic/international freight, issue payment links through certified gateways (Midtrans), transmit delivery labels to couriers, send tracking updates, and answer fitment inquiries.',
        ],
      },
      {
        heading: 'Account & Payment Security',
        points: [
          'Account passwords are one-way hashed and sessions are protected with HttpOnly & Secure cookies.',
          'All payment details are handled directly by certified payment processors — NakulaGarage never stores card numbers, CVV codes, PINs, or banking credentials.',
        ],
      },
      {
        heading: 'Your Data Rights',
        points: [
          'We never sell or rent customer data to third-party advertisers.',
          'You may request access, correction, or deletion of your account data at any time via nakulagarage8@gmail.com or WhatsApp Admin.',
        ],
      },
    ],
  },
};
