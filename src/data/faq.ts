export interface FaqItem {
  question: string;
  answer: string;
}

export const STORE_FAQS: FaqItem[] = [
  {
    question: 'Apakah suku cadang di NakulaGarage asli OEM, NOS, atau aftermarket?',
    answer: 'Kami cantumkan kondisi tiap barang di halaman produk: Baru (OEM atau aftermarket), NOS (New Old Stock, barang baru stok lama), atau Bekas (copotan layak pakai). Nomor part dan foto barang aslinya bisa Anda cek sebelum pesan.',
  },
  {
    question: 'Bagaimana memastikan suku cadang cocok dengan mobil saya?',
    answer: 'Cocokkan nomor part (kode OEM), merek, model, tahun, dan tipe mesin di halaman produk. Kalau masih ragu, kirim foto part lama atau data mobil Anda lewat WhatsApp supaya kami bantu cek dulu sebelum Anda pesan.',
  },
  {
    question: 'Bagaimana alur pembayaran dan konfirmasi ongkir di NakulaGarage?',
    answer: 'Begitu Anda checkout, stok kami tahan selama 24 jam sambil admin mengecek berat volumetrik dan ongkir final (reguler maupun kargo). Setelah ongkir ditetapkan, tautan QRIS Midtrans langsung muncul di halaman Pesanan dan dikirim ke email Anda.',
  },
  {
    question: 'Bagaimana pengiriman dan pengemasan untuk suku cadang berat atau mudah pecah?',
    answer: 'Kami kirim ke seluruh Indonesia lewat JNE (termasuk kargo JTR), POS Indonesia (termasuk POS Kargo), Lion Parcel, serta kurir tersedia lainnya. Barang dikemas dengan bubble wrap tebal dan kardus ganda, ditambah packing kayu untuk lampu kaca atau panel bodi. Begitu paket masuk kurir, nomor resinya langsung masuk ke email dan halaman Riwayat Pesanan.',
  },
  {
    question: 'Apakah NakulaGarage melayani pengiriman ke luar negeri (US, Eropa, Australia, Asia)?',
    answer: 'Ya, kami melayani pengiriman internasional langsung dari Indonesia melalui DHL Express, FedEx, atau Pos Indonesia EMS untuk suku cadang kering (non-cairan & non-baterai). Hubungi kami via WhatsApp atau email dengan kode part dan alamat negara tujuan untuk mendapatkan estimasi ongkir resmi (International Shipping Quote). Bea masuk atau pajak impor negara tujuan menjadi tanggungan pembeli.',
  },
  {
    question: 'Apakah ada garansi atau kebijakan retur jika barang rusak atau tidak sesuai?',
    answer: 'Jika barang salah kirim atau rusak di perjalanan, hubungi kami maksimal 2×24 jam (domestik) atau 5×24 jam (internasional) setelah paket diterima dengan video unboxing tanpa jeda. Kirim kembali barang dalam kondisi utuh seperti saat datang, lalu kami proses tukar unit atau pengembalian dana setelah dicek.',
  },
];

export const STORE_FAQS_EN: FaqItem[] = [
  {
    question: 'Are NakulaGarage spare parts genuine OEM, NOS, or aftermarket?',
    answer: 'Every listing clearly states its condition: New (OEM or quality aftermarket), NOS (New Old Stock, unused vintage inventory), or Used (curated serviceable pull-offs). Actual multi-angle photos and OEM part numbers are shown so you can verify before ordering.',
  },
  {
    question: 'How can I confirm a part fits my vehicle?',
    answer: 'Match the OEM part number, vehicle make, model, production year, and engine/variant listed on the product page. If you are unsure, send us a photo of your old part or your VIN/chassis code via WhatsApp and we will verify fitment before you order.',
  },
  {
    question: 'How do payment and shipping confirmation work?',
    answer: 'For domestic Indonesian orders, stock is reserved for 24 hours while we confirm volumetric weight and final courier rate, then your Midtrans QRIS link becomes active in Orders and email. For international buyers, contact us via WhatsApp or email with the part number and destination address for an official shipping quote.',
  },
  {
    question: 'How are heavy or fragile spare parts packed and shipped?',
    answer: 'Domestic Indonesian orders ship via JNE (Regular & JTR Cargo), POS Indonesia (Regular & Cargo), and Lion Parcel. Every item is packed with multi-layer bubble wrap and double-wall boxes, with optional wooden crating for glass lamps or body panels. Tracking numbers are emailed automatically upon dispatch.',
  },
  {
    question: 'Do you ship internationally (US, Europe, Australia, Japan, Asia)?',
    answer: 'Yes. We ship dry automotive spare parts (non-liquid, non-battery) worldwide directly from Indonesia via DHL Express, FedEx, or Pos Indonesia EMS. Message us on WhatsApp or email with your part number and destination country/ZIP code for an official International Shipping Quote. Import duties and local taxes are borne by the buyer.',
  },
  {
    question: 'What is your return and warranty policy?',
    answer: 'Claims for incorrect items or transit damage must be submitted within 48 hours (domestic) or 5 days (international) of delivery with an uncut unboxing video. Returned parts must remain unused and in original packaging for replacement or refund after inspection.',
  },
];
