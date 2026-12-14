# Status pemulihan source TROY ERP Neon

**BELUM SIAP DEPLOY**. Cabang `recovery-from-vercel` hanya berisi sebagian file sumber yang berhasil dibaca utuh dari deployment Vercel lama. Jangan gabungkan ke `main` dan jangan hubungkan `main` ke Production sebelum source lengkap serta build dan pengujian berhasil.

## Ditemukan pada deployment lama

- Aplikasi Next.js dalam direktori `src/`.
- Halaman Marketplace Finance dan API Finance.
- Beberapa file besar, termasuk `src/components/marketplace-finance.jsx`, `src/app/api/finance/marketplace/route.js`, dan beberapa CSS/config, tidak dapat diekspor lengkap melalui konektor; respons terpotong.
- File-file yang sudah dipulihkan disimpan di cabang ini; tidak ada kredensial database atau environment variable yang sengaja disalin.

## Langkah keamanan

1. Dapatkan folder sumber asli dari mesin pembuat/developer/backup deployment.
2. Cocokkan source lengkap, termasuk `package.json`, CSS, routes, komponen, assets, config.
3. Uji build dan API di preview dahulu.
4. Baru lakukan penyambungan Git Vercel dan rilis Production dengan cara aman.

**Database Neon Production dan deployment Vercel aktif tidak diubah oleh langkah recovery ini.**
