# TROY ERP Neon

Repository khusus untuk kode aplikasi **TROY ERP Neon** (Next.js).

## Status migrasi

Repository ini disiapkan sebagai tujuan migrasi kode website `troy-erp-neon.vercel.app`. Kode aplikasi Production **belum dipindahkan** ke repository ini. Jangan menghubungkan repository kosong/parsial ini ke deployment Production sebelum seluruh kode diperoleh, dijalankan, dan diuji.

## Basis data

Database Production berada pada project Neon `ERP - TROY x GGM` di organisasi baru. Konfigurasi `DATABASE_URL` harus disimpan sebagai environment variable di Vercel; jangan menaruh kredensial di Git.

## Aturan keuangan

- Marketplace Finance dan Laba Rugi menggunakan **Bulan Pesanan Dibuat**.
- Settlement & Income menampilkan informasi **Bulan Pencairan**.
- Refund, penyesuaian, serta biaya admin dan layanan harus ditampilkan terperinci dan tanpa penghitungan ganda.
- Penyesuaian yang belum cocok dengan pesanan tetap **Perlu Verifikasi**.

## Langkah migrasi sebelum deploy

1. Pulihkan semua file sumber Next.js dari proyek yang menghasilkan deployment aktif, termasuk API, komponen, style, dependensi, konfigurasi, dan aset.
2. Pastikan kode yang dipulihkan cocok dengan versi website Production; jangan mengasumsikan file hasil build cukup menjadi source.
3. Jalankan build dan tes API/halaman Finance di lingkungan terpisah.
4. Hubungkan Git repository ini ke project Vercel lama hanya setelah pemeriksaan lengkap.
5. Verifikasi bahwa koneksi database dan tabel keuangan tidak berubah.
