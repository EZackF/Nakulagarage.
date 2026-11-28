# print("======KARTU MAHASISWA======")
# print("Nama: Andi")
# print("Jurusan: Computer Science")
# print("Semester: 1")
# print("===========================")
nama = "Fatih"
jurusan = "Business Information Technology"
semester = 1
print("=== KARTU MAHASISWA ===")
print(f"Nama: {nama}")
print(f"Jurusan: {jurusan}")
print(f"Semester: {1}")
print("=========================")

# pembelian
nama_pembeli = "Sinta"
nama_barang = "Buku Tulis"
harga_satuan = 7500
jumlah = 4
diskon_persen = 10
uang_dibayar = 30000

# Penghitungan
subtotal = harga_satuan * jumlah
diskon_nominal = subtotal * diskon_persen / 100
total_bayar = subtotal - diskon_nominal
kembalian = uang_dibayar - total_bayar

# Tampilan hasil
print("=== KOPERASI KAMPUS ===")
print(f"Pembeli: {nama_pembeli}")
print(f"Barang: {nama_barang}")
print(f"Jumlah: {jumlah}")
print(f"Subtotal: {subtotal}")
print(f"Diskon: {diskon_nominal}")
print(f"Total bayar: {total_bayar}")
print(f"Kembalian: {kembalian}")