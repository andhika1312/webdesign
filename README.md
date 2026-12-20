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
