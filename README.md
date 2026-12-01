# Shopee Insight
Made by: KimPriabadi3 Kim

Rekap penjualan Shopee dari file export Seller Centre, lengkap dengan omzet bersih setelah fee, performa per produk, analisis pembeli, dan proyeksi 30 hari. Semuanya berjalan di dalam browser. Tidak ada akun, tidak ada server, tidak ada data pesanan yang keluar dari perangkat.

**[Buka aplikasinya](https://kimipriabadi3.github.io/shopee-insight/)**

## Masalah yang dipecahkan

Banyak penjual dan admin toko masih merekap pesanan secara manual di spreadsheet. Prosesnya lama, rawan salah ketik, dan hasilnya sulit ditelusuri ketika ditanya "kok angkanya beda?". Perhitungan fee platform sering ditaksir kasar, sehingga omzet bersih yang dilaporkan tidak mencerminkan uang yang benar-benar masuk.

Shopee Insight mengambil berkas export apa adanya, mengenali kolomnya sendiri, menghitung potongan sesuai kesepakatan toko, dan memisahkan pesanan yang tidak boleh dihitung beserta alasannya. Hasil akhirnya satu berkas Excel yang siap dikirim ke atasan tanpa perlu dirapikan lagi.

## Fitur

| Fitur | Isinya |
| --- | --- |
| **Rekap penjualan otomatis** | Unggah `.xlsx`, `.xls`, atau `.csv`. Beberapa berkas sekaligus digabung, baris kembar antarberkas dihitung sekali. |
| **Deteksi kolom adaptif** | Kolom dikenali dari kamus alias bahasa Indonesia dan Inggris, dan setiap pemetaan bisa diperbaiki manual. |
| **Kalkulasi fee fleksibel** | Komisi persen, biaya layanan persen, dan biaya admin tetap per pesanan yang dibagi rata ke baris-baris di dalam pesanan itu. |
| **Aturan perhitungan** | Pesanan dibatalkan, pengembalian, dan belum dibayar dikecualikan secara bawaan, dan bisa diikutkan kapan saja. Filter periode tersedia. |
| **Analisis produk** | Qty, jumlah pesanan, harga rata-rata, porsi terhadap total omzet, dan arah penjualan 7 hari terakhir per SKU. |
| **Grafik visual** | Omzet harian, pola hari dalam seminggu, rekap bulanan, sepuluh produk teratas, dan konsentrasi omzet. |
| **Trend prediction** | Proyeksi 30 hari dari tren linier omzet harian yang disesuaikan dengan pola hari, lengkap dengan tingkat keyakinannya. |
| **Stock advisor** | Kecepatan jual per SKU, estimasi kebutuhan 30 hari, dan saran tambah stok, tahan stok, atau stabil. |
| **Kalender momen belanja** | Kampanye tanggal kembar, pekan gajian, dan hari raya dalam 90 hari ke depan, disertai produk yang laku di tanggal serupa sebelumnya. |
| **Analisis pembeli** | Pembeli terbesar, rata-rata nilai pesanan, dan perbandingan pembeli sekali beli dengan pembeli ulang. |
| **Laporan Excel** | Delapan lembar: Ringkasan, Pesanan Valid, Per Produk, Per Pembeli, Harian, Proyeksi, Stock Advisor, dan Dikecualikan. Lembar Ringkasan ikut mencatat pengaturan fee yang dipakai. |
| **Panduan bawaan** | Tombol "Cara pakai" di kanan atas berisi panduan langkah demi langkah di dalam aplikasi. |

Tersedia juga tema terang dan gelap, tampilan yang menyesuaikan layar kecil, dan tombol data demo untuk mencoba aplikasi tanpa berkas asli.

## Cara pakai

1. Buka Shopee Seller Centre, masuk ke **Pesanan Saya**, atur periode dan status, lalu klik **Export**. Unduh berkas `.xlsx` dari riwayat export.
2. Lepas berkas itu ke panel **Sumber data** di sebelah kiri aplikasi.
3. Isi **Biaya platform** sesuai kesepakatan tokomu. Angkanya tersimpan di browser untuk kunjungan berikutnya.
4. Periksa tab **Kolom dan log** kalau ada kolom yang salah terbaca, lalu pilih kolom yang benar.
5. Klik **Unduh laporan** untuk mendapatkan berkas Excel rekapnya.

Belum punya berkas export? Klik **Data demo** untuk memuat 120 hari data buatan.

### Kolom yang dibutuhkan

Wajib ada: **tanggal checkout**, **harga satuan**, dan **jumlah**. Kalau harga satuan tidak ada tetapi total harga produk ada, harga satuan dihitung dari total dibagi jumlah.

Opsional tapi berguna: nomor pesanan, status pesanan, nama pembeli, nama produk, dan SKU. Tanpa nomor pesanan, satu pesanan diperkirakan dari gabungan nama pembeli dan tanggal.

### Cara fee dihitung

```
fee baris   = omzet kotor baris x (komisi% + biaya layanan%) / 100
              + biaya admin per pesanan / jumlah baris dalam pesanan itu
omzet bersih = omzet kotor - fee
```

Biaya admin dibagi rata ke baris-baris dalam satu pesanan supaya total di tabel dan total di ringkasan selalu cocok.

### Cara proyeksi dihitung

Regresi kuadrat terkecil atas omzet bersih harian, lalu dikalikan indeks hari dalam seminggu yang diredam agar satu hari ramai tidak mendominasi. Aplikasi menampilkan tingkat keyakinan berdasarkan R kuadrat dan panjang data.

Proyeksi ini estimasi statistik, bukan jaminan penjualan. Perubahan harga, kampanye, dan pergerakan pasar tidak terbaca dari data historis saja. Tanggal hari raya di kalender momen belanja bersifat perkiraan dan perlu dicek ke kalender resmi.

## Privasi

Berkas dibaca langsung di browser dengan JavaScript. Tidak ada unggahan, tidak ada backend, tidak ada pelacakan. Menutup tab menghapus datanya. Yang tersimpan di `localStorage` hanya pengaturan fee dan pilihan tema.

Konsekuensinya, berkas yang berisi nama pembeli dan nilai pesanan bisa dianalisis tanpa minta izin ke siapa pun terlebih dahulu.

## Teknologi

HTML, CSS, dan JavaScript biasa. Tanpa tahap build, tanpa framework, tanpa dependensi npm.

- [SheetJS](https://sheetjs.com/) untuk membaca dan menulis berkas spreadsheet
- [Chart.js](https://www.chartjs.org/) untuk grafik
- [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans) dan [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) untuk tipografi
- Ikon digambar ulang mengikuti [Tabler Icons](https://tabler.io/icons) (MIT)

Keduanya dimuat lewat CDN, jadi aplikasi butuh koneksi saat pertama dibuka.

## Menjalankan secara lokal

```bash
git clone https://github.com/KimiPriabadi3/shopee-insight.git
cd shopee-insight
npx http-server . -p 8080
```

Lalu buka `http://127.0.0.1:8080`. Membuka `index.html` langsung lewat `file://` juga bisa, karena skripnya sengaja tidak memakai ES module.

## Struktur berkas

```
index.html              markup dan panduan bawaan
assets/css/style.css    token desain, komponen, tema terang dan gelap
assets/js/utils.js      format angka, tanggal, rupiah, toast
assets/js/parser.js     pembacaan berkas, deteksi kolom, klasifikasi status
assets/js/analytics.js  fee, agregasi, proyeksi, stock advisor, kalender
assets/js/charts.js     konfigurasi Chart.js yang mengikuti token tema
assets/js/exporter.js   penyusun laporan Excel
assets/js/demo.js       data contoh 120 hari
assets/js/app.js        state, render, dan seluruh interaksi
PRODUCT.md              catatan produk: pengguna, tujuan, batasan
DESIGN.md               sistem desain: warna, tipografi, bentuk, motion
```

## Latar belakang proyek

Proyek ini berasal dari tugas akhir mata kuliah **Fundamental of Artificial Intelligence**, dikerjakan oleh **Kelompok 8** dengan nama SmartSeller AI. Versi ini adalah pengembangan lanjutan dari prototipe tersebut menjadi aplikasi web yang berdiri sendiri.

Anggota kelompok: Adrian Rafi Pranoto, Afif Amri Hendratno, Bryant Riefsha Athallah, Muhammad Altaf Baihaqi Priabadi, Mutiara Salsabila Yusuf, dan Raihan Hakim Anwar.

Pengembangan dan pemeliharaan repositori ini oleh [Kim](https://github.com/KimiPriabadi3).

## Lisensi

[MIT](LICENSE).

Proyek independen. Tidak berafiliasi dengan, tidak disponsori oleh, dan tidak didukung oleh Shopee. Nama Shopee dipakai hanya untuk menjelaskan format berkas yang didukung.
