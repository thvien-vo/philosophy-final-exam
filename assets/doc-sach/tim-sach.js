// Tìm trong giáo trình: kho file và chỉ mục (IndexedDB của trình duyệt, không gửi đi đâu), so khớp, tìm mục chứa kết quả.
// Dùng cho cả trình đọc sách và ô tìm kiếm chung (Ctrl+K), nên không phụ thuộc giao diện trình đọc.
import { khoa, TU, tachTu } from './chu.js';

const url = p => new URL(p, import.meta.url).href;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const kep = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------------- kho trong trình duyệt ---------------- */
const KHOA = 'triet_book', CHIMUC = 'triet_index', BAN = 1; // BAN: tăng lên khi đổi cách tách chữ để lập lại chỉ mục
function kho(kieu, viec) {
  return new Promise((ok, loi) => {
    const r = indexedDB.open(KHOA, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('file');
    r.onerror = () => loi(r.error);
    r.onsuccess = () => {
      const db = r.result, t = db.transaction('file', kieu), q = viec(t.objectStore('file'));
      t.oncomplete = () => { db.close(); ok(q.result) };
      t.onerror = t.onabort = () => { db.close(); loi(t.error) };
    };
  });
}
export const docFile = () => kho('readonly', s => s.get(KHOA)).catch(() => null);
export const luuFile = v => kho('readwrite', s => { s.delete(CHIMUC); return s.put(v, KHOA) });
export const xoaFile = () => kho('readwrite', s => { s.delete(CHIMUC); return s.delete(KHOA) });

/* ---------------- quy đổi số trang, mục lục ---------------- */
export const pdfCua = (so, tin) => kep(so - 1 - tin.lech, 0, tin.n - 1);
// số trang của bản 2019 (mục lục, trích dẫn) -> trang PDF; bản khác số trang nhiều thì ước theo tỉ lệ
export const tu2019 = (so, tin) => tin.ban !== '2019' && Math.abs(tin.n - 249) > 30 ? kep(Math.round((so - 1) / 248 * (tin.n - 1)), 0, tin.n - 1) : pdfCua(so, tin);
let mucLuc = null;
export const napMucLuc = async () => mucLuc = mucLuc || await (await fetch(url('muc-luc.json'))).json();
export const cap = m => !m[1] ? 0 : m[1].split('.').length + (m[1].endsWith('*') ? 1 : 0);
export const soMuc = m => !m[1] ? (m[0] ? 'Chương ' + m[0] + '.' : '') : m[1].endsWith('*') ? '•' : m[1].split('.').pop() + '.';

/* ---------------- file đang dùng và chỉ mục của nó ---------------- */
let tep = null, cm = null, viec = null, tho = null, tien = null; // tho: worker đang chạy; tien: {xong, tong}
const dau = t => t.tin.name + '|' + t.blob.size + '|' + t.tin.n;
function bo() { if (tho) tho.terminate(); tho = viec = cm = tien = null }
/** trình đọc báo file đang mở (kể cả khi trình duyệt không cho lưu); null khi đã xóa file */
export function datTep(t) { if (!t || !tep || dau(t) !== dau(tep)) bo(); tep = t }
export async function coTep() {
  if (!tep) { const t = await docFile(); if (!tep && t) tep = t }
  return !!tep;
}
export const sanSang = () => !!cm;
export const tienDo = () => tien;
function lap(blob) {
  return new Promise((ok, loi) => {
    const w = tho = new Worker(url('lap-chi-muc.js'), { type: 'module' });
    const xong = () => { w.terminate(); if (tho === w) tho = null };
    w.onerror = e => { e.preventDefault(); xong(); loi(new Error(e.message || 'Không chạy được Web Worker')) };
    w.onmessage = e => {
      const d = e.data;
      if (d.tim === 'tien') { tien = { xong: d.xong, tong: d.tong }; document.dispatchEvent(new CustomEvent('chimuc', { detail: tien })) }
      else if (d.tim === 'xong') { xong(); ok(d) }
      else if (d.tim === 'loi') { xong(); loi(new Error(d.loi)) }
    };
    w.postMessage({ lap: blob });
  });
}
/** Có sẵn chỉ mục thì nạp, chưa có thì lập. Trả về false nếu chưa có file. Sự kiện "chimuc" trên document báo tiến độ. */
export async function chuanBi() {
  if (!await coTep()) return false;
  if (cm) return true;
  if (!viec) {
    const t = tep, v = viec = (async () => {
      await napMucLuc();
      let c = await kho('readonly', s => s.get(CHIMUC)).catch(() => null);
      if (!c || c.ban !== BAN || c.file !== dau(t)) {
        const r = await lap(t.blob);
        c = { ban: BAN, file: dau(t), trang: r.trang, ms: r.ms };
        if (tep === t) await kho('readwrite', s => s.put(c, CHIMUC)).catch(() => { }); // không lưu được thì lần sau lập lại
      }
      const x = await dung(c, t.tin);
      if (viec === v) { cm = x; tien = null }
    })();
    v.catch(() => { if (viec === v) { viec = null; tien = null } });
  }
  await viec; return true;
}

/* ---------------- nạp chỉ mục thành các mảng từ ---------------- */
// Thân của mọi trang xếp liền nhau (để thấy cả cụm vắt qua hai trang), rồi tới chú thích của từng trang.
async function dung(c, tin) {
  const W = [], T = [], S = [], E = [], tuDien = new Map(), P = [], dauT = new Uint32Array(c.trang.length + 1);
  let luc = performance.now();
  for (let f = 0; f < 2; f++) {
    for (let p = 0; p < c.trang.length; p++) {
      if (!f) dauT[p] = W.length;
      for (const m of c.trang[p][f].matchAll(TU)) {
        let w = tuDien.get(m[0]); if (w == null) tuDien.set(m[0], w = tuDien.size);
        W.push(w); T.push(p); S.push(m.index); E.push(m.index + m[0].length);
      }
      if (performance.now() - luc > 12) { await new Promise(r => setTimeout(r)); luc = performance.now() } // máy yếu: nhả luồng chính
    }
    if (!f) dauT[c.trang.length] = W.length;
  }
  const tu = [...tuDien.keys()];
  const x = { tin, chu: c.trang, ms: c.ms, W: Uint32Array.from(W), T: Uint16Array.from(T), S: Uint32Array.from(S), E: Uint32Array.from(E), than: dauT[c.trang.length], dauT, tu, K: {} };
  x.muc = dungMuc(x);
  return x;
}
const khoaTu = (x, boDau) => x.K[boDau] = x.K[boDau] || x.tu.map(t => khoa(t, boDau));
const cungDoan = (x, a, b) => b < x.W.length && (b < x.than || (a >= x.than && x.T[a] === x.T[b]));
const phan = (x, i) => i < x.than ? 0 : 1;

// chỗ bắt đầu thật của từng đề mục (vì một trang thường có đoạn cuối của mục trước rồi mới tới đề mục mới)
function dungMuc(x) {
  const K = khoaTu(x, true), la2019 = x.tin.ban === '2019', ra = []; let truoc = 0;
  for (const m of mucLuc) {
    const q = tachTu(m[2]).map(t => khoa(t, true)), p0 = tu2019(m[3], x.tin); let tot = -1, vua = -1;
    for (let d = 0; d <= (la2019 ? 0 : 25) && tot < 0; d++) for (const p of d ? [p0 + d, p0 - d] : [p0]) {
      if (p < 0 || p >= x.tin.n || tot >= 0) continue;
      for (let i = Math.max(truoc, x.dauT[p]); i < x.dauT[p + 1]; i++) {
        let n = 0; while (n < q.length && i + n < x.than && K[x.W[i + n]] === q[n]) n++;
        if (n < Math.min(5, q.length)) continue;   // tên trong sách có khi khác vài chữ ở cuối
        const s = x.chu[p][0], dong = s.slice(s.lastIndexOf('\n', x.S[i] - 1) + 1, x.S[i]), dauSo = /^\W*[\p{L}\p{N}]{1,4}[.)]\s*$/u.test(dong);
        if (!dauSo && (n < q.length || /[\p{L}\p{N}]/u.test(dong))) continue;
        const c = dauSo ? i - 1 : i, j = i + n - 1;
        if (n === q.length && /^[\s.:\d]*$/.test(x.chu[x.T[j]][0].slice(x.E[j]).match(/^[^\n]*/)[0])) { tot = c; break } // hết đề mục là hết dòng
        if (vua < 0) vua = c;
      }
    }
    const dungCho = tot >= 0 ? tot : vua;
    truoc = Math.max(truoc, dungCho >= 0 ? dungCho : x.dauT[p0]);
    ra.push(truoc);
  }
  return ra;
}
// chỉ số (trong mục lục) của mục nhỏ nhất chứa từ thứ i; -1: trước mục đầu tiên
function mucCua(x, i) {
  if (i >= x.than) i = x.dauT[x.T[i]];     // chú thích: theo mục đang đọc ở đầu trang
  let a = 0, b = x.muc.length; while (a < b) { const g = (a + b) >> 1; if (x.muc[g] <= i) a = g + 1; else b = g }
  return a - 1;
}

/* ---------------- tìm ---------------- */
/**
 * Trả về { kieu, kq, soTrang }.
 * kieu: 'ngan' (từ khóa quá ngắn) | 'cum' (khớp cả cụm) | 'tu' (không có nguyên cụm: mỗi kết quả là một trang có đủ các từ) | 'khong'.
 * goiY: khi 'khong', một phần của cụm mà sách có.
 * Mỗi kết quả: { p: trang PDF từ 0, a, b: từ đầu và từ cuối, o: [[từ đầu, từ cuối]…] các chỗ cần tô, them: các chỗ khớp khác trên trang, m: mục }.
 */
export function tim(q, boDau = true) {
  const x = cm, t = tachTu(q).map(s => khoa(s, boDau));
  if (t.join('').replace(/[^\p{L}\p{N}]/gu, '').length < 2) return { kieu: 'ngan', kq: [], soTrang: 0 };
  const K = khoaTu(x, boDau), co = f => Uint8Array.from(K, f), n = t.length, dung_ = t.map(s => co(k => k === s));
  const cum = F => {
    const kq = [];
    for (let i = 0; i < x.W.length; i++) {
      if (!F[0][x.W[i]] || !cungDoan(x, i, i + n - 1)) continue;
      let j = 1; while (j < n && F[j][x.W[i + j]]) j++;
      if (j === n) { kq.push({ p: x.T[i], a: i, b: i + n - 1, o: [[i, i + n - 1]] }); i += n - 1 }
    }
    return kq;
  };
  // đang gõ dở từ cuối ("điểm nú"): chấp nhận phần đầu của từ
  const cuoi = tachTu(q)[n - 1].toLowerCase(); // phân biệt dấu: so trên chữ gốc vì trong khóa dấu thanh nằm ở cuối
  const do_ = [...dung_.slice(0, -1), boDau ? co(k => k.startsWith(t[n - 1])) : Uint8Array.from(x.tu, k => k.toLowerCase().startsWith(cuoi))];
  let kieu = 'cum', kq = cum(dung_); if (!kq.length) kq = cum(do_);
  if (!kq.length && n > 1) { kieu = 'tu'; kq = duTu(x, dung_, t); if (!kq.length) kq = duTu(x, do_, t) }
  if (!kq.length) {                        // gợi ý phần dài nhất của cụm có trong sách
    const g = tachTu(q);
    for (let d = n - 1; d > 1; d--) for (let i = 0; i + d <= n; i++) { const c = g.slice(i, i + d).join(' '), r = tim(c, boDau); if (r.kieu === 'cum') return { kieu: 'khong', kq, soTrang: 0, goiY: c } }
    return { kieu: 'khong', kq, soTrang: 0 };
  }
  kq.sort((a, b) => a.p - b.p || a.a - b.a);
  for (const r of kq) r.m = mucCua(x, r.a);
  return { kieu, kq, soTrang: new Set(kq.map(r => r.p)).size };
}
function duTu(x, F0, t) {
  const F = F0.filter((_, i) => t.indexOf(t[i]) === i), kq = [], tren = new Map();
  for (let i = 0; i < x.W.length; i++) { const f = F.findIndex(g => g[x.W[i]]); if (f >= 0) { const p = x.T[i]; if (!tren.has(p)) tren.set(p, []); tren.get(p).push([i, f]) } }
  for (const [p, ds] of tren) {
    if (!F.every(g => ds.some(d => g[x.W[d[0]]]))) continue;
    let tot = null;                        // đoạn 20 từ có nhiều từ khóa khác nhau nhất
    for (let a = 0; a < ds.length; a++) {
      let b = a; while (b + 1 < ds.length && ds[b + 1][0] - ds[a][0] < 20 && phan(x, ds[b + 1][0]) === phan(x, ds[a][0])) b++;
      const s = new Set(ds.slice(a, b + 1).map(d => d[1])).size; if (!tot || s > tot.s) tot = { s, a, b };
    }
    const o = ds.slice(tot.a, tot.b + 1).map(d => [d[0], d[0]]);
    kq.push({ p, a: o[0][0], b: o[o.length - 1][0], o, them: ds.filter((_, i) => i < tot.a || i > tot.b).map(d => [d[0], d[0]]) });
  }
  return kq;
}

/* ---------------- trình bày kết quả ---------------- */
export const trangIn = p => p + 1 + cm.tin.lech;
const tenDayDu = m => (soMuc(m) && soMuc(m) !== '•' ? soMuc(m) + ' ' : '') + m[2];
/** { chuong, muc, nho }: tên chương, tên mục lớn (I, II…), tên mục nhỏ nhất */
export function noi(r) {
  if (r.m < 0) return { chuong: 'Phần đầu sách', muc: '', nho: 'Phần đầu sách' };
  const m = mucLuc[r.m]; let c = r.m, l = -1;
  for (let i = r.m; i >= 0; i--) { if (l < 0 && cap(mucLuc[i]) === 1) l = i; if (cap(mucLuc[i]) === 0) { c = i; break } }
  return { chuong: tenDayDu(mucLuc[c]), muc: l > c ? tenDayDu(mucLuc[l]) : '', nho: tenDayDu(m) };
}
/** đoạn chữ khoảng 20 từ quanh kết quả; từ khóa nằm trong thẻ mark */
export function doan(r, lop = '') {
  const x = cm, du = Math.max(4, Math.ceil((20 - (r.b - r.a + 1)) / 2)), mo = '<mark' + (lop ? ' class="' + lop + '"' : '') + '>';
  const cung = i => i >= 0 && i < x.W.length && phan(x, i) === phan(x, r.a) && (x.T[i] === x.T[r.a] || x.T[i] === x.T[r.b]);
  let a = r.a, b = r.b; while (a > r.a - du && cung(a - 1)) a--; while (b < r.b + du && cung(b + 1)) b++;
  const f = phan(x, a), chu = (i, d, e) => esc(x.chu[x.T[i]][f].slice(d, e).replace(/\u00ad/g, '').replace(/\s+/g, ' '));
  let h = cung(a - 1) ? '… ' : '';
  for (let i = a; i <= b; i++) {
    const o = r.o.find(y => i >= y[0] && i <= y[1]);
    h += (o && o[0] === i ? mo : '') + chu(i, x.S[i], x.E[i]) + (o && o[1] === i ? '</mark>' : '');
    if (i < b) h += x.T[i + 1] === x.T[i] ? chu(i, x.E[i], x.S[i + 1]) : ' ';
  }
  return h + (cung(b + 1) ? ' …' : chu(b, x.E[b], x.E[b] + 1));
}
/** các chỗ cần tô trên trang p: [{f: 0 thân | 1 chú thích, a, b: vị trí trong chuỗi chữ của trang, k: số thứ tự kết quả, hoặc -1}] */
export function choTo(kq, p) {
  const x = cm, ra = [];
  const them = (o, k) => { for (const [a, b] of o) { let i = a; while (i <= b && x.T[i] !== p) i++; let j = b; while (j >= i && x.T[j] !== p) j--; if (i <= j) ra.push({ f: phan(x, i), a: x.S[i], b: x.E[j], k }) } };
  kq.forEach((r, k) => { if (r.p === p || x.T[r.b] === p) { them(r.o, k); if (r.them) them(r.them, -1) } });
  return ra;
}
