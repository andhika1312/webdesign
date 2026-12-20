# Templateku by Nexora

Marketplace template desain. Gratis di Netlify: frontend statis + 1 Netlify Function + Netlify Blobs (database bawaan, tanpa akun lain).

## Struktur
public/index.html            -> seluruh UI (publik, kreator, pengelola)
netlify/functions/api.mjs    -> seluruh API (/api/*)
netlify.toml, package.json

## Deploy (WAJIB lewat Git atau CLI, drag-and-drop folder tidak membangun Functions)
1. Push folder ini ke repo GitHub.
2. Netlify > Add new site > Import from Git > pilih repo (build command kosong).
3. Site configuration > Environment variables, isi (lihat .env.example):
   AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, DISCORD_WEBHOOK_FILES, DISCORD_WEBHOOK_ORDERS
4. Deploy ulang. Buka /#login, masuk pakai ADMIN_EMAIL / ADMIN_PASSWORD untuk ke Dashboard Pengelola.

Discord webhook: Server Settings > Integrations > Webhooks > New Webhook > Copy URL.
Pakai channel privat khusus pengelola. FILES = tempat file template premium, ORDERS = notifikasi pesanan/report/penarikan.

## Alur
- Kreator daftar -> pengelola setujui -> kreator upload (file premium dikirim ke Discord, maks 8 MB; template gratis pakai tautan Canva/Drive).
- Pengelola setujui template -> tampil di marketplace.
- Pembeli isi data -> diarahkan ke Discord/WA -> bayar manual -> pengelola klik "Konfirmasi bayar" (saldo kreator bertambah) -> kirim file dari Discord ke email pembeli.
- Kreator ajukan penarikan (saldo berkurang, biaya admin tetap sama untuk semua) -> pengelola transfer lalu "Selesai" (atau "Tolak" = saldo kembali).
- Report pembeli masuk ke tab Laporan; pengelola bisa Warning / Bekukan / Banned.

## Catatan
- Uji lokal: npm i -g netlify-cli && npm i && netlify dev
- Database Blobs cocok untuk skala kecil-menengah. Jika ramai, pindah ke Supabase/Neon.
- Ganti kontak support di Dashboard Pengelola > Pengaturan.

## Logo
Ganti `public/logo.png` (tampilan web, avatar dan ikon embed Discord) dan `public/favicon.png` (64x64).

## Discord: tag kreator, tag staff, role otomatis
- Kreator wajib mengisi ID Discord saat mendaftar (angka 17-20 digit) dan harus sudah join server Nexora.
- Saat desain dipesan: pesan di Discord men-tag kreator (`<@id>`) dan role staff.
- Tag staff: buat role staff, aktifkan Developer Mode, klik kanan role > Copy Role ID, isi `DISCORD_ROLE_STAFF`.
- Role kreator otomatis saat disetujui (dicabut saat dibekukan/banned), butuh bot:
  1. discord.com/developers/applications > New Application > Bot > Reset Token (isi `DISCORD_BOT_TOKEN`).
  2. Undang bot ke server dengan izin "Manage Roles" (OAuth2 > URL Generator > scope `bot`).
  3. Di Server Settings > Roles, geser role bot DI ATAS role kreator, lalu isi `DISCORD_ROLE_CREATOR` dan `DISCORD_GUILD_ID`.
  Tanpa bot, semua fitur lain tetap jalan; pengelola memberi role manual.

## Notifikasi WhatsApp ke HP admin
Isi `WA_PHONE` (format 628xxx) lalu pilih penyedia:
- Fonnte (fonnte.com): daftar, sambungkan nomor pengirim, `WA_PROVIDER=fonnte`, `WA_TOKEN=<token>`.
- CallMeBot (gratis, untuk nomor pribadi): ikuti petunjuk di callmebot.com/blog/free-api-whatsapp-messages, `WA_PROVIDER=callmebot`, `WA_API_KEY=<apikey>`.
WA dikirim untuk: pesanan baru, report, penarikan, pendaftar kreator, dan template baru. Keduanya layanan pihak ketiga tidak resmi dari WhatsApp; cek batas kuota paket gratisnya.
