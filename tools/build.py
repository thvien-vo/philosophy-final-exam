# -*- coding: utf-8 -*-
"""Sinh data.json cho web ôn thi.

- qs, exams, n: sinh y hệt script cũ (../nguon/cong-cu-cu/build_data.py).
- lessons: đọc src/lessons/*.md (front-matter + "# VỞ GHI" + "# SƠ ĐỒ"),
  src/lesson_questions.json và src/flashcards.txt.
Chạy:  python tools/build.py      (cần: pip install markdown)
"""
import json, re, html, pathlib, sys
import markdown

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'

# ---------------------------------------------------------------- qs, exams
Q = json.load(open(SRC / 'bank.json', encoding='utf-8'))
E = json.load(open(SRC / 'exams.json', encoding='utf-8'))
qs = {q['id']: dict(c=q['ch'], t=q['type'][0], q=q['q'], o=q['opts'], a=q['ans'], e=q['ex'], f=q['flag'], s=q['src']) for q in Q}
exams = []
for ch in ('1', '2', '3'):
    for i, t in enumerate(E['practice'][ch], 1):
        exams.append(dict(id=f'c{ch}-{i}', kind='chuong', ch=int(ch), name=f'Chương {ch} – Đề {i}', min=30, qs=t))
for i, t in enumerate(E['mocks'], 1):
    exams.append(dict(id=f'tt-{i}', kind='thithu', name=f'Thi thử – Đề {i}', min=50, qs=t))
meta = {'HK243': ('hk243', 'Học kỳ 243 · 22/08/2025', 'Mã đề 4589', 50),
        'HK233': ('hk233', 'Học kỳ 233 · 15/08/2024', 'Mã đề 1494', 50),
        'HK211 ca 14h': ('hk211-14h', 'Học kỳ 211 · ca 14h00', 'Đề thi trực tuyến', 50),
        'HK211 ca 16h (dự trữ)': ('hk211-16h-dt', 'Học kỳ 211 · ca 16h00 (dự trữ)', '14/12/2021', 50),
        'HK211 ca 16h (chính thức)': ('hk211-16h-ct', 'Học kỳ 211 · ca 16h00 (chính thức)', 'Bản ghi lại chỉ có 11/40 câu · thời gian quy đổi', 14),
        'HK203': ('hk203', 'Học kỳ 203', 'Đề 50 câu · thời gian ước tính', 60)}
for src in ['HK243', 'HK233', 'HK211 ca 14h', 'HK211 ca 16h (dự trữ)', 'HK211 ca 16h (chính thức)', 'HK203']:
    sid, name, note, mins = meta[src]
    exams.append(dict(id=sid, kind='that', name=name, note=note, min=mins, qs=E['real'][src]))

# ---------------------------------------------------------------- danh sách bài
CHUONG = {1: 'Triết học và vai trò của triết học trong đời sống xã hội',
          2: 'Chủ nghĩa duy vật biện chứng',
          3: 'Chủ nghĩa duy vật lịch sử'}
BAI = [  # id, tên, mục giáo trình (bản 2019)
 ('c1-b1', 'Triết học là gì?', 'mục I.1, tr. 5–16'),
 ('c1-b2', 'Vấn đề cơ bản của triết học', 'mục I.2, tr. 16–21'),
 ('c1-b3', 'Biện chứng và siêu hình', 'mục I.3, tr. 21–24'),
 ('c1-b4', 'Sự ra đời và phát triển của triết học Mác – Lênin', 'mục II.1, tr. 24–49'),
 ('c1-b5', 'Đối tượng, chức năng và vai trò của triết học Mác – Lênin', 'mục II.2, II.3, tr. 49–60'),
 ('c2-b1', 'Vật chất', 'mục I.1, tr. 61–77'),
 ('c2-b2', 'Ý thức', 'mục I.2, tr. 77–88'),
 ('c2-b3', 'Mối quan hệ giữa vật chất và ý thức', 'mục I.3, tr. 88–94'),
 ('c2-b4', 'Hai nguyên lý của phép biện chứng duy vật', 'mục II.1, II.2.a, tr. 94–103'),
 ('c2-b5', 'Sáu cặp phạm trù cơ bản', 'mục II.2.b, tr. 103–114'),
 ('c2-b6', 'Quy luật lượng – chất', 'mục II.2.c, tr. 114–119'),
 ('c2-b7', 'Quy luật thống nhất và đấu tranh của các mặt đối lập', 'mục II.2.c, tr. 119–123'),
 ('c2-b8', 'Quy luật phủ định của phủ định', 'mục II.2.c, tr. 123–126'),
 ('c2-b9', 'Lý luận nhận thức', 'mục III, tr. 126–140'),
 ('c3-b1', 'Sản xuất vật chất và phương thức sản xuất', 'mục I.1, I.2.a, tr. 141–147'),
 ('c3-b2', 'Quy luật quan hệ sản xuất phù hợp với trình độ phát triển của lực lượng sản xuất', 'mục I.2.b, tr. 147–150'),
 ('c3-b3', 'Biện chứng giữa cơ sở hạ tầng và kiến trúc thượng tầng', 'mục I.3, tr. 150–156'),
 ('c3-b4', 'Sự phát triển các hình thái kinh tế – xã hội là quá trình lịch sử – tự nhiên', 'mục I.4, tr. 156–163'),
 ('c3-b5', 'Giai cấp và dân tộc', 'mục II, tr. 163–192'),
 ('c3-b6', 'Nhà nước và cách mạng xã hội', 'mục III, tr. 192–209'),
 ('c3-b7', 'Ý thức xã hội', 'mục IV, tr. 209–224'),
 ('c3-b8', 'Triết học về con người', 'mục V, tr. 224–245'),
]

# ---------------------------------------------------------------- inline & markdown
def inline(s):
    """Chữ trong ô sơ đồ: escape HTML rồi xử lý **đậm**, *nghiêng*, ==vàng==, !!hồng!!, %%xanh%%."""
    s = html.escape(s.strip(), quote=False)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)', r'<i>\1</i>', s)
    return hl(s)


def hl(s):
    s = re.sub(r'==(.+?)==', r'<mark class="y">\1</mark>', s)
    s = re.sub(r'!!(.+?)!!', r'<mark class="p">\1</mark>', s)
    s = re.sub(r'%%(.+?)%%', r'<mark class="g">\1</mark>', s)
    return s


BOX = {'dinh-nghia': ('dn', 'Định nghĩa'), 'vi-du': ('vd', 'Ví dụ'), 'bay': ('bay', 'Bẫy trong đề'),
       'cach-doc': ('cd', 'Cách đọc'), 'meo': ('meo', 'Mẹo nhớ')}


def md(text):
    """Markdown khối (vở ghi, chữ giải thích) + highlight + các khối :::."""
    parts, out = {}, []
    lines = text.split('\n')
    i = 0
    while i < len(lines):
        m = re.match(r'^:::\s*([a-z-]+)\s*(.*)$', lines[i])
        if m and m.group(1) in BOX:
            j = i + 1
            while j < len(lines) and lines[j].strip() != ':::':
                j += 1
            cls, label = BOX[m.group(1)]
            label = m.group(2).strip() or label
            key = f'BLOCKX{len(parts)}X'
            parts[key] = (f'<div class="kh {cls}"><span class="kh-l">{html.escape(label)}</span>'
                          + md('\n'.join(lines[i + 1:j])) + '</div>')
            out += ['', key, '']
            i = j + 1
            continue
        out.append(lines[i])
        i += 1
    src = '\n'.join(out)
    src = re.sub(r'^  (- |\d+\. )', r'    \1', src, flags=re.M)
    h = markdown.markdown(hl(src), extensions=['tables', 'sane_lists'])
    for k, v in parts.items():
        h = h.replace(f'<p>{k}</p>', v)
    return h


# ---------------------------------------------------------------- khối ```sodo
KIEU = {'cay-doc', 'cay-ngang', 'chuoi', 'hai-chieu', 'vong', 'so-sanh'}


def parse_attrs(t):
    m = re.search(r'\{([^{}]*)\}\s*$', t)
    a = {}
    if m:
        t = t[:m.start()].rstrip()
        for kv in m.group(1).split(';'):
            if ':' in kv:
                k, v = kv.split(':', 1)
                a[k.strip()] = v.strip()
    return t, a


def parse_list(lines):
    """Danh sách thụt 2 dấu cách mỗi cấp -> cây {t, canh, ngoac, c}."""
    root = {'c': []}
    stack = [(-1, root)]
    for ln in lines:
        m = re.match(r'^(\s*)- (.*)$', ln)
        if not m:
            raise ValueError('Dòng không đúng cú pháp danh sách: ' + ln)
        ind = len(m.group(1).replace('\t', '  ')) // 2
        text, a = parse_attrs(m.group(2))
        node = {'t': inline(text), 'c': []}
        if 'canh' in a: node['canh'] = inline(a['canh'])
        if 'ngoac' in a: node['ngoac'] = inline(a['ngoac'])
        while stack[-1][0] >= ind:
            stack.pop()
        stack[-1][1]['c'].append(node)
        stack.append((ind, node))
    return root['c']


def parse_sodo(body, where):
    lines = body.split('\n')
    d = {'loai': 'so-do'}
    keys, items, table, side = {}, [], [], []
    i = 0
    while i < len(lines):
        ln = lines[i]
        if not ln.strip():
            i += 1; continue
        m = re.match(r'^([a-z-]+):\s*(.*)$', ln)
        if m and not ln.startswith(' '):
            k, v = m.group(1), m.group(2)
            if k == 'ghi-chu-ben':
                i += 1
                while i < len(lines) and (lines[i].startswith('  ') or not lines[i].strip()):
                    side.append(lines[i][2:]); i += 1
                continue
            keys[k] = v
        elif ln.lstrip().startswith('- '):
            items.append(ln)
        elif ln.strip().startswith('|'):
            table.append(ln.strip())
        else:
            raise ValueError(f'{where}: không hiểu dòng "{ln}"')
        i += 1
    k = keys.get('kieu')
    if k not in KIEU:
        raise ValueError(f'{where}: kieu "{k}" không hợp lệ')
    d['kieu'] = k
    if 'tieu-de' in keys: d['tieu_de'] = inline(keys['tieu-de'])
    if side: d['ghi_chu_ben'] = md('\n'.join(side))
    if k in ('cay-doc', 'cay-ngang'):
        tree = parse_list(items)
        if len(tree) != 1:
            raise ValueError(f'{where}: cây phải có đúng 1 gốc')
        d['du_lieu'] = tree[0]
    elif k in ('chuoi', 'vong'):
        d['du_lieu'] = {'c': parse_list(items)}
    elif k == 'hai-chieu':
        d['du_lieu'] = {x: inline(keys[x]) for x in ('trai', 'phai', 'di', 've') if x in keys}
        for x in ('trai-ct', 'phai-ct'):
            if x in keys: d['du_lieu'][x.replace('-', '_')] = inline(keys[x])
    elif k == 'so-sanh':
        rows = [[inline(c) for c in r.strip('|').split('|')] for r in table if not re.match(r'^\|[\s:|-]+\|$', r)]
        d['du_lieu'] = {'dau': rows[0], 'hang': rows[1:]}
    return d


def count_boxes(n):
    return 1 + sum(count_boxes(c) for c in n.get('c', []))


def parse_sodo_part(text, where):
    out, buf = [], []
    pat = re.compile(r'^```sodo\s*\n(.*?)^```\s*$', re.S | re.M)
    pos = 0
    for m in pat.finditer(text):
        add_chu(out, text[pos:m.start()])
        out.append(parse_sodo(m.group(1), where))
        pos = m.end()
    add_chu(out, text[pos:])
    return out


def add_chu(out, chunk):
    # mỗi "## Tiêu đề" mở một thẻ sơ đồ mới: tách để phần chữ luôn bắt đầu bằng <h2> nếu có
    for part in re.split(r'(?m)^(?=## )', chunk):
        if part.strip(): out.append({'loai': 'chu', 'html': md(part)})


# ---------------------------------------------------------------- bài
def front(text):
    m = re.match(r'^---\n(.*?)\n---\n', text, re.S)
    fm = {}
    for ln in m.group(1).split('\n'):
        k, v = ln.split(':', 1); fm[k.strip()] = v.strip()
    return fm, text[m.end():]


LQ = json.load(open(SRC / 'lesson_questions.json', encoding='utf-8'))
FC = [dict(c=int(l.split('|')[0]), q=l.split('|')[1], a=l.split('|')[2].strip())
      for l in open(SRC / 'flashcards.txt', encoding='utf-8') if l.strip()]


# Thẻ thứ k (đếm từ 1, theo dòng của flashcards.txt) thuộc bài nào — gắn tay.
FC_BAI = ['c1-b2', 'c1-b4', 'c1-b5', 'c1-b5', 'c1-b3', 'c1-b2', 'c1-b2', 'c1-b2', 'c2-b1', 'c2-b1',
          'c2-b1', 'c2-b4', 'c2-b7', 'c2-b7', 'c2-b2', 'c2-b1', 'c2-b7', 'c2-b1', 'c2-b4', 'c2-b5',
          'c2-b6', 'c2-b9', 'c2-b1', 'c2-b4', 'c2-b1', 'c2-b2', 'c2-b8', 'c2-b6', 'c2-b6', 'c2-b6',
          'c2-b7', 'c2-b8', 'c2-b7', 'c3-b1', 'c2-b3']
assert len(FC_BAI) == len(FC), (len(FC_BAI), len(FC))
fc_by = {}
for f, lid in zip(FC, FC_BAI):
    fc_by.setdefault(lid, []).append({'q': f['q'], 'a': f['a']})

lessons, warn = [], []
for lid, ten, gt in BAI:
    ch, b = int(lid[1]), int(lid.split('-b')[1])
    L = dict(id=lid, ch=ch, b=b, ten=ten, gt=gt, html='', sodo=[], qids=LQ.get(lid, []), fc=fc_by.get(lid, []), ready=False)
    p = SRC / 'lessons' / f'{lid}.md'
    if p.exists():
        fm, body = front(p.read_text(encoding='utf-8'))
        if fm.get('id') != lid:
            raise ValueError(f'{p.name}: id trong front-matter khác tên file')
        L['ten'], L['gt'] = fm.get('ten', ten), fm.get('giao_trinh', gt)
        m = re.match(r'\s*# VỞ GHI\s*\n(.*?)^# SƠ ĐỒ\s*\n(.*)$', body, re.S | re.M)
        if not m:
            raise ValueError(f'{p.name}: thiếu "# VỞ GHI" hoặc "# SƠ ĐỒ"')
        h = md(m.group(1))
        L['html'] = ''.join('<section class="page">' + s + '</section>' for s in re.split(r'(?=<h2>)', h) if s.strip())
        L['sodo'] = parse_sodo_part(m.group(2), p.name)
        L['ready'] = True
        for k in re.findall(r'CẦN KIỂM TRA:([^>]*)-->', p.read_text(encoding='utf-8')):
            warn.append(f'{lid}: CẦN KIỂM TRA:{k.strip()}')
    lessons.append(L)

# ---------------------------------------------------------------- lời giải thích (src/giai_thich/c1..c3.json)
# Viết một lần cho mỗi câu gốc. Câu trùng ở đề khác có thể xếp phương án theo thứ tự khác,
# nên chữ cái A/B/C/D được đổi theo nội dung phương án. Không khớp được thì câu đó phải viết riêng.
GT = {}
for ch in (1, 2, 3):
    p = SRC / 'giai_thich' / f'c{ch}.json'
    if p.exists(): GT.update(json.loads(p.read_text(encoding='utf-8')))
QB = {q['id']: q for q in Q}


def chuan(s):
    return re.sub(r'[\W_]+', ' ', s.lower()).strip()


def giai_thich(q):
    g = GT.get(q['id'])
    doi = {c: c for c in 'ABCDEFGH'}
    if not g:
        g = GT.get(q['group'])
        if not g: return None
        goc = QB[q['group']]
        moi = {chuan(o): 'ABCDEFGH'[i] for i, o in enumerate(q['opts'])}
        doi = {'ABCDEFGH'[i]: moi.get(chuan(o)) for i, o in enumerate(goc['opts'])}
        if None in doi.values() or len(q['opts']) != len(goc['opts']) or \
                {doi['ABCDEFGH'[a]] for a in goc['ans']} != {'ABCDEFGH'[a] for a in q['ans']}:
            warn.append(f'{q["id"]}: phương án khác câu gốc {q["group"]}, cần lời giải thích riêng')
            return None
    sx = lambda d: dict(sorted((doi[k], v) for k, v in d.items()))
    r = dict(n=f'Trang {g["trang"]} · Chương {g["chuong"]} · Mục {g["muc"]}: {g["ten_muc"]}', b=g['bai'],
             tr=g['trich'], gt=g['giai_thich'], s=sx(g['sai']))
    if g.get('dung'): r['d'] = sx(g['dung'])
    if g.get('truc_tiep') is False: r['kt'] = 1
    if g.get('meo'): r['m'] = g['meo']
    if g.get('ghi_chu'): r['k'] = g['ghi_chu']
    return r


for q in Q:
    g = giai_thich(q)
    if g: qs[q['id']]['g'] = g

# ---------------------------------------------------------------- ghi file
# câu -> bài học; câu trùng giữa các đề đi theo câu đại diện (group)
q2l = {i: lid for lid, ids in LQ.items() for i in ids}
ql = {q['id']: q2l[q['id'] if q['id'] in q2l else q['group']] for q in Q}
data = dict(n=len([q for q in Q if q['group'] == q['id']]), qs=qs, exams=exams, chuong=CHUONG, lessons=lessons, ql=ql)
s = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
(ROOT / 'data.json').write_text(s, encoding='utf-8')
ready = [l for l in lessons if l['ready']]
print(len(s) // 1024, 'KB ·', len(exams), 'đề ·', len(qs), 'câu ·', f'{len(ready)}/{len(lessons)} bài đã soạn ·', sum('g' in q for q in qs.values()), 'câu có lời giải thích mới')
kinds = {}
for l in ready:
    nd = [x for x in l['sodo'] if x['loai'] == 'so-do']
    for x in nd: kinds[x['kieu']] = kinds.get(x['kieu'], 0) + 1
    print(f"  {l['id']}: {len(nd)} sơ đồ ({', '.join(x['kieu'] for x in nd)}) · {len(l['qids'])} câu thi · {len(l['fc'])} thẻ")
print('  Số sơ đồ theo kiểu:', kinds)
for w in warn: print('  ⚠', w)
