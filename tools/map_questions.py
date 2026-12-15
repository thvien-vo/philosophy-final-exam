# -*- coding: utf-8 -*-
"""Gắn mỗi câu không trùng trong src/bank.json vào đúng 1 bài.

Cách gắn: chấm điểm theo từ khóa (câu hỏi x3, đáp án + giải thích x1),
chọn bài điểm cao nhất; hòa điểm thì ưu tiên bài thuộc chương của câu.
Các câu khó gắn được chỉnh tay trong MANUAL.
Kết quả: src/lesson_questions.json  { "c2-b6": ["id1", ...], ... }
Chạy:  python tools/map_questions.py
"""
import json, re, sys, collections, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BANK = ROOT / 'src' / 'bank.json'
OUT = ROOT / 'src' / 'lesson_questions.json'

LESSONS = ['c1-b1', 'c1-b2', 'c1-b3', 'c1-b4', 'c1-b5',
           'c2-b1', 'c2-b2', 'c2-b3', 'c2-b4', 'c2-b5', 'c2-b6', 'c2-b7', 'c2-b8', 'c2-b9',
           'c3-b1', 'c3-b2', 'c3-b3', 'c3-b4', 'c3-b5', 'c3-b6', 'c3-b7', 'c3-b8']

# Bước 1 gắn vào nhóm (G-QL = 3 quy luật, G-SX = sản xuất + LLSX–QHSX),
# bước 2 tách nhóm thành bài bằng SPLIT / SUB.
GROUPS = ['c1-b1', 'c1-b2', 'c1-b3', 'c1-b4', 'c1-b5',
          'c2-b1', 'c2-b2', 'c2-b3', 'c2-b4', 'c2-b5', 'G-QL', 'c2-b9',
          'G-SX', 'c3-b3', 'c3-b4', 'c3-b5', 'c3-b6', 'c3-b7', 'c3-b8']

CHAT = r'(?<!bản )(?<!vật )(?<!tính )\bchất\b'
SPLIT = {
 'G-QL': {
  'c2-b6': [(r'\blượng\b', 2), (CHAT, 2), (r'điểm nút|bước nhảy|\bđộ\b', 5),
            (r'tả khuynh|hữu khuynh|nôn nóng|đốt cháy giai đoạn|không dám', 5),
            (r'cách thức|phương thức của sự vận động', 4), (r'mài sắt|kiến tha|tích tiểu|nóng chảy|tháng 8', 5),
            (r'trăng mờ|gò với núi|tính quy định', 4)],
  'c2-b7': [(r'mâu thuẫn', 4), (r'mặt đối lập|đối lập', 4), (r'thống nhất|đấu tranh', 2),
            (r'hạt nhân|nguồn gốc (và|,) động lực|nguồn gốc của sự vận động', 5),
            (r'cung và cầu|tức nước|trong rủi|mùa cau|chẳng chua|đồng nhất', 5), (r'đối kháng', 4)],
  'c2-b8': [(r'phủ định', 5), (r'xoáy ốc|chu kỳ', 4), (r'cái mới|kế thừa|tre già|hậu sinh|vi xử lý', 4),
            (r'khuynh hướng', 3)],
 },
 'G-SX': {
  'c3-b1': [(r'sản xuất vật chất|sản xuất xã hội|hoạt động sản xuất', 4), (r'phương thức sản xuất', 2),
            (r'người lao động|công cụ|tư liệu|đối tượng lao động|khoa học', 3),
            (r'năng suất|thước đo|trung gian|vượt trước|chất xúc tác|phân phối|sở hữu', 3),
            (r'lực lượng sản xuất (bao gồm|là)|quan hệ sản xuất là|tính chất (của|xã hội hoá|xã hội hóa)', 4),
            (r'tiêu chuẩn khách quan|thủ công|cơ giới|tự động hóa|nguồn lực', 4),
            (r'tách khỏi tự nhiên|tiền đề|cơ sở tồn tại|sinh hoạt', 3)],
  'c3-b2': [(r'phù hợp', 4), (r'quyết định', 1), (r'tác động trở lại|kìm hãm|thúc đẩy', 3),
            (r'xiềng xích|cối xay|cách mạng xã hội', 5), (r'nhiều thành phần|vận dụng|kế thừa|muốn phát triển kinh tế', 4),
            (r'bắt đầu từ|thay thế các hình thức sở hữu|mâu thuẫn', 4), (r'quy luật', 2)],
 },
}
# Chỉnh tay ở bước 2
SUB = {
 'sd-031': 'c2-b6', 'sd-032': 'c2-b6', 'sd-126': 'c2-b6', 'sd-033': 'c2-b6', '203-11': 'c2-b6', '211c-07': 'c2-b6',
 'sd-091': 'c2-b6', 'sd-127': 'c2-b6', '233-20': 'c2-b6', 'sd-079': 'c2-b6',
 '211b-03': 'c2-b7', '203-21': 'c2-b7', 'img-06': 'c2-b7', 'sd-074': 'c2-b7', 'sd-046': 'c2-b7', 'sd-077': 'c2-b7',
 '211b-34': 'c2-b7', 'sd-122': 'c2-b7', '233-12': 'c2-b7', 'sd-060': 'c2-b7', 'sd-068': 'c2-b7', '243-22': 'c2-b3',
 'sd-063': 'c2-b8', '233-13': 'c2-b8', '233-16': 'c2-b8', 'img-07': 'c2-b8', '211c-01': 'c2-b8', 'sd-045': 'c2-b8',
 'sd-081': 'c2-b6', 'sd-086': 'c2-b6',
 'sd-135': 'c3-b1', '243-10': 'c3-b1', '243-17': 'c3-b1',
 '233-26': 'c3-b2', 'sd-095': 'c3-b2', 'sd-097': 'c3-b2', 'sd-098': 'c3-b2', 'sd-099': 'c3-b2', 'sd-100': 'c3-b2',
 'sd-105': 'c3-b2', 'sd-130': 'c3-b2',
}

# (bài, [(mẫu regex, trọng số), ...]) – viết thường, không phân biệt hoa thường
RULES = {
 'c1-b1': [(r'thế kỷ (thứ )?viii|tk viii|ra đời trong điều kiện|nguồn gốc (nhận thức|xã hội) của triết học|triết học (chỉ )?xuất hiện', 3),
           (r'darśana|darsana|philosoph|triết gia|yêu mến sự thông thái|tình yêu sự thông thái', 3),
           (r'thế giới quan', 2), (r'khoa học của (các|mọi) khoa học|kinh viện|giáo hội|trung cổ', 3),
           (r'đối tượng nghiên cứu của triết học|đặc trưng của (tri thức|quan điểm) triết học|tính giai cấp', 3),
           (r'tôn giáo sơ khai|tô tem|huyền thoại|tín ngưỡng nguyên thủy', 3),
           (r'xem xét lý tính, trừu tượng|britannica|phỉ báng triết học|hệ thống quan điểm lý luận chung nhất', 3),
           (r'trung hoa|ấn độ|hy lạp', 1), (r'địa lý và thiên văn|phát hiện (lớn )?về địa lý', 3)],
 'c1-b2': [(r'vấn đề cơ bản', 4), (r'tư duy với tồn tại|tư duy và tồn tại', 3),
           (r'duy tâm (khách quan|chủ quan)|duy vật chất phác|duy vật siêu hình|nhị nguyên|nhất nguyên', 3),
           (r'khả tri|bất khả tri|hoài nghi|gnosticism|agnosticism', 4),
           (r'ý niệm|tri giác|trời sinh tính|lửa|đêmôcrít|nguyên tử', 2),
           (r'chủ nghĩa duy (vật|tâm)', 1), (r'nguồn gốc của chủ nghĩa duy tâm', 4),
           (r'thế kỷ xvii|bacon|hobbes|spinoza', 2), (r'phủ nhận đặc tính', 3)],
 'c1-b3': [(r'siêu hình', 2), (r'phương pháp tư duy', 3), (r'cô lập|tĩnh tại', 2),
           (r'âm dương|ngũ hành|tự phát thời cổ đại|chất phác', 2),
           (r'cantơ|kant|hêghen|hegel|phíchtơ|sêlinh', 2), (r'biện chứng (duy tâm|chất phác)', 3),
           (r'thấy cây|nhìn thấy những sự vật riêng biệt', 4), (r'hợp lý thì tồn tại', 4)],
 'c1-b4': [(r'ra đời (của )?triết học mác|triết học mác ra đời|điều kiện (kinh tế|ra đời)', 4),
           (r'hiến chương', 4), (r'kinh tế chính trị|kinh tế - chính trị|không tưởng', 4),
           (r'tế bào|tiến hóa|tiến hoá|bảo toàn và chuyển hóa|bảo toàn và chuyển hoá|ba phát (minh|kiến)', 3),
           (r'kế thừa trực tiếp|tiền đề lý luận|phoiơbắc|feuerbach', 3),
           (r'bước ngoặt', 4), (r'lênin bảo vệ|giai đoạn lênin|đế quốc', 3),
           (r'sáng lập', 3), (r'1841|1844|1848', 3), (r'không triệt để|trước mác', 2)],
 'c1-b5': [(r'vai trò (nền tảng|của triết học mác)|đóng vai trò là', 2), (r'đổi mới|1986|kim chỉ nam', 3),
           (r'toàn cầu hóa|toàn cầu hoá', 3), (r'tự phát, mò mẫm|mò mẫm|tùy tiện', 4),
           (r'chức năng', 2), (r'khoa học hiện đại', 3),
           (r'triết học mác\s*-\s*lênin là hệ thống|với sự ra đời của triết học mác', 4),
           (r'thế giới quan duy vật và phương pháp luận biện chứng', 4),
           (r'kinh tế thị trường|định hướng xã hội chủ nghĩa', 1)],
 'c2-b1': [(r'vật chất là (một )?phạm trù|định nghĩa vật chất|định nghĩa về vật chất|thực tại khách quan', 4),
           (r'chép lại, chụp lại', 3), (r'rơnghen|tia x|phóng xạ|điện tử|khủng hoảng (trong )?vật lý|vật lý học', 3),
           (r'vận động', 1), (r'đứng im|quảng tính|không gian|thời gian', 3),
           (r'năm hình thức|cao nhất, phức tạp nhất|ăngghen định nghĩa "?vận động|định nghĩa vận động', 4),
           (r'thống nhất ở tính vật chất|tính thống nhất vật chất', 4), (r'tồn tại là phạm trù', 4),
           (r'nguồn gốc của (sự )?vận động', 4), (r'cách mạng khoa học tự nhiên cuối', 4)],
 'c2-b2': [(r'nguồn gốc (tự nhiên|xã hội) của ý thức', 5), (r'ý thức', 1), (r'phản ánh', 2),
           (r'bộ óc|óc tiết ra|gan tiết ra mật', 4), (r'tâm lý của động vật|trình độ phản ánh|tính định hướng', 4),
           (r'tri thức', 2), (r'lao động', 1), (r'ngôn ngữ', 2),
           (r'di chuyển vào trong đầu óc', 4), (r'tái tạo những đặc điểm', 4), (r'thuộc tính của', 1)],
 'c2-b3': [(r'mối quan hệ giữa vật chất và ý thức|quan hệ giữa vật chất và ý thức', 5),
           (r'cường điệu vai trò nhân tố chủ quan|chủ quan duy ý chí|duy ý chí', 4),
           (r'tôn trọng (tính )?khách quan|năng động chủ quan', 3),
           (r'làm chủ tốt hơn tự nhiên', 3)],
 'c2-b4': [(r'mối liên hệ phổ biến|các mối liên hệ|mối liên hệ', 3), (r'toàn diện', 3),
           (r'lịch sử\s*[–-]\s*cụ thể|nhập gia tùy tục', 3), (r'phát triển', 1),
           (r'nguyên lý về (sự )?phát triển', 4), (r'tiến bộ|tiến hóa', 2),
           (r'ngụy biện|chiết trung|phiến diện', 3), (r'tăng, giảm (thuần túy )?về lượng', 4),
           (r'còn da lông mọc', 5), (r'khuynh hướng của sự phát triển', 1),
           (r'phép biện chứng duy vật nghiên cứu', 3), (r'nhìn bao quát', 4),
           (r'thống nhất vật chất', 1), (r'một lỗi nhỏ|nguyên nhân, dự báo', 3)],
 'c2-b5': [(r'cái riêng|cái chung|cái đơn nhất', 4), (r'nguyên nhân\s*(và|–|-)\s*kết quả|nguyên nhân là', 4),
           (r'tất nhiên\s*(và|–|-)\s*ngẫu nhiên', 4), (r'nội dung\s*(và|–|-)\s*hình thức', 4),
           (r'bản chất\s*(và|–|-)\s*hiện tượng|hiện tượng', 2), (r'khả năng', 3), (r'cặp phạm trù', 4),
           (r'nhân dạng|dấu vân tay', 4), (r'hiện thực', 1)],
 'G-QL': [(r'lượng|chất', 1), (r'điểm nút|bước nhảy|\bđộ\b', 4), (r'mâu thuẫn', 3),
           (r'mặt đối lập|đối lập', 3), (r'thống nhất và đấu tranh', 4), (r'phủ định', 3),
           (r'xoáy ốc|cái mới|kế thừa', 2), (r'tục ngữ|câu ca dao', 2), (r'hạt nhân', 3),
           (r'tả khuynh|hữu khuynh|nôn nóng|đốt cháy giai đoạn|không dám', 4),
           (r'cách thức|khuynh hướng|nguồn gốc và động lực|nguồn gốc, động lực', 2),
           (r'quy luật', 1), (r'cung và cầu', 4)],
 'c2-b9': [(r'thực tiễn', 2), (r'nhận thức', 1), (r'chân lý', 4), (r'lý luận', 2),
           (r'kinh nghiệm|giáo điều', 3), (r'cảm tính|lý tính|trực quan sinh động|tư duy trừu tượng', 4),
           (r'cơ sở của nhận thức|động lực của nhận thức|tiêu chuẩn', 3)],
 'G-SX': [(r'lực lượng sản xuất', 3), (r'quan hệ sản xuất', 3), (r'sản xuất vật chất|sản xuất xã hội', 3),
           (r'phương thức sản xuất', 2), (r'công cụ lao động|người lao động|tư liệu|đối tượng lao động', 3),
           (r'xiềng xích|cối xay', 4), (r'sở hữu|phân phối|chất xúc tác', 2),
           (r'cách mạng khoa học kĩ thuật|cách mạng khoa học kỹ thuật|năng suất lao động', 4),
           (r'nhiều thành phần|tổ chức quản lý', 3), (r'thước đo|vượt trước|trung gian', 3)],
 'c3-b3': [(r'cơ sở hạ tầng|hạ tầng', 4), (r'kiến trúc thượng tầng', 4),
           (r'duy vật kinh tế|nhân tố kinh tế là nhân tố quyết định duy nhất|tuyệt đối hóa kinh tế', 4),
           (r'mầm mống|tàn dư', 2), (r'quyền lực mạnh nhất', 4)],
 'c3-b4': [(r'hình thái kinh tế', 4), (r'lịch sử\s*-\s*tự nhiên|lịch sử – tự nhiên', 4),
           (r'quá độ|bỏ qua|rút ngắn|sản xuất nhỏ', 3), (r'chính đảng', 3)],
 'c3-b5': [(r'giai cấp', 2), (r'đấu tranh giai cấp|hình thức đấu tranh', 4), (r'dân tộc', 3),
           (r'thị tộc|bộ lạc|bộ tộc', 4), (r'lãnh thổ|chủ quyền|biên giới', 3),
           (r'xã hội học tư sản|cùng một chức năng xã hội', 4)],
 'c3-b6': [(r'nhà nước', 3), (r'cách mạng xã hội', 3)],
 'c3-b7': [(r'tồn tại xã hội', 4), (r'ý thức xã hội', 4), (r'đạo đức', 3), (r'sinh hoạt vật chất', 4),
           (r'quan hệ vật chất với các quan hệ tinh thần', 4)],
 'c3-b8': [(r'con người', 1), (r'bản chất (của )?con người', 4), (r'tổng hòa', 4), (r'tha hóa', 4),
           (r'quần chúng|vĩ nhân|lãnh tụ', 4), (r'giống vật duy nhất', 4), (r'chủ thể của', 2)],
}

# Gắn tay: các câu từ khóa không phân định được hoặc dễ gắn nhầm
MANUAL = {
 # Chương 1
 '243-01': 'c1-b1', '211a-21': 'c1-b1', '203-40': 'c1-b1', '211a-22': 'c1-b1', '203-45': 'c1-b1',
 '243-07': 'c1-b1', '243-38': 'c1-b1', '243-40': 'c1-b1', '211b-26': 'c1-b1', '211b-17': 'c1-b1',
 '203-16': 'c1-b1', '211b-32': 'c1-b1', '211a-32': 'c1-b1', '203-36': 'c1-b1', '211a-35': 'c1-b1',
 '203-15': 'c1-b1', '243-28': 'c1-b1', '233-25': 'c1-b1', '211c-03': 'c1-b1', '203-44': 'c1-b1',
 '233-31': 'c1-b1', '211b-31': 'c1-b1', '203-02': 'c1-b1', '203-31': 'c1-b1', '203-34': 'c1-b1',
 'sd-026': 'c1-b1',
 '211a-02': 'c1-b2', '211b-01': 'c1-b2', '211a-30': 'c1-b2', '203-43': 'c1-b2', 'sd-028': 'c1-b2',
 'sd-003': 'c1-b2', '203-23': 'c1-b2', '211b-12': 'c1-b2', 'sd-019': 'c1-b2', '211a-27': 'c1-b2',
 'sd-017': 'c1-b2', '211b-25': 'c1-b2', '203-37': 'c1-b2', '233-34': 'c1-b2', 'sd-018': 'c1-b2',
 '211a-31': 'c1-b3', '211c-02': 'c1-b3', '211b-29': 'c1-b3', '203-09': 'c1-b3', '243-05': 'c1-b3',
 'img-27': 'c1-b3', 'img-16': 'c1-b3', '211a-38': 'c1-b3', '211b-23': 'c1-b3', '203-50': 'c1-b3',
 '233-28': 'c1-b4', '211a-37': 'c1-b4', '243-31': 'c1-b4', 'img-21': 'c1-b4', 'sd-023': 'c1-b4',
 '211b-37': 'c1-b5', '243-36': 'c1-b5', '233-37': 'c1-b5', '211b-21': 'c1-b5', '211b-40': 'c1-b5',
 'sd-005': 'c1-b5', 'sd-006': 'c1-b5', '233-32': 'c1-b5', '233-33': 'c1-b5', '211a-25': 'c1-b5',
 # Chương 2
 '203-05': 'c2-b1', 'sd-090': 'c2-b1', '211b-39': 'c2-b1', '203-10': 'c2-b1', 'sd-027': 'c2-b1',
 'sd-020': 'c2-b1', 'sd-029': 'c2-b1', '211b-18': 'c2-b1', '211c-09': 'c2-b1', '203-27': 'c2-b1',
 '203-03': 'c2-b1', 'img-02': 'c2-b1', '211a-40': 'c2-b1', '211b-10': 'c2-b1',
 '233-05': 'c2-b2', '233-07': 'c2-b2', '233-30': 'c2-b2', '243-29': 'c2-b2', '243-30': 'c2-b2',
 '243-23': 'c2-b2', '211a-06': 'c2-b2', 'img-18': 'c2-b2',
 'img-03': 'c2-b3', '233-03': 'c2-b3', '211b-24': 'c2-b3',
 '243-24': 'c2-b4', '203-47': 'c2-b4', 'img-20': 'c2-b4', '243-12': 'c2-b4', '243-11': 'c2-b4',
 '233-19': 'c2-b4', '211a-39': 'c2-b4', '233-14': 'c2-b4', 'sd-034': 'c2-b4', '233-08': 'c2-b4',
 '211a-28': 'c2-b4', '203-42': 'c2-b4', '233-01': 'c2-b4', '211c-10': 'c2-b4', 'sd-030': 'c2-b4',
 'sd-129': 'c2-b4', 'img-30': 'c2-b4', 'img-04': 'c2-b4', '233-18': 'c2-b4', '203-01': 'c2-b4',
 'sd-031': 'G-QL', 'sd-032': 'G-QL', '211b-03': 'G-QL', 'sd-126': 'G-QL', '203-21': 'G-QL',
 'sd-063': 'G-QL', 'img-06': 'G-QL', '233-13': 'G-QL', '233-16': 'G-QL', 'img-07': 'G-QL',
 'sd-081': 'G-QL', '243-22': 'c2-b3',
 '243-19': 'c2-b5', '243-32': 'c2-b5', '211b-38': 'c2-b5', 'img-08': 'c2-b5', 'img-22': 'c2-b5',
 'sd-040': 'c2-b5', '243-20': 'c2-b5', 'sd-041': 'c2-b5',
 '203-11': 'G-QL', '211c-07': 'G-QL', 'sd-033': 'G-QL',
 'sd-042': 'c2-b9', 'sd-043': 'c2-b9', 'sd-044': 'c2-b9', 'sd-049': 'c2-b9', 'img-14': 'c2-b9',
 'img-23': 'c2-b9', 'img-29': 'c2-b9', 'sd-120': 'c2-b9',
 # Chương 3
 '243-21': 'G-SX', '233-09': 'G-SX', '243-04': 'G-SX', 'img-28': 'G-SX', 'sd-103': 'G-SX',
 '211b-36': 'G-SX', '233-17': 'G-SX', '211c-05': 'G-SX', 'sd-016': 'G-SX', 'sd-133': 'G-SX',
 '243-08': 'G-SX', '243-17': 'G-SX', '203-20': 'c3-b6', 'sd-115': 'G-SX', '233-26': 'G-SX',
 '211b-15': 'G-SX', '233-40': 'G-SX', 'img-10': 'G-SX', 'sd-110': 'G-SX', 'sd-114': 'G-SX',
 '211a-23': 'c1-b2', '203-19': 'c3-b5', '203-29': 'c3-b4',
 '243-03': 'c3-b3', '203-48': 'c3-b3', '243-15': 'c3-b3', '211c-08': 'c3-b3', '203-32': 'c3-b3',
 '203-35': 'c3-b3', '243-18': 'c3-b3', 'sd-131': 'c3-b3',
 '203-49': 'c3-b4', 'img-17': 'c3-b4', 'img-13': 'c3-b4', 'sd-050': 'c3-b4', '211b-30': 'c3-b4',
 'sd-132': 'c3-b4', '203-28': 'c3-b4', '243-02': 'G-SX', '211a-16': 'G-SX',
 '203-22': 'c3-b5', 'sd-051': 'c3-b5', 'img-19': 'c3-b5', '211b-16': 'c3-b5',
 '203-18': 'c3-b7', '233-21': 'c3-b7', 'sd-138': 'c3-b7', 'img-12': 'c3-b7', '233-23': 'c3-b7',
 '243-14': 'c3-b8', '243-16': 'c3-b8', '243-39': 'c3-b8', 'img-15': 'c3-b8', 'img-24': 'c3-b8',
 '211b-14': 'c3-b8', '211c-06': 'c3-b8',
}


def text_of(q):
    return q['q'].lower(), (' '.join(q['opts']) + ' ' + (q.get('ex') or '')).lower()


def score(q, rules_by=None):
    qt, rest = text_of(q)
    s = {}
    for les, rules in (rules_by or RULES).items():
        v = 0
        for pat, w in rules:
            v += 3 * w * len(re.findall(pat, qt)) + w * min(len(re.findall(pat, rest)), 3)
        s[les] = v
    return s


def main():
    Q = json.load(open(BANK, encoding='utf-8'))
    U = [q for q in Q if q['group'] == q['id']]
    out = {k: [] for k in LESSONS}
    auto, manual, weak = 0, 0, []
    for q in U:
        if q['id'] in MANUAL:
            les = MANUAL[q['id']]; manual += 1
        else:
            s = score(q)
            ch = f"c{q['ch']}-"
            les = max(GROUPS, key=lambda k: (s[k], {'G-QL': 'c2-', 'G-SX': 'c3-'}.get(k, k[:3]) == ch))
            if s[les] == 0:
                weak.append(q['id'])
            auto += 1
        if les in SPLIT:
            if q['id'] in SUB:
                les = SUB[q['id']]
            else:
                sub = SPLIT[les]
                s2 = score(q, sub)
                les = max(sub, key=lambda k: s2[k])
        out[les].append(q['id'])
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    total = sum(len(v) for v in out.values())
    print(f'{total}/{len(U)} câu đã gắn (tự động {auto}, tay {manual})')
    for k in LESSONS:
        print(f'  {k}: {len(out[k])}')
    if weak:
        print('Không khớp từ khóa nào (đã gắn theo chương):', ', '.join(weak))
    if '-v' in sys.argv:
        byid = {q['id']: q for q in U}
        for k in LESSONS:
            print('\n##', k)
            for i in out[k]:
                tag = 'T' if (i in MANUAL and i not in SUB and MANUAL[i] not in SPLIT) or i in SUB else 'A'
                print(f'  [{tag}] {i} (ch{byid[i]["ch"]}) {byid[i]["q"][:110]}')


if __name__ == '__main__':
    main()
