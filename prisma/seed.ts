import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Memulai proses seeding suku cadang retro...');

  // Hapus produk lama jika ada agar tidak duplikat saat dijalankan ulang
  await prisma.product.deleteMany();

  const products = [
    {
      name: 'Kampas Rem Depan Toyota AE86 Levin/Trueno',
      price: 750000,
      description: 'Kampas rem depan spesifikasi OEM JDM untuk Toyota Corolla Levin / Sprinter Trueno AE86 (GT-Apex). Memberikan daya cengkeram optimal dengan ketahanan suhu tinggi, minim debu, dan sangat ramah terhadap piringan cakram retro Anda.',
      image: 'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&q=80&w=400', 
      images: JSON.stringify(['https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&q=80&w=400']), // Menyimpan string JSON array
      category: 'Kaki-kaki & Rem',
      partNumber: '04465-12040',
      compatibility: 'Toyota Corolla Levin / Sprinter Trueno AE86 (Mesin 4A-GE)',
      stock: 12,
      weight: 1200
    },
    {
      name: 'Filter Oli Toyota Genuine Parts 4A-GE',
      price: 150000,
      description: 'Filter oli original Toyota Genuine Parts made in Japan khusus untuk mesin legendaris 4A-GE 16V / 20V (AE86, AW11, AE92). Menyaring kotoran mikro dengan sempurna untuk menjaga tekanan oli tetap stabil di RPM tinggi.',
      image: 'https://images.unsplash.com/photo-1552656967-7a0991a13906?auto=format&fit=crop&q=80&w=400',
      images: JSON.stringify(['https://images.unsplash.com/photo-1552656967-7a0991a13906?auto=format&fit=crop&q=80&w=400']), // Menyimpan string JSON array
      category: 'Mesin',
      partNumber: '90915-10004',
      compatibility: 'Toyota AE86, KP61, AW11 (Semua Mesin Seri A & K)',
      stock: 45,
      weight: 350
    },
    {
      name: 'Piston Set Toyota 4A-GE 16V Standard OEM',
      price: 3200000,
      description: 'Satu set piston standard (isi 4 pcs) lengkap dengan pen piston (pin) dan ring piston. Diproduksi sesuai spesifikasi pabrikan orisinil Toyota untuk merestorasi kompresi ruang bakar 4A-GE AE86 Anda agar kembali bertenaga dan responsif.',
      image: 'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&q=80&w=400',
      images: JSON.stringify(['https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&q=80&w=400']), // Menyimpan string JSON array
      category: 'Mesin',
      partNumber: '13101-16060',
      compatibility: 'Toyota Sprinter Trueno / Corolla Levin AE86 (4A-GE 16-Valve Blue Top / Red Top)',
      stock: 4,
      weight: 2500
    },
    {
      name: 'Radiator Aluminium 3-Row Performance AE86',
      price: 1850000,
      description: 'Radiator aluminium full 3-row performa tinggi untuk Toyota Corolla AE86. Dirancang khusus untuk memaksimalkan pendinginan hingga 40% lebih efisien dibanding radiator kuningan bawaan standar. Sangat direkomendasikan untuk restorasi mobil retro yang aktif digunakan.',
      image: 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&q=80&w=400',
      images: JSON.stringify(['https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&q=80&w=400']), // Menyimpan string JSON array
      category: 'Sistem Pendingin',
      partNumber: '16400-15360-AL',
      compatibility: 'Toyota Corolla AE86 Levin / Trueno (Transmisi Manual)',
      stock: 6,
      weight: 4800
    },
    {
      name: 'Lampu Sein Depan Bumper Toyota AE86 Levin JDM',
      price: 1200000,
      description: 'Lampu sein bumper depan JDM (kiri dan kanan / sepasang) berwarna amber (oranye) klasik untuk Toyota Corolla Levin AE86 tipe Zenki (Model awal 1983-1985). Menggunakan material plastik berkualitas tinggi dengan tingkat presisi dan detail OEM fitting.',
      image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&q=80&w=400',
      images: JSON.stringify(['https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&q=80&w=400']), // Menyimpan string JSON array
      category: 'Eksterior & Lampu',
      partNumber: '81510-12160 / 81520-12160',
      compatibility: 'Toyota Corolla Levin AE86 Zenki (Levin saja, bukan Trueno)',
      stock: 3,
      weight: 800
    }
  ];

  for (const product of products) {
    await prisma.product.create({
      data: product
    });
  }

  console.log('Seeding selesai! 5 produk suku cadang sukses dimasukkan ke database.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });