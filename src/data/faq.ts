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
    question: 'Apakah ada garansi atau kebijakan retur jika barang rusak atau tidak sesuai?',
    answer: 'Jika barang salah kirim atau rusak di perjalanan, hubungi kami maksimal 2x24 jam setelah paket diterima dengan video unboxing tanpa jeda. Kirim kembali barang dalam kondisi utuh seperti saat datang, lalu kami proses tukar unit atau pengembalian dana setelah dicek.',
  },
];
