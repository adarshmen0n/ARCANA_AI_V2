"""Sums the game can trust. The AI only suggests a sum with its lines; everything here is worked out again by the computer:
the answer, every single line, and that a "wrong" choice really is wrong. What cannot be checked is thrown away.
There is no eval: a small reader of its own turns maths text into a tree and never runs anything."""
import math
import re
from fractions import Fraction

SUP = dict(zip("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿ", "0123456789-+n"))
FRAC = {"½": "(1/2)", "⅓": "(1/3)", "⅔": "(2/3)", "¼": "(1/4)", "¾": "(3/4)", "⅕": "(1/5)", "⅖": "(2/5)", "⅗": "(3/5)", "⅘": "(4/5)", "⅙": "(1/6)", "⅛": "(1/8)", "⅜": "(3/8)", "⅝": "(5/8)", "⅞": "(7/8)"}
FUNCS = ("arcsin", "arccos", "arctan", "sqrt", "sin", "cos", "tan", "log", "ln", "exp", "abs")
RAISED = {v: k for k, v in SUP.items()}


class Wrong(ValueError):
    """This text is not maths that can be checked, or it is not true."""


# ----------------------------------------------------------------------------- how maths looks
def pretty(s):
    """Maths the way it is printed in a book: x², √, ×, never LaTeX or 'x squared'."""
    s = str(s or "")
    if not re.search(r"[\\^*]|sqrt|squared|cubed|\d\s*/\s*\d|<=|>=|!=|\bpi\b|\$", s):
        return s
    for _ in range(4):
        s = re.sub(r"\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}", lambda m: "/".join(x if re.fullmatch(r"\w+", x) else f"({x})" for x in m.groups()), s)
        s = re.sub(r"\\sqrt\s*\{([^{}]*)\}", r"√(\1)", s)
    for a, b in {r"\times": "×", r"\cdot": "×", r"\div": "÷", r"\pm": "±", r"\pi": "π", r"\neq": "≠", r"\ne": "≠", r"\leq": "≤", r"\geq": "≥", r"\le": "≤", r"\ge": "≥", r"\theta": "θ", r"\Delta": "Δ", r"\circ": "°", r"\left": "", r"\right": "", r"\(": "", r"\)": "", r"\[": "", r"\]": ""}.items():
        s = s.replace(a, b)
    s = re.sub(r"\$([^$]*[=^\\+x][^$]*)\$", r"\1", s).replace("^°", "°")
    s = re.sub(r"\b(sqrt)\s*(?=\()", "√", s)
    s = re.sub(r"√\((\d+|[a-z])\)", r"√\1", s)
    s = re.sub(r"\b([a-zA-Z]|\d+) (squared|cubed)\b", lambda m: m[1] + ("²" if m[2] == "squared" else "³"), s)
    s = re.sub(r"\^(?:\{([-+]?\d+|n)\}|\(([-+]?\d+|n)\)|([-+]?\d+|n\b))(?![\d.]|\s*\^)", lambda m: "".join(RAISED[c] for c in m[1] or m[2] or m[3]), s)
    s = s.replace("**", "^")
    s = re.sub(r"(?<=[\w)²³])\s*\*\s*(?=[\w(√])", " × ", s)
    return s.replace("<=", "≤").replace(">=", "≥").replace("!=", "≠").replace("{", "(").replace("}", ")") if "\\" not in s else s.replace("\\", "")


_BIT = r"(?:[-−]?(?:\d[\d.]*|(?<![A-Za-z'’])[a-zA-Z](?![A-Za-z'’]))[\da-z²³]{0,3}(?![A-Za-z'’])|\([^()]{1,30}\)[²³]?|zero)"
_SIGN = {"plus": "+", "minus": "−", "times": "×", "equals": "=", "is equal to": "=", "divided by": "÷", "plus or minus": "±"}


def spoken(s):
    """'3x squared plus 5x minus 2 equals zero' -> '3x² + 5x − 2 = 0'. Only where both sides are maths, so ordinary sentences stay as they are."""
    s = re.sub(r"\b(\d*[a-zA-Z]|\d+) (squared|cubed)\b", lambda m: m[1] + ("²" if m[2] == "squared" else "³"), s)
    s = re.sub(r"\bsquare root of (\d+|[a-z]\b)", r"√\1", s)
    s = re.sub(r"\bnegative (?=\d|[a-z]\b)", "−", s)
    for _ in range(6):
        t = re.sub(rf"({_BIT}) (plus or minus|plus|minus|times|is equal to|equals|divided by) ({_BIT})", lambda m: f"{m[1]} {_SIGN[m[2]]} {'0' if m[3] == 'zero' else m[3]}", s)
        if t == s:
            break
        s = t
    return s


def deep(x):
    """Every text inside a mission, a lesson or a list, with real symbols."""
    if isinstance(x, str):
        return pretty(spoken(x))
    if isinstance(x, list):
        return [deep(y) for y in x]
    return {k: deep(v) for k, v in x.items()} if isinstance(x, dict) else x


# ----------------------------------------------------------------------------- reading
def _tokens(s):
    s = pretty(s)
    if len(s) > 240:
        raise Wrong("too long")
    for a, b in FRAC.items():
        s = re.sub(r"(\d)" + a, r"(\1+" + b[1:], s).replace(a, b)
    s = re.sub("[" + re.escape("".join(SUP)) + "]+", lambda m: "^(" + "".join(SUP[c] for c in m[0]) + ")", s)
    s = s.translate(str.maketrans({"−": "-", "–": "-", "—": "-", "×": "*", "·": "*", "⋅": "*", "÷": "/", "∕": "/", "[": "(", "]": ")", "∛": "\x01"})).replace("**", "^")
    s = re.sub(r"(?<=\d)[ ,](?=\d{3}(?!\d))", "", s)
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c.isspace():
            i += 1
            continue
        if m := re.compile(r"\d+(?:\.\d+)?|\.\d+").match(s, i):
            out.append(("n", Fraction(m[0])))
            i = m.end()
        elif m := re.compile("(" + "|".join(FUNCS) + r")(?![a-z])", re.I).match(s, i):
            out.append(("f", m[1].lower()))
            i = m.end()
        elif c == "√" or c == "\x01":
            out.append(("f", "sqrt" if c == "√" else "cbrt"))
            i += 1
        elif c == "π":
            out.append(("v", "π"))
            i += 1
        elif c.isalpha():
            m = re.compile(r"[^\W\d_]+").match(s, i)
            if len(m[0]) > 3 or (len(m[0]) > 1 and not m[0].islower()):
                raise Wrong(f"a word in the maths: {m[0][:20]}")
            out += [("v", k) for k in m[0]]
            i = m.end()
            if m := re.compile(r"_?[₀-₉]|_\d").match(s, i):          # x₁: a name of its own
                out[-1] = ("v", out[-1][1] + str(ord(m[0][-1]) & 15))
                i = m.end()
        elif c in "+-*/^()±∓%!°|":
            out.append((c, c))
            i += 1
        else:
            raise Wrong(f"cannot read {c!r}")
    return out


class _Read:
    def __init__(self, s):
        self.t, self.i, self.depth = _tokens(s), 0, 0
        if not self.t:
            raise Wrong("nothing to read")

    def peek(self):
        return self.t[self.i][0] if self.i < len(self.t) else ""

    def take(self, k=None):
        if self.i >= len(self.t) or (k and self.t[self.i][0] != k):
            raise Wrong("a bracket or a number is missing")
        self.i += 1
        return self.t[self.i - 1][1]

    def all(self):
        x = self.sum()
        if self.i < len(self.t):
            raise Wrong("cannot read the end")
        return x

    def sum(self):
        self.depth += 1
        if self.depth > 25:
            raise Wrong("too deep")
        x = self.product()
        while self.peek() in ("+", "-", "±", "∓"):
            x = (self.take(), x, self.product())
        self.depth -= 1
        return x

    def product(self):
        x = self.unary()
        while True:
            p = self.peek()
            if p in ("*", "/"):
                self.take()
                x = (p, x, self.unary())
                if p == "/" and self.peek() in ("v", "(", "f") and self.t[self.i - 1][0] == "n":
                    raise Wrong("write brackets around everything under the line, like 1/(2x)")
            elif p in ("n", "v", "f", "("):
                if p == "n" and self.t[self.i - 1][0] == "n":
                    raise Wrong("two numbers without a sign between them")
                x = ("*", x, self.power())
            else:
                return x

    def unary(self):
        if self.peek() in ("-", "+", "±", "∓"):
            s = self.take()
            return (s, ("n", Fraction(0)), self.unary())
        return self.power()

    def power(self):
        x = self.atom()
        while self.peek() in ("%", "!", "°"):
            x = (self.take(), x)
        if self.peek() == "^":
            self.take()
            x = ("^", x, self.unary())
        return x

    def atom(self):
        p = self.peek()
        if p in ("n", "v"):
            return (p, self.take())
        if p == "(":
            self.take()
            x = self.sum()
            self.take(")")
            return x
        if p == "|":
            self.take()
            x = self.sum()
            self.take("|")
            return ("f", "abs", x)
        if p == "f":
            name, n = self.take(), None
            if self.peek() == "^" and name != "sqrt":
                self.take()
                n = self.atom()
            x = self.power() if self.peek() != "(" else self.atom()
            if self.peek() in ("v",) and name not in ("sqrt", "cbrt") and self.t[self.i - 1][0] == "n":      # sin 2x
                x = ("*", x, self.power())
            x = ("f", name, x)
            return ("^", x, n) if n else x
        raise Wrong("a number is missing")


def read(s):
    return _Read(s).all()


def letters(t):
    if t[0] == "v":
        return set() if t[1] == "π" else {t[1]}
    return set().union(*(letters(x) for x in t[1:] if isinstance(x, tuple)), set())


def both(t):
    return t[0] in ("±", "∓") or any(both(x) for x in t[1:] if isinstance(x, tuple))


def _root(x, n):
    """Exact when it can be, so that √25 is 5 and not 4.9999."""
    if isinstance(x, Fraction) and x >= 0 and max(x.numerator, x.denominator) < 10 ** 30:
        a, b = (math.isqrt(x.numerator), math.isqrt(x.denominator)) if n == 2 else (round(x.numerator ** (1 / 3)), round(x.denominator ** (1 / 3)))
        if a ** n == x.numerator and b ** n == x.denominator:
            return Fraction(a, b)
    if x < 0 and n == 2:
        raise Wrong("the root of a negative number")
    return float(x) ** 0.5 if n == 2 else math.copysign(abs(float(x)) ** (1 / 3), x)


def work(t, env=None, sign=1):
    """The value of a tree. Fractions stay exact as long as possible."""
    env = env or {}
    k = t[0]
    try:
        if k == "n":
            return t[1]
        if k == "v":
            if t[1] in env:
                return env[t[1]]
            if t[1] == "π":
                return math.pi
            if t[1] == "e":
                return math.e
            raise Wrong(f"what is {t[1]}?")
        if k == "%":
            return work(t[1], env, sign) / 100
        if k == "°":
            return ("deg", work(t[1], env, sign))
        if k == "!":
            n = work(t[1], env, sign)
            if n != int(n) or not 0 <= n <= 20:
                raise Wrong("too big")
            return Fraction(math.factorial(int(n)))
        if k == "f":
            x, f = work(t[2], env, sign), t[1]
            if isinstance(x, tuple):
                if f in ("sin", "cos", "tan"):
                    exact = {("sin", 0): 0, ("sin", 30): Fraction(1, 2), ("sin", 90): 1, ("sin", 180): 0, ("cos", 0): 1, ("cos", 60): Fraction(1, 2), ("cos", 90): 0, ("cos", 180): -1, ("tan", 0): 0, ("tan", 45): 1, ("tan", 180): 0}
                    if (f, x[1]) in exact:
                        return Fraction(exact[f, x[1]])
                    if f == "tan" and x[1] % 180 == 90:
                        raise Wrong("no value")
                    return getattr(math, f)(math.radians(x[1]))
                raise Wrong("an angle in the wrong place")
            if f in ("sqrt", "cbrt"):
                return _root(x, 2 if f == "sqrt" else 3)
            if f == "abs":
                return abs(x)
            if f == "log":
                v = math.log10(x)
                return Fraction(round(v)) if abs(v - round(v)) < 1e-12 else v
            return {"ln": math.log, "exp": math.exp, "arcsin": math.asin, "arccos": math.acos, "arctan": math.atan}.get(f, getattr(math, f, None))(x)
        a, b = work(t[1], env, sign), work(t[2], env, sign)
        if isinstance(a, tuple) or isinstance(b, tuple):
            if isinstance(a, tuple) and isinstance(b, tuple) and k in "+-":
                return ("deg", a[1] + b[1] if k == "+" else a[1] - b[1])
            if k == "-" and a == 0:
                return ("deg", -b[1])
            raise Wrong("angles mixed with numbers")
        if k in ("±", "∓"):
            k = "+" if (sign > 0) == (k == "±") else "-"
        if k == "+":
            return a + b
        if k == "-":
            return a - b
        if k == "*":
            return a * b
        if k == "/":
            return a / b
        if abs(b) > 60 or (abs(a) > 10 ** 9 and abs(b) > 6):
            raise Wrong("too big")
        if isinstance(b, Fraction) and b.denominator == 1:
            return a ** int(b)
        if b == Fraction(1, 2) or b == Fraction(1, 3):
            return _root(a, b.denominator)
        v = float(a) ** float(b)
        if isinstance(v, complex):
            raise Wrong("no real value")
        return v
    except Wrong:
        raise
    except (ZeroDivisionError, OverflowError, ValueError, TypeError) as e:
        raise Wrong(f"no value: {e}") from None


def same(a, b, loose=0.0):
    if isinstance(a, tuple) or isinstance(b, tuple):
        return isinstance(a, tuple) and isinstance(b, tuple) and same(a[1], b[1], loose)
    if isinstance(a, Fraction) and isinstance(b, Fraction) and not loose:
        return a == b
    a, b = float(a), float(b)
    return abs(a - b) <= max(loose, 1e-9 * max(1, abs(a), abs(b)))


def rounding(s):
    """How far a rounded number like 3.33 may be off."""
    m = re.fullmatch(r"\s*[-−]?\d[\d ,]*\.(\d+)\s*°?\s*", s)
    return 0.5001 * 10 ** -len(m[1]) if m else 0.0


# ----------------------------------------------------------------------------- equations
def roots(sides, x):
    """All real numbers that make both sides equal. Only equations whose answers can be listed for certain."""
    a, b = sides
    trees = [t for t in (a, b)]
    if set().union(*(letters(t) for t in trees)) != {x}:
        raise Wrong("other letters in the equation")
    if any(both(t) for t in trees):
        out = {}
        for s in (1, -1):
            for v in _solve(lambda v, s=s: work(a, {x: v}, s) - work(b, {x: v}, s)):
                out[round(float(v), 9)] = v
        return sorted(out.values())
    return _solve(lambda v: work(a, {x: v}) - work(b, {x: v}))


def _solve(f):
    pts = [Fraction(k) for k in range(-4, 6)]
    try:
        ys = [f(p) for p in pts]
        exact = all(isinstance(y, Fraction) for y in ys)
    except Wrong:
        exact = False
    if exact:
        d, lead = [list(ys)], 0
        while len(d[-1]) > 1:
            d.append([q - p for p, q in zip(d[-1], d[-1][1:])])
        deg = max((k for k, row in enumerate(d) if any(row)), default=-1)
        if deg == -1:
            raise Wrong("true for every number")
        if deg == 0:
            return []
        if deg <= 5:
            # Newton's form back to ordinary coefficients, lowest first
            co, base = [Fraction(0)] * (deg + 1), [Fraction(1)]
            for k in range(deg + 1):
                q = d[k][0] / math.factorial(k)
                for i, c in enumerate(base):
                    co[i] += q * c
                base = [(base[i - 1] if i else 0) - pts[k] * (base[i] if i < len(base) else 0) for i in range(len(base) + 1)]
            probe = Fraction(37, 5)
            if sum(c * probe ** i for i, c in enumerate(co)) != f(probe):
                raise Wrong("not a simple equation")
            return _poly(co)
    # something else (x under a line or a root): look for every crossing
    out, lo, hi, n = [], -300.0, 300.0, 24001
    last = None
    for i in range(n):
        v = lo + (hi - lo) * i / (n - 1) + 0.00137
        try:
            y = float(f(v))
        except Wrong:
            last = None
            continue
        if last and (y == 0 or (last[1] < 0) != (y < 0)):
            a, ya, b = last[0], last[1], v
            for _ in range(80):
                m = (a + b) / 2
                try:
                    ym = float(f(m))
                except Wrong:
                    break
                if (ym < 0) == (ya < 0):
                    a, ya = m, ym
                else:
                    b = m
            m = (a + b) / 2
            try:
                if abs(float(f(m))) < 1e-6:
                    r = Fraction(m).limit_denominator(1000)
                    out.append(r if abs(float(r) - m) < 1e-9 else m)
            except Wrong:
                pass
        last = (v, y)
    if len(out) > 6 or not out:
        raise Wrong("the answers cannot be listed for certain")
    return out


def _poly(co):
    n = len(co) - 1
    if n == 1:
        return [-co[0] / co[1]]
    if n == 2:
        c, b, a = co
        d = b * b - 4 * a * c
        if d < 0:
            return []
        r = _root(d, 2)
        return sorted({(-b - r) / (2 * a), (-b + r) / (2 * a)})
    den = math.lcm(*(c.denominator for c in co))
    ints = [int(c * den) for c in co]
    if ints[0] == 0:
        return sorted({Fraction(0), *_poly(co[1:])})
    if abs(ints[0]) > 20000 or abs(ints[-1]) > 2000:
        raise Wrong("too hard to list for certain")
    div = lambda k: [i for i in range(1, abs(k) + 1) if k % i == 0]
    for p in div(ints[0]):
        for q in div(ints[-1]):
            for r in (Fraction(p, q), Fraction(-p, q)):
                if sum(c * r ** i for i, c in enumerate(co)) == 0:                      # divide it out and go on with what is left
                    rest, carry = [], Fraction(0)
                    for c in reversed(co):
                        carry = carry * r + c
                        rest.append(carry)
                    return sorted({r, *_poly(rest[:-1][::-1])})
    raise Wrong("no simple answers")


def linear(eqs, names):
    """Two equations with two unknowns."""
    rows = []
    for a, b in eqs:
        f = lambda x, y: work(a, dict(zip(names, (Fraction(x), Fraction(y))))) - work(b, dict(zip(names, (Fraction(x), Fraction(y)))))
        c = f(0, 0)
        p, q = f(1, 0) - c, f(0, 1) - c
        if not all(isinstance(v, Fraction) for v in (c, p, q)) or f(3, 5) != 3 * p + 5 * q + c or f(-2, 7) != -2 * p + 7 * q + c:
            raise Wrong("not two straight lines")
        rows.append((p, q, -c))
    (a, b, e), (c, d, f_) = rows
    det = a * d - b * c
    if det == 0:
        raise Wrong("not one single answer")
    return [(e * d - b * f_) / det, (a * f_ - e * c) / det]


POINTS = (Fraction(7, 10), Fraction(13, 10), Fraction(23, 10), Fraction(31, 10), Fraction(-11, 10), Fraction(-19, 10))


def equal_everywhere(a, b):
    """Two expressions that are the same for every value of their letters."""
    names, good = sorted(letters(a) | letters(b)), 0
    for k, p in enumerate(POINTS):
        env = {n: p + Fraction(3 * i * (k + 1), 7) for i, n in enumerate(names)}
        try:
            va = work(a, env)
            vb = work(b, env)
        except Wrong:
            continue
        if not same(va, vb, 1e-7 * max(1.0, abs(float(va))) if not isinstance(va, Fraction) else 0.0):
            return False
        good += 1
    if good < 3:
        raise Wrong("cannot be compared")
    return True


def slope_is(f, g, x):
    """g is the derivative of f."""
    if (letters(f) | letters(g)) - {x}:
        raise Wrong("other letters")
    good, h = 0, 1e-4
    for p in (0.7, 1.3, 2.1, 3.2, -0.8, -1.7):
        try:
            v = [float(work(f, {x: p + k * h})) for k in (-2, -1, 1, 2)]
            d, w = (v[0] - 8 * v[1] + 8 * v[2] - v[3]) / (12 * h), float(work(g, {x: p}))
        except Wrong:
            continue
        if abs(d - w) > 1e-5 * max(1, abs(w)):
            return False
        good += 1
    if good < 3:
        raise Wrong("cannot be compared")
    return True


# ----------------------------------------------------------------------------- one sum, checked from start to end
KINDS = ("value", "solve", "system", "same", "derivative", "integral")
OR = re.compile(r"\s*(?:,|;|\bor\b|\band\b)\s*")


def sides(s):
    """'a = b = c' as pieces of text."""
    p = [x.strip() for x in re.split(r"=|≈", s)]
    if len(p) < 2 or not all(p):
        raise Wrong("no equals sign")
    return p


def number(v):
    return _number(v).replace("-", "−")


def _number(v):
    """A number the way a student writes it."""
    if isinstance(v, tuple):
        return _number(v[1]) + "°"
    f = v if isinstance(v, Fraction) else Fraction(v).limit_denominator(1000)
    if not isinstance(v, Fraction) and abs(float(f) - v) > 1e-9 * max(1, abs(v)):
        return f"{v:.2f}".rstrip("0").rstrip(".") if abs(v) >= 0.1 else f"{v:.3g}"
    if f.denominator == 1:
        return str(f.numerator)
    d = f.denominator
    while d % 2 == 0:
        d //= 2
    while d % 5 == 0:
        d //= 5
    t = f"{float(f):.10f}".rstrip("0")
    return t if d == 1 and len(t.split(".")[1]) <= 3 and f.denominator > 9 else f"{f.numerator}/{f.denominator}"


def assigned(text, env=None):
    """'a = 2, b = -7' -> values."""
    env = dict(env or {})
    for bit in [b for b in OR.split(text) if b]:
        p = sides(bit)
        if not re.fullmatch(r"[^\W\d_][₀-₉]?", p[0]):
            raise Wrong("not a list of values")
        name = p[0][0] + (str(ord(p[0][1]) & 15) if len(p[0]) > 1 else "")
        env[name] = work(read(p[-1]), env)
    return env


def solution(kind, given, unknown):
    """What the computer itself finds. Lists of numbers, or None when the answer is an expression."""
    if kind == "value":
        t = read(given)
        if letters(t) - {"e"}:
            raise Wrong("letters in a sum with numbers only")
        if both(t):
            return [work(t, sign=1), work(t, sign=-1)]
        return [work(t)]
    if kind == "solve":
        p = sides(given)
        if len(p) != 2:
            raise Wrong("one equation is needed")
        return roots((read(p[0]), read(p[1])), unknown)
    if kind == "system":
        eq = [sides(e) for e in re.split(r"\s*(?:;|,|\band\b)\s*", given) if e]
        names = [n.strip() for n in re.split(r"[,; ]+|and", unknown) if n.strip()]
        if len(eq) != 2 or len(names) != 2 or any(len(e) != 2 for e in eq):
            raise Wrong("two equations with two unknowns are needed")
        return linear([(read(a), read(b)) for a, b in eq], names)
    return None


def fits(kind, given, unknown, answer):
    """Is this expression a right answer? For sums whose answer is not a number."""
    a, g = read(answer), read(given)
    if kind == "same":
        return equal_everywhere(g, a)
    if kind == "derivative":
        return slope_is(g, a, unknown)
    a = read(re.sub(r"\+\s*[Cc]\s*$", "", answer))
    return slope_is(a, g, unknown)


def claimed(kind, answer, unknown):
    """The numbers in an answer like 'x = 3 or x = 1/2'."""
    if re.search(r"\bno\b", answer.lower()):
        return []
    out = []
    names = [n for n in re.split(r"[,; ]+|and", unknown) if n]
    for bit in [b for b in OR.split(answer) if b]:
        p = [x.strip() for x in re.split(r"=|≈", bit)]
        t = read(p[-1])
        v = [work(t, sign=1), work(t, sign=-1)] if both(t) else [work(t)]
        out += v
        if kind == "system" and len(p) > 1 and p[0] in names:
            out[-1] = (names.index(p[0]), v[0])
    if kind == "system" and all(isinstance(v, tuple) for v in out):
        out = [v for _, v in sorted(out, key=lambda q: q[0])]
    return out


def match(kind, found, said, text=""):
    if kind == "system":
        return len(found) == len(said) and all(same(a, b) for a, b in zip(found, said))
    near = max([rounding(re.split(r"=|≈", b)[-1]) for b in OR.split(text)] or [0])
    if kind != "solve":
        return len(found) == len(said) and all(any(same(a, b, near) for b in said) for a in found)
    return all(any(same(a, b, near) for b in said) for a in found) and all(any(same(a, b, near) for a in found) for b in said)


def line_ok(text, kind, given, unknown, found, env):
    """Checks one line of a worked sum. env collects values like a = 2 on the way. Returns nothing, or raises Wrong."""
    bits = [b for b in OR.split(re.sub(r"^\s*(?:so|then|therefore|∴)\s+", "", text, flags=re.I)) if b]
    if kind in ("same", "derivative", "integral"):
        for p in re.split(r"=", text):
            p = p.strip()
            if not p:
                continue
            t = read(re.sub(r"\+\s*[Cc]\s*$", "", p))
            if equal_everywhere(t, read(given)):
                continue
            if kind == "same" or not fits(kind, given, unknown, p):
                raise Wrong(f"not equal: {p}")
        return
    names = [n for n in re.split(r"[,; ]+|and", unknown) if n]
    got, about = [], False
    if kind == "solve" and re.search(r"\bno real\b", text.lower()):
        if found:
            raise Wrong("there are real answers")
        return
    for b in bits:
        p = sides(b) if re.search(r"=|≈", b) else [b]
        ts = [read(x) for x in p]
        ls = set().union(*(letters(t) for t in ts)) - set(env)
        mine = ls & set(names)
        if ls - mine and not (len(ls) == 1 and ts[0] == ("v", next(iter(ls))) and len(p) > 1 and not set().union(*(letters(t) for t in ts[1:])) - set(env)):
            raise Wrong("a letter nobody explained: " + ", ".join(sorted(ls - mine)))
        if ls - mine:                                              # a = 2: a new value on the way
            v = [work(t, env) for t in ts[1:]]
            for x, y, s in zip(v, v[1:], p[2:]):
                if not same(x, y, rounding(s)):
                    raise Wrong(f"not equal: {b}")
            env[next(iter(ls))] = v[-1]
            continue
        if not mine:                                               # numbers only
            if len(p) < 2:
                if kind == "value" and len(bits) == 1:
                    if not same(work(ts[0], env), found[0], rounding(p[0])):
                        raise Wrong(f"not the same value: {b}")
                    continue
                raise Wrong("half a line")
            for sg in (1, -1) if any(both(t) for t in ts) else (1,):
                v = [work(t, env, sg) for t in ts]
                for x, y, s in zip(v, v[1:], p[1:]):
                    if not same(x, y, rounding(s)):
                        raise Wrong(f"not equal: {b}")
            continue
        about = True
        if len(p) < 2:
            raise Wrong("an equation is needed")
        if kind == "system":
            for x, y in zip(ts, ts[1:]):
                e = {**env, **dict(zip(names, found))}
                if not same(work(x, e), work(y, e)):
                    raise Wrong(f"does not fit the answer: {b}")
            continue
        if ts[0] == ("v", unknown) and unknown not in set().union(*(letters(t) for t in ts[1:])):       # x = ... (= ...)
            for sg in (1, -1) if any(both(t) for t in ts) else (1,):
                v = [work(t, env, sg) for t in ts[1:]]
                for x, y, s in zip(v, v[1:], p[2:]):
                    if not same(x, y, rounding(s)):
                        raise Wrong(f"not equal: {b}")
                got.append((v[-1], rounding(p[-1])))
            continue
        if env:
            fill = lambda t: ("n", Fraction(env[t[1]])) if t[0] == "v" and t[1] in env else tuple(fill(x) if isinstance(x, tuple) else x for x in t)
            ts = [fill(t) for t in ts]
        for x, y in zip(ts, ts[1:]):
            if not (letters(x) | letters(y)):
                if not same(work(x), work(y)):
                    raise Wrong(f"not equal: {b}")
                continue
            try:
                r = roots((x, y), unknown)
            except Wrong as e:
                if "every number" in str(e):                       # x² - 5x = x² - 2x - 3x: rewriting, true for every x
                    r = found
                else:
                    raise
            got += [(v, 0.0) for v in r]
    if about and kind == "solve":
        if not (all(any(same(a, b, n) for b, n in got) for a in found) and all(any(same(a, b, n) for a in found) for b, n in got)):
            raise Wrong(f"this line has other answers: {text}")


def plain(s):
    return re.sub(r"\s+", "", pretty(s)).replace("−", "-").replace("–", "-").lower()


def check(q):
    """A sum from the AI, or Wrong. Gives back only what is certain, with the answer worked out here."""
    kind, given, x = q["kind"], pretty(q["given"]).strip().rstrip("."), q["unknown"].strip()
    given = re.sub(r"\s*=\s*\?$", "", given)
    if kind not in KINDS:
        raise Wrong("unknown kind")
    if kind in ("solve", "derivative", "integral") and not re.fullmatch(r"[^\W\d_]", x):
        raise Wrong("which letter?")
    answer, ls = pretty(q["answer"]).strip().rstrip("."), []
    found = solution(kind, given, x)
    if found is None:
        if not fits(kind, given, x, answer):
            raise Wrong(f"{answer} is not the answer to {given}")
        if kind == "same" and plain(answer) == plain(given):
            raise Wrong("nothing was done")
    elif not match(kind, found, claimed(kind, answer, x), answer):
        raise Wrong(f"{answer} is not the answer, the computer finds {', '.join(number(v) for v in found) or 'no real answer'}")
    env = {}
    for l in q["lines"]:
        text = pretty(l["line"]).strip().rstrip(".")
        if not ls and plain(text) == plain(given):
            continue                                               # the sum itself is not a step
        line_ok(text, kind, given, x, found, env)
        if ls and plain(ls[-1]["line"]) == plain(text):
            continue
        ls.append({"line": text, "why": pretty(l["why"]).strip()})
    if not ls:
        raise Wrong("no lines")
    if found is not None and not (kind == "solve" and not found):       # the answer must really be reached
        last = [(v, rounding(re.split(r"=|≈", b)[-1])) for b in OR.split(ls[-1]["line"]) if b for v in _ends(b, env)]
        if not all(any(same(a, b, max(near, 1e-9)) for b, near in last) for a in found):
            raise Wrong("the lines stop before the answer")
    say = pretty(q["ask"]).strip()
    if not re.search(r"\d", say):                                    # "Solve the equation." without the equation
        say = say.rstrip(".:?") + ": " + given.replace(";", " and")
    out = {"ask": say, "kind": kind, "given": given, "unknown": x, "lines": ls, "answer": show(kind, found, answer, x), "unit": str(q.get("unit") or "").strip()[:16],
           "values": None if found is None else [float(v[1] if isinstance(v, tuple) else v) for v in found]}
    # the choice of the next line: the wrong ones must really be wrong
    n = q.get("next") or {}
    at = n.get("after")
    if isinstance(at, int) and len(n.get("wrong") or []) >= 2:
        at = max(0, min(at, len(ls) - 1))
        bad = []
        for w in n["wrong"]:
            t = pretty(w["line"]).strip().rstrip(".")
            if len(t) > 60 or plain(t) in {plain(l["line"]) for l in ls} | {plain(b["line"]) for b in bad}:
                continue
            e = {}
            try:
                for l in ls[:at]:
                    line_ok(l["line"], kind, given, x, found, e)
                line_ok(t, kind, given, x, found, e)
            except Wrong as err:
                if re.search(r"not equal|other answers|does not fit|not the same value|real answers", str(err)):       # wrong for certain, not just unreadable
                    bad.append({"line": t, "why": pretty(w["why"]).strip()})
        if len(bad) >= 2 and len(ls[at]["line"]) <= 60:
            out["next"] = {"after": at, "wrong": bad[:2]}
    s = q.get("slip") or {}
    if s.get("answer") and s.get("hint") and found is not None:
        try:
            if not match(kind, found, claimed(kind, pretty(s["answer"]), x), s["answer"]):
                out["slip"] = {"values": [float(v[1] if isinstance(v, tuple) else v) for v in claimed(kind, pretty(s["answer"]), x)], "hint": pretty(s["hint"]).strip()}
        except Wrong:
            pass
    return out


def _ends(bit, env):
    p = re.split(r"=|≈", bit)[-1]
    try:
        t = read(p)
        return [work(t, env, s) for s in ((1, -1) if both(t) else (1,))]
    except Wrong:
        return []


def show(kind, found, answer, x):
    if found is None:
        return answer
    if kind == "solve":
        if not found:
            return "no real answer"
        return re.sub(r"\s*,\s*", " or ", answer) if any(isinstance(v, float) for v in found) else " or ".join(f"{x} = {number(v)}" for v in found)
    if kind == "system":
        return ", ".join(f"{n} = {number(v)}" for n, v in zip([n for n in re.split(r"[,; ]+|and", x) if n], found))
    if len(found) == 1 and isinstance(found[0], float):
        return re.split(r"=|≈", answer)[-1].strip()
    return " or ".join(number(v) for v in found)


def agrees(out, said):
    """Does an answer worked out by somebody else say the same?"""
    try:
        v = claimed(out["kind"], pretty(said), out["unknown"])
    except Wrong:
        try:
            v = claimed(out["kind"], re.sub(r"[^\d=.,/√()\-−+ orxy]", "", pretty(said)), out["unknown"])
        except Wrong:
            return False
    f = out["values"]
    tol = lambda a: 1e-9 * max(1, abs(a)) if a == int(a) else max(1e-9, min(0.0051, 0.012 * abs(a)), 1e-6 * abs(a))      # the game's page (sums.js) allows the same
    v = [float(q[1] if isinstance(q, tuple) else q) for q in v]
    if out["kind"] == "system":
        return len(f) == len(v) and all(abs(a - b) <= tol(a) for a, b in zip(f, v))
    return all(any(abs(a - b) <= tol(a) for b in v) for a in f) and all(any(abs(a - b) <= tol(a) for a in f) for b in v)


def in_words(q):
    """True when the question is told as a story, so the computer cannot see from the text alone that the sum fits it."""
    return not all(plain(g) in plain(q["ask"]) for g in re.split(r"\s*;\s*", q["given"]))
