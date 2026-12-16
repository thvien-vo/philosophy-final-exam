# -*- coding: utf-8 -*-
"""Kiểm tra lời giải thích trong src/giai_thich/c1..c3.json với PDF giáo trình 2019.

Mỗi câu phải đạt:
  1. câu trích ("trich") có nguyên văn trong PDF (chỉ bỏ qua khoảng trắng, xuống dòng,
     số hiệu chú thích nhỏ và phần chú thích cuối trang);
  2. "trang" đúng bằng trang IN chứa câu trích ("115" hoặc "115–116" nếu vắt trang);
  3. "muc" + "ten_muc" là đề mục có thật và trang trích nằm trong mục đó;
  4. đủ phần giải thích cho từng phương án, mã bài học đúng, không quá 60 từ trích;
  5. trích phụ trong lời giải dạng “...” (tr. N) cũng đúng nguyên văn và đúng trang.

Chạy:  python tools/verify_quotes.py              kiểm tra mọi câu đã viết
       python tools/verify_quotes.py --du         báo lỗi cả khi còn câu chưa viết
       python tools/verify_quotes.py --ngoac      liệt kê thêm chữ trong “...” không có trong giáo trình/đề
       python tools/verify_quotes.py --trang 115  in chữ của trang in 115
       python tools/verify_quotes.py --tim "..."  tìm một đoạn, cho biết trang in
Cần:   pdftohtml (poppler) và ../nguon/giao-trinh/*.pdf (hoặc biến môi trường GIAO_TRINH)
"""
import collections, html, json, os, pathlib, re, shutil, subprocess, sys, tempfile, unicodedata

sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
TOI_DA_TU = 60

# Đề mục giáo trình: (chương, mục, tên, trang in bắt đầu). Tên cũng được dò lại trong PDF.
MUC = [
 (1, 'I.1.a', 'Nguồn gốc của triết học', 5),
 (1, 'I.1.b', 'Khái niệm Triết học', 8),
 (1, 'I.1.c', 'Vấn đề đối tượng của triết học trong lịch sử', 11),
 (1, 'I.1.d', 'Triết học - hạt nhân lý luận của thế giới quan', 13),
 (1, 'I.2', 'Vấn đề cơ bản của triết học', 16),
 (1, 'I.2.a', 'Nội dung vấn đề cơ bản của triết học', 16),
 (1, 'I.2.b', 'Chủ nghĩa duy vật và chủ nghĩa duy tâm', 17),
 (1, 'I.2.c', 'Thuyết có thể biết (Thuyết Khả tri) và thuyết không thể biết (Thuyết Bất khả tri)', 19),
 (1, 'I.3.a', 'Khái niệm biện chứng và siêu hình trong lịch sử', 21),
 (1, 'I.3.b', 'Các hình thức của phép biện chứng trong lịch sử', 23),
 (1, 'II.1.a', 'Những điều kiện lịch sử của sự ra đời triết học Mác', 24),
 (1, 'II.1.b', 'Những thời kỳ chủ yếu trong sự hình thành và phát triển của Triết học Mác', 30),
 (1, 'II.1.c', 'Thực chất và ý nghĩa cuộc cách mạng trong triết học do C.Mác và Ph.Ăngghen thực hiện', 37),
 (1, 'II.1.d', 'Giai đoạn Lênin trong sự phát triển Triết học Mác', 40),
 (1, 'II.2.a', 'Khái niệm triết học Mác - Lênin', 49),
 (1, 'II.2.b', 'Đối tượng của triết học Mác - Lênin', 50),
 (1, 'II.2.c', 'Chức năng của triết học Mác - Lênin', 51),
 (1, 'II.3', 'Vai trò của triết học Mác - Lênin trong đời sống xã hội và trong sự nghiệp đổi mới ở Việt Nam hiện nay', 53),
 (2, 'I.1.a', 'Quan niệm của chủ nghĩa duy tâm và chủ nghĩa duy vật trước C.Mác về phạm trù vật chất', 61),
 (2, 'I.1.b', 'Cuộc cách mạng trong khoa học tự nhiên cuối thế kỷ XIX, đầu thế kỷ XX và sự phá sản của các quan điểm duy vật siêu hình về vật chất', 63),
 (2, 'I.1.c', 'Quan niệm của triết học Mác - Lênin về vật chất', 64),
 (2, 'I.1.d', 'Các hình thức tồn tại của vật chất', 68),
 (2, 'I.1.e', 'Tính thống nhất vật chất của thế giới', 74),
 (2, 'I.2.a', 'Nguồn gốc của ý thức', 77),
 (2, 'I.2.b', 'Bản chất của ý thức', 82),
 (2, 'I.2.c', 'Kết cấu của ý thức', 84),
 (2, 'I.3', 'Mối quan hệ giữa vật chất và ý thức', 88),
 (2, 'I.3.a', 'Quan điểm của chủ nghĩa duy tâm và chủ nghĩa duy vật siêu hình', 89),
 (2, 'I.3.b', 'Quan điểm của chủ nghĩa duy vật biện chứng', 90),
 (2, 'II.1.a', 'Biện chứng khách quan và biện chứng chủ quan', 94),
 (2, 'II.1.b', 'Khái niệm phép biện chứng duy vật', 95),
 (2, 'II.2', 'Nội dung của phép biện chứng duy vật', 96),
 (2, 'II.2.a', 'Hai nguyên lý của phép biện chứng duy vật', 96),
 (2, 'II.2.a', 'Nguyên lý về mối liên hệ phổ biến', 97),
 (2, 'II.2.a', 'Nguyên lý về sự phát triển', 100),
 (2, 'II.2.b', 'Các cặp phạm trù cơ bản của phép biện chứng duy vật', 103),
 (2, 'II.2.b', 'Cái riêng và cái chung', 104),
 (2, 'II.2.b', 'Nguyên nhân và kết quả', 106),
 (2, 'II.2.b', 'Tất nhiên và ngẫu nhiên', 107),
 (2, 'II.2.b', 'Nội dung và hình thức', 109),
 (2, 'II.2.b', 'Bản chất và hiện tượng', 110),
 (2, 'II.2.b', 'Khả năng và hiện thực', 111),
 (2, 'II.2.c', 'Các quy luật cơ bản của phép biện chứng duy vật', 114),
 (2, 'II.2.c', 'Quy luật từ những thay đổi về lượng dẫn đến những thay đổi về chất và ngược lại', 115),
 (2, 'II.2.c', 'Quy luật thống nhất và đấu tranh các mặt đối lập', 119),
 (2, 'II.2.c', 'Quy luật phủ định của phủ định', 123),
 (2, 'III.1', 'Các nguyên tắc của lý luận nhận thức duy vật biện chứng', 126),
 (2, 'III.2', 'Nguồn gốc, bản chất của nhận thức', 126),
 (2, 'III.3', 'Thực tiễn và vai trò của thực tiễn đối với nhận thức', 129),
 (2, 'III.4', 'Các giai đoạn cơ bản của quá trình nhận thức', 134),
 (2, 'III.5', 'Tính chất của chân lý', 137),
 (3, 'I', 'HỌC THUYẾT HÌNH THÁI KINH TẾ - XÃ HỘI', 141),
 (3, 'I.1', 'Sản xuất vật chất là cơ sở của sự tồn tại và phát triển xã hội', 141),
 (3, 'I.2.a', 'Phương thức sản xuất', 143),
 (3, 'I.2.b', 'Quy luật quan hệ sản xuất phù hợp với trình độ phát triển của lực lượng sản xuất', 147),
 (3, 'I.3.a', 'Khái niệm cơ sở hạ tầng và kiến trúc thượng tầng của xã hội', 150),
 (3, 'I.3.b', 'Quy luật về mối quan hệ biện chứng giữa cơ sở hạ tầng và kiến trúc thượng tầng của xã hội', 152),
 (3, 'I.4.a', 'Phạm trù hình thái kinh tế - xã hội', 156),
 (3, 'I.4.b', 'Tiến trình lịch sử - tự nhiên của xã hội loài người', 157),
 (3, 'I.4.c', 'Giá trị khoa học bền vững và ý nghĩa cách mạng', 159),
 (3, 'II.1.a', 'Giai cấp', 163),
 (3, 'II.1.b', 'Đấu tranh giai cấp', 169),
 (3, 'II.1.c', 'Đấu tranh giai cấp của giai cấp vô sản', 174),
 (3, 'II.2.a', 'Các hình thức cộng đồng người trước khi hình thành dân tộc', 180),
 (3, 'II.2.b', 'Dân tộc - hình thức cộng đồng người phổ biến hiện nay', 182),
 (3, 'II.3.a', 'Quan hệ giai cấp - dân tộc', 187),
 (3, 'II.3.b', 'Quan hệ giai cấp, dân tộc với nhân loại', 190),
 (3, 'III.1', 'Nhà nước', 192),
 (3, 'III.1.a', 'Nguồn gốc của nhà nước', 193),
 (3, 'III.1.b', 'Bản chất của nhà nước', 194),
 (3, 'III.1.c', 'Đặc trưng cơ bản của nhà nước', 195),
 (3, 'III.1.d', 'Chức năng cơ bản của nhà nước', 196),
 (3, 'III.1.e', 'Các kiểu và hình thức nhà nước', 198),
 (3, 'III.2.a', 'Nguồn gốc của cách mạng xã hội', 201),
 (3, 'III.2.b', 'Bản chất của cách mạng xã hội', 202),
 (3, 'III.2.c', 'Phương pháp cách mạng', 206),
 (3, 'III.2.d', 'Vấn đề cách mạng xã hội trên thế giới hiện nay', 208),
 (3, 'IV.1.a', 'Khái niệm tồn tại xã hội', 209),
 (3, 'IV.1.b', 'Các yếu tố cơ bản của tồn tại xã hội', 209),
 (3, 'IV.2.a', 'Khái niệm ý thức xã hội', 210),
 (3, 'IV.2.b', 'Kết cấu của ý thức xã hội', 210),
 (3, 'IV.2.c', 'Tính giai cấp của ý thức xã hội', 212),
 (3, 'IV.2.d', 'Quan hệ biện chứng giữa tồn tại xã hội và ý thức xã hội', 213),
 (3, 'IV.2.e', 'Các hình thái ý thức xã hội', 213),
 (3, 'V.1', 'Khái niệm con người và bản chất con người', 224),
 (3, 'V.2', 'Hiện tượng tha hóa con người và vấn đề giải phóng con người', 229),
 (3, 'V.3.a', 'Quan hệ giữa cá nhân và xã hội', 232),
 (3, 'V.3.b', 'Vai trò của quần chúng nhân dân và lãnh tụ trong lịch sử', 235),
 (3, 'V.4', 'Vấn đề con người trong sự nghiệp cách mạng ở Việt Nam', 239),
]


def bo_trang(s):
    return re.sub(r'\s+', '', unicodedata.normalize('NFC', s))


def trang_in(pdf_so, so_chan_trang):
    """Số trang PDF -> số trang in. File này in số ở chân trang; lấy đúng số đó.
    (Hai số trùng nhau ở mọi trang 2–249; hàm vẫn đọc số in thật để lệch là phát hiện ngay.)"""
    if so_chan_trang is None:
        if pdf_so == 1:
            return 1            # bìa trong, không in số
        raise SystemExit(f'Trang PDF {pdf_so}: không đọc được số trang in')
    return so_chan_trang


def doc_giao_trinh():
    """-> {trang in: chữ thân trang}; bỏ số trang, số hiệu chú thích và chú thích cuối trang."""
    p = os.environ.get('GIAO_TRINH')
    pdf = pathlib.Path(p) if p else next((ROOT.parent / 'nguon' / 'giao-trinh').glob('*.pdf'))
    with tempfile.TemporaryDirectory() as td:   # tên file có dấu làm pdftohtml lỗi trên Windows
        shutil.copy(pdf, pathlib.Path(td) / 'gt.pdf')
        subprocess.run(['pdftohtml', '-xml', '-i', '-q', 'gt.pdf', 'gt'], cwd=td, check=True, stderr=subprocess.DEVNULL)
        x = (pathlib.Path(td) / 'gt.xml').read_text(encoding='utf-8', errors='replace')
    co = {}
    trang = {}
    for m in re.finditer(r'<page number="(\d+)".*?</page>', x, re.S):
        so, dong = None, []
        for f in re.finditer(r'<fontspec id="(\d+)" size="(\d+)"', m.group(0)):
            co[f.group(1)] = int(f.group(2))
        for t in re.finditer(r'<text top="(-?\d+)"[^>]*? font="(\d+)">(.*?)</text>', m.group(0), re.S):
            top, font, s = int(t.group(1)), t.group(2), html.unescape(re.sub(r'<[^>]+>', '', t.group(3)))
            if top > 1150 and re.fullmatch(r'\s*\d+\s*', s) and co[font] >= 18:
                so = int(s); continue
            if co[font] < 18:
                continue
            dong.append(s)
        trang[trang_in(int(m.group(1)), so)] = unicodedata.normalize('NFC', ' '.join(dong))
    return trang


class GiaoTrinh:
    def __init__(self):
        self.trang = doc_giao_trinh()
        tho, so = [], []          # chữ không khoảng trắng + trang của từng chữ
        self.ranh = set()         # vị trí bắt đầu một từ
        for n in sorted(self.trang):
            for w in self.trang[n].split():
                self.ranh.add(len(tho))
                tho += w; so += [n] * len(w)
        self.chu, self.so = ''.join(tho), so

    def tim(self, s):
        """Mọi (trang đầu, trang cuối) chứa nguyên văn s, bắt đầu và kết thúc trọn từ."""
        k, out, i = bo_trang(s), [], -1
        while k and (i := self.chu.find(k, i + 1)) >= 0:
            j = i + len(k)
            dau = i in self.ranh or not (self.chu[i - 1].isalnum() and k[0].isalnum())
            cuoi = j >= len(self.chu) or j in self.ranh or not (self.chu[j].isalnum() and k[-1].isalnum())
            if dau and cuoi:
                out.append((self.so[i], self.so[j - 1]))
        return out


def ghi_trang(a, b):
    return str(a) if a == b else f'{a}–{b}'


def kiem_tra(gt):
    loi, n = [], 0
    canh_bao = []
    for i, (ch, muc, ten, tr) in enumerate(MUC):
        if not any(a == tr for a, _ in gt.tim(ten)):
            loi.append(f'MỤC {ch}/{muc}: không thấy đề mục "{ten}" ở trang {tr} (thấy ở {gt.tim(ten)[:5]})')
    Q = {q['id']: q for q in json.load(open(SRC / 'bank.json', encoding='utf-8'))}
    LQ = json.load(open(SRC / 'lesson_questions.json', encoding='utf-8'))
    bai = {i: b for b, ids in LQ.items() for i in ids}
    thuong = gt.chu.lower()
    nhom = collections.Counter(q['group'] for q in Q.values())
    nhom.update({i: 1 for i, q in Q.items() if q['group'] != i})
    da = set()
    for ch in (1, 2, 3):
        p = SRC / 'giai_thich' / f'c{ch}.json'
        if not p.exists():
            continue
        for qid, g in json.loads(p.read_text(encoding='utf-8')).items():
            n += 1
            L = lambda s: loi.append(f'{qid}: {s}')
            if qid not in Q: L('id câu không có trong ngân hàng'); continue
            if qid in da: L('viết trùng')
            da.add(qid); q = Q[qid]
            if q['ch'] != ch: L(f'câu của chương {q["ch"]} nằm trong c{ch}.json')
            for k in ('chuong', 'muc', 'ten_muc', 'trang', 'bai', 'trich', 'giai_thich', 'sai'):
                if not g.get(k) and not (k == 'sai' and len(q['ans']) == len(q['opts'])): L(f'thiếu "{k}"')
            if g['bai'] not in LQ: L(f'không có bài {g["bai"]}')
            if g['bai'] != bai.get(qid if qid in bai else q['group']): L(f'bài {g["bai"]} khác bài gắn với câu ({bai.get(qid if qid in bai else q["group"])})')
            if len(g['trich'].split()) > TOI_DA_TU: L(f'câu trích dài {len(g["trich"].split())} từ')
            cho = [ghi_trang(a, b) for a, b in gt.tim(g['trich'])]
            if not cho: L('KHÔNG thấy câu trích trong giáo trình'); continue
            if g['trang'] not in cho: L(f'sai số trang: ghi {g["trang"]}, đúng là {", ".join(cho)}')
            dau, cuoi = int(g['trang'].split('–')[0]), int(g['trang'].split('–')[-1])
            khop = [k for k, m in enumerate(MUC) if m[:3] == (g['chuong'], g['muc'], g['ten_muc'])]
            if not khop:
                L(f'không có mục {g["chuong"]}/{g["muc"]}: {g["ten_muc"]}')
            else:
                k = khop[0]
                # mục kết thúc ở đề mục kế tiếp không nằm bên trong nó
                het = next((m[3] for m in MUC[k + 1:] if not m[1].startswith(MUC[k][1] + '.') and
                            not (m[1] == MUC[k][1] and re.match('Các (cặp|quy luật)|Hai nguyên', MUC[k][2]))), 245)
                if not (MUC[k][3] <= dau and cuoi <= het): L(f'trang {g["trang"]} nằm ngoài mục (tr. {MUC[k][3]}–{het})')
            can = {'ABCDEFGH'[i] for i in range(len(q['opts'])) if i not in q['ans']}
            if set(g['sai']) != can: L(f'phần "sai" có {sorted(g["sai"])}, cần {sorted(can)}')
            if len(q['ans']) > 1 and set(g.get('dung', {})) != {'ABCDEFGH'[i] for i in q['ans']}:
                L('câu nhiều đáp án phải có "dung" cho từng đáp án')
            loi_van = [g['giai_thich'], *g['sai'].values(), *g.get('dung', {}).values(), g.get('meo', ''), g.get('ghi_chu', '')]
            de = bo_trang(q['q'] + '|' + '|'.join(q['opts'])).lower()
            for t in loi_van:
                for m in re.finditer(r'“([^”]+)”(?: \(tr\. (\d+(?:–\d+)?)\))?', t):
                    o = gt.tim(m.group(1))
                    if m.group(2):      # trích thêm trong lời giải có ghi trang: phải đúng nguyên văn và đúng trang
                        if m.group(2) not in [ghi_trang(*x) for x in o]: L(f'trích phụ sai chữ hoặc sai trang: “{m.group(1)}” (tr. {m.group(2)})')
                    elif not o and bo_trang(m.group(1)).lower() not in de and bo_trang(m.group(1)).lower() not in thuong:
                        canh_bao.append(f'{qid}: chữ trong ngoặc kép không có trong giáo trình/đề: “{m.group(1)}”')
            if nhom[qid] > 1 and re.search(r'\b[Pp]hương án [A-H]\b|\b[Đđ]áp án [A-H]\b', ' '.join(loi_van)):
                L('câu có bản trùng ở đề khác (thứ tự phương án khác): đừng nhắc chữ cái A/B/C/D trong lời văn')
    goc = {i for i, q in Q.items() if q['group'] == i}
    return loi, canh_bao, n, sorted(goc - da)


def main():
    a = sys.argv[1:]
    gt = GiaoTrinh()
    if a[:1] == ['--trang']:
        for n in range(int(a[1]), int(a[-1]) + 1):
            print(f'===== trang in {n}'); print(re.sub(r'\s+', ' ', gt.trang[n]))
        return
    if a[:1] == ['--tim']:
        print([ghi_trang(*x) for x in gt.tim(a[1])] or 'không thấy'); return
    loi, canh_bao, n, thieu = kiem_tra(gt)
    if '--ngoac' in a:
        for x in canh_bao: print('! xem lại:', x)
    for x in loi: print('✗', x)
    sai = len({x.split(':')[0] for x in loi})
    print(f'Đã kiểm tra {n} câu · đạt {n - sai if sai <= n else 0}/{n} · còn {len(thieu)} câu gốc chưa viết')
    if loi or ('--du' in a and thieu):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
