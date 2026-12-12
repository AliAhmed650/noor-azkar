#!/usr/bin/env python3
"""يولّد ملفات data/hadith/ من مشروعي hadith-api (النص والحكم) و hadith-json (أسماء الأبواب بالعربية).
الاستخدام: python3 tools/build_hadith.py SRC_DIR
حيث SRC_DIR يحوي ara-<book>.json من fawazahmed0/hadith-api و hj-<book>.json من AhmedBaset/hadith-json."""
import collections, json, os, re, sys

BOOKS = [('bukhari', 'صحيح البخاري'), ('muslim', 'صحيح مسلم'), ('abudawud', 'سنن أبي داود'),
         ('tirmidhi', 'جامع الترمذي'), ('nasai', 'سنن النسائي'), ('ibnmajah', 'سنن ابن ماجه'),
         ('malik', 'موطأ مالك')]
SCHOLARS = {'Al-Albani': 'الألباني', 'Zubair Ali Zai': 'زبير علي زئي', 'Salim al-Hilali': 'سليم الهلالي'}
# أي حكم غير موجود هنا لا يُعرض، حتى لا نترجم حكمًا بالتخمين
GRADES = {'Sahih': 'صحيح', 'Daif': 'ضعيف', 'Hasan': 'حسن', 'Hasan Sahih': 'حسن صحيح',
          'Isnaad Hasan': 'إسناده حسن', 'Isnaad Sahih': 'إسناده صحيح', 'Sahih Isnaad': 'صحيح الإسناد',
          'Hasan Isnaad': 'حسن الإسناد', 'Daif Isnaad': 'ضعيف الإسناد', 'Sahih Lighairihi': 'صحيح لغيره',
          'Hasan Lighairihi': 'حسن لغيره', 'Very Daif': 'ضعيف جدًا', 'Mawdu': 'موضوع', 'Munkar': 'منكر',
          'Shadh': 'شاذ', 'Sahih Muslim': 'صحيح (م)', 'Sahih Bukhari': 'صحيح (خ)',
          'Sahih - Agreed Upon': 'صحيح متفق عليه', 'Sahih - Bukhari And Muslim': 'صحيح (خ، م)',
          'Mauquf Sahih': 'صحيح موقوف', 'Sahih Muquf': 'صحيح موقوف', 'Mauquf Daif': 'ضعيف موقوف',
          'Daif Muquf': 'ضعيف موقوف', 'Maqtu Sahih': 'صحيح مقطوع', 'Sahih Maqtu': 'صحيح مقطوع',
          'Maqtu Daif': 'ضعيف مقطوع', 'Daif Maqtu': 'ضعيف مقطوع', 'Mauquf Hasan': 'حسن موقوف',
          'Hasan Maqtu': 'حسن مقطوع'}

def letters(s):
    return re.sub(r'[^ء-ي]', '', s)

def clean(s):
    return re.sub(r'\s+', ' ', s.replace('\\', '').replace('{', '﴿').replace('}', '﴾')).strip()

def grade(h):
    for g in h.get('grades') or []:
        if g['name'] in SCHOLARS:
            v = GRADES.get(g['grade'].strip())
            return v + ' · ' + SCHOLARS[g['name']] if v else ''
    return ''

def js(path, key, value):
    with open(path, 'w', encoding='utf-8') as f:
        f.write('(window.NOOR_DATA=window.NOOR_DATA||{})[%s]=%s;\n'
                % (json.dumps(key), json.dumps(value, ensure_ascii=False, separators=(',', ':'))))

src, out = sys.argv[1], 'data/hadith'
index = []
for book, title in BOOKS:
    api = json.load(open(f'{src}/ara-{book}.json', encoding='utf-8'))
    hj = json.load(open(f'{src}/hj-{book}.json', encoding='utf-8'))
    chapter_of = {letters(h['arabic'])[-60:]: h['chapterId'] for h in hj['hadiths']}
    names = {c['id']: c['arabic'] for c in hj['chapters']}
    sections = collections.defaultdict(list)
    for h in api['hadiths']:
        if h['text'].strip():
            sections[h['reference']['book']].append(h)
    os.makedirs(f'{out}/{book}', exist_ok=True)
    chapters = []
    for sec, items in sorted(sections.items()):
        votes = collections.Counter(chapter_of.get(letters(h['text'])[-60:]) for h in items)
        votes.pop(None, None)
        name = names[votes.most_common(1)[0][0]]
        if sec == 0 and book == 'bukhari':
            name = 'أحاديث متفرقة'
        if sec == 0 and book == 'muslim':
            name = 'المقدمة'
        js(f'{out}/{book}/{sec}.js', f'hadith/{book}/{sec}',
           [[h['hadithnumber'], clean(h['text']), grade(h)] for h in items])
        chapters.append([sec, name, len(items)])
    index.append({'id': book, 'name': title, 'ch': chapters})
    print(book, len(chapters), sum(c[2] for c in chapters))
js(f'{out}/index.js', 'hadith/index', index)
