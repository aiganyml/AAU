"""One-tailed paired t-tests for H1-H4 (Concept A = Evidence Map, Concept B = Verification Priority).

Reads the questionnaire .docx files in ../Quantitative (converted with macOS `textutil`),
scores SUS / TAM / NASA-TLX / Section D, writes participant_scores.csv and prints results.

Run:  python3 Survey_Results/Analysis/hypothesis_tests.py
"""

import csv
import os
import re
import subprocess
import tempfile

import numpy as np
from scipy import stats

HERE = os.path.dirname(os.path.abspath(__file__))
QUANT = os.path.join(HERE, "..", "Quantitative")

# participant -> (Concept A file, Concept B file)
FILES = {
    "P1": ("Evidence_Map/Participant_01_Concept_A_EvidenceMap.docx", "Verification_Priority/Participant_01_Concept_B_VerificationPriority.docx"),
    "P2": ("Evidence_Map/Participant_02_Concept_A_EvidenceMap.docx", "Verification_Priority/Participant_02_Concept_B_VerificationPriority.docx"),
    "P3": ("Evidence_Map/Participant_03_Concept_A_EvidenceMap.docx", "Verification_Priority/Participant_03_Concept_B_VerificationPriority.docx"),
    "P4": ("Evidence_Map/p4 concept a.docx", "Verification_Priority/p4 concept b.docx"),
    "P5": ("Evidence_Map/p5concepta.docx", "Verification_Priority/p5concept b .docx"),
    "P6": ("Evidence_Map/p6 concept a.docx", "Verification_Priority/p6 concept b.docx"),
    "P7": ("Evidence_Map/P7 Evidence Map.docx", "Verification_Priority/P7 Verification Priority.docx"),
    "P8": ("Evidence_Map/P8_Evidence.docx", "Verification_Priority/P8 Verification Priority.docx"),
    "P9": ("Evidence_Map/P9_Evidence.docx", "Verification_Priority/P9 Verification.docx"),
}

TLX = ["Mental", "Physical", "Temporal", "Performance", "Effort", "Frustration"]
BOX_EMPTY, BOX_TICK = "☐", "☒"
HAND_MARKS = {"V"}  # hand-typed tick replacing a box (P9 B, Temporal Demand)
# P4 Concept B = "Interface 2" of the original fill-in form, converted to this checkbox
# layout (negatively worded SUS items mapped as 6 - rating). Original kept as
# "p4 concept b (original form).docx".


def docx_text(path):
    with tempfile.NamedTemporaryFile(suffix=".txt", delete=False) as tmp:
        out = tmp.name
    subprocess.run(["textutil", "-convert", "txt", "-output", out, path], check=True)
    with open(out, encoding="utf-8") as fh:
        text = fh.read()
    os.remove(out)
    return text


def parse_checkbox_form(text):
    """Checkbox questionnaire (all-positive SUS wording). Returns 0-based box index per item."""
    sec, cur, items = None, None, []
    for line in (l.strip() for l in text.splitlines()):
        if line.startswith("A. System"):
            sec = "SUS"; continue
        if line.startswith("B. Perceived"):
            sec = "TAM"; continue
        if line.startswith("C. Workload"):
            sec = "TLX"; continue
        if line.startswith("D. About"):
            sec = "D"; continue
        if line.startswith("Thank you"):
            sec, cur = None, None; continue
        if sec is None:
            continue
        is_q = re.match(r"^\d+\. ", line) or (sec == "TLX" and line and line.split()[0].rstrip(":") in TLX)
        if is_q:
            cur = {"sec": sec, "q": line, "boxes": []}
            items.append(cur)
        elif cur is not None and line in (BOX_EMPTY, BOX_TICK):
            cur["boxes"].append(line == BOX_TICK)
        elif cur is not None and line in HAND_MARKS:
            cur["boxes"].append(True)
    out = {}
    for it in items:
        ticks = [i for i, b in enumerate(it["boxes"]) if b]
        if len(ticks) != 1:
            raise ValueError(f"{it['q']!r}: {len(ticks)} ticks")
        out.setdefault(it["sec"], []).append(ticks[0])
    return out


def score_checkbox_form(text):
    r = parse_checkbox_form(text)
    sus = [v + 1 for v in r["SUS"]]  # 1..5, all items positively worded
    return {
        "SUS": sum(x - 1 for x in sus) * 2.5,
        "TAM": np.mean([v + 1 for v in r["TAM"]]),
        "TLX": np.mean([v * 5 for v in r["TLX"]]),  # raw TLX, 0-100
        "VerifPriority": r["D"][0] + 1,
    }


def collect():
    rows = {}
    for pid, (fa, fb) in FILES.items():
        a = score_checkbox_form(docx_text(os.path.join(QUANT, fa)))
        b = score_checkbox_form(docx_text(os.path.join(QUANT, fb)))
        rows[pid] = {"A": a, "B": b}
    return rows


HYPS = [
    ("H1", "SUS", "greater", "B > A"),
    ("H2", "VerifPriority", "greater", "B > A"),
    ("H3", "TAM", "greater", "B > A"),
    ("H4", "TLX", "less", "B < A"),
]


def run(rows, label):
    print(f"\n=== {label} ===")
    print(f"{'Hyp':<4}{'Measure':<15}{'n':>3}{'Mean A':>9}{'Mean B':>9}{'Mean d':>9}{'SD d':>8}{'t':>8}{'df':>4}{'p(1-t)':>9}{'dz':>7}{'Wilcoxon p':>12}  Decision")
    for h, m, alt, desc in HYPS:
        A, B = [], []
        for pid, r in rows.items():
            A.append(r["A"][m]); B.append(r["B"][m])
        A, B = np.array(A, float), np.array(B, float)
        d = B - A
        t, p = stats.ttest_rel(B, A, alternative=alt)
        dz = d.mean() / d.std(ddof=1) if d.std(ddof=1) > 0 else float("nan")
        try:
            wp = stats.wilcoxon(B, A, alternative=alt).pvalue
        except ValueError:
            wp = float("nan")
        dec = "Reject H0" if p < 0.05 else "Fail to reject H0"
        print(f"{h:<4}{m:<15}{len(d):>3}{A.mean():>9.2f}{B.mean():>9.2f}{d.mean():>9.2f}{d.std(ddof=1):>8.2f}{t:>8.3f}{len(d)-1:>4}{p:>9.4f}{dz:>7.2f}{wp:>12.4f}  {dec} ({desc})")


def main():
    rows = collect()
    with open(os.path.join(HERE, "participant_scores.csv"), "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["participant", "condition", "SUS", "TAM", "TLX", "VerifPriority"])
        for pid, r in rows.items():
            for cond, s in r.items():
                w.writerow([pid, cond, s["SUS"], round(s["TAM"], 3), round(s["TLX"], 3), s["VerifPriority"]])
    run(rows, f"One-tailed paired t-tests, n = {len(rows)}")

if __name__ == "__main__":
    main()
