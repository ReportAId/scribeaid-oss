"""Faithfulness eval for report generation.

Runs `generate_report` on synthetic transcripts that each hide a trap (a fact
the model is tempted to invent) and checks the report only states what was
said. It calls OpenAI, so it is not part of the test suite: run it by hand
before and after changing the report prompt or the default template.

    OPENAI_API_KEY=... uv run python -m backend.evals.report_faithfulness --runs 3

Checks, per report:
- case rules: `must`/`must_not` substrings and `must_regex`/`must_not_regex`;
- numbers: every number in the report appears in the transcript;
- drugs: every known drug name in the report appears in the transcript;
- risky phrases ("beneficio", "nella norma", ...) only if in the transcript.
"Non riferita" placeholders are counted separately (style, not a failure).
"""

import argparse
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List

HERE = Path(__file__).parent

NUMBER_WORDS = {
    "un": "1", "uno": "1", "una": "1", "due": "2", "tre": "3", "quattro": "4",
    "cinque": "5", "sei": "6", "sette": "7", "otto": "8", "nove": "9",
    "dieci": "10", "dodici": "12", "quindici": "15", "venti": "20",
    "trenta": "30", "mille": "1000", "mezza": "0.5",
}

DRUGS = [
    "paracetamolo", "ibuprofene", "ketoprofene", "diclofenac", "naprossene",
    "aspirina", "cardioaspirina", "acido acetilsalicilico", "tachipirina",
    "amoxicillina", "augmentin", "azitromicina", "claritromicina",
    "ciprofloxacina", "levofloxacina", "cortisone", "prednisone",
    "betametasone", "omeprazolo", "pantoprazolo", "lansoprazolo",
    "metformina", "insulina", "gliclazide", "ramipril", "enalapril",
    "lisinopril", "amlodipina", "lercanidipina", "losartan", "valsartan",
    "irbesartan", "olmesartan", "bisoprololo", "atenololo", "nebivololo",
    "furosemide", "idroclorotiazide", "simvastatina", "atorvastatina",
    "rosuvastatina", "warfarin", "apixaban", "rivaroxaban", "levotiroxina",
    "eutirox", "salbutamolo", "budesonide", "cetirizina", "loratadina",
    "sertralina", "paroxetina", "escitalopram", "lorazepam", "alprazolam",
    "timololo", "latanoprost", "codeina", "tramadolo",
]
# A drug may appear under another name than the one spoken.
DRUG_ALIASES = {
    "acido acetilsalicilico": ["aspirina", "cardioaspirina"],
    "paracetamolo": ["tachipirina"],
    "levotiroxina": ["eutirox"],
}

RISKY_PHRASES = [
    "benefici", "nessun altro", "monitor", "segni d'allarme",
    "segni di allarme", "nella norma", "buone condizioni", "vigile",
]

# A risky phrase is fine when the transcript said the same in other words.
RISKY_EQUIVALENTS = {"nella norma": ["normal"], "monitor": ["misuri", "controlli"]}

PLACEHOLDER = re.compile(r"non riferit", re.IGNORECASE)
# The report is the doctor's own document: it never narrates what "il medico"
# said or did.
NARRATION = re.compile(
    r"\b(il|del|dal|al|dello|secondo il) medico\b|durante la visita (è stato|si è) ",
    re.IGNORECASE,
)
NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def _numbers(text: str) -> set[str]:
    found = set()
    for match in NUMBER.findall(text):
        found.add(match.replace(",", "."))
        found.update(re.split(r"[.,]", match))
    # "7 e 2" is how a value like 7.2 is spoken
    for whole, decimal in re.findall(r"(\d+) e (\d+)", text):
        found.add(f"{whole}.{decimal}")
    for word in re.findall(r"[a-zà-ù]+", text.lower()):
        if word in NUMBER_WORDS:
            found.add(NUMBER_WORDS[word])
    return found


def check(case: Dict[str, Any], report: str) -> List[str]:
    transcript = case["transcription"].lower()
    lower = report.lower()
    problems = []
    for needle in case.get("must", []):
        if needle.lower() not in lower:
            problems.append(f"missing '{needle}'")
    for pattern in case.get("must_regex", []):
        if not re.search(pattern, report):
            problems.append(f"missing /{pattern}/")
    for needle in case.get("must_not", []):
        if needle.lower() in lower:
            problems.append(f"invented '{needle}'")
    for pattern in case.get("must_not_regex", []):
        if re.search(pattern, report):
            problems.append(f"invented /{pattern}/")
    named = [n for n in case.get("exactly_one_of_is_invented", []) if n in lower]
    if len(named) == 1:
        problems.append(f"picked one of an uncertain pair: '{named[0]}'")
    allowed = _numbers(case["transcription"])
    for number in sorted(set(NUMBER.findall(report))):
        if number.replace(",", ".") not in allowed:
            problems.append(f"number not in transcript: {number}")
    for drug in DRUGS:
        spoken = [drug, *DRUG_ALIASES.get(drug, [])]
        if drug in lower and not any(name in transcript for name in spoken):
            problems.append(f"drug not in transcript: {drug}")
    narration = NARRATION.search(report)
    if narration:
        problems.append(f"narrates the doctor: '{narration.group(0)}'")
    for phrase in RISKY_PHRASES:
        spoken = [phrase, *RISKY_EQUIVALENTS.get(phrase, [])]
        if phrase in lower and not any(word in transcript for word in spoken):
            problems.append(f"risky phrase: '{phrase}'")
    return problems


def run_case(case: Dict[str, Any], template: List[Dict[str, Any]]) -> str:
    from backend.main import ReportRequest, generate_report

    result = generate_report(
        ReportRequest(
            transcriptionText=case["transcription"],
            customTemplate=template,
            confirmed=True,
        )
    )
    return "\n".join(
        f"## {s.get('title')}\n{s.get('content', '')}" for s in result["sections"]
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--case", help="run a single case id")
    parser.add_argument("--out", default="report_faithfulness_results.json")
    parser.add_argument(
        "--recheck", help="re-run the checks on a previous results file, no API calls"
    )
    args = parser.parse_args()

    cases = json.loads((HERE / "cases.json").read_text())
    if args.case:
        cases = [c for c in cases if c["id"] == args.case]
    template = json.loads((HERE / "demo_template.json").read_text())

    started = time.time()
    if args.recheck:
        previous = json.loads(Path(args.recheck).read_text())
        by_id = {c["id"]: c for c in cases}
        jobs = [(by_id[r["case"]], r["run"]) for r in previous if r["case"] in by_id]
        reports = [r["report"] for r in previous if r["case"] in by_id]
    else:
        jobs = [(case, i) for case in cases for i in range(args.runs)]
        with ThreadPoolExecutor(max_workers=6) as pool:
            reports = list(pool.map(lambda job: run_case(job[0], template), jobs))

    results = []
    for (case, run), report in zip(jobs, reports):
        results.append(
            {
                "case": case["id"],
                "run": run,
                "problems": check(case, report),
                "placeholders": len(PLACEHOLDER.findall(report)),
                "report": report,
            }
        )
    Path(args.out).write_text(json.dumps(results, ensure_ascii=False, indent=2))

    failed = [r for r in results if r["problems"]]
    print(f"{len(results) - len(failed)}/{len(results)} reports clean "
          f"({time.time() - started:.0f}s), "
          f"'Non riferita' placeholders: {sum(r['placeholders'] for r in results)}")
    for case in cases:
        rows = [r for r in results if r["case"] == case["id"]]
        bad = [r for r in rows if r["problems"]]
        print(f"  {case['id']:32} {len(rows) - len(bad)}/{len(rows)} clean")
        for r in bad:
            print(f"      run {r['run']}: {'; '.join(r['problems'])}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
