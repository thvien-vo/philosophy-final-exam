// Trình đọc giáo trình. File PDF do người dùng tự chọn, chỉ nằm trong IndexedDB của trình duyệt, không gửi đi đâu.
import { PageFlip } from '../vendor/page-flip/page-flip.module.js';

const url = p => new URL(p, import.meta.url).href;
const PDFJS = '../vendor/pdfjs/';
const $ = s => goc.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const kep = (x, a, b) => Math.max(a, Math.min(b, x));
const ls = {
  get(k, d) { try { const v = localStorage.getItem('triet_book_' + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem('triet_book_' + k, JSON.stringify(v)) } catch (e) { } }
};
const IC = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', x: '<path d="M5 5l14 14M19 5L5 19"/>', cong: '<path d="M12 5v14M5 12h14"/>', tru: '<path d="M5 12h14"/>',
  trai: '<path d="M15 4l-8 8 8 8"/>', phai: '<path d="M9 4l8 8-8 8"/>', them: '<path stroke-width="3.6" d="M12 5h.01M12 12h.01M12 19h.01"/>',
  sach: '<path d="M12 6.5C10 4.8 7 4 3 4v14c4 0 7 .8 9 2.5 2-1.7 5-2.5 9-2.5V4c-4 0-7 .8-9 2.5zM12 6.5v14"/>', mui: '<path d="M9 6l6 6-6 6"/>'
};
const ic = k => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>';

/* ---------------- kho file trong trình duyệt ---------------- */
const KHOA = 'triet_book';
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
const docFile = () => kho('readonly', s => s.get(KHOA)).catch(() => null);
const luuFile = v => kho('readwrite', s => s.put(v, KHOA));
const xoaFile = () => kho('readwrite', s => s.delete(KHOA));

/* ---------------- trạng thái ---------------- */
let goc, pdfjs, pdf = null, tin = null;   // tin: {name, n, lech, ban: '2019' | 'khac' | 'la'}
let pf = null, N = 0, trang = 0;          // trang: chỉ số trang PDF đếm từ 0 của trang trái (hoặc trang duy nhất)
let mo_ = false, doi = false, zoom = 1, pw = 0, pw1 = 0, ph = 0, TL = 595 / 842;
let mucLuc = [], bai = [], chon = null, chonBai = null, trich = null, luot = 0; // trich: {tr, dau, cuoi, ve} khi mở từ nút trích dẫn
const o = new Map();                      // trang đang giữ canvas: i -> {cv, rong, viec}
const giam = matchMedia('(prefers-reduced-motion:reduce)');
const hep = matchMedia('(max-width:820px)');

/* Quy đổi trang PDF <-> trang in (cùng cách với trang_in() trong tools/verify_quotes.py: đọc số in ở chân trang).
   Bản 2019: hai số trùng nhau, lech = 0. */
const inCua = i => i + 1 + tin.lech;
const pdfCua = so => kep(so - 1 - tin.lech, 0, N - 1);
// số trang của bản 2019 (mục lục, trích dẫn) -> trang PDF; bản khác số trang nhiều thì ước theo tỉ lệ
const tu2019 = so => tin.ban !== '2019' && Math.abs(N - 249) > 30 ? kep(Math.round((so - 1) / 248 * (N - 1)), 0, N - 1) : pdfCua(so);
const gon = s => s.normalize('NFC').replace(/\s+/g, '').replace(/[–—]/g, '-').toLowerCase();
const chuCua = async i => { const p = await pdf.getPage(i + 1), t = await p.getTextContent(); return t.items.filter(x => x.str) };
function soChanTrang(items) {
  const m = items.filter(x => x.transform[5] < 75 && x.transform[5] > 0 && /^\s*\d{1,3}\s*$/.test(x.str) && x.height >= 9);
  return m.length ? +m[m.length - 1].str : null;
}
const MAU = [[5, 'Nguồn gốc của triết học'], [61, 'CHỦ NGHĨA DUY VẬT BIỆN CHỨNG'], [114, 'Các quy luật cơ bản của phép biện chứng duy vật'], [163, 'GIAI CẤP VÀ DÂN TỘC'], [229, 'Hiện tượng tha hóa con người']];
async function nhanDien() {
  const n = pdf.numPages;
  let khop = 0;
  if (n === 249) for (const [p, s] of MAU) if (gon((await chuCua(p - 1)).map(x => x.str).join('')).includes(gon(s))) khop++;
  if (khop === MAU.length) return { n, lech: 0, ban: '2019' };
  const dem = {};
  for (let k = 1; k <= 12; k++) {
    const i = Math.min(n - 1, Math.round(n * k / 13)), so = soChanTrang(await chuCua(i));
    if (so) dem[so - i - 1] = (dem[so - i - 1] || 0) + 1;
  }
  const tot = Object.entries(dem).sort((a, b) => b[1] - a[1])[0];
  let dau = '';
  for (let i = 0; i < Math.min(8, n); i++) dau += gon((await chuCua(i)).map(x => x.str).join(''));
  return { n, lech: tot && tot[1] >= 4 ? +tot[0] : 0, ban: dau.includes(gon('triết học')) ? 'khac' : 'la' };
}

/* ---------------- khung giao diện ---------------- */
function dung() {
  goc = document.createElement('div');
  goc.id = 'sach'; goc.hidden = true;
  goc.setAttribute('role', 'dialog'); goc.setAttribute('aria-modal', 'true'); goc.setAttribute('aria-label', 'Đọc giáo trình');
  goc.innerHTML =
    '<div class="s-thanh"><button class="s-nut" data-v="muc" aria-label="Mục lục" title="Mục lục" aria-expanded="false" aria-controls="sMuc">' + ic('menu') + '</button>' +
    '<b class="s-ten">Giáo trình Triết học Mác – Lênin</b>' +
    '<form class="s-den"><label for="sDen">Đến trang</label><input id="sDen" inputmode="numeric" autocomplete="off" maxlength="3" aria-label="Đến trang (số trang in)"></form>' +
    '<span class="s-ph"><button class="s-nut" data-v="nho" aria-label="Thu nhỏ" title="Thu nhỏ">' + ic('tru') + '</button><output id="sPt">100%</output><button class="s-nut" data-v="to" aria-label="Phóng to" title="Phóng to">' + ic('cong') + '</button></span>' +
    '<span class="s-tc"><button class="s-nut" data-v="them" aria-label="Tùy chọn file" title="Tùy chọn file" aria-expanded="false">' + ic('them') + '</button><span class="s-menu" hidden><button data-v="doi">Đổi file giáo trình</button><button data-v="xoa">Xóa file khỏi trình duyệt</button></span></span>' +
    '<button class="s-nut s-dong" data-v="dong" aria-label="Đóng sách" title="Đóng sách (Esc)">' + ic('x') + '</button></div>' +
    '<div class="s-ve" hidden><button data-v="dong">' + ic('trai') + 'Quay lại câu hỏi</button><span role="status"></span></div>' +
    '<p class="s-bao" role="status" hidden><span></span><button aria-label="Ẩn thông báo" data-v="anbao">' + ic('x') + '</button></p>' +
    '<div class="s-than"><nav id="sMuc" class="s-muc" aria-label="Mục lục giáo trình"><div class="s-mt"><b>Mục lục</b><button class="s-nut" data-v="muc" aria-label="Đóng mục lục">' + ic('x') + '</button></div><div class="s-cay"></div></nav><div class="s-phu" data-v="muc"></div>' +
    '<div class="s-san"><button class="s-lat" data-v="truoc" aria-label="Trang trước">' + ic('trai') + '</button>' +
    '<div class="s-khung" tabindex="-1"><div class="s-le"><div class="s-quyen"><div class="s-bia"></div><div class="s-giay"></div></div></div></div>' +
    '<button class="s-lat" data-v="sau" aria-label="Trang sau">' + ic('phai') + '</button></div></div>' +
    '<div class="s-day"><button class="s-nut" data-v="truoc" aria-label="Trang trước">' + ic('trai') + '</button><span id="sVt" aria-live="polite"></span><button class="s-nut" data-v="sau" aria-label="Trang sau">' + ic('phai') + '</button></div>' +
    '<div class="s-hop" hidden></div>';
  document.body.append(goc);
  goc.addEventListener('click', bam);
  $('.s-den').onsubmit = e => {
    e.preventDefault(); const v = parseInt($('#sDen').value, 10);
    if (!pdf || !v) return ghiSo();
    den(pdfCua(v)); $('#sDen').blur();
  };
  $('#sDen').onfocus = e => e.target.select();
  $('#sDen').onblur = ghiSo;
  document.addEventListener('keydown', phim, true);
  window.addEventListener('popstate', () => { if (mo_ && !(history.state && history.state.sach)) an() });
  let h; window.addEventListener('resize', () => { if (!mo_ || !pf) return; clearTimeout(h); h = setTimeout(() => { if (mo_) doCo() }, 120) });
  cu();
}

function bam(e) {
  const b = e.target.closest('[data-v]'), m = $('.s-menu');
  if (!b || b.dataset.v !== 'them') { m.hidden = true; $('[data-v=them]').setAttribute('aria-expanded', 'false') }
  if (!b) return;
  const v = b.dataset.v;
  if (v === 'dong') dong();
  else if (v === 'muc') batMuc(!goc.classList.contains('co-muc'));
  else if (v === 'truoc') lat(-1);
  else if (v === 'sau') lat(1);
  else if (v === 'to') phong(zoom * 1.25);
  else if (v === 'nho') phong(zoom / 1.25);
  else if (v === 'them') { m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)) }
  else if (v === 'doi') hopChon();
  else if (v === 'xoa') hopXoa();
  else if (v === 'anbao') $('.s-bao').hidden = true;
  else if (v === 'saunay') { pdf ? dongHop() : dong() }
  else if (v === 'giu') dongHop();
  else if (v === 'xoahan') xoaFile().catch(() => { }).then(() => { boSach(); hopChon('Đã xóa file khỏi trình duyệt.') });
  else if (v === 'gap') { const li = b.closest('li'); li.classList.toggle('mo'); b.setAttribute('aria-expanded', String(li.classList.contains('mo'))) }
  else if (v === 'toi') toiMuc(b);
}
function phim(e) {
  if (!mo_) return;
  if (e.key === 'Escape') {
    e.preventDefault(); e.stopPropagation();
    if (!$('.s-menu').hidden) return void ($('.s-menu').hidden = true);
    if (!$('.s-hop').hidden && pdf) return dongHop();
    if (hep.matches && goc.classList.contains('co-muc')) return batMuc(false);
    return dong();
  }
  if (!pdf || !$('.s-hop').hidden || e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = { ArrowLeft: () => lat(-1), ArrowRight: () => lat(1), PageUp: () => lat(-1), PageDown: () => lat(1), '+': () => phong(zoom * 1.25), '=': () => phong(zoom * 1.25), '-': () => phong(zoom / 1.25) }[e.key];
  if (k) { e.preventDefault(); e.stopPropagation(); k() }
}

/* ---------------- hộp chọn file ---------------- */
function moHop(h) { const d = $('.s-hop'); d.innerHTML = '<div class="s-the">' + h + '</div>'; d.hidden = false; goc.classList.add('co-hop') }
function dongHop() { $('.s-hop').hidden = true; $('.s-hop').innerHTML = ''; goc.classList.remove('co-hop') }
function hopChon(bao) {
  moHop('<span class="s-bt">' + ic('sach') + '</span><h2>Chọn file giáo trình PDF trên máy của bạn</h2>' + (bao ? '<p class="s-loi" role="alert">' + esc(bao) + '</p>' : '') +
    '<p>Web không lưu trữ giáo trình vì lý do bản quyền. Nếu bạn đã có file PDF giáo trình Triết học Mác – Lênin (bản 2019 hoặc 2021), hãy chọn file đó. File chỉ lưu trên trình duyệt của bạn.</p>' +
    '<div class="s-hn"><label class="s-chinh"><input type="file" accept=".pdf,application/pdf">Chọn file PDF</label><button class="s-phu2" data-v="saunay">Để sau</button></div>' +
    '<p class="s-goi">Chưa có giáo trình? Bạn có thể mua bản in của NXB Chính trị quốc gia Sự thật tại nhà sách, hoặc mượn ở thư viện trường.</p>');
  const f = $('.s-hop input'); f.onchange = () => f.files[0] && nhan(f.files[0]);
  f.focus();
}
function hopXoa() {
  moHop('<h2>Xóa file khỏi trình duyệt?</h2><p>Trình duyệt sẽ không còn giữ file giáo trình. File gốc trên máy của bạn vẫn còn nguyên. Lần sau muốn đọc, bạn chọn lại file.</p><div class="s-hn"><button class="s-chinh" data-v="xoahan">Xóa file</button><button class="s-phu2" data-v="giu">Giữ lại</button></div>');
  $('.s-hop .s-phu2').focus();
}
function hopCho(t) { moHop('<div class="s-quay"></div><p class="s-cho" role="status">' + esc(t) + '</p>') }

async function nhan(file) {
  if (!/\.pdf$/i.test(file.name)) return hopChon('File này không phải PDF. Hãy chọn file có đuôi .pdf.');
  hopCho('Đang kiểm tra file…');
  let moi;
  try { moi = await moPdf(file) } catch (e) {
    if (pdf) await dungSach(); // mở lại sách cũ nếu có
    return hopChon(e && e.name === 'PasswordException' ? 'File PDF này có mật khẩu nên không mở được.' : 'Không đọc được file này. File có thể bị hỏng, hãy thử file khác.');
  }
  boSach(); pdf = moi; N = pdf.numPages;
  tin = { name: file.name, ...(await nhanDien()) };
  let luu = true;
  try { await luuFile({ blob: new Blob([file], { type: 'application/pdf' }), tin }) } catch (e) { luu = false }
  await dungSach();
  if (!luu) bao('Trình duyệt không cho lưu file (có thể do chế độ ẩn danh). Lần sau bạn cần chọn lại.');
}
async function moPdf(blob) {
  if (!pdfjs) {
    pdfjs = await import(url(PDFJS + 'pdf.min.mjs'));
    pdfjs.GlobalWorkerOptions.workerSrc = url(PDFJS + 'pdf.worker.min.mjs');
  }
  // Giáo trình không nhúng Times New Roman: nạp sẵn phông thay thế (đủ dấu tiếng Việt) cho máy không có phông này
  if (document.fonts) await Promise.allSettled(['400', '700', 'italic 400', 'italic 700'].flatMap(s => ['Times', 'Times New Roman'].map(f => document.fonts.load(s + ' 16px "' + f + '"', 'AaĐđƠơƯưẠạỹ–“”'))));
  return pdfjs.getDocument({ data: await blob.arrayBuffer(), standardFontDataUrl: url(PDFJS + 'standard_fonts/'), isEvalSupported: false }).promise;
}
function boSach() {
  luot++; boDau();
  for (const i of [...o.keys()]) thaO(i);
  if (pf) { pf.getUI().destroy(); pf = null; $('.s-giay').replaceWith(Object.assign(document.createElement('div'), { className: 's-giay' })) }
  if (pdf) { pdf.destroy(); pdf = null }
  tin = null; N = 0; goc.classList.remove('co-sach'); $('.s-bao').hidden = true;
}
function bao(t) { $('.s-bao span').textContent = t; $('.s-bao').hidden = false }

/* ---------------- quyển sách ---------------- */
async function dungSach() {
  const p1 = await pdf.getPage(Math.min(3, N)), v = p1.getViewport({ scale: 1 });
  TL = v.width / v.height;
  const luu = ls.get('page', 1) || 1, l = ++luot;
  dongHop(); goc.classList.add('co-sach');
  if (tin.ban === 'khac') bao('Số trang trích dẫn theo bản 2019, có thể lệch đôi chút.');
  else if (tin.ban === 'la') bao('File này có vẻ không phải giáo trình Triết học Mác – Lênin. Bạn vẫn đọc được, nhưng số trang trích dẫn và mục lục có thể không khớp.');
  if (!pf) {
    const giay = $('.s-giay'), ds = [];
    for (let i = 0; i < N; i++) { const d = document.createElement('div'); d.className = 's-tr'; d.innerHTML = '<i>' + inCua(i) + '</i>'; ds.push(d) }
    doKhung();
    pf = new PageFlip(giay, { width: 595, height: Math.round(595 / TL), size: 'stretch', minWidth: 1, maxWidth: 1e5, maxHeight: 1e5, autoSize: false, showCover: true, useMouseEvents: false, disableFlipByClick: true, flippingTime: 800, maxShadowOpacity: .55 });
    canhCo();
    // StPageFlip chạy vòng requestAnimationFrame mãi mãi; chặn lại và tự vẽ chỉ khi đang lật
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
    try { pf.loadFromHTML(ds) } finally { window.requestAnimationFrame = raf }
    const r = pf.getRender();
    r.clear = function () { // bản gốc ghi style cho mọi trang ở mỗi khung hình
      for (const p of pf.getPageCollection().getPages()) {
        if (p !== this.leftPage && p !== this.rightPage && p !== this.flippingPage && p !== this.bottomPage) { const s = p.getElement().style; if (s.display !== 'none') s.cssText = 'display:none' }
        if (p.getTemporaryCopy() && p.getTemporaryCopy() !== this.flippingPage) p.hideTemporaryCopy();
      }
    };
    const G = Object.getPrototypeOf(pf.getPage(0));
    if (!G.chepCanvas) { // bản sao của trang (dùng khi lật ở chế độ 1 trang) không mang theo nét vẽ trên canvas
      const cu = G.newTemporaryCopy; G.chepCanvas = true;
      G.newTemporaryCopy = function () {
        const co = this.getTemporaryCopy(), b = cu.call(this);
        if (!co && b !== this) { const t = [...this.getElement().querySelectorAll('canvas')]; b.getElement().querySelectorAll('canvas').forEach((c, k) => { c.width = t[k].width; c.height = t[k].height; c.getContext('2d').drawImage(t[k], 0, 0) }) }
        return b;
      };
    }
    pf.on('flip', e => { trang = e.data; thuc(); doiTrang() });
    pf.on('changeState', e => { doi = e.data !== 'read'; r.timer = performance.now(); thuc(); if (!doi) veGan() });
  }
  zoom = 1; doCo();
  const i = trich ? await danhDau() : kep(luu - 1, 0, N - 1);
  if (l !== luot || !pf || !mo_) return;
  pf.turnToPage(i); trang = pf.getCurrentPageIndex(); doiTrang();
  veCay();
  $('.s-khung').focus({ preventScroll: true });
}
let chay = 0, du = 0;
function thuc() { du = 3; if (!chay) chay = requestAnimationFrame(khungHinh) }
function khungHinh(t) {
  chay = 0; if (!mo_ || !pf) return;
  pf.getRender().render(Math.max(t, pf.getRender().timer));
  if (doi || --du > 0) chay = requestAnimationFrame(khungHinh);
}
const doc = () => !pf || pf.getOrientation() === 'portrait';

function doKhung() {
  const k = $('.s-khung'), cs = getComputedStyle(k), W = k.clientWidth - parseFloat(cs.paddingLeft) * 2, H = k.clientHeight - parseFloat(cs.paddingTop) * 2;
  const mot = hep.matches || W < H * TL * 1.25;
  let w = Math.min(H * TL, mot ? W : W / 2);
  if (mot && W / TL > H && hep.matches && H < 420) w = W;   // điện thoại xoay ngang: ưu tiên bề rộng, cuộn dọc
  goc.classList.toggle('mot', mot);
  pw1 = Math.floor(w); pw = Math.floor(w * zoom); ph = Math.round(pw / TL);
  const q = $('.s-quyen'); q.style.width = pw * (mot ? 1 : 2) + 'px'; q.style.height = ph + 'px';
  return mot;
}
function canhCo() { const s = pf.getSettings(), mot = goc.classList.contains('mot'); s.usePortrait = true; s.minWidth = mot ? 1e6 : 1 }
function doCo() {
  goc.classList.toggle('phong', zoom > 1.001); // lề khung khác nhau khi phóng, phải đổi trước khi đo
  doKhung(); canhCo();
  const g = $('.s-giay'); g.style.cssText = '';
  pf.update(); trang = pf.getCurrentPageIndex(); thuc();
  goc.classList.toggle('phong', zoom > 1.001 || $('.s-quyen').offsetHeight > $('.s-khung').clientHeight);
  $('#sPt').textContent = Math.round(zoom * 100) + '%';
  $('[data-v=nho]').disabled = zoom <= 1; $('[data-v=to]').disabled = zoom >= 4;
  veGan(); doiBia();
}
function phong(z, cx, cy) {
  if (!pf) return;
  z = kep(Math.abs(z - 1) < .06 ? 1 : z, 1, 4); if (z === zoom) return;
  xongLat();
  const k = $('.s-khung'), r = k.getBoundingClientRect(), q = $('.s-quyen');
  if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2 }
  const a = q.getBoundingClientRect(), fx = (cx - a.left) / a.width, fy = (cy - a.top) / a.height;
  zoom = z; doCo();
  const b = q.getBoundingClientRect();
  if (zoom === 1) return void (k.scrollLeft = k.scrollTop = 0);
  k.scrollLeft += b.left + fx * b.width - cx; k.scrollTop += b.top + fy * b.height - cy;
}
function xongLat() { if (doi) { const r = pf.getRender(); r.finishAnimation(); if (pf.getState() !== 'read') pf.getFlipController().stopMove(), r.finishAnimation() } }

function lat(d) {
  if (!pf || !$('.s-hop').hidden) return;
  if (doi) xongLat();
  const buoc = doc() ? 1 : 2, dich = trang + (d > 0 ? (trang === 0 && !doc() ? 1 : buoc) : -1);
  if (dich < 0 || dich >= N || (!doc() && d > 0 && trang + 2 > N && trang > 0)) return;
  if (goc.classList.contains('phong')) { pf.turnToPage(dich); $('.s-khung').scrollTop = 0; return }
  if (giam.matches) return pf.turnToPage(dich);
  d > 0 ? pf.flipNext('bottom') : pf.flipPrev('bottom');
}
// tới một trang bất kỳ: dựng trước trang đích rồi mới lật để không thấy trang trắng
async function den(i) {
  if (!pf) return;
  i = kep(i, 0, N - 1); xongLat();
  const cap = p => pf.getPageCollection().getSpreadIndexByPage(p);
  if (cap(i) === cap(trang)) return doiTrang();
  const l = ++luot, xa = cap(i) > cap(trang) ? -1 : 1;
  const can = doc() ? [i, i + xa] : [i - 1, i, i + 1];
  await Promise.race([Promise.all(can.filter(p => p >= 0 && p < N).map(p => ve(p, true))), new Promise(r => setTimeout(r, 900))]);
  if (l !== luot || !pf || !mo_) return;
  if (giam.matches || goc.classList.contains('phong')) pf.turnToPage(i); else pf.flip(i, 'bottom');
}

/* ---------------- dựng trang (chỉ giữ ±4 trang) ---------------- */
const GAN = 4;
const thay = () => doc() || trang === 0 || trang + 1 >= N ? [trang] : [trang, trang + 1];
function rongCan(i) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5), g = zoom > 1 && !thay().includes(i) ? pw1 : pw;
  return Math.round(Math.min(g * dpr, 2600, Math.sqrt(9e6 * TL)));
}
let hang = Promise.resolve();
function ve(i, gap) {
  const r = rongCan(i); let x = o.get(i);
  if (x && x.rong === r) return x.xong;
  if (x && x.viec) { x.viec.cancel(); x.viec = null }
  x = { cv: x ? x.cv : null, rong: r, viec: null }; o.set(i, x);
  const lam = async () => {
    if (o.get(i) !== x || !pdf) return;
    const t = pdf; let p;
    try {
      p = await t.getPage(i + 1); if (o.get(i) !== x) return;
      const g = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: r / g.width }), cv = document.createElement('canvas');
      cv.width = Math.round(v.width); cv.height = Math.round(v.height);
      x.viec = p.render({ canvasContext: cv.getContext('2d', { alpha: false }), viewport: v });
      await x.viec.promise; x.viec = null;
      if (o.get(i) !== x || !pf) { cv.width = cv.height = 0; return }
      const d = pf.getPage(i).getElement(); d.append(cv); d.classList.add('co');
      if (x.cv) { x.cv.remove(); x.cv.width = x.cv.height = 0 }
      x.cv = cv;
    } catch (e) { if (e && e.name !== 'RenderingCancelledException') { console.warn('Không dựng được trang', i + 1, e); if (o.get(i) === x && !x.cv) o.delete(i) } }
  };
  x.xong = gap ? lam() : (hang = hang.then(lam));
  return x.xong;
}
function thaO(i) {
  const x = o.get(i); if (!x) return; o.delete(i);
  if (x.viec) x.viec.cancel();
  if (x.cv) { x.cv.remove(); x.cv.width = x.cv.height = 0 }
  if (pf) pf.getPage(i).getElement().classList.remove('co');
  if (pdf) pdf.getPage(i + 1).then(p => p.cleanup()).catch(() => { });
}
function veGan() {
  if (!pf || !mo_ || doi) return;
  const t = thay(), a = Math.max(0, t[0] - GAN), b = Math.min(N - 1, t[t.length - 1] + GAN);
  for (const i of [...o.keys()]) if (i < a || i > b) thaO(i);
  const ds = []; for (let i = a; i <= b; i++) ds.push(i);
  ds.sort((x, y) => Math.min(...t.map(k => Math.abs(k - x))) - Math.min(...t.map(k => Math.abs(k - y))));
  for (const i of ds) ve(i, t.includes(i));
}
function ghiSo() { if (pf) $('#sDen').value = Math.max(1, inCua(thay()[0])) }
function doiBia() { const b = $('.s-bia').style, m = doc(); b.left = !m && trang === 0 ? '50%' : '-9px'; b.right = !m && N % 2 === 0 && trang === N - 1 ? '50%' : '-9px' }
function doiTrang() {
  const t = thay(); ls.set('page', t[0] + 1);
  if (document.activeElement !== $('#sDen')) ghiSo();
  $('#sVt').innerHTML = '<b>Trang ' + t.map(inCua).join(' – ') + '</b> / ' + inCua(N - 1);
  goc.querySelectorAll('[data-v=truoc]').forEach(b => b.disabled = t[0] === 0);
  goc.querySelectorAll('[data-v=sau]').forEach(b => b.disabled = t[t.length - 1] >= N - 1);
  doiBia(); toMuc(); if (!doi) veGan();
}

/* ---------------- kéo, vuốt, lăn chuột, chụm ngón ---------------- */
function cu() {
  const k = $('.s-khung'), ng = new Map(); let g = null, chum = null, lan = 0, cho = 0, cham = null, truoc = null, troi = 0;
  const diem = (x, y) => { const r = pf.getUI().getDistElement().getBoundingClientRect(); return { x: x - r.left, y: y - r.top } };
  const nam = e => ({ keo: 1, cham: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY, l: k.scrollLeft, t: k.scrollTop, luc: e.timeStamp, cx: e.clientX, cy: e.clientY, vx: 0, vy: 0 });
  // thả tay khi đang kéo trang phóng to: trượt thêm một đoạn rồi dừng
  const truot = (vx, vy) => { let t0 = performance.now(); const b = t => { const d = Math.min(40, Math.max(0, t - t0)); t0 = t; k.scrollLeft -= vx * d; k.scrollTop -= vy * d; const f = Math.pow(.995, d); vx *= f; vy *= f; troi = Math.hypot(vx, vy) > .03 && mo_ ? requestAnimationFrame(b) : 0 }; troi = requestAnimationFrame(b) };
  const huy = () => { if (g && g.lat) pf.getFlipController().stopMove(); g = null };
  k.addEventListener('pointerdown', e => {
    if (!pf || e.button > 0) return;
    cancelAnimationFrame(troi); ng.set(e.pointerId, e);
    cham = e.pointerType !== 'mouse' && ng.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    if (ng.size === 2) { huy(); const [a, b] = [...ng.values()]; xongLat(); chum = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, s: 1, dx: 0, dy: 0 }; for (const id of ng.keys()) k.setPointerCapture(id); return }
    if (!e.target.closest('.s-quyen') && !goc.classList.contains('phong')) return;
    if (goc.classList.contains('phong')) { g = nam(e); k.setPointerCapture(e.pointerId); e.preventDefault(); return }
    xongLat();
    g = { x: e.clientX, y: e.clientY, luc: e.timeStamp, cham: e.pointerType !== 'mouse', p: diem(e.clientX, e.clientY) };
    k.setPointerCapture(e.pointerId); if (!g.cham) e.preventDefault();
  });
  k.addEventListener('pointermove', e => {
    if (!pf) return;
    if (ng.has(e.pointerId)) ng.set(e.pointerId, e);
    if (chum && ng.size === 2) {
      const [a, b] = [...ng.values()]; chum.s = kep(Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / chum.d, 1 / zoom, 4 / zoom);
      chum.dx = (a.clientX + b.clientX) / 2 - chum.x; chum.dy = (a.clientY + b.clientY) / 2 - chum.y;
      const q = $('.s-quyen'), r = q.parentElement.getBoundingClientRect();
      q.style.transform = 'translate(' + chum.dx + 'px,' + chum.dy + 'px) scale(' + chum.s + ')'; q.style.transformOrigin = (chum.x - r.left) + 'px ' + (chum.y - r.top) + 'px'; return;
    }
    if (!g) { if (e.pointerType === 'mouse' && !goc.classList.contains('phong') && !giam.matches && e.target.closest('.s-quyen')) pf.getFlipController().showCorner(diem(e.clientX, e.clientY)); return }
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.keo) {
      const d = Math.max(1, e.timeStamp - g.luc); g.vx = g.vx * .6 + (e.clientX - g.cx) / d * .4; g.vy = g.vy * .6 + (e.clientY - g.cy) / d * .4; g.luc = e.timeStamp; g.cx = e.clientX; g.cy = e.clientY;
      k.scrollLeft = g.l - dx; k.scrollTop = g.t - dy; return;
    }
    const R = pf.getRender().getRect(), P = R.pageWidth;
    if (!g.lat) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy) * .8) return;
      g.tien = g.cham ? dx < 0 : g.p.x > R.left + R.width / 2; // chuột: theo nửa trang đang nắm; tay: theo hướng vuốt
      if (g.tien ? thay().at(-1) >= N - 1 : trang === 0) { g = null; return }
      g.lat = true; g.duoi = g.p.y > R.top + R.height / 2;
      // bắt đầu đúng ở góc trang để thư viện nhận đúng hướng lật
      pf.getFlipController().fold({ x: g.tien ? R.left + R.width - 3 : R.left + 3, y: g.duoi ? R.top + R.height - 3 : R.top + 3 });
    }
    const hs = g.cham || doc() ? 1.7 : 1, bd = g.cham || doc() ? (g.tien ? R.left + 2 * P : R.left) : g.p.x;
    const nghieng = Math.min(Math.abs(dx) * .22, R.height * .12), y = g.cham || doc() ? (g.duoi ? R.top + R.height - 2 - nghieng : R.top + 2 + nghieng) : g.p.y + dy;
    g.q = { x: bd + dx * hs, y }; g.v = dx / Math.max(1, e.timeStamp - g.luc);
    pf.getFlipController().fold(g.q);
  });
  const tha = e => {
    ng.delete(e.pointerId);
    if (chum) { if (ng.size < 2) { const c = chum; chum = null; $('.s-quyen').style.transform = ''; phong(zoom * c.s, c.x, c.y); k.scrollLeft -= c.dx; k.scrollTop -= c.dy; if (ng.size && goc.classList.contains('phong')) g = nam([...ng.values()][0]) } return }
    const n = cham; cham = null;
    if (n && e.type === 'pointerup' && e.timeStamp - n.t < 300 && Math.hypot(e.clientX - n.x, e.clientY - n.y) < 12) { // chạm hai lần: phóng 2x / về vừa màn hình
      if (truoc && e.timeStamp - truoc.t < 340 && Math.hypot(e.clientX - truoc.x, e.clientY - truoc.y) < 40) { truoc = null; huy(); if (zoom > 1) phong(1); else if (e.target.closest('.s-quyen') || document.elementFromPoint(e.clientX, e.clientY).closest('.s-quyen')) phong(2, e.clientX, e.clientY); return }
      truoc = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    } else if (n) truoc = null;
    if (!g) return; const x = g; g = null;
    if (!pf) return;
    if (x.keo) {
      if (!x.cham || e.type !== 'pointerup') return;
      const dx = e.clientX - x.x, dy = e.clientY - x.y;
      if (zoom <= 1) { if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) return lat(dx < 0 ? 1 : -1) } // xoay ngang, chưa phóng: vẫn vuốt lật được
      if (!giam.matches && e.timeStamp - x.luc < 60) truot(x.vx, x.vy);
      return;
    }
    const c = pf.getFlipController();
    if (!x.lat) { if (!x.cham && e.type === 'pointerup') c.flip(x.p); return }
    const ca = c.getCalculation(), dx = e.clientX - x.x;
    if (ca && e.type === 'pointerup' && Math.abs(x.v) > .35 && Math.abs(dx) > 24 && (dx < 0) === x.tien) {
      const p = ca.getPosition(), R = pf.getRender().getRect(); c.animateFlippingTo(p, { x: -R.pageWidth, y: x.duoi ? R.height : 0 }, true);
    } else c.stopMove();
  };
  k.addEventListener('pointerup', tha); k.addEventListener('pointercancel', tha);
  k.addEventListener('pointerleave', e => { if (pf && e.pointerType === 'mouse' && !g && pf.getState() === 'fold_corner') pf.getFlipController().showCorner({ x: -9, y: -9 }) });
  k.addEventListener('wheel', e => {
    if (!pf) return;
    if (e.ctrlKey) { e.preventDefault(); return phong(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY) }
    if (goc.classList.contains('phong')) return;
    e.preventDefault(); if (e.timeStamp < cho) return;
    if (Math.sign(e.deltaY) !== Math.sign(lan)) lan = 0;
    lan += e.deltaMode ? e.deltaY * 40 : e.deltaY; if (Math.abs(lan) < 60) return;
    lat(Math.sign(lan)); lan = 0; cho = e.timeStamp + 450;
  }, { passive: false });
}

/* ---------------- tìm và tô vàng câu trích ---------------- */
const CHU = /[\p{L}\p{N}]/u;
// chữ thân trang, bỏ số trang, số hiệu chú thích và chú thích cuối trang (cỡ chữ nhỏ) như verify_quotes.py
async function thanTrang(i) {
  const ds = (await chuCua(i)).filter(x => x.str.trim()), co = x => Math.hypot(x.transform[2], x.transform[3]), dem = {};
  for (const x of ds) dem[Math.round(co(x))] = (dem[Math.round(co(x))] || 0) + x.str.length;
  const than = +(Object.entries(dem).sort((a, b) => b[1] - a[1])[0] || [0])[0];
  return ds.filter(x => co(x) >= than * .88 && !(x.transform[5] < 75 && /^\s*\d{1,3}\s*$/.test(x.str)));
}
async function timTrich(s, a, b) {
  const kt = [];                          // từng chữ: {c, i: trang, x: mẩu chữ, k: vị trí trong mẩu}
  for (let i = Math.max(0, a); i <= Math.min(N - 1, b); i++) {
    if (!pdf) return null;
    for (const x of await thanTrang(i)) {
      x.s = x.str.normalize('NFC');
      for (let k = 0; k < x.s.length; k++) {
        const c = x.s[k];
        if (/\p{M}/u.test(c) && kt.length) kt[kt.length - 1].c = (kt[kt.length - 1].c + c).normalize('NFC');
        else if (c.trim()) kt.push({ c, i, x, k });
      }
    }
  }
  const chu = [], nhan = []; kt.forEach((q, n) => { if (CHU.test(q.c)) { const c = q.c.toLowerCase(); for (const y of c) { chu.push(y); nhan.push(n) } } });
  const m = [...s.normalize('NFC')].filter(c => c.trim()), l = m.map(c => CHU.test(c)), can = m.filter((c, n) => l[n]).join('').toLowerCase(), bai = chu.join('');
  let d = bai.indexOf(can), e = d + can.length;
  if (d < 0) { // bản in khác sửa vài chữ: khớp phần đầu và phần cuối câu
    const n = Math.min(40, Math.floor(can.length / 2)); if (n < 16) return null;
    const x = bai.indexOf(can.slice(0, n)), y = bai.indexOf(can.slice(-n), Math.max(0, x));
    if (x >= 0 && y >= 0 && Math.abs(y + n - x - can.length) < can.length * .35) { d = x; e = y + n }
    else if (x >= 0) { d = x; e = x + n } else if (y >= 0) { d = y; e = y + n } else return null;
  }
  let p = nhan[d], q = nhan[e - 1];       // lấy thêm dấu câu ở hai đầu nếu câu trích có
  for (let n = 0; n < m.length && !l[n] && p > 0 && !CHU.test(kt[p - 1].c); n++) p--;
  for (let n = m.length - 1; n >= 0 && !l[n] && q < kt.length - 1 && !CHU.test(kt[q + 1].c); n--) q++;
  return kt.slice(p, q + 1);
}
const but = document.createElement('canvas').getContext('2d');
function boDau() { if (goc) goc.querySelectorAll('.s-to').forEach(x => x.remove()) }
// tô câu trích, trả về trang PDF cần mở
async function danhDau() {
  const t = trich, dau = tu2019(t.dau), cuoi = Math.max(dau, tu2019(t.cuoi)), l = luot; boDau();
  let ds = null;
  for (const r of tin.ban === '2019' ? [0] : [5, 25]) { ds = await timTrich(t.tr, dau - r, cuoi + r); if (ds || l !== luot) break }
  if (l !== luot || t !== trich || !pf) return dau;
  const noi = $('.s-ve span');
  if (!ds) { noi.textContent = 'Không tìm thấy câu trích trong file này, sách mở ở trang gần đúng.'; return dau }
  const mau = new Map(); for (const q of ds) { const m = mau.get(q.x); if (m) m.b = q.k; else mau.set(q.x, { i: q.i, a: q.k, b: q.k }) }
  const dong = [];
  for (const [x, m] of mau) {
    const co = Math.hypot(x.transform[2], x.transform[3]); but.font = co + 'px "Times New Roman",Times,serif';
    const ca = but.measureText(x.s).width || 1, f = n => x.transform[4] + but.measureText(x.s.slice(0, n)).width / ca * x.width;
    const a = f(m.a), b = f(m.b + 1), y = x.transform[5], c = dong[dong.length - 1];
    if (c && c.i === m.i && Math.abs(c.y - y) < 2 && a - c.b < co * 3) c.b = Math.max(c.b, b); else dong.push({ i: m.i, a, b, y, co });
  }
  for (const i of new Set(dong.map(x => x.i))) {
    const v = (await pdf.getPage(i + 1)).getViewport({ scale: 1 }); if (l !== luot || !pf) return dau;
    const d = document.createElement('div'); d.className = 's-to';
    for (const x of dong) if (x.i === i) {
      const [x1, y1, x2, y2] = v.convertToViewportRectangle([x.a - 1, x.y - x.co * .24, x.b + 1, x.y + x.co * .8]), u = document.createElement('u');
      u.style.cssText = `left:${Math.min(x1, x2) / v.width * 100}%;top:${Math.min(y1, y2) / v.height * 100}%;width:${Math.abs(x2 - x1) / v.width * 100}%;height:${Math.abs(y2 - y1) / v.height * 100}%`; d.append(u);
    }
    pf.getPage(i).getElement().append(d);
  }
  const a = ds[0].i, b = ds[ds.length - 1].i;
  noi.textContent = 'Câu trích tô vàng ở trang ' + inCua(a) + (b > a ? ' và ' + inCua(b) : '');
  return a;
}

/* ---------------- mục lục ---------------- */
async function napMucLuc() { if (!mucLuc.length) mucLuc = await (await fetch(url('muc-luc.json'))).json() }
const cap = m => !m[1] ? 0 : m[1].split('.').length + (m[1].endsWith('*') ? 1 : 0);
const so_ = m => !m[1] ? (m[0] ? 'Chương ' + m[0] + '.' : '') : m[1].endsWith('*') ? '•' : m[1].split('.').pop() + '.';
function veCay() {
  const c = $('.s-cay'); if (c.firstChild) return;
  const dong = (m, k, con) => '<li data-c="' + m[0] + '"><div class="s-d c' + cap(m) + '">' + (con ? '<button class="s-gap" data-v="gap" aria-expanded="false" aria-label="Mở các mục con">' + ic('mui') + '</button>' : '<span class="s-gap"></span>') +
    '<button class="s-toi" data-v="toi" data-k="' + k + '"><span>' + (so_(m) ? "<b>" + so_(m) + "</b> " : "") + esc(m[2]) + '</span><i>' + m[3] + '</i></button></div>' + (con ? '<ul>' + con + '</ul>' : '') + '</li>';
  const cay = (a, b) => { let h = ''; for (let i = a; i < b;) { let j = i + 1; while (j < b && cap(mucLuc[j]) > cap(mucLuc[i]) && mucLuc[j][0] === mucLuc[i][0]) j++; h += dong(mucLuc[i], i, j > i + 1 ? cay(i + 1, j) : ''); i = j } return h };
  let h = '<ul class="s-goc">' + cay(0, mucLuc.length) + '</ul>';
  if (bai.length) h += '<h3>Theo bài trên web</h3><ul class="s-goc">' + [1, 2, 3].map(ch => '<li data-c="' + ch + '"><div class="s-d c0"><button class="s-gap" data-v="gap" aria-expanded="false" aria-label="Mở danh sách bài">' + ic('mui') + '</button><button class="s-toi" data-v="gap"><span><b>Chương ' + ch + '</b></span></button></div><ul>' +
    bai.filter(b => b.ch === ch).map(b => '<li><div class="s-d c1"><span class="s-gap"></span><button class="s-toi" data-v="toi" data-b="' + b.id + '" data-tr="' + b.tr + '"><span><b>Bài ' + b.b + '.</b> ' + esc(b.ten) + '</span><i>' + b.tr + '</i></button></div></li>').join('') + '</ul></li>').join('') + '</ul>';
  c.innerHTML = h; toMuc();
}
async function toiMuc(b) {
  const m = b.dataset.k ? mucLuc[+b.dataset.k] : null, so = m ? m[3] : +b.dataset.tr;
  chonBai = m ? null : b.dataset.b;
  chon = m ? +b.dataset.k : mucLuc.findIndex(x => x[1] && x[3] === so); if (chon < 0) chon = null;
  if (hep.matches) batMuc(false);
  let i = tu2019(so);
  if (tin.ban !== '2019' && m && m[0]) { const t = await timChu(m[2], i, 25); if (t != null) i = t }
  await den(i);
}
// tìm trang chứa một đoạn chữ, dò lan dần từ trang i ra ±r trang
async function timChu(s, i, r) {
  const can = gon(s);
  for (let d = 0; d <= r; d++) for (const p of d ? [i + d, i - d] : [i]) {
    if (p < 0 || p >= N || !pdf) continue;
    if (gon((await chuCua(p)).map(x => x.str).join('')).includes(can)) return p;
  }
  return null;
}
function toMuc() {
  if (!tin || !$('.s-cay').firstChild) return;
  const t = thay().map(inCua), cuoi = t[t.length - 1];
  let k = -1; mucLuc.forEach((m, i) => { if (m[3] <= cuoi) k = i });
  // ưu tiên mục bắt đầu ngay ở trang trái, hoặc mục vừa bấm nếu trang của nó đang hiện
  const dau = mucLuc.findLastIndex ? mucLuc.findLastIndex(m => m[3] <= t[0]) : k; if (dau >= 0) k = dau;
  if (chon != null && t.includes(mucLuc[chon][3])) k = chon; else chon = null;
  let b = -1; bai.forEach((x, i) => { if (x.tr <= t[0] || (t.includes(x.tr) && i === 0)) b = i });
  const cb = bai.findIndex(x => x.id === chonBai); if (cb >= 0 && t.includes(bai[cb].tr)) b = cb; else chonBai = null;
  for (const x of goc.querySelectorAll('.s-cay [aria-current]')) x.removeAttribute('aria-current');
  for (const x of [goc.querySelector('[data-k="' + k + '"]'), b >= 0 && cuoi < 246 ? goc.querySelector('[data-b="' + bai[b].id + '"]') : null]) {
    if (!x) continue; x.setAttribute('aria-current', 'true');
    for (let li = x.closest('li').parentElement.closest('li'); li; li = li.parentElement.closest('li')) { li.classList.add('mo'); const g = li.querySelector('.s-gap'); g.setAttribute('aria-expanded', 'true') }
  }
  const x = goc.querySelector('[data-k="' + k + '"]'), c = $('.s-cay');
  if (x && goc.classList.contains('co-muc')) { const a = x.getBoundingClientRect(), r = c.getBoundingClientRect(); if (a.top < r.top + 40 || a.bottom > r.bottom - 40) c.scrollTop += a.top - r.top - r.height / 3 }
}
function batMuc(on) {
  goc.classList.toggle('co-muc', on);
  $('.s-thanh [data-v=muc]').setAttribute('aria-expanded', String(on));
  $('#sMuc').inert = !on;
  if (!hep.matches) { ls.set('toc', on); if (pf && mo_) doCo() }
  if (on) toMuc();
}

/* ---------------- mở, đóng ---------------- */
const nen = () => [...document.body.children].filter(x => x !== goc && !/^(SCRIPT|STYLE|LINK)$/.test(x.tagName));
let cssXong = null;
export const dangMo = () => mo_;
/** opts.lessons: danh sách bài của web; opts.trich: {tr: câu trích, dau, cuoi: trang in bản 2019, ve(): chạy khi đóng sách để về câu hỏi} */
export async function mo(opts = {}) {
  if (mo_) return;
  mo_ = true;
  if (!cssXong) {
    cssXong = new Promise((ok, loi) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url('doc-sach.css'); l.onload = ok; l.onerror = loi; document.head.append(l) });
  }
  try { await cssXong } catch (e) { cssXong = null; mo_ = false; throw e }
  if (!goc) dung();
  bai = (opts.lessons || []).map(l => ({ id: l.id, ch: l.ch, b: l.b, ten: l.ten, tr: +(l.gt.match(/tr\.\s*(\d+)/) || [])[1] })).filter(b => b.tr);
  trich = opts.trich || null;
  $('.s-ve').hidden = !trich; $('.s-ve span').textContent = '';
  goc.hidden = false; document.documentElement.classList.add('sach-mo');
  for (const x of nen()) x.inert = true;
  if (!(history.state && history.state.sach)) history.pushState({ ...history.state, sach: 1 }, ''); // nút Back của điện thoại đóng sách
  batMuc(!hep.matches && ls.get('toc', innerWidth >= 1400));
  document.dispatchEvent(new CustomEvent('sach', { detail: true }));
  try {
    await napMucLuc();
    if (pdf) { // file đã mở từ trước trong phiên này
      zoom = 1; doCo();
      if (trich) { const l = ++luot, i = await danhDau(); if (l !== luot || !pf || !mo_) return; pf.turnToPage(i); trang = pf.getCurrentPageIndex() }
      doiTrang();
      return $('.s-khung').focus({ preventScroll: true });
    }
    hopCho('Đang mở sách…');
    const f = await docFile();
    if (!f) return hopChon();
    try { pdf = await moPdf(f.blob) } catch (e) { return hopChon('Không mở được file đã lưu. Hãy chọn lại file.') }
    N = pdf.numPages; tin = f.tin;
    if (mo_) await dungSach();
  } catch (e) { console.error(e); if (mo_) moHop('<h2>Không mở được trình đọc</h2><p>Hãy kiểm tra mạng rồi thử lại.</p><div class="s-hn"><button class="s-chinh" data-v="dong">Đóng</button></div>') }
}
function an() {
  if (!mo_) return; mo_ = false; luot++;
  if (pf) xongLat();
  cancelAnimationFrame(chay); chay = 0; doi = false;
  for (const i of [...o.keys()]) thaO(i);   // trả bộ nhớ canvas, giữ lại file đã mở
  goc.hidden = true; if (pdf) dongHop();
  document.documentElement.classList.remove('sach-mo');
  for (const x of nen()) x.inert = false;
  document.dispatchEvent(new CustomEvent('sach', { detail: false }));
  const v = trich && trich.ve; trich = null; boDau();
  if (v) return v();
  const b = document.getElementById('bSach'); if (b) b.focus({ preventScroll: true });
}
export function dong() { if (!mo_) return; an(); if (history.state && history.state.sach) history.back() }
