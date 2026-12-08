# RIZZ — Personal Blog

Website blog dengan tampilan white liquid-glass, Supabase Auth (anonymous), Database, Storage, dan deployment Vercel.

## 1. Buat project Supabase
1. Buat project di https://supabase.com/dashboard
2. Buka **Project Settings → API**.
3. Salin Project URL dan anon/public key (jangan gunakan service_role key).
4. Buka **Authentication → Sign In / Providers** lalu aktifkan **Anonymous Sign-Ins**.
5. Buka **SQL Editor**, tempel seluruh isi `supabase.sql`, lalu jalankan.

## 2. Konfigurasi website
Buka `config.js`, isi:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Gunakan anon/publishable key saja. Jangan pernah memasukkan `service_role` key ke frontend.

## 3. Deploy ke Vercel
1. Upload folder project ini ke repository GitHub.
2. Masuk ke https://vercel.com dan pilih **Add New → Project**.
3. Import repository tersebut.
4. Framework preset: **Other**. Build command dan output directory bisa dikosongkan karena ini website statis.
5. Klik Deploy.

## 4. Klaim owner pertama
Setelah deployment aktif, orang pertama yang membuka website dan berhasil membuat sesi anonim akan mengklaim owner secara permanen. Buka website pertama kali menggunakan browser/perangkat yang memang akan dipakai sebagai admin.

## PENTING: batasan sistem klaim pertama
- Klaim owner tidak dapat di-reset melalui UI.
- Identitas owner pada versi ini adalah sesi Supabase Anonymous Auth di browser tersebut. Jangan hapus data situs, logout, atau pindah browser/perangkat sebelum menyiapkan metode pemulihan.
- Siapa pun yang lebih dulu membuka website setelah database disiapkan bisa menjadi owner. Karena itu, deploy dan tes dulu pada URL privat/preview, lalu umumkan URL produksi saat siap. Jangan bagikan URL sebelum owner mengklaimnya.
- Untuk produksi yang benar-benar tahan kehilangan perangkat, sebaiknya owner anonim ditautkan ke email/password atau OAuth. Versi starter ini belum menyediakan proses pemulihan akun.
- Foto di bucket bersifat publik agar pengunjung bisa melihat gambar. Upload dan penghapusan tetap dibatasi oleh RLS untuk owner.
- Jangan pernah memasukkan Supabase `service_role` key ke `config.js`.
