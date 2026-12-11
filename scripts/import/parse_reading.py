"""Parse the reading-literacy (Оқу сауаттылығы) .docx into questions/contexts JSON.
Usage: python3 -I parse_reading.py rl.docx out_dir
"""
import json, re, sys, os
import docx

SRC, OUT = sys.argv[1], sys.argv[2]
d = docx.Document(SRC)
LAT = str.maketrans({"А": "A", "В": "B", "С": "C", "Д": "D", "Е": "E"})
OPT = re.compile(r"^\s*([A-EАВСДЕ])\s*[).]\s*(.*)$")
QNUM = re.compile(r"^\s*(\d{1,2})\s*[.)]\s*(.*)$", re.S)

# ---- answer keys: table rows of "N-X" under "K-нұсқа" header rows
keys = {}
cols = None
for r in d.tables[0].rows:
    cells = [c.text.strip() for c in r.cells]
    if all(re.match(r"^\d+-нұсқа$", c) for c in cells if c):
        cols = [int(c.split("-")[0]) for c in cells]
        continue
    for v, c in zip(cols, cells):
        m = re.match(r"^(\d+)\s*-\s*([A-DАВСД])$", c)
        if m:
            keys[(v, int(m.group(1)))] = m.group(2).translate(LAT)

# ---- body lines with variant / text markers
lines = []
for p in d.paragraphs:
    for ln in p.text.split("\n"):
        if ln.strip():
            lines.append(ln.rstrip())

variant = 0
blocks = []  # (variant, text_no, [lines])
for ln in lines:
    s = ln.strip()
    if re.match(r"^(\d+\s*-\s*)?нұсқа$", s, re.I) and len(s) < 15:
        variant += 1
        blocks.append([variant, 1, []])  # a variant may start its 1st text without a "1-мәтін" header
        continue
    m = re.match(r"^(\d)\s*-\s*мәтін$", s, re.I)
    if m:
        if blocks and blocks[-1][0] == variant and not blocks[-1][2]:
            blocks.pop()
        blocks.append([variant, int(m.group(1)), []])
        continue
    if s.lower().startswith("жауап кілттері"):
        break
    if blocks:
        blocks[-1][2].append(s)

questions, contexts, report = [], [], []
expected_by_var = {}
for variant, tno, body in blocks:
    # option runs
    i, segs = 0, []
    is_opt = [bool(OPT.match(l)) for l in body]
    runs = []
    while i < len(body):
        if is_opt[i]:
            j = i
            while j < len(body) and is_opt[j]:
                j += 1
            runs.append((i, j))
            i = j
        else:
            i += 1
    if not runs:
        report.append(f"v{variant} мәтін{tno}: no questions")
        continue
    # passage = before first stem; first stem = short lines right before first option run
    first = runs[0][0]
    want = expected_by_var.get(variant, 1)
    k = first - 1
    qm = QNUM.match(body[k]) if k >= 0 else None
    if not (qm and int(qm.group(1)) == want):
        # the question may be followed by a numbered list of statements ("1. … 2. …")
        j = k
        while j >= 0 and QNUM.match(body[j]) and int(QNUM.match(body[j]).group(1)) != want and len(body[j]) <= 200:
            j -= 1
        if j >= 0 and j < k and QNUM.match(body[j]) and int(QNUM.match(body[j]).group(1)) == want:
            k = j
        elif j < k and j >= 0:
            k = j  # unnumbered stem line above the list
    k = max(k, 0)
    passage = body[:k]
    ctx_id = f"reading_literacy-v{variant}-ctx{tno}"
    title = f"{tno}-мәтін"
    if passage and len(passage[0]) < 80 and len(passage) > 1:
        title = passage[0]
        passage = passage[1:]
    contexts.append({"id": ctx_id, "subject": "reading_literacy", "variant": variant, "title": title, "text": "\n\n".join(passage)})

    prev_end = k
    exp = expected_by_var.get(variant, 1)
    for (a, b) in runs:
        stem = body[prev_end:a]
        opt_lines = body[a:b]
        prev_end = b
        # source quirk: first option written without "A)" — the line right before "B)"
        if OPT.match(opt_lines[0]).group(1).translate(LAT) == "B" and stem:
            opt_lines = ["A) " + stem[-1]] + opt_lines
            stem = stem[:-1]
        # a stem may contain an earlier question that lost its options
        groups, cur = [], []
        for ln in stem:
            m = QNUM.match(ln)
            if m and int(m.group(1)) >= exp and cur and QNUM.match(cur[0]) and int(m.group(1)) == int(QNUM.match(cur[0]).group(1)) + 1 and not re.search(r"[?:]|анықта|тап|жалғастыр|сөйлем", ln) is None:
                groups.append(cur); cur = [ln]; continue
            cur.append(ln)
        if cur:
            groups.append(cur)
        for g in groups[:-1]:
            mm = QNUM.match(g[0])
            report.append(f"v{variant} #{mm.group(1)}: варианттары жоқ — өткізілді")
            exp = int(mm.group(1)) + 1
        g = groups[-1] if groups else []
        m = QNUM.match(g[0]) if g else None
        if m and abs(int(m.group(1)) - exp) <= 1:
            num = int(m.group(1))
            text = "\n".join([m.group(2).strip()] + g[1:]).strip()
        else:
            num = exp
            text = "\n".join(g).strip()
        exp = num + 1
        opts = {}
        for ln in opt_lines:
            om = OPT.match(ln)
            if om:
                opts[om.group(1).translate(LAT)] = om.group(2).strip()
        ans = keys.get((variant, num), "")
        problems = []
        if not text:
            problems.append("сұрақ мәтіні жоқ")
        if len(opts) not in (4, 5):
            problems.append(f"{len(opts)} вариант")
        if not ans:
            problems.append("кілтте жауап жоқ")
        elif ans not in opts:
            problems.append(f"жауап {ans} варианттарда жоқ")
        if problems:
            report.append(f"v{variant} #{num}: " + ", ".join(problems) + " — өткізілді")
            continue
        questions.append({"subject": "reading_literacy", "variant": variant, "num": num, "type": "single",
                          "context_id": ctx_id, "text": text, "options": opts, "items": [], "answer": ans,
                          "flag": False, "note": "", "needs_image": False})
    expected_by_var[variant] = exp

from collections import Counter
c = Counter(q["variant"] for q in questions)
for v in range(1, variant + 1):
    nums = sorted(q["num"] for q in questions if q["variant"] == v)
    if nums != list(range(1, 11)):
        report.append(f"v{v}: {len(nums)} сұрақ қалды {nums}")
os.makedirs(OUT, exist_ok=True)
json.dump(questions, open(os.path.join(OUT, "questions_reading.json"), "w"), ensure_ascii=False)
json.dump(contexts, open(os.path.join(OUT, "contexts_reading.json"), "w"), ensure_ascii=False)
print("variants", variant, "questions", len(questions), "contexts", len(contexts), "keys", len(keys))
print("\n".join(report) or "no problems")
