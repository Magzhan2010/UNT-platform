"""Parse all ENT question sources into one normalized dataset.

Usage: python3 -I parse_all.py <uploads_dir> <out_dir>
Outputs questions.json, contexts.json, report.txt
"""
import json, re, sys, os, glob
import docx

UP, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

MD_SOURCES = {
    "025d6a72": "chemistry",
    "41a95b5a": "geography",
    "ff5e6fe1": "world_history",
    "0800aec3": "kaz_history",
    "c0d3470c": "law",
}
LETTERS = "ABCDEF"
questions, contexts, report = [], [], []


def qtype(opts, items):
    if items:
        return "match"
    return "multi" if len(opts) > 4 else "single"


def norm_answer(t, raw):
    raw = raw.strip()
    if t == "match":
        pairs = re.findall(r"(\d)\s*[-–]\s*([A-F])", raw)
        return ",".join(f"{a}-{b}" for a, b in sorted(pairs))
    letters = sorted(set(re.findall(r"[A-F]", raw)))
    return ",".join(letters)


def add_q(subject, variant, num, text, opts, items, answer_raw, ctx, note=""):
    flag = "⚠" in text or "⚠" in answer_raw
    text = text.replace("⚠", "").strip()
    t = qtype(opts, items)
    ans = norm_answer(t, answer_raw)
    q = {
        "subject": subject, "variant": variant, "num": num, "type": t,
        "context_id": ctx or "", "text": text,
        "options": {k: v.strip() for k, v in opts.items()},
        "items": [i.strip() for i in items],
        "answer": ans, "flag": flag, "note": note.strip(),
        "image": "", "needs_image": "[сурет]" in text,
    }
    # validation
    if not ans:
        report.append(f"NO ANSWER {subject} v{variant} #{num}")
    if t in ("single", "multi"):
        for l in ans.split(","):
            if l and l not in q["options"]:
                report.append(f"ANSWER NOT IN OPTIONS {subject} v{variant} #{num}: {ans}")
    if t == "single" and "," in ans:
        report.append(f"SINGLE WITH MANY {subject} v{variant} #{num}: {ans}")
    questions.append(q)


# ---------------- Markdown sources ----------------
def parse_md(path, subject):
    lines = open(path, encoding="utf8").read().split("\n")
    variant, ctx, cur = None, None, None
    pending_ctx = None  # (id,title,lines)

    def flush():
        nonlocal cur
        if cur:
            add_q(subject, variant, cur["num"], "\n".join(cur["text"]).strip(),
                  cur["opts"], cur["items"], cur["ans"], cur["ctx"], cur["note"])
        cur = None

    def close_ctx():
        nonlocal pending_ctx
        if pending_ctx:
            cid, title, body = pending_ctx
            contexts.append({"id": cid, "subject": subject, "variant": variant,
                             "title": title, "text": "\n".join(body).strip()})
            pending_ctx = None

    for ln in lines:
        m = re.match(r"^## (\d+)-нұсқа", ln)
        if m:
            flush(); close_ctx(); variant = int(m.group(1)); ctx = None; continue
        m = re.match(r"^\*\*Мәтін:\s*(.*?)\*\*\s*$", ln)
        if m:
            flush(); close_ctx()
            cid = f"{subject}-v{variant}-ctx{sum(1 for c in contexts if c['subject']==subject and c['variant']==variant)+1}"
            title = m.group(1).strip()
            if title.lower() == "мәтін":
                title = "Мәтін"
            pending_ctx = (cid, title, []); ctx = cid; continue
        if pending_ctx and not re.match(r"^\d+\.\s", ln):
            pending_ctx[2].append(ln); continue
        m = re.match(r"^(\d+)\.\s+(.*)$", ln)
        if m and variant is not None:
            flush(); close_ctx()
            num = int(m.group(1))
            if num > 30 or num < 26:
                ctx = None
            cur = {"num": num, "text": [m.group(2)], "opts": {}, "items": [],
                   "ans": "", "ctx": ctx if (ctx and 26 <= num <= 30) else None,
                   "note": "", "stage": "text"}
            continue
        if cur is None:
            continue
        m = re.match(r"^\s+([A-F])\)\s?(.*)$", ln)
        if m:
            cur["opts"][m.group(1)] = m.group(2); cur["stage"] = "opts"; continue
        m = re.match(r"^\s+(\d)\)\s?(.*)$", ln)
        if m and not cur["opts"]:
            cur["items"].append(m.group(2)); continue
        m = re.match(r"^\s+Жауабы:\s*(.*)$", ln)
        if m:
            a = m.group(1)
            nm = re.search(r"\(ескерту:\s*(.*)\)\s*$", a)
            if nm:
                cur["note"] = nm.group(1); a = a[:nm.start()]
            cur["ans"] = a; continue
        if cur["stage"] == "text" and ln.strip() != "":
            cur["text"].append(ln.rstrip())
        elif cur["stage"] == "text" and ln.strip() == "" and len(cur["text"]) > 1:
            cur["text"].append("")
    flush(); close_ctx()


for key, subj in MD_SOURCES.items():
    f = glob.glob(os.path.join(UP, key + "*.md"))[0]
    parse_md(f, subj)


# ---------------- Biology docx ----------------
def parse_bio(path):
    d = docx.Document(path)
    ps = [p.text.strip() for p in d.paragraphs]
    # keys
    keys = {}
    for vi, t in enumerate(d.tables, start=1):
        for r in t.rows:
            for c in r.cells:
                m = re.match(r"^(\d+)\.\s*(.+)$", c.text.strip())
                if m:
                    keys[(vi, int(m.group(1)))] = m.group(2)
    variant, cur, ctx, mode = None, None, None, None
    ctx_buf = None

    def flush():
        nonlocal cur
        if cur:
            raw = keys.get((variant, cur["num"]), "")
            if cur["items"]:
                # left A./B. -> 1,2 ; right 1)-4) -> A-D
                pairs = re.findall(r"([AB])\s*[-–]\s*(\d)", raw)
                raw = ", ".join(f"{'1' if a=='A' else '2'}-{LETTERS[int(b)-1]}" for a, b in pairs)
            add_q("biology", variant, cur["num"], "\n".join(cur["text"]),
                  cur["opts"], cur["items"], raw, cur["ctx"])
        cur = None

    for p in ps:
        if p == "Жауап кілттері":
            flush(); break
        m = re.match(r"^(\d+)-нұсқа$", p)
        if m:
            flush(); variant = int(m.group(1)); ctx = None; mode = None; continue
        if variant is None:
            continue
        if p.startswith("26–30 тапсырмалар"):
            flush(); mode = "ctx_title"; continue
        if re.match(r"^\d+–\d+ тапсырмалар", p):
            flush(); ctx = None; mode = None; continue
        if mode == "ctx_title" and p:
            cid = f"biology-v{variant}-ctx1"
            ctx_buf = {"id": cid, "subject": "biology", "variant": variant, "title": p, "text": ""}
            contexts.append(ctx_buf); ctx = cid; mode = "ctx_body"; continue
        m = re.match(r"^(\d+)\.\s+(.*)$", p)
        if m:
            flush(); mode = None
            num = int(m.group(1))
            cur = {"num": num, "text": [m.group(2)], "opts": {}, "items": [],
                   "ctx": ctx if 26 <= num <= 30 else None}
            continue
        if mode == "ctx_body" and p:
            ctx_buf["text"] += ("\n\n" if ctx_buf["text"] else "") + p; continue
        if cur is None or not p:
            continue
        m = re.match(r"^([A-F])\)\s*(.*)$", p)
        if m:
            cur["opts"][m.group(1)] = m.group(2); continue
        m = re.match(r"^([AB])\.\s*(.*)$", p)
        if m:
            cur["items"].append(m.group(2)); continue
        m = re.match(r"^(\d)\)\s*(.*)$", p)
        if m:
            cur["opts"][LETTERS[int(m.group(1))-1]] = m.group(2); continue
        if cur["text"][0] == "Сәйкестендіріңіз.":
            cur["text"].append(p)
        else:
            cur["text"].append(p)
    for q in questions:
        if q["subject"] == "biology" and q["type"] == "match" and q["text"] == "Сәйкестендіріңіз.":
            q["text"] = "Сәйкестендіріңіз:"


parse_bio(glob.glob(os.path.join(UP, "94db4a98*.docx"))[0])


# ---------------- Informatics docx ----------------
def split_inline_opts(s):
    parts = re.split(r"(?:^|\s{2,}|\n)\s*([A-F])\)\s*", s)
    out = {}
    for i in range(1, len(parts), 2):
        out[parts[i]] = parts[i+1].strip()
    return out


def parse_inf(path):
    d = docx.Document(path)
    ps = [p.text for p in d.paragraphs]
    keys = {}
    for t in d.tables:
        hdr = [c.text.strip() for c in t.rows[0].cells]
        vs = [int(re.match(r"(\d+)", h).group(1)) if re.match(r"\d+", h) else None for h in hdr]
        for r in t.rows[1:]:
            cells = [c.text.strip() for c in r.cells]
            n = int(cells[0])
            for v, val in zip(vs[1:], cells[1:]):
                keys[(v, n)] = val
    variant, cur, ctx, mode = None, None, None, None
    ctx_buf = None

    def flush():
        nonlocal cur
        if cur:
            add_q("informatics", variant, cur["num"], "\n".join(cur["text"]).strip(),
                  cur["opts"], cur["items"], keys.get((variant, cur["num"]), ""), cur["ctx"])
        cur = None

    for p in ps:
        s = p.strip()
        if s.startswith("ДҰРЫС ЖАУАПТАР КІЛТІ"):
            flush(); break
        m = re.match(r"^(\d+)-НҰСҚА$", s)
        if m:
            flush(); variant = int(m.group(1)); ctx = None; mode = None; continue
        if variant is None:
            continue
        if re.match(r"^\d-бөлім", s):
            flush(); mode = None
            if not s.startswith("2-бөлім"):
                ctx = None
            continue
        if s.startswith("Мәтіндік контекст:"):
            flush()
            cid = f"informatics-v{variant}-ctx1"
            ctx_buf = {"id": cid, "subject": "informatics", "variant": variant,
                       "title": s.split(":", 1)[1].strip().strip("«»"), "text": ""}
            contexts.append(ctx_buf); ctx = cid; mode = "ctx_body"; continue
        m = re.match(r"^(\d+)\.\s+(.*)$", p, re.S)
        if m and not re.match(r"^\d\.\s.*\|", p):
            flush(); mode = None
            num = int(m.group(1))
            cur = {"num": num, "text": [m.group(2).rstrip()], "opts": {}, "items": [],
                   "ctx": ctx if 26 <= num <= 30 else None}
            continue
        if mode == "ctx_body" and s:
            ctx_buf["text"] += ("\n\n" if ctx_buf["text"] else "") + s; continue
        if cur is None or not s:
            continue
        if "|" in p:  # matching block
            for row in p.split("\n"):
                left, right = row.split("|", 1)
                cur["items"].append(re.sub(r"^\s*\d\.\s*", "", left).strip())
                cur["opts"].update(split_inline_opts(right.strip()))
            continue
        if re.match(r"^\s*A\)", p):
            cur["opts"].update(split_inline_opts(p)); continue
        cur["text"].append(p.rstrip())


parse_inf(glob.glob(os.path.join(UP, "3ead3b07*.docx"))[0])

# ---------------- Summary ----------------
from collections import Counter, defaultdict
summ = defaultdict(Counter)
for q in questions:
    summ[q["subject"]][q["variant"]] += 1
for s, c in summ.items():
    report.insert(0, f"{s}: {len(c)} variants, counts={sorted(set(c.values()))}, total={sum(c.values())}, "
                     f"flags={sum(1 for q in questions if q['subject']==s and q['flag'])}, "
                     f"need_image={sum(1 for q in questions if q['subject']==s and q['needs_image'])}, "
                     f"types={dict(Counter(q['type'] for q in questions if q['subject']==s))}")
for q in questions:
    if q["type"] in ("single", "multi") and len(q["options"]) not in (4, 6):
        report.append(f"ODD OPTION COUNT {q['subject']} v{q['variant']} #{q['num']}: {len(q['options'])}")
    if q["type"] == "match" and (len(q["items"]) != 2 or len(q["options"]) != 4 or q["answer"].count("-") != 2):
        report.append(f"ODD MATCH {q['subject']} v{q['variant']} #{q['num']}: items={len(q['items'])} opts={len(q['options'])} ans={q['answer']}")

json.dump(questions, open(os.path.join(OUT, "questions.json"), "w", encoding="utf8"), ensure_ascii=False, indent=0)
json.dump(contexts, open(os.path.join(OUT, "contexts.json"), "w", encoding="utf8"), ensure_ascii=False, indent=0)
open(os.path.join(OUT, "report.txt"), "w", encoding="utf8").write("\n".join(report))
print("\n".join(report[:80])); print(len(report), "report lines;", len(questions), "questions;", len(contexts), "contexts")
