"""Cut ENT PDFs (math, math literacy, physics, english) into one image per question / context,
and parse the answer keys. Output: questions_img.json, contexts_img.json, PNG/WEBP files.
Usage: python3 -I crop_pdfs.py <uploads_dir> <public_q_dir> <data_out_dir>
"""
import json, os, re, subprocess, sys, glob, tempfile, logging
import pdfplumber
from PIL import Image, ImageOps

logging.getLogger("pdfminer").setLevel(logging.ERROR)
UP, PUB, OUT = sys.argv[1:4]
DPI = 150
S = DPI / 72
LET = "ABCDEF"
questions, contexts, report = [], [], []


def lines_of(page):
    words = page.extract_words(keep_blank_chars=False, use_text_flow=False)
    rows = []
    for w in sorted(words, key=lambda w: (round(w["top"] / 3), w["x0"])):
        if rows and abs(rows[-1]["top"] - w["top"]) < 3.5:
            rows[-1]["words"].append(w)
        else:
            rows.append({"top": w["top"], "words": [w]})
    for r in rows:
        r["words"].sort(key=lambda w: w["x0"])
        r["text"] = " ".join(w["text"] for w in r["words"])
        r["x0"] = r["words"][0]["x0"]
        r["bottom"] = max(w["bottom"] for w in r["words"])
    return rows


def sequential(marks):
    # question numbers must go 1,2,3… within a variant; numbered list lines inside a question are dropped
    out, last = [], 0
    for m in marks:
        c = m[3]
        if c[0] in ("variant", "stop"):
            last = 0
        if c[0] == "q":
            if c[1] != last + 1:
                continue
            last = c[1]
        out.append(m)
    return out


def render(pdf, page_no, tmp):
    base = os.path.join(tmp, f"p{page_no}")
    out = base + ".png"
    if not os.path.exists(out):
        subprocess.run(["pdftoppm", "-r", str(DPI), "-f", str(page_no + 1), "-l", str(page_no + 1), "-png", "-singlefile", pdf, base], check=True)
    return Image.open(out).convert("RGB")


def autocrop(img, pad=10):
    g = ImageOps.invert(img.convert("L")).point(lambda v: 255 if v > 28 else 0)
    box = g.getbbox()
    if not box:
        return None
    l, t, r, b = box
    return img.crop((max(l - pad, 0), max(t - pad, 0), min(r + pad, img.width), min(b + pad, img.height)))


def stitch(parts):
    parts = [p for p in parts if p is not None]
    if not parts:
        return None
    w = max(p.width for p in parts)
    h = sum(p.height for p in parts)
    out = Image.new("RGB", (w, h), "white")
    y = 0
    for p in parts:
        out.paste(p, (0, y)); y += p.height
    return out


def save(img, rel):
    path = os.path.join(PUB, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img = img.convert("L")  # these PDFs are black on white — grayscale is much smaller
    img.save(path, "WEBP", quality=82, method=6)
    return "/q/" + rel


def process(pdf, subject, classify, footer_cut, top_cut, tmp, fixed_variant=None):
    """classify(line) -> None | ('q', num) | ('ctx',) | ('header',) | ('variant', n) | ('stop',)"""
    doc = pdfplumber.open(pdf)
    marks = []
    variant = fixed_variant
    for pi, page in enumerate(doc.pages):
        for ln in lines_of(page):
            c = classify(ln)
            if c:
                marks.append((pi, ln["top"], ln["bottom"], c))
    marks = sequential(marks)
    # regions
    items = []
    variant = fixed_variant
    stopped = False
    for i, (pi, top, bottom, c) in enumerate(marks):
        if c[0] == "variant":
            variant = c[1]; stopped = False; continue
        if c[0] == "stop":
            stopped = True; continue
        if stopped or c[0] == "header":
            continue
        start = (pi, top - 3) if c[0] == "q" else (pi, bottom + 2)  # ctx starts below its header line
        nxt = marks[i + 1] if i + 1 < len(marks) else None
        end = (nxt[0], nxt[1] - 3) if nxt else (len(doc.pages) - 1, None)
        items.append((variant, c, start, end))
    for variant, c, (sp, sy), (ep, ey) in items:
        parts = []
        for p in range(sp, ep + 1):
            page = doc.pages[p]
            img = render(pdf, p, tmp)
            y0 = sy if p == sp else top_cut
            y1 = ey if (p == ep and ey is not None) else page.height - footer_cut
            y1 = min(y1, page.height - footer_cut)
            if y1 - y0 < 4:
                continue
            parts.append(autocrop(img.crop((0, int(y0 * S), img.width, int(y1 * S)))))
        img = stitch(parts)
        if img is None:
            report.append(f"EMPTY {subject} v{variant} {c}"); continue
        if c[0] == "q":
            rel = f"{subject}/v{variant}-q{c[1]}.webp"
            questions.append({"subject": subject, "variant": variant, "num": c[1], "image": save(img, rel)})
        else:
            n = sum(1 for x in contexts if x["subject"] == subject and x["variant"] == variant) + 1
            rel = f"{subject}/v{variant}-ctx{n}.webp"
            contexts.append({"id": f"{subject}-v{variant}-ctx{n}", "subject": subject, "variant": variant, "image": save(img, rel)})


# ---------------- MATH ----------------
def cls_math(ln):
    t = ln["text"]
    if ln["x0"] > 90:
        return None
    m = re.match(r"^№\s*(\d+)\s*[-–]\s*(\d+)\s*[.．]", t)
    if m:
        return ("ctx",)
    m = re.match(r"^№\s*(\d+)\s*[.．]", t)
    if m:
        return ("q", int(m.group(1)))
    if t.startswith("ДҰРЫС ЖАУАПТАР"):
        return ("stop",)
    return None


def math_keys():
    keys = {}
    for f in glob.glob(os.path.join(UP, "Математика", "*КІЛТ*.pdf")):
        txt = subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True, text=True).stdout
        lines = [l for l in txt.split("\n") if l.strip()]
        i = 0
        while i < len(lines):
            m = re.match(r"^\s*Нұсқа\s", lines[i])
            if m and i + 3 < len(lines):
                a1 = lines[i + 1].split()
                row2 = lines[i + 2].split()
                v = int(row2[0])
                a2 = re.findall(r"\d[A-DА-ДС],\s*\d[A-DА-ДС]|[A-FА-ЕС]+", lines[i + 3].replace("С", "C").replace("А", "A").replace("В", "B").replace("Е", "E"))
                ans = a1 + a2
                for n, a in enumerate(ans, start=1):
                    keys[(v, n)] = a.replace("С", "C").replace("А", "A").replace("В", "B")
                i += 4
            else:
                i += 1
    return keys


# ---------------- MATH LITERACY ----------------
def cls_lit(ln):
    t = ln["text"]
    m = re.search(r"Нұсқа\s*№\s*(\d+)", t)
    if m:
        return ("variant", int(m.group(1)))
    m = re.match(r"^(\d+)\.\s", t + " ")
    if m and ln["x0"] < 80 and 1 <= int(m.group(1)) <= 10:
        return ("q", int(m.group(1)))
    return None


def lit_keys():
    f = glob.glob(os.path.join(UP, "Математикалық сауаттылық", "*КІЛТ*.pdf"))[0]
    txt = subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True, text=True).stdout
    keys = {}
    for line in txt.split("\n"):
        m = re.match(r"^\s*[А-ЯӘҒҚҢӨҰҮІA-Z]?\s*(\d+)\s+((?:[A-DАВСD]\s+){9,}[A-DАВСD])\s*$", line)
        if m:
            q = int(m.group(1))
            vals = m.group(2).split()
            for v, a in enumerate(vals, start=1):
                keys[(v, q)] = a.replace("С", "C").replace("А", "A").replace("В", "B")
    return keys


# ---------------- PHYSICS ----------------
def cls_phys(ln):
    t = ln["text"]
    m = re.search(r"Физика ҰБТ\s*—\s*(\d+)-нұсқа", t)
    if m:
        return ("variant", int(m.group(1)))
    if t.startswith("Жауаптар кілті"):
        return ("stop",)
    if re.match(r"^(Мәтін|Контекст)\s*:", t) and ln["x0"] < 80:
        return ("ctxline",)
    if re.match(r"^(Бір дұрыс|Контекстік|Сәйкестендіру тапсырмалары|Бір немесе бірнеше)", t):
        return ("header",)
    m = re.match(r"^(\d+)\.\s", t + " ")
    if m and ln["x0"] < 80 and 1 <= int(m.group(1)) <= 40:
        return ("q", int(m.group(1)))
    return None


def phys_cls_wrapped():
    # context in physics starts AT the "Мәтін:" line (the line itself is content)
    def f(ln):
        c = cls_phys(ln)
        if c and c[0] == "ctxline":
            return ("ctxat",)
        return c
    return f


def phys_keys(pdf):
    keys = {}
    doc = pdfplumber.open(pdf)
    variant = None
    for page in doc.pages:
        text = page.extract_text() or ""
        m = re.search(r"Физика ҰБТ\s*—\s*(\d+)-нұсқа", text)
        if m:
            variant = int(m.group(1))
        for t in page.extract_tables():
            for row in t:
                cells = [(c or "").strip() for c in row]
                for j in range(0, len(cells) - 1, 2):
                    if re.fullmatch(r"\d{1,2}", cells[j]) and cells[j + 1]:
                        keys[(variant, int(cells[j]))] = cells[j + 1]
    return keys


# ---------------- ENGLISH ----------------
def cls_eng(ln):
    t = ln["text"]
    if t.startswith("Жауап кілті"):
        return ("stop",)
    t = t.replace("\ue089", "–")
    if re.match(r"^(1–25|26–30|31–35|36–40)\s*·", t):
        return ("ctxhdr",) if t.startswith("26–30") else ("header",)
    m = re.match(r"^(\d{1,2})\s", t + " ")
    if m and ln["x0"] < 60 and 1 <= int(m.group(1)) <= 40:
        return ("q", int(m.group(1)))
    return None


def eng_keys(pdf):
    keys = {}
    doc = pdfplumber.open(pdf)
    on = False
    col = None
    for page in doc.pages:
        rows = lines_of(page)
        for r in rows:
            if r["text"].startswith("№ Деңгей") or r["text"].startswith("№ "):
                for w in r["words"]:
                    if w["text"] == "Жауап":
                        col = (w["x0"] - 4, None)
                    if w["text"] == "Түсіндірме" and col:
                        col = (col[0], w["x0"] - 4)
                on = True
                continue
        if not on or not col:
            continue
        starts = [r for r in rows if re.fullmatch(r"\d{1,2}", r["words"][0]["text"]) and r["x0"] < 60]
        for i, r in enumerate(starts):
            nxt = starts[i + 1]["top"] if i + 1 < len(starts) else 1e9
            toks = [w["text"] for rr in rows if r["top"] - 1 <= rr["top"] < nxt - 1 and rr["top"] < page.height - 32
                    for w in rr["words"] if col[0] <= w["x0"] < col[1]]
            keys[int(r["words"][0]["text"])] = " ".join(toks)
    return keys


def run():
    os.makedirs(OUT, exist_ok=True)
    # MATH
    mk = math_keys()
    for f in sorted(glob.glob(os.path.join(UP, "Математика", "*-нұсқа Матем*.pdf"))):
        v = int(re.match(r"(\d+)-", os.path.basename(f)).group(1))
        with tempfile.TemporaryDirectory() as tmp:
            n0 = len(questions)
            process(f, "math", cls_math, 45, 30, tmp, fixed_variant=v)
        for q in questions[n0:]:
            q["raw"] = mk.get((v, q["num"]), "")
    # LITERACY
    lk = lit_keys()
    f = glob.glob(os.path.join(UP, "Математикалық сауаттылық", "*ТЕСТ*.pdf"))[0]
    with tempfile.TemporaryDirectory() as tmp:
        n0 = len(questions)
        process(f, "math_literacy", cls_lit, 50, 30, tmp)
    for q in questions[n0:]:
        q["raw"] = lk.get((q["variant"], q["num"]), "")
    # PHYSICS
    f = os.path.join(UP, "Ағылшын", "Fizika_UBT_1-15_nuska.pdf")
    pk = phys_keys(f)

    def cls_p(ln):
        c = cls_phys(ln)
        if c and c[0] == "ctxline":
            return ("ctxat",)
        return c
    with tempfile.TemporaryDirectory() as tmp:
        n0 = len(questions)
        process_ctx_at(f, "physics", cls_p, 28, 30, tmp)
    for q in questions[n0:]:
        q["raw"] = pk.get((q["variant"], q["num"]), "")
    # ENGLISH
    for f in sorted(glob.glob(os.path.join(UP, "Ағылшын", "UBT_English_Variant_*.pdf"))):
        v = int(re.search(r"(\d+)\.pdf$", f).group(1))
        ek = eng_keys(f)

        def cls_e(ln):
            c = cls_eng(ln)
            if c and c[0] == "ctxhdr":
                return ("ctx",)
            return c
        with tempfile.TemporaryDirectory() as tmp:
            n0 = len(questions)
            process(f, "english", cls_e, 28, 30, tmp, fixed_variant=v)
        for q in questions[n0:]:
            q["raw"] = ek.get(q["num"], "")
    finish()


def process_ctx_at(pdf, subject, classify, footer_cut, top_cut, tmp):
    # same as process(), but ('ctxat',) regions start AT the line (physics "Мәтін: …")
    def cls(ln):
        c = classify(ln)
        return c
    doc = pdfplumber.open(pdf)
    marks = []
    for pi, page in enumerate(doc.pages):
        for ln in lines_of(page):
            c = cls(ln)
            if c:
                marks.append((pi, ln["top"], ln["bottom"], c))
    marks = sequential(marks)
    variant, stopped = None, True
    for i, (pi, top, bottom, c) in enumerate(marks):
        if c[0] == "variant":
            variant = c[1]; stopped = False; continue
        if c[0] == "stop":
            stopped = True; continue
        if stopped or c[0] == "header":
            continue
        nxt = marks[i + 1] if i + 1 < len(marks) else None
        sp, sy = pi, top - 3
        ep, ey = (nxt[0], nxt[1] - 3) if nxt else (len(doc.pages) - 1, None)
        parts = []
        for p in range(sp, ep + 1):
            page = doc.pages[p]
            img = render(pdf, p, tmp)
            y0 = sy if p == sp else top_cut
            y1 = ey if (p == ep and ey is not None) else page.height - footer_cut
            y1 = min(y1, page.height - footer_cut)
            if y1 - y0 < 4:
                continue
            parts.append(autocrop(img.crop((0, int(y0 * S), img.width, int(y1 * S)))))
        img = stitch(parts)
        if img is None:
            continue
        if c[0] == "q":
            questions.append({"subject": subject, "variant": variant, "num": c[1], "image": save(img, f"{subject}/v{variant}-q{c[1]}.webp")})
        else:
            contexts.append({"id": f"{subject}-v{variant}-ctx1", "subject": subject, "variant": variant, "image": save(img, f"{subject}/v{variant}-ctx1.webp")})


def finish():
    norm = str.maketrans({"А": "A", "В": "B", "С": "C", "Д": "D", "Е": "E", "–": "-", "—": "-", "\ue089": "-", "\ue088": "-"})
    out = []
    for q in questions:
        raw = q.pop("raw").translate(norm).strip()
        n, s = q["num"], q["subject"]
        if s == "math_literacy":
            qtype = "single"
        elif n <= 30:
            qtype = "single"
        elif n <= 35:
            qtype = "match"
        else:
            qtype = "multi"
        if qtype == "match":
            if s == "physics":  # items A/B, options 1-4
                pairs = re.findall(r"([AB])\s*-\s*(\d)", raw)
                ans = ",".join(f"{'1' if a == 'A' else '2'}-{LET[int(b) - 1]}" for a, b in pairs)
                items, opts = ["A", "B"], {LET[i]: str(i + 1) for i in range(4)}
            else:  # 1A,2C  /  1–B, 2–A
                pairs = re.findall(r"(\d)\s*-?\s*([A-D])", raw)
                ans = ",".join(f"{a}-{b}" for a, b in pairs)
                items, opts = ["1", "2"], {l: l for l in "ABCD"}
            if ans.count("-") != 2:
                report.append(f"BAD MATCH KEY {s} v{q['variant']} #{n}: {raw!r}")
        else:
            letters = sorted(set(re.findall(r"[A-F]", raw)))
            ans = ",".join(letters)
            opts = {l: l for l in (LET if qtype == "multi" else "ABCD")}
            items = []
            if qtype == "single" and len(letters) != 1:
                report.append(f"BAD KEY {s} v{q['variant']} #{n}: {raw!r}")
            if qtype == "multi" and not letters:
                report.append(f"BAD KEY {s} v{q['variant']} #{n}: {raw!r}")
        ctx = ""
        if 26 <= n <= 30 and s != "math_literacy":
            c = [x for x in contexts if x["subject"] == s and x["variant"] == q["variant"]]
            if c:
                ctx = c[0]["id"]
        out.append({**q, "type": qtype, "answer": ans, "options": opts, "items": items, "context_id": ctx})
    from collections import Counter
    cnt = Counter((q["subject"], q["variant"]) for q in out)
    for (s, v), c in sorted(cnt.items()):
        exp = 10 if s == "math_literacy" else 40
        if c != exp:
            report.append(f"COUNT {s} v{v}: {c} (expected {exp})")
        nums = sorted(q["num"] for q in out if q["subject"] == s and q["variant"] == v)
        if nums != list(range(1, exp + 1)):
            report.append(f"NUMS {s} v{v}: missing {sorted(set(range(1, exp + 1)) - set(nums))}")
    json.dump(out, open(os.path.join(OUT, "questions_img.json"), "w"), ensure_ascii=False)
    json.dump(contexts, open(os.path.join(OUT, "contexts_img.json"), "w"), ensure_ascii=False)
    print("questions", len(out), "contexts", len(contexts), Counter(q["subject"] for q in out))
    print("\n".join(report) or "no problems")


run()
