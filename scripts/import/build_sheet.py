"""Build the Google Sheets template (xlsx) + app seed JSON from parsed data.
Usage: python3 -I build_sheet.py <data_dir> <app_dir> <xlsx_out>
"""
import json, sys, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation

DATA, APP, XLSX = sys.argv[1:4]
qs = json.load(open(os.path.join(DATA, "questions.json"), encoding="utf8"))
cs = json.load(open(os.path.join(DATA, "contexts.json"), encoding="utf8"))
# reading literacy (parsed by parse_reading.py)
if os.path.exists(os.path.join(DATA, "questions_reading.json")):
    qs += json.load(open(os.path.join(DATA, "questions_reading.json"), encoding="utf8"))
    cs += json.load(open(os.path.join(DATA, "contexts_reading.json"), encoding="utf8"))

SUBJECT_NAMES = {
    "kaz_history": "Қазақстан тарихы", "chemistry": "Химия", "biology": "Биология",
    "geography": "География", "world_history": "Дүниежүзі тарихы", "law": "Құқық негіздері",
    "informatics": "Информатика", "math": "Математика", "physics": "Физика",
    "english": "Ағылшын тілі", "math_literacy": "Математикалық сауаттылық", "reading_literacy": "Оқу сауаттылығы",
}
LET = "ABCDEF"

Q_HEADERS = ["id", "subject", "variant", "num", "type", "context_id", "question",
             "A", "B", "C", "D", "E", "F", "item_1", "item_2", "answer", "image_url",
             "teacher_check", "teacher_note", "lang"]
q_rows = []
for q in qs:
    qid = f"{q['subject']}-v{q['variant']}-q{q['num']}"
    q["id"] = qid
    items = q["items"] + ["", ""]
    q_rows.append([qid, q["subject"], q["variant"], q["num"], q["type"], q["context_id"], q["text"],
                   *[q["options"].get(l, "") for l in LET], items[0], items[1], q["answer"], "",
                   "TRUE" if (q["flag"] or q["needs_image"]) else "FALSE",
                   (q["note"] + (" | суретті image_url-ға қосу керек" if q["needs_image"] else "")).strip(" |"), "kk"])

# image-based questions (math, physics, english, math literacy) cut from PDFs
img_q_path = os.path.join(DATA, "questions_img.json")
img_c_path = os.path.join(DATA, "contexts_img.json")
img_qs = json.load(open(img_q_path, encoding="utf8")) if os.path.exists(img_q_path) else []
img_cs = json.load(open(img_c_path, encoding="utf8")) if os.path.exists(img_c_path) else []
for q in img_qs:
    qid = f"{q['subject']}-v{q['variant']}-q{q['num']}"
    items = q["items"] + ["", ""]
    q_rows.append([qid, q["subject"], q["variant"], q["num"], q["type"], q["context_id"], "",
                   *[q["options"].get(l, "") for l in LET], items[0], items[1], q["answer"], q["image"],
                   "FALSE", "сұрақ суретте (PDF-тен)", "kk"])
    qs.append({**q, "variants_only": True})

C_HEADERS = ["id", "subject", "variant", "title", "text"]
c_rows = [[c["id"], c["subject"], c["variant"], c["title"], c["text"]] for c in cs]
c_rows += [[c["id"], c["subject"], c["variant"], "Мәтін", f"![]({c['image']})"] for c in img_cs]

variants = {}
for q in qs:
    variants.setdefault(q["subject"], set()).add(q["variant"])

T_HEADERS = ["test_id", "title", "kind", "sections", "duration_min", "active", "shuffle_options",
             "show_answers", "max_violations", "attempts_allowed", "classes", "open_from", "close_at", "lang"]
t_rows = []
ENT_PAIRS = [("math", "physics"), ("math", "informatics"), ("math", "geography"),
             ("chemistry", "biology"), ("biology", "geography"), ("english", "world_history"),
             ("geography", "english"), ("world_history", "law"), ("world_history", "geography")]
for a, b in ENT_PAIRS:
    n = min(len(variants[a]), len(variants[b]), len(variants["kaz_history"]), len(variants["math_literacy"]), len(variants["reading_literacy"]))
    for v in range(1, n + 1):
        t_rows.append([f"ent-{a}-{b}-v{v}", f"Пробный ҰБТ: {SUBJECT_NAMES[a]} + {SUBJECT_NAMES[b]} — {v}-нұсқа",
                       "ent", f"math_literacy:{v};reading_literacy:{v};kaz_history:{v};{a}:{v};{b}:{v}", 240, "TRUE", "TRUE", "after_close",
                       3, 1, "", "", "", "kk"])
for s in SUBJECT_NAMES:
    for v in sorted(variants[s]):
        dur = 30 if s == "kaz_history" else 20 if s in ("math_literacy", "reading_literacy") else 80
        t_rows.append([f"{s}-v{v}", f"{SUBJECT_NAMES[s]} — {v}-нұсқа", "practice", f"{s}:{v}", dur,
                       "TRUE", "TRUE", "immediately", 3, 3, "", "", "", "kk"])

S_HEADERS = ["id", "full_name", "class", "login", "password", "role", "profile_subjects", "target_score"]
s_rows = [
    ["t001", "Мұғалім", "", "teacher", "sha256:22fc963f9e182fa76acdf0a342fa9cc4fc24726703ffea0274c6215b1a55f13f", "teacher", "", ""],
]
R_HEADERS = ["submitted_at", "attempt_id", "student_id", "student_name", "class", "test_id", "test_title",
             "score", "max_score", "percent", "section_scores", "duration_sec", "violations", "status", "answers"]
A_HEADERS = ["started_at", "attempt_id", "student_id", "test_id", "deadline", "seed"]
E_HEADERS = ["ts", "attempt_id", "student_id", "type", "detail"]
README = [
    ["DLS · Пробный ҰБТ — дерекқор кестесі"],
    [""],
    ["Questions", "Сұрақтар. type: single (1 балл) | multi (6 жауап, 2 балл) | match (2 балл). answer: single — B; multi — A,C,E; match — 1-B,2-D"],
    ["", "teacher_check = TRUE — мұғалім тексеруі керек (⚠ немесе сурет жоқ). image_url — суреттің сілтемесі (Google Drive public / imgur)."],
    ["Contexts", "26–30 сұрақтарға арналған мәтіндер. Questions.context_id осы кестенің id-ына сілтейді."],
    ["Tests", "Тесттер. sections: пән:нұсқа; бөліп жазу — нүктелі үтір. kind: ent | practice. show_answers: immediately | after_close | never"],
    ["", "max_violations — неше бұзушылықтан кейін тест автоматты түрде тапсырылады. classes — бос болса барлығына (немесе 11A,11B)."],
    ["lang", "Questions және Tests кестелеріндегі lang: kk (қазақша) немесе ru (орысша). Орысша тест қосу: сұрақтарды id-і бірегей (мысалы ru-chemistry-v1-q1) және lang=ru етіп қосыңыз, Tests-ке lang=ru жолын қосыңыз."],
    ["Students", "Оқушылар мен мұғалімдер. role: student | teacher. password: жай мәтін немесе sha256:<hex> (scripts/hash-password.mjs)."],
    ["Results", "Платформа автоматты түрде толтырады — қолмен өзгертпеңіз."],
    ["Attempts", "Басталған әрекеттер (платформа толтырады)."],
    ["Events", "Әр қадам: жауап, тексерілмей шығу, fullscreen-нен шығу, т.б. (платформа толтырады)."],
]

wb = Workbook()
hdr_fill = PatternFill("solid", fgColor="213A7A")
hdr_font = Font(bold=True, color="FFFFFF")


def sheet(name, headers, rows, widths=None, first=False):
    ws = wb.active if first else wb.create_sheet(name)
    ws.title = name
    ws.append(headers)
    for r in rows:
        ws.append(r)
    for c in ws[1]:
        c.fill = hdr_fill; c.font = hdr_font
    ws.freeze_panes = "A2"
    for i, w in enumerate(widths or [], start=1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = w
    return ws


ws = sheet("README", ["DLS ENT"], [], first=True)
ws.delete_rows(1)
for r in README:
    ws.append(r)
ws["A1"].font = Font(bold=True, size=14, color="2F62D9")
ws.column_dimensions["A"].width = 14; ws.column_dimensions["B"].width = 140

qw = sheet("Questions", Q_HEADERS, q_rows, [26, 13, 8, 6, 8, 22, 60] + [22] * 8 + [10, 24, 12, 40])
for row in qw.iter_rows(min_row=2, max_col=7, min_col=7):
    for c in row:
        c.alignment = Alignment(wrap_text=True, vertical="top")
dv = DataValidation(type="list", formula1='"single,multi,match"', allow_blank=False)
qw.add_data_validation(dv); dv.add(f"E2:E{len(q_rows)+1}")
sheet("Contexts", C_HEADERS, c_rows, [24, 14, 8, 30, 120])
sheet("Tests", T_HEADERS, t_rows, [34, 54, 10, 44, 12, 8, 14, 14, 14, 16, 12, 18, 18])
sheet("Students", S_HEADERS, s_rows, [8, 26, 8, 14, 14, 10, 24, 12])
sheet("Results", R_HEADERS, [], [20, 24, 10, 22, 8, 30, 40, 8, 10, 8, 40, 12, 10, 14, 60])
sheet("Attempts", A_HEADERS, [], [20, 24, 10, 30, 20, 12])
sheet("Events", E_HEADERS, [], [20, 24, 10, 18, 60])
wb.save(XLSX)

# ---- app seed (same shape as sheet rows → app parses both identically) ----
seed = os.path.join(APP, "data", "seed")
os.makedirs(seed, exist_ok=True)
for name, headers, rows in [("Questions", Q_HEADERS, q_rows), ("Contexts", C_HEADERS, c_rows),
                            ("Tests", T_HEADERS, t_rows), ("Students", S_HEADERS, s_rows)]:
    json.dump([headers] + [[str(x) for x in r] for r in rows],
              open(os.path.join(seed, f"{name}.json"), "w", encoding="utf8"), ensure_ascii=False)
print("questions", len(q_rows), "contexts", len(c_rows), "tests", len(t_rows))
