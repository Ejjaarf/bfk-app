// Mesin keputusan Boncos Fix Kit, disalin dari app (index.html v5.1.1) biar vonis di AI sama persis dengan vonis di app.
// Kalau logika di app berubah, file ini wajib ikut diubah.

export function num(v, isDec) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var s = String(v).trim().replace(/rp|%|x|×|\s/gi, '');
  if (s === '') return null;
  if (isDec) { var nd = parseFloat(s.replace(',', '.')); return isFinite(nd) ? nd : null; }
  if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{3}(\.|$)/.test(s)) s = s.replace(/\./g, '');
  var n = parseFloat(s);
  return isFinite(n) ? n : null;
}
export function has(n) { return n !== null && n !== undefined && isFinite(n); }
export function rp(n) { return has(n) ? 'Rp' + Math.round(n).toLocaleString('id-ID') : '–'; }
function int(n) { return has(n) ? Math.round(n).toLocaleString('id-ID') : '–'; }
function pct(n, d) { return has(n) ? (n * 100).toFixed(d == null ? 2 : d).replace('.', ',') + '%' : '–'; }
function xr(n) { return has(n) ? n.toFixed(2).replace('.', ',') + 'x' : '–'; }
function r2(n) { return has(n) ? Math.round(n * 100) / 100 : null; }

export var DEF_CALC = { mode: 'sales', harga: 97000, var: 5000, ops: 3500, profit: 50 };

export function calcOf(c) {
  c = Object.assign({}, DEF_CALC, c || {});
  var h = num(c.harga) || 0, v = num(c.var) || 0, o = num(c.ops) || 0, p = (num(c.profit, true) || 0) / 100;
  var margin = h - v - o, profit = margin * p, cpaMax = margin * (1 - p);
  var lead = c.mode === 'lead';
  var roasMin = !lead && cpaMax > 0 ? h / cpaMax : null;
  return { mode: c.mode, lead: lead, harga: h, margin: margin, profit: profit, cpaMax: cpaMax,
    roasMin: roasMin, roasTarget: has(roasMin) ? roasMin * 1.3 : null, be: !lead && margin > 0 ? h / margin : null };
}

/* ===== grup produk / batas per campaign ===== */
export function campKeys(c) { return c.parent && c.parent.length ? c.parent.concat([c.name]) : [c.name]; }
function hit(keys, s) { for (var i = 0; i < keys.length; i++) if (s.indexOf(keys[i]) > -1) return true; return false; }
function lc(s) { return String(s || '').trim().toLowerCase(); }
export function groups(S) { return (Array.isArray(S.groups) ? S.groups : []).filter(function (g) { return g && Array.isArray(g.camps); }); }
// cari grup buat satu nama (campaign / ad set / iklan). Cocok persis dulu, baru tanpa beda huruf besar-kecil.
export function groupFor(S, names) {
  var G = groups(S);
  var g = G.filter(function (x) { return hit(names, x.camps); })[0];
  if (g) return g;
  var low = names.map(lc);
  return G.filter(function (x) { return x.camps.some(function (n) { return low.indexOf(lc(n)) > -1; }); })[0] || null;
}
export function groupByName(S, name) { var n = lc(name); return groups(S).filter(function (g) { return lc(g.name) === n; })[0] || null; }
// cari induk campaign dari data yang udah di-import (buat nama ad set / iklan)
export function keysFromState(S, name) {
  var all = (S.camps || []).slice(), lv = S.lv || {};
  Object.keys(lv).forEach(function (k) { if (Array.isArray(lv[k])) all = all.concat(lv[k]); });
  var n = lc(name), out = [name];
  all.forEach(function (c) { if (lc(c.name) === n) campKeys(c).forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); }); });
  return out;
}
export function limitsFor(S, opt) {
  opt = opt || {};
  var g = null, how = 'utama';
  if (opt.grup) { g = groupByName(S, opt.grup); how = g ? 'grup' : 'utama_grup_gak_ketemu'; }
  if (!g && opt.names && opt.names.length) {
    var ks = [];
    opt.names.forEach(function (n) { if (n) keysFromState(S, n).forEach(function (k) { if (ks.indexOf(k) < 0) ks.push(k); }); });
    g = groupFor(S, ks);
    if (g) how = 'grup';
  }
  var src = g ? Object.assign({}, DEF_CALC, g.calc || S.calc) : Object.assign({}, DEF_CALC, S.calc || {});
  return { K: calcOf(src), group: g ? g.name : null, how: how, input: src };
}

/* ===== vonis campaign (sama dengan audit() di app) ===== */
function tier(v, steps) { for (var i = 0; i < steps.length; i++) if (steps[i][0](v)) return steps[i][1]; return 0; }
// r: { type, spend, cpm, ctr (persen), cpa, roas, conv, days }
export function audit(r, K) {
  var out = { scores: {}, health: null, status: 'TUNGGU DATA', diag: 'Data belum diisi.', reco: 'Lengkapi data campaign.', insight: '—' };
  var lead = r.type === 'lead';
  var F = num(r.spend), G = num(r.cpm), Hp = num(r.ctr, true), I = num(r.cpa), J = num(r.roas, true);
  var H = has(Hp) ? Hp / 100 : null;
  var Kc = K.cpaMax, L = K.roasMin, M = K.roasTarget;
  var sc = out.scores;
  sc.ctr = has(H) ? tier(H, [[function (x) { return x >= .02; }, 100], [function (x) { return x >= .015; }, 80], [function (x) { return x >= .01; }, 60], [function (x) { return x >= .007; }, 40], [function (x) { return x >= .005; }, 20]]) : null;
  sc.cpm = has(G) ? tier(G, [[function (x) { return x <= 30000; }, 100], [function (x) { return x <= 40000; }, 80], [function (x) { return x <= 50000; }, 60], [function (x) { return x <= 70000; }, 40], [function (x) { return x <= 90000; }, 20]]) : null;
  sc.cpa = (has(I) && I !== 0 && Kc > 0) ? tier(I, [[function (x) { return x <= Kc; }, 100], [function (x) { return x <= Kc * 1.2; }, 80], [function (x) { return x <= Kc * 1.5; }, 60], [function (x) { return x <= Kc * 2; }, 40], [function (x) { return x <= Kc * 3; }, 20]]) : null;
  sc.roas = (!lead && has(J) && J !== 0 && L > 0) ? tier(J, [[function (x) { return x >= L * 1.5; }, 100], [function (x) { return x >= L * 1.3; }, 80], [function (x) { return x >= L; }, 60], [function (x) { return x >= L * .7; }, 40], [function (x) { return x >= L * .5; }, 20]]) : null;
  if (lead) { if (has(sc.ctr) && has(sc.cpm) && has(sc.cpa)) out.health = Math.round(sc.ctr * .2 + sc.cpm * .1 + sc.cpa * .7); }
  else if (has(sc.ctr) && has(sc.cpm) && has(sc.cpa) && has(sc.roas)) out.health = Math.round(sc.ctr * .2 + sc.cpm * .1 + sc.cpa * .35 + sc.roas * .35);

  var missing = !F || !G || !H || (!lead && I > 0 && !has(J));
  var noConv = !missing && Kc > 0 && !(I > 0);
  var burned = noConv && F >= Kc * 2;
  if (burned) { sc.cpa = 0; if (!lead) sc.roas = 0; out.health = Math.round(sc.ctr * .2 + sc.cpm * .1); }
  var Iv = has(I) ? I : 0, Jv = has(J) ? J : 0;
  if (missing) out.status = 'TUNGGU DATA';
  else if (!(Kc > 0)) out.status = 'ISI KALKULATOR';
  else if (noConv) out.status = burned ? 'JANGAN SCALE' : 'TUNGGU DATA';
  else if (lead) out.status = (H < .01 || Iv > Kc) ? 'JANGAN SCALE' : 'SCALE';
  else {
    if (H < .01 || Iv > Kc || Jv < L) out.status = 'JANGAN SCALE';
    else if (Jv >= L && Jv < M) out.status = 'SCALE PELAN';
    else if (Jv >= M && Iv <= Kc) out.status = 'SCALE AGRESIF';
    else out.status = 'MONITOR';
  }
  var young = null;
  if (out.status === 'JANGAN SCALE' && !missing && Kc > 0 && !noConv && H >= .01) {
    var cvN = Math.round(has(num(r.conv)) ? num(r.conv) : (Iv > 0 ? F / Iv : 0)), dN = has(num(r.days)) ? num(r.days) : null;
    if (cvN < 3 && (dN == null || dN < 3) && F < Kc * 4) { young = { cv: cvN, d: dN }; out.status = 'MONITOR'; }
  }
  if (missing) {
    out.diag = 'Data belum lengkap.';
    out.reco = lead ? 'Lengkapi spend, CPM, CTR, dan CPL.' : 'Lengkapi spend, CPM, CTR, CPA, dan ROAS.';
  } else if (!(Kc > 0)) {
    out.diag = 'Kalkulator belum diisi, jadi batas CPA belum ada.'; out.reco = 'Isi Kalkulator dulu.';
  } else if (burned) {
    out.diag = 'Belum ada ' + (lead ? 'lead' : 'konversi') + ' padahal spend udah lewat 2× ' + (lead ? 'CPL' : 'CPA') + ' maksimal.';
    out.reco = 'Stop dulu. Cek tracking pixel, landing page, dan offer sebelum ganti creative.';
  } else if (noConv) {
    out.diag = 'Belum ada ' + (lead ? 'lead' : 'konversi') + ', tapi spend belum cukup buat dinilai.';
    out.reco = 'Biarin jalan sampai spend sekitar ' + rp(Kc * 2) + ' (2× ' + (lead ? 'CPL' : 'CPA') + ' maksimal) sebelum ambil keputusan.';
  } else if (young) {
    var yc = lead ? 'lead' : 'konversi', yl = lead ? 'CPL' : 'CPA';
    out.diag = 'Baru ' + int(young.cv) + ' ' + yc + (young.d ? ' dalam ' + young.d + ' hari' : '') + '. ' + (Iv > Kc ? yl + ' ' + rp(Iv) + ' masih di atas batas ' + rp(Kc) + ', tapi selisih 1 ' + yc + ' aja bisa ngubah angkanya jauh.' : 'ROAS masih di bawah minimal, tapi datanya belum cukup buat diputusin.');
    out.reco = 'Jangan scale, tapi jangan matiin dulu. Tunggu sampai 3 hari data, 3 ' + yc + ', atau spend ' + rp(Kc * 4) + ' (4× batas ' + yl + '). Kalau sampai situ masih di atas batas, baru stop.';
  } else if (lead) {
    if (H < .01) { out.diag = 'CTR rendah. Creative belum cukup kuat menarik lead.'; out.reco = 'Jangan scale. Test minimal 3 hook baru dan refresh creative.'; }
    else if (H < .015 && G > 50000) { out.diag = 'CTR rendah dan CPM mahal. Audience atau creative bermasalah.'; out.reco = 'Perbaiki audience dan creative sebelum scaling.'; }
    else if (Iv > Kc) { out.diag = 'CPL terlalu mahal. Biaya lead melebihi batas aman.'; out.reco = 'Optimasi targeting, funnel, atau kualitas lead buat nurunin CPL.'; }
    else { out.diag = 'Lead flow sehat. Campaign masih dalam batas aman.'; out.reco = 'Scale pelan sambil pantau kualitas lead.'; }
  } else {
    if (H < .01) { out.diag = 'CTR rendah. Creative belum cukup kuat narik perhatian.'; out.reco = 'Jangan scale. Ganti creative dan test minimal 3 hook baru sebelum nambah budget.'; }
    else if (H < .015 && G > 50000) { out.diag = 'CTR rendah dan CPM mahal. Audience atau creative bermasalah.'; out.reco = 'Perbaiki audience dan creative dulu sebelum scaling.'; }
    else if (Iv > Kc) { out.diag = 'CPA terlalu mahal. Biaya konversi melebihi batas aman.'; out.reco = 'Optimasi funnel, offer, atau landing page buat nurunin CPA.'; }
    else if (Jv < L) { out.diag = 'ROAS di bawah minimal. Campaign belum nyampe target profit.'; out.reco = 'Stop atau revisi strategi. Campaign belum profitable.'; }
    else if (Jv < M) { out.diag = 'ROAS udah lewat minimal tapi belum stabil di target.'; out.reco = 'Scale pelan: naikin budget 10–15% per hari sambil pantau CPA dan CTR.'; }
    else { out.diag = 'Profit tinggi. ROAS di atas target dan campaign sehat.'; out.reco = 'Scale agresif: naikin budget 20–30% per hari dan pertahankan creative yang menang.'; }
  }
  if (burned) out.insight = 'Belum ada konversi sama sekali. Pastikan pixel kebaca dulu sebelum nyalahin creative.';
  else if (noConv) out.insight = 'Belum bisa dinilai.';
  else if (young) out.insight = 'Data masih tipis, belum bisa diputusin stop atau lanjut.';
  else if (!missing && Kc > 0) {
    if (lead) out.insight = (Iv <= Kc && H >= .01) ? 'Gak ada masalah besar. CPL masih aman.' : H < .01 ? 'CTR: hook atau creative belum cukup kuat.' : G > 50000 ? 'CPM: audience atau relevansi iklan perlu dioptimasi.' : Iv > Kc ? 'CPL: biaya lead melebihi batas aman.' : 'Perlu optimasi lebih lanjut.';
    else out.insight = (Jv >= M && Iv <= Kc && H >= .01) ? 'Gak ada. Performa sehat dan siap di-scale.' : H < .01 ? 'CTR: hook atau creative belum cukup kuat.' : G > 50000 ? 'CPM: biaya impresi tinggi, cek audience dan relevansi iklan.' : Iv > Kc ? 'CPA: biaya konversi lewat batas dari Kalkulator.' : Jv < L ? 'ROAS: belum profitable, benerin bottleneck utama dulu.' : (Jv < M) ? 'ROAS belum stabil di target buat scale agresif.' : 'Perlu optimasi lebih lanjut.';
  }
  return out;
}

export var STATUS_LABEL = {
  'SCALE AGRESIF': 'Scale agresif', 'SCALE': 'Scale', 'SCALE PELAN': 'Scale pelan', 'MONITOR': 'Pantau',
  'JANGAN SCALE': 'Jangan scale', 'TUNGGU DATA': 'Tunggu data', 'ISI KALKULATOR': 'Isi kalkulator'
};
export function boleh(status) {
  if (status === 'SCALE AGRESIF') return { scale: true, naik_budget: '20–30% per hari', matikan: false };
  if (status === 'SCALE' || status === 'SCALE PELAN') return { scale: true, naik_budget: '10–15% per hari', matikan: false };
  if (status === 'MONITOR') return { scale: false, naik_budget: 'jangan', matikan: false };
  if (status === 'JANGAN SCALE') return { scale: false, naik_budget: 'jangan', matikan: 'boleh kalau datanya udah cukup (lihat diagnosa)' };
  return { scale: false, naik_budget: 'jangan', matikan: false };
}

/* ===== vonis creative / iklan (sama dengan adJudge() di app, tanpa pembanding median) ===== */
export function adJudge(a, K) {
  var cap = K.cpaMax, lead = a.type === 'lead', cl = lead ? 'CPL' : 'CPA', cv = lead ? 'lead' : 'konversi';
  if (!(cap > 0)) return { s: 'tunggu', why: 'Isi Kalkulator dulu.' };
  if (!has(a.conv)) return { s: 'tunggu', why: 'Data konversi buat iklan ini belum ada.' };
  var cpa = a.conv > 0 ? a.spend / a.conv : null, roas = has(a.value) && a.spend > 0 ? a.value / a.spend : null;
  if (a.conv === 0) {
    if (a.spend >= cap * 2) return { s: 'matikan', why: 'Belum ada ' + cv + ' padahal spend udah ' + (a.spend / cap).toFixed(1).replace('.', ',') + '× ' + cl + ' maksimal.' };
    if (a.spend >= cap) return { s: 'pantau', why: 'Spend udah lewat 1× ' + cl + ' maksimal, belum ada ' + cv + '. Kasih sampai 2× sebelum dimatiin.' };
    return { s: 'tunggu', why: 'Spend belum sampai 1× ' + cl + ' maksimal (' + rp(cap) + ').' };
  }
  var roasBad = !lead && has(roas) && K.roasMin > 0 && roas < K.roasMin;
  if (cpa > cap * 1.5 && a.spend >= cap * 2 && a.conv < 3 && a.spend < cap * 4) return { s: 'pantau', why: cl + ' ' + rp(cpa) + ' lewat 1,5× batas, tapi baru ' + int(a.conv) + ' ' + cv + '. Kasih sampai spend ' + rp(cap * 4) + ' sebelum dimatiin.' };
  if (cpa > cap * 1.5 && a.spend >= cap * 2) return { s: 'matikan', why: cl + ' ' + rp(cpa) + ', lebih dari 1,5× batas ' + rp(cap) + '.' };
  if (cpa > cap) return { s: 'pantau', why: cl + ' ' + rp(cpa) + ' masih di atas batas ' + rp(cap) + '.' };
  if (roasBad) return { s: 'pantau', why: 'ROAS ' + xr(roas) + ' di bawah minimal ' + xr(K.roasMin) + '.' };
  if (a.conv >= 3) return { s: 'menang', why: int(a.conv) + ' ' + cv + ' dengan ' + cl + ' ' + rp(cpa) + ', di bawah batas.' };
  return { s: 'lanjut', why: cl + ' aman, tapi baru ' + int(a.conv) + ' ' + cv + '. Biarin jalan sampai minimal 3.' };
}

/* ===== bedah funnel ===== */
export var FT_DEF = { ctr: 1, lpv: 70, atc: 10, ic: 50, lpvic: 5, buy: 30, lead: 10 };
export var FT_LABEL = { ctr: 'Tayangan → klik (CTR link)', lpv: 'Klik → landing page view', atc: 'Landing page → add to cart', ic: 'Add to cart → checkout', lpvic: 'Landing page → checkout', buy: 'Checkout → pembelian', lead: 'Landing page → lead', form: 'Klik → isi Instant Form' };
export var MIN_DEN = { impr: 1000, clicks: 50, lpv: 50, atc: 10, ic: 10 };
var STAGE_LABEL = { impr: 'Tayangan', clicks: 'Klik link', lpv: 'Landing page view', atc: 'Add to cart', ic: 'Checkout dimulai', conv: 'Pembelian' };
export var LEAK = {
  ctr: { t: 'Iklan kurang narik klik', act: 'Test 3 hook baru dengan visual berbeda. Pertahankan audience dulu biar hasil test-nya kebaca.' },
  lpv: { t: 'Banyak klik gak sampai ke halaman', act: 'Cek kecepatan LP di HP (target kebuka di bawah 3 detik), pastiin link langsung ke halaman final, dan cek breakdown placement.' },
  atc: { t: 'Pengunjung LP gak lanjut', act: 'Samain headline LP dengan hook iklan yang menang, perjelas offer di layar pertama, dan taruh tombol beli lebih awal.' },
  lpvic: { t: 'Pengunjung LP gak lanjut ke checkout', act: 'Samain headline LP dengan hook iklan yang menang, perjelas offer di layar pertama, dan taruh tombol beli lebih awal.' },
  ic: { t: 'Berhenti di keranjang', act: 'Tampilin harga final sejak awal, kurangi field yang gak wajib, dan tambahin jaminan atau bukti di dekat tombol checkout.' },
  buy: { t: 'Mulai checkout tapi gak bayar', act: 'Aktifin pembayaran otomatis (QRIS, VA, e-wallet) dan follow up WhatsApp buat order yang belum dibayar dalam 1 jam.' },
  form: { t: 'Yang buka form gak ngirim', act: 'Kurangi pertanyaan ke yang wajib aja, tulis di intro form apa yang didapet dan kapan dihubungi, lalu cek breakdown placement.' },
  lead: { t: 'Pengunjung LP gak isi form', act: 'Pangkas form ke 2–3 field, perjelas apa yang didapet setelah isi, dan taruh form lebih atas.' }
};
function tKey(a, b, lead, form) {
  var k = a + '>' + b;
  return { 'impr>clicks': 'ctr', 'clicks>lpv': 'lpv', 'lpv>atc': 'atc', 'atc>ic': 'ic', 'lpv>ic': 'lpvic', 'ic>conv': 'buy' }[k] || (lead && k === 'lpv>conv' ? 'lead' : form && k === 'clicks>conv' ? 'form' : null);
}
// t: { impr, clicks, lpv, atc, ic, conv } ; mode 'sales' | 'lead' | 'form'
export function funnelCalc(t, mode, ft) {
  var lead = mode === 'lead' || mode === 'form', form = mode === 'form';
  var FT = Object.assign({}, FT_DEF, ft || {}), st = ['impr', 'clicks'];
  if (has(t.lpv) && !form) st.push('lpv');
  if (!lead) { if (t.atc > 0) st.push('atc'); if (t.ic > 0) st.push('ic'); }
  st.push('conv');
  var stages = st.map(function (k) { return { k: k, label: k === 'conv' && lead ? 'Lead' : STAGE_LABEL[k], v: t[k] }; });
  var tr = [];
  for (var i = 1; i < stages.length; i++) {
    var a = stages[i - 1], b = stages[i], key = tKey(a.k, b.k, lead, form);
    var rate = a.v > 0 && has(b.v) ? b.v / a.v : null, target = key && has(FT[key]) && FT[key] > 0 ? FT[key] / 100 : null;
    var enough = a.v >= (MIN_DEN[a.k] || 10);
    var anomaly = has(rate) && rate > 1.05 && a.k !== 'impr';
    tr.push({ from: a, to: b, key: key, rate: rate, target: target, enough: enough, anomaly: anomaly, ratio: has(rate) && target ? rate / target : null });
  }
  var cand = tr.filter(function (x) { return x.enough && !x.anomaly && has(x.ratio) && x.ratio < .95; }).sort(function (a, b) { return a.ratio - b.ratio; });
  var worst = cand[0] || null, hint = null;
  if (!worst) {
    var hc = tr.filter(function (x) { var m = MIN_DEN[x.from.k] || 10; return !x.enough && !x.anomaly && has(x.ratio) && x.ratio < .95 && x.from.v >= Math.max(10, Math.ceil(m / 2)); }).sort(function (a, b) { return a.ratio - b.ratio; });
    hint = hc[0] || null;
  }
  var rows = tr.map(function (x) {
    return { tahap: x.key ? FT_LABEL[x.key] : x.from.label + ' → ' + x.to.label, dari: x.from.v, ke: x.to.v, rate: x.rate == null ? null : pct(x.rate, 1),
      patokan: x.target ? pct(x.target, 0) : null, data_cukup: x.enough, minimal_data: MIN_DEN[x.from.k] || 10,
      catatan: x.anomaly ? 'Angka tahap berikutnya lebih besar, kemungkinan tracking dobel atau beda atribusi.' : (x === worst ? 'BOCOR PALING PARAH' : x === hint ? 'Indikasi bocor (data belum cukup)' : '') };
  });
  var out = { tahapan: rows };
  if (worst) out.bocor = { tahap: FT_LABEL[worst.key], rate: pct(worst.rate, 1), patokan: pct(worst.target, 0), masalah: LEAK[worst.key].t, langkah: LEAK[worst.key].act };
  else if (hint) out.indikasi = { tahap: FT_LABEL[hint.key], rate: pct(hint.rate, 1), patokan: pct(hint.target, 0), masalah: LEAK[hint.key].t, langkah: LEAK[hint.key].act, catatan: 'Datanya belum cukup (butuh minimal ' + (MIN_DEN[hint.from.k] || 10) + ' ' + hint.from.label.toLowerCase() + '). Anggap tanda awal, jangan langsung ubah besar-besaran.' };
  else out.kesimpulan = tr.some(function (x) { return !x.enough; }) ? 'Belum ada tahap yang jelas bocor, tapi sebagian tahap datanya belum cukup buat dinilai.' : 'Semua tahap yang datanya cukup udah nyampe patokan.';
  return out;
}

/* ===== bentuk input → baris audit ===== */
// x: { spend, impressions, link_clicks, conversions, conversion_value, days, type, lpv, atc, ic }
export function rowFromRaw(x) {
  var sp = num(x.spend), im = num(x.impressions), cl = num(x.link_clicks), cv = num(x.conversions), va = num(x.conversion_value);
  var lead = x.type === 'lead';
  return {
    type: lead ? 'lead' : 'sales',
    spend: sp, cpm: im > 0 ? sp / im * 1000 : null, ctr: im > 0 && has(cl) ? cl / im * 100 : null,
    cpa: cv > 0 ? sp / cv : null, roas: !lead && sp > 0 && has(va) ? va / sp : null, conv: has(cv) ? cv : 0, days: num(x.days),
    impr: im, clicks: cl, value: va, lpv: num(x.lpv), atc: num(x.atc), ic: num(x.ic)
  };
}
// baris campaign hasil import di app → bentuk yang sama
export function rowFromState(c, S) {
  var m = c.m || {}, sp = num(c.spend) || 0;
  var cpm = num(c.cpm), ctr = num(c.ctr, true), cpa = num(c.cpa), ro = num(c.roas, true);
  var im = has(m.impr) ? m.impr : (cpm > 0 ? sp / cpm * 1000 : null);
  var cl = has(m.clicks) ? m.clicks : (has(ctr) && im ? im * ctr / 100 : null);
  var cv = has(m.conv) ? m.conv : (cpa > 0 ? sp / cpa : 0);
  var va = c.type === 'lead' ? null : (has(m.value) ? m.value : (has(ro) ? ro * sp : null));
  var days = null, D = S.daily;
  if (D && D.by && D.by[c.name]) days = D.by[c.name].filter(function (z) { return z && z.spend > 0; }).length;
  else if (c.src !== 'manual' && S.src && S.src.start) { var a = Date.parse(S.src.start), b = Date.parse(S.src.end || S.src.start); if (a && b) days = Math.round((b - a) / 864e5) + 1; }
  return { type: c.type === 'lead' ? 'lead' : 'sales', spend: sp, cpm: cpm, ctr: ctr, cpa: cpa, roas: ro, conv: cv, days: days,
    impr: im, clicks: cl, value: va, lpv: m.lpv, atc: m.atc, ic: m.ic };
}

export function limitsOut(L) {
  var K = L.K, lead = K.lead;
  return {
    grup: L.group || 'Kalkulator utama', mode: lead ? 'lead' : 'penjualan',
    harga: K.harga, margin: K.margin,
    [lead ? 'cpl_maksimal' : 'cpa_maksimal']: Math.round(K.cpaMax),
    roas_minimal: lead ? null : r2(K.roasMin), roas_target: lead ? null : r2(K.roasTarget), roas_balik_modal: lead ? null : r2(K.be),
    target_profit_persen: num(L.input.profit, true)
  };
}

export function metricsOut(r) {
  var lead = r.type === 'lead';
  return { spend: r.spend, impresi: r.impr, klik_link: r.clicks, ctr_link: has(num(r.ctr, true)) ? r2(num(r.ctr, true)) + '%' : null,
    cpm: has(r.cpm) ? Math.round(r.cpm) : null, [lead ? 'lead' : 'pembelian']: has(r.conv) ? r2(r.conv) : null,
    [lead ? 'cpl' : 'cpa']: has(num(r.cpa)) ? Math.round(num(r.cpa)) : null, roas: lead ? null : (has(num(r.roas, true)) ? r2(num(r.roas, true)) : null), hari: r.days };
}

export function verdict(r, L, ft) {
  var a = audit(r, L.K), out = {
    vonis: STATUS_LABEL[a.status] || a.status, kode: a.status, diagnosa: a.diag, rekomendasi: a.reco, sumber_masalah: a.insight,
    health_score: a.health, yang_boleh: boleh(a.status), batas_dipakai: limitsOut(L), angka_dinilai: metricsOut(r)
  };
  if (L.how === 'utama' && L.group == null) out.catatan_batas = 'Nama ini gak ketemu di grup produk mana pun di BFK, jadi pakai Kalkulator utama. Kalau produknya beda, minta user masukin campaign ini ke grup produk di BFK.';
  if (L.how === 'utama_grup_gak_ketemu') out.catatan_batas = 'Grup yang diminta gak ada di BFK, jadi pakai Kalkulator utama.';
  if (has(r.impr) && has(r.clicks) && (has(r.lpv) || r.atc > 0 || r.ic > 0)) {
    out.bedah_funnel = funnelCalc({ impr: r.impr, clicks: r.clicks, lpv: r.lpv, atc: r.atc, ic: r.ic, conv: r.conv }, r.type === 'lead' ? 'lead' : 'sales', ft);
  }
  return out;
}
