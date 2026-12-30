export interface FaqItem {
  question: string;
  answer: string;
}

export const STORE_FAQS: FaqItem[] = [
  {
    question: 'Apakah suku cadang di NakulaGarage asli OEM, NOS, atau aftermarket?',
    answer: 'Setiap produk mencantumkan label kondisi secara terbuka: Baru (OEM atau aftermarket berkualitas), NOS (New Old Stock asli stok lama), atau Bekas (copotan layak pakai). Detail part number dan foto fisik asli selalu ditampilkan sebelum Anda memesan.',
  },
  {
    question: 'Bagaimana memastikan suku cadang cocok dengan mobil saya?',
    answer: 'Cocokkan kode OEM (part number), merek dan model mobil, tahun produksi, serta varian mesin di halaman detail produk. Jika masih ragu, kirim foto part lama atau informasi kendaraan Anda melalui tombol WhatsApp untuk verifikasi sebelum checkout.',
  },
  {
    question: 'Bagaimana alur pembayaran dan konfirmasi ongkir di NakulaGarage?',
    answer: 'Setelah pesanan dibuat, stok langsung dikunci selama 24 jam sementara admin mengonfirmasi berat volumetrik dan ongkir final JNE. Setelah ongkir final dikonfirmasi, tautan pembayaran QRIS Midtrans dikirim ke email dan halaman Pesanan Anda.',
  },
  {
    question: 'Bagaimana pengiriman dan pengemasan untuk suku cadang berat atau mudah pecah?',
    answer: 'Pengiriman menjangkau seluruh Indonesia melalui JNE dengan pelapisan bubble wrap tebal, kardus ganda, atau packing kayu tambahan untuk lampu kaca dan panel bodi. Nomor resi asli kurir dikirim ke email dan halaman riwayat pesanan begitu paket diserahkan.',
  },
  {
    question: 'Apakah ada garansi atau kebijakan retur jika barang rusak atau tidak sesuai?',
    answer: 'Komplain salah kirim atau kerusakan pengiriman dilayani maksimal 2x24 jam sejak paket diterima dengan melampirkan video unboxing tanpa jeda. Barang retur wajib dalam kondisi utuh seperti saat diterima, dan pengembalian dana atau tukar unit diproses setelah verifikasi.',
  },
];
