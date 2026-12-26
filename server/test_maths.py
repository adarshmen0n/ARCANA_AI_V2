"""The answer checker: right things must pass, wrong things must never pass."""
import sys
from fractions import Fraction as F

import maths as m

sys.stdout.reconfigure(encoding="utf-8")
bad = 0


def ok(c, what):
    global bad
    bad += not c
    if not c:
        print("  FAIL", what)


def val(s, env=None):
    return m.work(m.read(s), env)


def no(f, *a):
    try:
        f(*a)
        return False
    except m.Wrong:
        return True


for s, v in {"2 + 3 × 4": 14, "2^3^2": 512, "−3²": -9, "(−3)²": 9, "√25 + 1": 6, "√(49 − 24)": 5, "1½ + ½": 2, "3!": 6, "15% × 200": 30, "sin 30°": F(1, 2), "2 sin 30° cos 60°": F(1, 2), "|−7|": 7, "1,250 × 2": 2500, "log 1000": 3, "10 ÷ 4": F(5, 2), "\\frac{3}{4} + \\sqrt{16}": F(19, 4), "∛27": 3, "2(3 + 4)": 14, "0.1 + 0.2": F(3, 10)}.items():
    ok(val(s) == v, f"{s} = {v}, got {val(s) if not no(val, s) else 'nothing'}")
for s in ("__import__('os')", "2 + ", "(3", "1/2x", "9^9^9^9", "99999999999!", "(" * 60 + "1" + ")" * 60, "foo + 1", "5 5", "√(−4)", "1/0", ""):
    ok(no(val, s, {"x": F(2)}), "refuses " + s[:30])
ok(m.pretty("x^2 + 5x - 6 = 0 and x squared") == "x² + 5x - 6 = 0 and x²", "real symbols")
ok(m.pretty("sqrt(16) * 2^10") == "√16 × 2¹⁰", "roots and powers " + m.pretty("sqrt(16) * 2^10"))
ok(m.pretty("The cat costs $5 and the dog $6") == "The cat costs $5 and the dog $6", "money stays money")
ok(m.pretty("(x^2) + (y^2)") == "(x²) + (y²)", "brackets stay")
ok(m.deep("The etching reads 3x squared plus 5x minus 2 equals zero.") == "The etching reads 3x² + 5x − 2 = 0.", "spoken maths " + m.deep("The etching reads 3x squared plus 5x minus 2 equals zero."))
for t in ("Give me a plus sign and a minus sign.", "I times my run.", "Take a bus plus two bags."):
    ok(m.deep(t) == t, "sentences stay: " + m.deep(t))
S = lambda e, x="x": m.solution("solve", e, x)
ok(S("x² − 7x + 12 = 0") == [3, 4], "two roots")
ok(S("2x² − 7x + 3 = 0") == [F(1, 2), 3], "a fraction as root")
ok(S("x² + 4x + 5 = 0") == [], "no real roots")
ok(S("x² − 6x + 9 = 0") == [3], "one double root")
ok(S("3x + 5 = 20") == [5] and S("x/4 = 3/8") == [F(3, 2)], "straight equations")
ok(S("x³ − 6x² + 11x − 6 = 0") == [1, 2, 3], "third power")
ok([round(v, 6) for v in map(float, S("x² − 2 = 0"))] == [-1.414214, 1.414214], "√2")
ok(S("12/x = 4") == [3] and S("√(x + 1) = 3") == [8], "x under a line and a root")
ok(no(S, "sin x = 0") and no(S, "x + 1 = x + 1"), "endless answers are refused")
ok(m.solution("system", "x + y = 10; x − y = 4", "x, y") == [7, 3], "two unknowns")
ok(m.fits("same", "(x + 2)(x + 3)", "", "x² + 5x + 6") and not m.fits("same", "(x + 2)(x + 3)", "", "x² + 6x + 6"), "opening brackets")
ok(m.fits("derivative", "x³ + 2x", "x", "3x² + 2") and not m.fits("derivative", "x³ + 2x", "x", "3x²"), "derivative")
ok(m.fits("integral", "2x + 3", "x", "x² + 3x + C") and not m.fits("integral", "2x + 3", "x", "x² + C"), "integral")

Q = {"ask": "Solve x² − 7x + 12 = 0.", "kind": "solve", "given": "x^2 - 7x + 12 = 0", "unknown": "x", "answer": "x = 3 or x = 4", "unit": "",
     "lines": [{"line": "x² − 3x − 4x + 12 = 0", "why": "Split the middle."}, {"line": "x(x − 3) − 4(x − 3) = 0", "why": "Take out."}, {"line": "(x − 3)(x − 4) = 0", "why": "Same bracket."}, {"line": "x − 3 = 0 or x − 4 = 0", "why": "One is zero."}, {"line": "x = 3 or x = 4", "why": "Done."}],
     "next": {"after": 0, "wrong": [{"line": "x² − 6x − x − 12 = 0", "why": "The sign of 12 changed."}, {"line": "x² − 6x − 2x + 12 = 0", "why": "That makes -8x."}, {"line": "x² − 4x − 3x + 12 = 0", "why": "This one is right!"}]}, "slip": {"answer": "x = -3 or x = -4", "hint": "Look at the signs."}}
r = m.check(Q)
ok(r["values"] == [3, 4] and r["answer"] == "x = 3 or x = 4" and len(r["lines"]) == 5, "a whole sum passes")
ok([w["line"] for w in r["next"]["wrong"]] == ["x² − 6x − x − 12 = 0", "x² − 6x − 2x + 12 = 0"], "a right line is never offered as wrong")
ok(r["slip"]["values"] == [-3, -4], "the usual slip is known")
ok(no(m.check, {**Q, "answer": "x = 3 or x = 5"}), "wrong answer is refused")
ok(no(m.check, {**Q, "lines": Q["lines"][:2] + [{"line": "(x − 3)(x + 4) = 0", "why": ""}] + Q["lines"][3:]}), "wrong line in the middle is refused")
ok(no(m.check, {**Q, "lines": Q["lines"][:2]}), "lines that stop too early are refused")
f = {"ask": "Solve 2x² − 7x + 3 = 0 with the formula.", "kind": "solve", "given": "2x² − 7x + 3 = 0", "unknown": "x", "answer": "x = 3 or x = 1/2", "lines": [{"line": "a = 2, b = −7, c = 3", "why": ""}, {"line": "b² − 4ac = 49 − 24 = 25", "why": ""}, {"line": "x = (−b ± √25) / (2a)", "why": ""}, {"line": "x = (7 ± 5) / 4", "why": ""}, {"line": "x = 3 or x = 1/2", "why": ""}]}
ok(m.check(f)["answer"] == "x = 1/2 or x = 3", "the formula with a, b and c")
ok(no(m.check, {**f, "lines": f["lines"][:1] + [{"line": "b² − 4ac = 49 − 24 = 35", "why": ""}] + f["lines"][2:]}), "49 − 24 = 35 is refused")
none = {"ask": "Solve x² + 4x + 5 = 0.", "kind": "solve", "given": "x² + 4x + 5 = 0", "unknown": "x", "answer": "no real roots", "lines": [{"line": "D = 16 − 20 = −4", "why": ""}, {"line": "no real roots", "why": ""}]}
ok(m.check(none)["values"] == [], "no real roots passes")
p = {"ask": "A 12 kg cart speeds up at 3 m/s². What force pushes it?", "kind": "value", "given": "12 × 3", "unknown": "", "answer": "36", "unit": "N", "lines": [{"line": "F = 12 × 3", "why": "F = ma"}, {"line": "F = 36", "why": ""}]}
ok(m.check(p)["values"] == [36] and m.in_words(m.check(p)), "a physics sum")
ok(m.agrees(m.check(p), "36") and m.agrees(m.check(p), "F = 36 N") and not m.agrees(m.check(p), "15"), "a second opinion")
ok(m.check({**p, "ask": "x", "given": "10 / 3", "answer": "3.33", "lines": [{"line": "10 / 3 = 3.33", "why": ""}]})["answer"] in ("10/3", "3.33"), "rounded numbers")
ok(no(m.check, {**p, "lines": [{"line": "F = 12 + 3 = 36", "why": ""}]}), "12 + 3 = 36 is refused")
y = {"ask": "Solve x + y = 10 and x − y = 4.", "kind": "system", "given": "x + y = 10; x − y = 4", "unknown": "x, y", "answer": "x = 7, y = 3", "lines": [{"line": "2x = 14", "why": ""}, {"line": "x = 7", "why": ""}, {"line": "7 + y = 10", "why": ""}, {"line": "x = 7, y = 3", "why": ""}]}
ok(m.check(y)["answer"] == "x = 7, y = 3", "two unknowns, line by line")
e = {"ask": "Expand (x + 2)(x + 3).", "kind": "same", "given": "(x + 2)(x + 3)", "unknown": "x", "answer": "x² + 5x + 6", "lines": [{"line": "x² + 3x + 2x + 6", "why": ""}, {"line": "x² + 5x + 6", "why": ""}]}
ok(m.check(e)["values"] is None and no(m.check, {**e, "answer": "x² + 5x + 5"}), "expressions")
print("FAILED:" if bad else "All passed", bad or "")
sys.exit(bool(bad))
