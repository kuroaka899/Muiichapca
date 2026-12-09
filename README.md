# Muui

Web bypass skip link (Linkvertise, Work.ink, Lootlabs, LockR, AdMaven). Cepat dan tanpa ribet.
Made by Mujotz.

## Struktur
```
muui/
├─ public/
│  ├─ index.html     ← UI (HTML+CSS+JS satu file) + popup saluran WhatsApp & TikTok
│  ├─ logo.png       ← logo Muui
│  ├─ icon-192.png   ← icon (apple-touch-icon)
│  └─ favicon.png    ← favicon tab browser
├─ api/bypass.js     ← serverless function Vercel: POST /api/bypass
├─ lib/scraper.js    ← scraper asli (tidak diubah)
├─ server.js         ← server lokal tanpa Vercel
├─ vercel.json       ← maxDuration 60 detik
└─ package.json      ← dependency: cheerio
```

## Jalanin lokal
```
npm install
npm run local        # buka http://localhost:3000
```

## Deploy ke Vercel
1. Push folder ini ke GitHub.
2. Import di vercel.com → Framework: Other → Deploy. Selesai.

## API
`POST /api/bypass`  body: `{ "url": "https://...", "fresh": false }`
Balasan: `status`, `platform`, `result.final_url`, `engine.trace`, `error`.
`GET /api/bypass?detect=<url>` → cek platform saja.

## Edit popup
Link saluran WhatsApp dan TikTok ada di blok `<div class="pop" id="pop">` di `public/index.html`.
Popup muncul setiap web dibuka (bisa ditutup dengan tombol ✕, "Nanti aja deh", klik di luar kartu, atau Esc).
