// Tách và chuẩn hóa chữ của một trang PDF. Dùng chung cho Web Worker lập chỉ mục và cho việc tô vàng,
// để vị trí từng từ trong chỉ mục luôn khớp với vị trí từng từ trên trang.

/* ---------------- âm tiết tiếng Việt ---------------- */
const AM = new RegExp('^(?:ngh|ng|nh|gh|gi|kh|ph|qu|th|tr|ch|[bcdđghklmnprstvx])?(?:' +
  'oai|oao|oay|oeo|iêu|yêu|uây|uôi|uya|uyê|uyu|ươi|ươu|ai|ao|au|ay|âu|ây|eo|êu|ia|iê|iu|oa|oă|oe|oi|oo|ôi|ơi|ua|uâ|uê|ui|uô|uơ|uy|ưa|ưi|ươ|ưu|yê|[aăâeêioôơuưy]' +
  ')(?:ng|nh|ch|[cmnpt])?$');
const THANH = /[\u0300\u0301\u0303\u0309\u0323]/g, THANH0 = /[\u0300\u0301\u0303\u0309\u0323]/;
const bot = s => s.toLowerCase().normalize('NFD').replace(THANH, '').normalize('NFC');
const laAm = s => AM.test(bot(s));
// hai mẩu đứng cạnh nhau có phải là một từ bị chèn khoảng trắng: "x ã", "đi ểm", "củ a"
const MO = /^[aăâeêioôơuưy]/, CUOI = /[aăâeêioôơuưy]$/;
const THUC = new Set('a ạ á à ai ái am ám an án ang anh ánh ảnh ao áo ảo áp át ác ác ách ăn âm ấm ầm ẩm ân ấn ẩn âu ấu ẩu ấy ậy em én ép e ì ỉ i ít ích ỉa in im ít ở ô ồ ổ ốc ổn ồn ông ống ôm ốm ôn ôi ơi ơn ớt u ù ủ ú ủa ung úng ủng uy ủy úy uỷ uốn uống ừ ư ưa ưu ứ ứng ức ước ướt ưng ướp ương y ý ỷ ỳ yên yếu yêu yết yến oan oán oai oanh'.normalize('NFC').split(' '));
function biTach(a, b) {
  if (!laAm(a + b)) return false;
  if (!laAm(a) || !laAm(b)) return true;
  const y = b.toLowerCase();
  return CUOI.test(bot(a)) && MO.test(bot(b)) && (THANH0.test(a.normalize('NFD')) ? /^[aiuoy]$/.test(y) && !THANH0.test(y.normalize('NFD')) && y !== 'y' && a !== a.toUpperCase() : !THUC.has(y));
}
// "làtrong" -> 2: chỗ tách một chữ thường bị dính thành hai âm tiết (0: không dính). Âm tiết có c, ch, p, t ở cuối phải mang thanh sắc hoặc nặng.
const tron = s => laAm(s) && (!/(?:[cpt]|ch)$/.test(s) || /[\u0301\u0323]/.test(s.normalize('NFD')));
function biDinh(s) {
  if (s.length < 4 || s !== s.toLowerCase() || laAm(s) || /^lôg/.test(s)) return 0;
  for (let k = s.length - 2; k > 0; k--) if ((k > 1 || s[0] === 'ở') && tron(s.slice(0, k)) && tron(s.slice(k))) return k;
  return 0;
}

/* ---------------- khóa để so khớp ---------------- */
/** khóa của một từ: chữ thường; boDau: bỏ hết dấu; giữ dấu thì đưa dấu thanh về cuối để "hoá" và "hóa" là một */
export function khoa(tu, boDau) {
  const d = tu.replace(/\u00ad/g, '').toLowerCase().normalize('NFD');
  if (boDau) return d.replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const t = d.match(THANH);
  return d.replace(THANH, '').normalize('NFC') + (t ? t.join('') : '');
}
// từ = một dãy chữ hoặc một dãy số ("26C.Mác" là 26, C, Mác); mọi dấu câu, các loại gạch và khoảng trắng chỉ là chỗ ngăn giữa hai từ
export const TU = /\p{N}+|\p{L}(?:[\p{L}\p{M}]|\u00ad(?=\p{L}))*/gu;
export const tachTu = s => s.normalize('NFC').match(TU) || [];

/* ---------------- tách một trang ---------------- */
const CHU = /\p{L}/u, RONG = { i: .28, e: .44, ư: .54, ơ: .53 };
const coChu = x => Math.hypot(x.transform[2], x.transform[3]);
// bề rộng thật (theo cỡ chữ) của chữ bị PDF khai rộng bằng 0
function rongChu(c) {
  if (c !== c.toLowerCase()) return .7;
  const g = c.normalize('NFD').replace(THANH, '').normalize('NFC');
  return RONG[g] || RONG[g.normalize('NFD')[0]] || .5;
}
/**
 * items: getTextContent().items của pdf.js.
 * Trả về { than, chan }: chữ thân trang và chú thích cuối trang. Mỗi phần có .chu (chuỗi, xuống dòng là \n)
 * và .vt (với mỗi ký tự của .chu: {x: mẩu chữ, k: vị trí trong x.s}, null ở khoảng trắng).
 * Số trang in và số hiệu chú thích nhỏ trong thân trang bị bỏ.
 */
export function tachTrang(items) {
  const ds = items.map(x => ({ s: x.str.normalize('NFC'), eol: x.hasEOL, x: x.transform[4], y: x.transform[5], rong: x.width, co: coChu(x) }));
  const dem = {};
  for (const x of ds) if (x.s.trim()) dem[Math.round(x.co)] = (dem[Math.round(x.co)] || 0) + x.s.length;
  const lon = +(Object.entries(dem).sort((a, b) => b[1] - a[1])[0] || [0])[0];
  const laThan = x => x.co >= lon * .88, soTrang = x => x.y < 75 && /^\s*\d{1,3}\s*$/.test(x.s) && laThan(x);
  let day = Infinity; for (const x of ds) if (x.s.trim() && laThan(x) && !soTrang(x)) day = Math.min(day, x.y);
  const A = [], B = [];                    // thân, chú thích: {c, x, k}
  const ngan = (L, c) => { const e = L[L.length - 1]; if (!e || e.c === '\n') return; if (e.c === ' ') { if (c === '\n') e.c = c; return } L.push({ c }) };
  for (let i = 0; i < ds.length; i++) {
    const x = ds[i], L = laThan(x) ? A : B;
    if (x.s.trim() && !soTrang(x) && (L === A || x.y < day || !/^[\s\d,*]+$/.test(x.s))) {
      if (x.s !== x.s.trimStart()) { ngan(L, ' '); if (x.rong < x.co * .1) x.s = x.s.trimStart() }
      // Phông của giáo trình khai "ữ", "ở", "ổ"… rộng bằng 0, nên pdf.js tưởng có khoảng trắng ngay sau đó ("nhữ ng").
      // Đo từ chỗ chữ bắt đầu tới hết khoảng trắng: chỉ rộng bằng chính chữ đó thì là khoảng trắng giả.
      if (x.rong < x.co * .1 && CHU.test(x.s)) {
        const n = ds[i + 1], r = rongChu(x.s.trimEnd().slice(-1));
        if (n && n.s === ' ' && !n.eol && (n.x + n.rong - x.x) / x.co < r + .12) n.s = '';
        x.rong = r * x.co;
        // " ổ" + "n định" ở đầu dòng: pdf.js báo xuống dòng ngay sau chữ rộng 0 dù chữ sau vẫn nằm sát trên cùng dòng
        const m = ds.slice(i + 1, i + 4).find(y => y.s.trim()), e = [x, n].find(y => y && y.eol && !(y !== x && y.s.trim()));
        if (e && m && Math.abs(m.y - x.y) < 1 && m.x >= x.x - 1 && (m.x - x.x) / x.co < r + .12) { e.eol = false; const g = L[L.length - 1]; if (g && g.c === ' ') g.c = '\n' }
      }
      for (let k = 0; k < x.s.length; k++) {
        const c = x.s[k], e = L[L.length - 1];
        if (/\s/.test(c)) ngan(L, ' ');
        else if (/\p{M}/u.test(c) && e && e.x) e.c = (e.c + c).normalize('NFC');
        else L.push({ c, x, k });
      }
    } else if (/\s/.test(x.s)) { ngan(A, ' '); ngan(B, ' ') }
    if (x.eol) { ngan(A, '\n'); ngan(B, '\n') }
  }
  return { than: ghep(noi(A)), chan: ghep(noi(B)) };
}
const ghep = L => {
  while (L.length && !L[L.length - 1].x) L.pop();
  let chu = ''; const vt = [];
  for (const q of L) { chu += q.c; for (let n = q.c.length; n--;) vt.push(q.x ? q : null) }
  return { chu, vt };
};
// nối các mảnh của cùng một từ: "lợi í ch" -> "lợi ích"; từ bị ngắt dòng bằng gạch nối "ngh-⏎iên" -> "nghiên"
function noi(L) {
  const ra = []; let a = 0;                // a: chỗ bắt đầu của từ đang ghép trong ra
  const tu = p => { let s = ''; while (p < L.length && CHU.test(L[p].c)) s += L[p++].c; return s };
  for (let p = 0; p < L.length;) {
    const q = L[p];
    if (CHU.test(q.c)) { if (!ra.length || !(CHU.test(ra[ra.length - 1].c) || ra[ra.length - 1].c === '\u00ad')) a = ra.length; ra.push(q); p++; continue }
    const truoc = ra.slice(a).map(x => x.c).join('').replace(/\u00ad/g, ''), coTruoc = truoc && CHU.test(ra[ra.length - 1].c);
    if (coTruoc && q.c === ' ') {
      const sau = tu(p + 1);
      if (sau && biTach(truoc, sau)) { p++; continue }
    }
    if (coTruoc && /[-\u00ad\u2010\u2011]/.test(q.c) && L[p + 1] && L[p + 1].c === '\n' && !(a > 0 && /[-\u2010\u2011]/.test(ra[a - 1].c))) {
      const sau = tu(p + 2);               // "kinh tế-⏎xã hội" là hai từ thật nên giữ nguyên gạch
      if (sau && sau === sau.toLowerCase() && (laAm(truoc + sau) || !(laAm(truoc) && laAm(sau)))) { ra.push({ ...q, c: '\u00ad' }); p += 2; continue }
    }
    ra.push(q); p++;
  }
  for (let p = 0; p < ra.length; p++) {
    let n = p; while (n < ra.length && CHU.test(ra[n].c)) n++;
    const k = n - p > 3 ? biDinh(ra.slice(p, n).map(x => x.c).join('')) : 0;
    if (k) { ra.splice(p + k, 0, { c: ' ' }); n++ }
    p = n;
  }
  return ra;
}
