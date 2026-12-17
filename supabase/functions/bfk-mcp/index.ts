// Server MCP Boncos Fix Kit: ngasih aturan keputusan BFK ke AI milik user (Claude, dll).
// Cuma baca. Gak nyimpen dan gak pernah butuh token Meta user.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as E from './engine.js';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SB_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const sb = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'boncos-fix-kit', title: 'Boncos Fix Kit', version: '1.0.0' };

const INSTRUCTIONS = `Boncos Fix Kit (BFK) berisi aturan keputusan iklan Meta milik user: batas CPA/ROAS per produk dari Kalkulator BFK, syarat data minimum, dan vonis scale/pantau/stop.
Kapan pun user nanya soal matiin, scale, naikin budget, atau nilai campaign/ad set/iklan/creative Meta Ads:
1. Ambil angkanya. Kalau Meta Ads MCP tersedia, tarik spend, impressions, link clicks (bukan CTR semua klik), purchases atau leads, purchase value, landing page views, add to cart, checkout, dan jumlah hari ada spend. Kalau gak ada, pakai bfk_data (data yang terakhir di-import user ke BFK).
2. Panggil bfk_vonis untuk tiap campaign, ad set, atau iklan yang mau dinilai, dengan nama persis seperti di Meta.
3. Jawaban lu harus ngikutin vonis BFK. Jangan nyaranin scale atau naikin budget kalau yang_boleh.scale = false. Kalau lu punya pertimbangan lain, sebut vonis BFK dulu, baru jelasin pertimbangan lu sebagai catatan tambahan.
4. BFK cuma ngasih keputusan, gak ngubah iklan. Jangan ubah budget, status, atau creative di Meta tanpa persetujuan eksplisit user.
Pakai bahasa yang sama dengan user. Angka uang dalam Rupiah.`;

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const TOOLS = [
  {
    name: 'bfk_batas',
    title: 'Batas untung per produk',
    description: 'Ambil batas dari Kalkulator BFK user: CPA (atau CPL) maksimal, ROAS minimal, ROAS target, dan ROAS balik modal per grup produk, plus daftar campaign di tiap grup. Panggil ini sebelum menilai apakah CPA atau ROAS sebuah campaign aman. Isi campaign kalau mau tau batas yang dipakai untuk satu nama campaign/ad set/iklan.',
    inputSchema: { type: 'object', properties: { campaign: { type: 'string', description: 'Opsional. Nama campaign, ad set, atau iklan persis seperti di Meta.' } }, additionalProperties: false },
    annotations: { title: 'Batas untung per produk', ...RO }
  },
  {
    name: 'bfk_aturan',
    title: 'Aturan keputusan BFK',
    description: 'Ambil aturan keputusan BFK: kapan boleh scale, kapan harus pantau dulu, kapan stop, syarat data minimum sebelum menilai, patokan tiap tahap funnel, dan aturan menilai creative. Panggil ini sekali di awal obrolan soal performa iklan supaya jawaban lu gak keluar dari aturan user.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { title: 'Aturan keputusan BFK', ...RO }
  },
  {
    name: 'bfk_vonis',
    title: 'Vonis BFK untuk satu campaign',
    description: 'Hitung vonis BFK (Scale agresif / Scale pelan / Pantau / Jangan scale / Tunggu data) untuk satu campaign, ad set, atau iklan dari angka mentah, pakai batas produk user. Kalau angka funnel (lpv, atc, ic) diisi, sekalian dapet bedah funnel: tahap mana yang bocor dan langkah perbaikannya. Ambil angkanya dari Meta Ads MCP untuk periode yang sama.',
    inputSchema: {
      type: 'object',
      properties: {
        nama: { type: 'string', description: 'Nama campaign, ad set, atau iklan persis seperti di Meta. Dipakai buat nyari grup produk di BFK.' },
        level: { type: 'string', enum: ['campaign', 'adset', 'ad'], description: 'Level yang dinilai. Untuk iklan/creative pakai ad.' },
        campaign_induk: { type: 'string', description: 'Opsional, buat ad set atau iklan: nama campaign induknya. Membantu nyari grup produk yang benar.' },
        grup: { type: 'string', description: 'Opsional. Paksa pakai batas grup produk BFK dengan nama ini.' },
        tipe: { type: 'string', enum: ['sales', 'lead'], description: 'sales kalau hasilnya pembelian, lead kalau hasilnya lead. Default ikut mode grup produknya.' },
        spend: { type: 'number', description: 'Total biaya dalam Rupiah.' },
        impressions: { type: 'number', description: 'Total tayangan.' },
        link_clicks: { type: 'number', description: 'Klik link (link_click / inline link clicks), bukan semua klik.' },
        conversions: { type: 'number', description: 'Jumlah pembelian (atau lead kalau tipe lead).' },
        conversion_value: { type: 'number', description: 'Nilai pembelian dalam Rupiah. Kosongkan untuk lead.' },
        days: { type: 'number', description: 'Jumlah hari yang ada spend di periode ini.' },
        lpv: { type: 'number', description: 'Opsional. Landing page views.' },
        atc: { type: 'number', description: 'Opsional. Add to cart.' },
        ic: { type: 'number', description: 'Opsional. Checkout dimulai.' },
        periode: { type: 'string', description: 'Opsional. Periode datanya, misalnya 14–17 Des 2026.' }
      },
      required: ['nama', 'spend', 'impressions', 'link_clicks', 'conversions'],
      additionalProperties: false
    },
    annotations: { title: 'Vonis BFK', ...RO }
  },
  {
    name: 'bfk_data',
    title: 'Data iklan yang udah di-import ke BFK',
    description: 'Ambil data campaign, ad set, atau iklan yang terakhir di-import user ke app BFK, lengkap dengan vonis BFK tiap baris. Pakai ini kalau Meta Ads MCP gak tersambung, atau kalau user nanya soal data yang ada di BFK. Datanya gak live: sebut periodenya ke user.',
    inputSchema: {
      type: 'object',
      properties: {
        level: { type: 'string', enum: ['campaign', 'adset', 'ad'], description: 'Default: level yang di-import.' },
        cari: { type: 'string', description: 'Opsional. Saring nama yang mengandung teks ini.' },
        grup: { type: 'string', description: 'Opsional. Cuma tampilkan yang masuk grup produk ini.' },
        limit: { type: 'number', description: 'Maksimal baris, default 30, paling banyak 100.' }
      },
      additionalProperties: false
    },
    annotations: { title: 'Data di BFK', ...RO }
  }
];

/* ===== util ===== */
async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
}
function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...extra } });
}
function rpcErr(id: unknown, code: number, message: string) { return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }; }
function text(obj: unknown, isError = false) {
  return { content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 1) }], ...(isError ? { isError: true } : {}) };
}
function keyFrom(req: Request, url: URL) {
  const parts = url.pathname.split('/').filter(Boolean);
  const i = parts.indexOf('bfk-mcp');
  const p = i > -1 ? parts[i + 1] : null;
  if (p && /^[A-Za-z0-9_-]{20,}$/.test(p)) return p;
  const q = url.searchParams.get('k');
  if (q) return q;
  const h = req.headers.get('x-api-key') || req.headers.get('x-bfk-key');
  return h || null;
}

/* ===== akses ===== */
type Ctx = { userId: string; keyId: string };
async function resolve(key: string | null): Promise<Ctx | { error: string }> {
  if (!key) return { error: 'Kunci BFK gak ada di URL connector. Salin ulang URL dari menu Sambung ke AI di app.ejjaarf.com.' };
  const h = await sha256(key);
  const { data: row } = await sb.from('mcp_keys').select('id,user_id,revoked_at,calls').eq('key_hash', h).maybeSingle();
  if (!row || row.revoked_at) return { error: 'Kunci BFK gak valid atau udah dicabut. Bikin kunci baru di menu Sambung ke AI di app.ejjaarf.com, lalu ganti URL connector-nya.' };
  const { data: u } = await sb.auth.admin.getUserById(row.user_id);
  const email = (u?.user?.email || '').toLowerCase();
  const { data: b } = await sb.from('buyers').select('status').eq('email', email).maybeSingle();
  if (!b || b.status !== 'active') return { error: 'Akses BFK untuk akun ini gak aktif.' };
  sb.from('mcp_keys').update({ last_used_at: new Date().toISOString(), calls: (row.calls || 0) + 1 }).eq('id', row.id).then(() => {});
  return { userId: row.user_id, keyId: row.id };
}
async function loadState(userId: string) {
  const { data } = await sb.from('app_state').select('data,updated_at').eq('user_id', userId).maybeSingle();
  if (!data || !data.data) return null;
  const S = data.data;
  if (S.meta) S.meta.token = null; // jaga-jaga, token Meta gak pernah ikut keluar
  S.__updated = data.updated_at;
  return S;
}

/* ===== tools ===== */
function toolBatas(S: any, args: any) {
  const out: any = { utama: E.limitsOut(E.limitsFor({ calc: S.calc }, {})) };
  out.grup_produk = E.groups(S).map((g: any) => ({ ...E.limitsOut({ K: E.calcOf(g.calc || S.calc), group: g.name, how: 'grup', input: Object.assign({}, E.DEF_CALC, g.calc || S.calc) }), campaign: g.camps }));
  if (args && args.campaign) {
    const L = E.limitsFor(S, { names: [args.campaign] });
    out.untuk_campaign = { nama: args.campaign, ...E.limitsOut(L), ...(L.group ? {} : { catatan: 'Nama ini gak ketemu di grup produk mana pun, jadi pakai Kalkulator utama.' }) };
  }
  out.cara_baca = 'CPA di bawah cpa_maksimal = masih untung sesuai target profit. ROAS di bawah roas_balik_modal = rugi. Batas ini dihitung dari harga, biaya produk, dan target profit yang diisi user di Kalkulator BFK.';
  return out;
}
function toolAturan(S: any) {
  const ft = Object.assign({}, E.FT_DEF, S.ft || {});
  return {
    prinsip: 'Keputusan diambil dari batas untung produk user, bukan dari patokan umum. Kalau datanya belum cukup, jawabannya pantau, bukan stop atau scale.',
    vonis_campaign: [
      'Belum ada konversi dan spend < 2× CPA maksimal → Tunggu data. Jangan matiin.',
      'Belum ada konversi dan spend ≥ 2× CPA maksimal → Stop dulu, cek tracking pixel, landing page, dan offer sebelum ganti creative.',
      'CTR link < 1% → Jangan scale. Ganti creative, test minimal 3 hook baru.',
      'CPA > CPA maksimal atau ROAS < ROAS minimal → Jangan scale.',
      'Pengecualian data tipis: kalau konversi < 3, hari < 3, dan spend < 4× CPA maksimal → Pantau. Jangan scale, tapi jangan matiin dulu.',
      'ROAS ≥ minimal tapi < target (minimal × 1,3) → Scale pelan, naikin budget 10–15% per hari.',
      'ROAS ≥ target dan CPA ≤ maksimal → Scale agresif, naikin budget 20–30% per hari.',
      'Lead: CTR link ≥ 1% dan CPL ≤ CPL maksimal → Scale pelan sambil pantau kualitas lead.'
    ],
    vonis_tren_harian: [
      'ROAS gabungan periode < 1 → Pause segera, iklan rugi.',
      'ROAS 2 hari terakhir turun lebih dari 40% dibanding hari-hari sebelumnya → Stop dan audit ad set yang bermasalah.',
      'CPA periode > 1,2× CPA maksimal → Stop dan audit (audience, creative fatigue).'
    ],
    vonis_creative: [
      'Belum ada konversi, spend ≥ 2× CPA maksimal → Matikan.',
      'Belum ada konversi, spend ≥ 1× CPA maksimal → Pantau sampai 2×.',
      'CPA > 1,5× batas dan spend ≥ 2× batas → Matikan, kecuali konversi < 3 dan spend < 4× batas (Pantau dulu).',
      'CPA di atas batas atau ROAS di bawah minimal → Pantau.',
      'Konversi ≥ 3 dan CPA di bawah batas → Menang.'
    ],
    syarat_data_minimum: { tayangan_sebelum_nilai_ctr: E.MIN_DEN.impr, klik_sebelum_nilai_lpv: E.MIN_DEN.clicks, lpv_sebelum_nilai_lp: E.MIN_DEN.lpv, atc_sebelum_nilai_checkout: E.MIN_DEN.atc, checkout_sebelum_nilai_pembayaran: E.MIN_DEN.ic },
    patokan_funnel_user: Object.keys(E.FT_LABEL).filter((k) => ft[k] != null).map((k) => ({ tahap: (E.FT_LABEL as any)[k], patokan_persen: ft[k] })),
    batasan: 'BFK cuma baca data dan ngasih keputusan. Semua perubahan di Meta (budget, status, creative) harus disetujui user.'
  };
}
function toolVonis(S: any, a: any) {
  const names = [a.nama, a.campaign_induk].filter(Boolean);
  const L = E.limitsFor(S, { names, grup: a.grup });
  const type = a.tipe || (L.K.lead ? 'lead' : 'sales');
  const r = E.rowFromRaw({ ...a, type });
  const out: any = { nama: a.nama, level: a.level || 'campaign', ...(a.periode ? { periode: a.periode } : {}), ...E.verdict(r, L, S.ft) };
  if (a.level === 'ad' || a.level === 'adset') {
    const j = E.adJudge({ type, spend: r.spend, conv: r.conv, value: r.value }, L.K);
    out.vonis_creative = { status: j.s, alasan: j.why };
  }
  out.aturan_jawab = 'Ikuti vonis ini di jawaban lu. Kalau yang_boleh.scale = false, jangan nyaranin naikin budget.';
  return out;
}
function toolData(S: any, a: any) {
  const base = (S.src && S.src.level) || 'campaign';
  const lv = a.level || base;
  let list: any[] = lv === base ? (S.camps || []) : ((S.lv && S.lv[lv]) || []);
  if (!list.length) return { kosong: true, pesan: lv === base ? 'Belum ada data yang di-import ke BFK.' : 'Data level ' + lv + ' belum ada. Minta user import ulang sekali dari Meta di app BFK.' };
  if (a.cari) { const q = String(a.cari).toLowerCase(); list = list.filter((c) => E.campKeys(c).some((k: string) => k.toLowerCase().includes(q))); }
  if (a.grup) { const g = E.groupByName(S, a.grup); if (!g) return { error: 'Grup "' + a.grup + '" gak ada di BFK.', grup_yang_ada: E.groups(S).map((x: any) => x.name) }; list = list.filter((c) => E.campKeys(c).some((k: string) => g.camps.includes(k))); }
  const lim = Math.min(100, Math.max(1, Number(a.limit) || 30));
  list = list.slice().sort((x, y) => (E.num(y.spend) || 0) - (E.num(x.spend) || 0)).slice(0, lim);
  const rows = list.map((c) => {
    const L = E.limitsFor(S, { names: E.campKeys(c) });
    const r = E.rowFromState(c, S), au = E.audit(r, L.K);
    const row: any = { nama: c.name, ...(c.parent ? { campaign_induk: c.parent } : {}), grup: L.group || 'Kalkulator utama', ...E.metricsOut(r), vonis: (E.STATUS_LABEL as any)[au.status], diagnosa: au.diag, rekomendasi: au.reco };
    if (has3(r)) row.funnel = { lpv: r.lpv, atc: r.atc, ic: r.ic };
    return row;
  });
  return { sumber: (S.src && S.src.fname) || 'input manual', periode: S.src ? (S.src.start + ' s/d ' + S.src.end) : null, terakhir_sync: S.__updated, level: lv, catatan: 'Ini data terakhir yang di-import ke BFK, bukan data live.', baris: rows };
}
function has3(r: any) { return E.has(r.lpv) || E.has(r.atc) || E.has(r.ic); }

async function callTool(ctx: Ctx, name: string, args: any) {
  const S = await loadState(ctx.userId);
  if (!S) return text('Data BFK user belum ke-sync. Minta user buka app.ejjaarf.com sekali dalam keadaan login, isi Kalkulator, lalu coba lagi.', true);
  switch (name) {
    case 'bfk_batas': return text(toolBatas(S, args));
    case 'bfk_aturan': return text(toolAturan(S));
    case 'bfk_vonis': {
      for (const k of ['spend', 'impressions', 'link_clicks', 'conversions']) if (!E.has(E.num(args?.[k]))) return text('Angka ' + k + ' wajib diisi (angka, bukan teks).', true);
      return text(toolVonis(S, args));
    }
    case 'bfk_data': return text(toolData(S, args || {}));
    default: return null;
  }
}

/* ===== MCP (Streamable HTTP, tanpa sesi) ===== */
async function handle(msg: any, ctx: Ctx | { error: string }) {
  const id = msg && msg.id;
  const isReq = msg && msg.jsonrpc === '2.0' && typeof msg.method === 'string' && id !== undefined && id !== null;
  if (!isReq) return null; // notifikasi / respons: gak dibalas
  if ('error' in ctx) return rpcErr(id, -32001, ctx.error);
  switch (msg.method) {
    case 'initialize': {
      const want = msg.params?.protocolVersion;
      return { jsonrpc: '2.0', id, result: { protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[1], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS } };
    }
    case 'ping': return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list': return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    case 'tools/call': {
      try {
        const r = await callTool(ctx, msg.params?.name, msg.params?.arguments || {});
        if (!r) return rpcErr(id, -32602, 'Tool gak dikenal: ' + msg.params?.name);
        return { jsonrpc: '2.0', id, result: r };
      } catch (e) {
        console.error(e);
        return { jsonrpc: '2.0', id, result: text('Ada error di server BFK. Coba lagi sebentar.', true) };
      }
    }
    case 'resources/list': return { jsonrpc: '2.0', id, result: { resources: [] } };
    case 'prompts/list': return { jsonrpc: '2.0', id, result: { prompts: [] } };
    default: return rpcErr(id, -32601, 'Method gak didukung: ' + msg.method);
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': '*' } });
  if (url.pathname.includes('/.well-known/')) return json({ error: 'not_found' }, 404);
  if (req.method === 'GET') return new Response('Boncos Fix Kit MCP server. Pakai URL ini sebagai custom connector di Claude.', { status: 405, headers: { Allow: 'POST', 'Content-Type': 'text/plain; charset=utf-8' } });
  if (req.method === 'DELETE') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  if (req.method !== 'POST') return new Response(null, { status: 405 });

  let body: any;
  try { body = await req.json(); } catch { return json(rpcErr(null, -32700, 'JSON gak valid.'), 400); }
  const ctx = await resolve(keyFrom(req, url));
  if (Array.isArray(body)) {
    const outs = (await Promise.all(body.map((m) => handle(m, ctx)))).filter(Boolean);
    return outs.length ? json(outs) : new Response(null, { status: 202 });
  }
  const out = await handle(body, ctx);
  return out ? json(out) : new Response(null, { status: 202 });
});
