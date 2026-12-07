# Animasi 3D: kenapa kapal 200.000 ton nggak tenggelam?

Skill Claude Code buat video pendek animasi 3D yang "dibedah": kapal kontainer dipotong di tengah, bagian
dalamnya kelihatan, dan gerakannya yang ngejelasin. Vertikal 1080x1920, 50 detik, buat YouTube Shorts, TikTok
sama Instagram Reels.

![Kapal 200.000 ton](out/cover.png)

Hasilnya: [`out/ship-phone.mp4`](out/ship-phone.mp4) (gambar aja, belum ada suara).

Ceritanya: kapal dibangun di depan kamera, dipadetin jadi satu kubus baja yang tenggelam, dibuka lagi jadi
lambung kosong yang ngapung, terus diisi muatan sampai garis muat dan dilubangin. Semua angka di layar datang
dari satu model (`model.mjs`), jadi kalau angkanya diubah, gambarnya ikut berubah.

## Yang dibutuhin

- [Claude Code](https://claude.com/claude-code)
- Node.js 22 atau lebih baru
- Google Chrome
- ffmpeg

Nggak perlu layanan berbayar buat render.

## Install

```bash
mkdir -p ~/.claude/skills && cp -R animasi-3d ~/.claude/skills/
```

Abis itu tinggal minta ke Claude, misalnya:

```text
Render video kapal dari skill animasi-3d.
```

```text
Pakai skill animasi-3d sebagai template, bikin versi pesawat: kenapa pesawat ratusan ton bisa terbang?
```

## Render manual

```bash
cd animasi-3d
npm install
node voice/provisional.mjs && node film/timeline.mjs && node build.mjs
node scripts/record.mjs --project .
```

Videonya keluar di `film/video.mp4`. Penjelasan tiap file ada di `SKILL.md`.

## Lisensi

MIT, lihat `LICENSE`. Folder `kit/` berisi kit gambar isometrik dari
[wheresryan22/anatomy](https://github.com/wheresryan22/anatomy) (MIT, `kit/LICENSE-anatomy`) dan film kit plus
`scripts/record.mjs` dari kitabedah (MIT, `kit/LICENSE-film-kit`).
