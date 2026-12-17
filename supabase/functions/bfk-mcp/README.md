# bfk-mcp

Server MCP Boncos Fix Kit (Supabase Edge Function, `verify_jwt = false`).

- URL: `https://ggjdalczfltnloqioebd.supabase.co/functions/v1/bfk-mcp/<kunci>`
- Kunci dibikin user di halaman **Sambung ke AI** di app. Yang disimpan cuma hash SHA-256 di tabel `mcp_keys`.
- Tools: `bfk_batas`, `bfk_aturan`, `bfk_vonis`, `bfk_data`. Semuanya cuma baca.
- `engine.js` itu salinan logika `audit()`, `adJudge()`, `calcOf()`, dan `funnelCalc()` dari `index.html`. **Kalau logika di app berubah, file ini wajib ikut diubah lalu deploy ulang.**
