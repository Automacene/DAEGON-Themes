// Contrast and accessibility: every colour pair a theme draws must meet the WCAG 2.x AA standard.
// The owner, 2026-12-10: contrast below AA FAILS a theme ("use the gold standard for best practices").
//   4.5:1 for normal text; 3:1 for large text (24px, or 18.66px bold) and for parts that carry meaning
//   (borders of inputs and buttons, outlines). Plain decorative dividers only warn.
// Also: a state is never shown by colour alone (marks.state, marks.danger), and reduced motion sets every duration.
// The colours are read from the CSS itself: tokens are followed through var() chains, a rule's text colour is paired
// with the background it sits on (its own, the component's base class, or the page ground).
// Raw Node, no packages. The pure helpers are exported so the formula can be tested against known values.
import { readdirSync } from "node:fs";
export const name = "contrast";

export const AA_TEXT = 4.5, AA_LARGE = 3, AA_PART = 3;
export const LARGE_PX = 24, LARGE_BOLD_PX = 18.66;

// ---------- colour maths ----------
const NAMED = { transparent: [0, 0, 0, 0], white: [255, 255, 255, 1], black: [0, 0, 0, 1] };
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// "#rgb" "#rgba" "#rrggbb" "#rrggbbaa" "rgb(...)" "rgba(...)" "hsl(...)" "hsla(...)" and a few names -> {r,g,b,a} or null
export function parseColor(input) {
  const s = String(input).trim().toLowerCase();
  if (s in NAMED) { const [r, g, b, a] = NAMED[s]; return { r, g, b, a }; }
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (![3, 4, 6, 8].includes(h.length)) return null;
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
  }
  m = s.match(/^rgba?\(([^)]*)\)$/);
  if (m) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean);
    if (p.length < 3 || p.length > 4) return null;
    const ch = (v) => (v.endsWith("%") ? parseFloat(v) * 2.55 : parseFloat(v));
    const rgb = p.slice(0, 3).map(ch);
    const a = p[3] === undefined ? 1 : p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    if (rgb.some(Number.isNaN) || Number.isNaN(a)) return null;
    return { r: clamp(Math.round(rgb[0]), 0, 255), g: clamp(Math.round(rgb[1]), 0, 255), b: clamp(Math.round(rgb[2]), 0, 255), a: clamp(a, 0, 1) };
  }
  m = s.match(/^hsla?\(([^)]*)\)$/);
  if (m) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const h = parseFloat(p[0]), sat = parseFloat(p[1]) / 100, l = parseFloat(p[2]) / 100;
    const a = p[3] === undefined ? 1 : p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    if ([h, sat, l, a].some(Number.isNaN)) return null;
    const [r, g, b] = hslToRgb(((h % 360) + 360) % 360, sat, l);
    return { r, g, b, a: clamp(a, 0, 1) };
  }
  return null;
}

export const toHex = (c) => "#" + [c.r, c.g, c.b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");

// a colour with some transparency, laid over an opaque one
export const over = (fg, bg) => fg.a >= 1 ? { ...fg, a: 1 } : {
  r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 };

export function luminance(c) {
  const lin = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}
export function ratio(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export const round2 = (n) => (Math.floor(n * 100 + 1e-9) / 100).toFixed(2);   // shown to 2 decimals, never rounded UP over a threshold

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((h * 60) + 360) % 360, s, l];
}

// The nearest colour of the same hue (and saturation) that reaches `min` against `bg`: the text colour is lightened or
// darkened, in steps of 0.1% lightness, and the first value that reaches it is returned as hex. Null when no lightness
// of that hue can reach it.
export function nearestPassing(fg, bg, min) {
  const [h, s, l0] = rgbToHsl(fg);
  const lighten = luminance(fg) >= luminance(bg);   // move away from the background
  for (const dir of lighten ? [1, -1] : [-1, 1]) {
    for (let i = 0; i <= 1000; i++) {
      const l = l0 + dir * (i / 1000);
      if (l < 0 || l > 1) break;
      const [r, g, b] = hslToRgb(h, s, l);
      if (ratio({ r, g, b }, bg) >= min) return toHex({ r, g, b });
    }
  }
  return null;
}

// which ratio a piece of text needs: 3:1 when it is large (>= 24px, or >= 18.66px and bold), else 4.5:1
export const isLarge = (px, bold) => px != null && (px >= LARGE_PX || (bold && px >= LARGE_BOLD_PX));
export const thresholdFor = (px, bold) => isLarge(px, bold) ? AA_LARGE : AA_TEXT;

// ---------- reading tokens and values from a theme ----------
function makeResolver(t) {
  const plain = (tok) => (t.tokens.get(tok) || []).find((d) => !d.at) || null;
  // the value with every var() replaced by what it stands for; null when a token is missing or the chain loops
  const sub = (value, seen = []) => {
    let bad = false;
    const out = String(value).replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, (_, tok, fallback) => {
      const def = plain(tok);
      if (!def) { if (fallback !== undefined) { const f = sub(fallback, seen); if (f === null) bad = true; return f ?? ""; } bad = true; return ""; }
      if (seen.includes(tok)) { bad = true; return ""; }
      const v = sub(def.value, [...seen, tok]);
      if (v === null) { bad = true; return ""; }
      return v;
    });
    return bad ? null : out.trim();
  };
  return {
    plain, sub,
    colour: (value) => { const s = sub(value); return s === null ? null : parseColor(s); },
    px: (value) => {
      const s = sub(value); if (s === null) return null;
      const m = s.match(/^(-?[\d.]+)(px|rem|em)$/);
      return m ? parseFloat(m[1]) * (m[2] === "px" ? 1 : 16) : null;
    },
    bold: (value) => { const s = sub(value); if (s === null) return false; return /^(bold|bolder)$/.test(s) || Number(s) >= 700; },
  };
}

// split a value at spaces that are not inside brackets
const words = (v) => { const out = []; let d = 0, cur = ""; for (const ch of v) { if (ch === "(") d++; if (ch === ")") d--; if (/\s/.test(ch) && d === 0) { if (cur) out.push(cur); cur = ""; } else cur += ch; } if (cur) out.push(cur); return out; };

// the colour inside a border/outline/background value: { colour } | { unresolved } | null (no colour in it)
function colourIn(value, R, whole) {
  const toks = whole ? [value.trim()] : words(value);
  for (const tok of toks) {
    const isVar = /^var\(/.test(tok);
    if (!isVar && !/^#[0-9a-fA-F]{3,8}$/.test(tok) && !/^(rgba?|hsla?)\(/i.test(tok) && !(tok in NAMED)) {
      if (whole && /^[a-z]+$/i.test(tok) && /^(inherit|initial|unset|revert|currentcolor)$/i.test(tok)) return null;
      if (whole) return { unresolved: tok };
      continue;
    }
    const c = R.colour(tok);
    if (c) return { colour: c, raw: tok };
    // a var() that is not a colour token (a size, a time) is not a colour; a missing --color-* token is a failure
    if (!isVar || whole || /var\(\s*--color-/.test(tok)) return { unresolved: tok };
  }
  return null;
}

const tokenOf = (raw) => { const m = String(raw).match(/^var\(\s*(--[\w-]+)/); return m ? m[1] : null; };
const classesOf = (compound) => [...compound.replace(/\([^)]*\)/g, "").matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]);
function subjectOfPart(part) {
  const cs = part.trim().replace(/\([^)]*\)/g, "").split(/\s*[>+~]\s*|\s+/).filter(Boolean);
  const last = cs[cs.length - 1] || "";
  const classes = classesOf(last);
  return { last, classes, base: classes.find((c) => !c.startsWith("is-")) || null };
}

const COMPONENT_DIR = /^(molecules|organisms|templates)\//;
const DISABLED = /\.is-locked|:disabled|\[disabled\]|\.is-disabled/;
const MEANING_CLASSES = new Set(["field-input", "btn", "secret", "error", "settings-value"]);
const MEANING_STATE = /\.is-selected|\.is-wanting|\.is-armed|\.is-on\b|:focus|:hover|:active/;

// the lookup of "what does this class's own rule say about prop": the last plain `.cls { prop }` in a component file
function ownRuleLookup(t) {
  const byClass = new Map();   // class -> [{ file, rule }]
  for (const [f, parsed] of t.css) if (COMPONENT_DIR.test(f)) for (const r of parsed.rules) {
    if (r.inKeyframes) continue;
    for (const p of r.selector.split(",").map((x) => x.trim())) {
      const m = p.match(/^\.([a-zA-Z][\w-]*)$/);
      if (m) { if (!byClass.has(m[1])) byClass.set(m[1], []); byClass.get(m[1]).push({ file: f, rule: r }); }
    }
  }
  return (cls, props) => {
    const list = byClass.get(cls) || [];
    for (let i = list.length - 1; i >= 0; i--) {
      const d = [...list[i].rule.decls].reverse().find(([p]) => props.includes(p));
      if (d) return { file: list[i].file, line: d[2], value: d[1], prop: d[0] };
    }
    return null;
  };
}

// ---------- the cases ----------
export function cases(t) {
  const out = [];
  const R = makeResolver(t);
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const colorsFile = "atoms/colors.css";

  // 1. every colour token resolves to a colour
  const ground = (() => { const c = R.colour("var(--color-ground)"); return c ? over(c, { r: 0, g: 0, b: 0, a: 1 }) : null; })();
  for (const [tok, defs] of t.tokens) {
    if (defs[0].file !== colorsFile) continue;
    const d = defs.find((x) => !x.at) || defs[0];
    out.push({ id: `contrast.token.${tok}`, about: `${tok} resolves to a colour`, check: () =>
      R.colour(`var(${tok})`) ? null : fail(d.file, d.line, `${d.file}:${d.line} ${tok} is '${d.value}', which does not resolve to a colour (a missing token, a loop, or a value that is not hex, rgb(), rgba() or hsl())`,
        "give it a hex colour such as #0b0b0c, or a var() of a token that has one") });
  }
  for (const tok of ["--color-ground", "--color-text"]) {
    out.push({ id: `contrast.token.required.${tok}`, about: `${tok} exists, so every pair has something to be measured against`, check: () =>
      t.tokens.has(tok) ? null : fail(colorsFile, 1, `${colorsFile} has no ${tok}; contrast cannot be measured without it`, `add ${tok} to ${colorsFile}`) });
  }

  // 2. text pairs: every component rule that sets color
  const ownRule = ownRuleLookup(t);
  const bodyPx = R.px("var(--type-size-body)") ?? 16;
  const files = [...t.css.keys()].filter((f) => COMPONENT_DIR.test(f));
  for (const f of files) for (const r of t.css.get(f).rules) {
    if (r.inKeyframes) continue;
    const colorDecl = [...r.decls].reverse().find(([p]) => p === "color");
    const borderDecls = r.decls.filter(([p]) => /^(border(-top|-right|-bottom|-left)?(-color)?|outline(-color)?)$/.test(p));
    const bgOwn = [...r.decls].reverse().find(([p]) => p === "background" || p === "background-color");
    const parts = r.selector.split(",").map((p) => p.trim()).filter(Boolean);

    for (const part of parts) {
      const sub = subjectOfPart(part);
      const disabled = DISABLED.test(part);

      if (colorDecl) {
        const fg = colourIn(colorDecl[1], R, true);
        if (fg) out.push({ id: `contrast.text.${f}:${r.line}:${part}`, about: `${f}:${r.line} ${part}: text reaches AA contrast on its background`, warn: disabled || undefined, check: () => {
          const line = colorDecl[2];
          const name = tokenOf(colorDecl[1]);
          if (fg.unresolved) return fail(f, line, `${f}:${line} ${part} sets color to ${fg.unresolved}, which does not resolve to a colour, so its contrast cannot be measured`, "use a colour token that resolves to a hex colour");
          // which background: this rule's own, else the component's base class, else the ground
          let bgSrc = "the page ground (--color-ground)", bgRaw = "var(--color-ground)", bgLine = null;
          const pick = (found, srcName) => {
            if (!found) return false;
            const c = colourIn(found.value, R, false);
            if (!c) return false;
            if (c.unresolved) { bgRaw = c.unresolved; bgSrc = srcName; bgLine = found.line; return "bad"; }
            if (c.colour.a === 0) return "ground";   // an explicit transparent: the ground shows through
            bgRaw = c.raw; bgSrc = srcName; bgLine = found.line; return c;
          };
          let bg = null, res = null;
          if (bgOwn) res = pick({ value: bgOwn[1], line: bgOwn[2] }, "the background in the same rule");
          if (!res && sub.base) res = pick(ownRule(sub.base, ["background", "background-color"]), `the background of .${sub.base}`);
          if (res === "bad") return fail(f, bgLine ?? line, `${f}:${line} ${part}: its background ${bgRaw} does not resolve to a colour, so contrast cannot be measured`, "use a colour token that resolves to a hex colour");
          if (res && res !== "ground") bg = res.colour;
          if (!ground) return fail(f, line, `${f}:${line} ${part}: --color-ground does not resolve, so the page background is unknown`, `fix --color-ground in ${colorsFile}`);
          const bgC = bg ? over(bg, ground) : ground;
          const textC = over(fg.colour, bgC);
          // size: this rule's, else the base class's, else the body size
          const sz = r.decls.find(([p]) => p === "font-size");
          const wt = r.decls.find(([p]) => p === "font-weight");
          const sizeFound = sz ? { value: sz[1] } : sub.base ? ownRule(sub.base, ["font-size"]) : null;
          const weightFound = wt ? { value: wt[1] } : sub.base ? ownRule(sub.base, ["font-weight"]) : null;
          const px = sizeFound ? R.px(sizeFound.value) : bodyPx;
          const bold = weightFound ? R.bold(weightFound.value) : false;
          const min = thresholdFor(px, bold);
          const got = ratio(textC, bgC);
          if (got >= min) return null;
          const fix = nearestPassing(textC, bgC, min);
          const kind = min === AA_LARGE ? `large text, ${px}px${bold ? " bold" : ""}` : `normal text${px != null ? `, ${px}px` : ""}`;
          return fail(f, line,
            `${f}:${line} ${part}: text ${toHex(textC)} (${name || fg.raw}) on ${toHex(bgC)} (${bgSrc === "the page ground (--color-ground)" ? bgSrc : `${bgSrc}${bgLine ? `, line ${bgLine}` : ""}`}) is ${round2(got)}:1; ${kind} needs ${min}:1 (WCAG AA)${disabled ? "; this is a disabled state, which WCAG exempts, so it only warns" : ""}`,
            fix ? `change the text colour to ${fix} (the nearest value of the same hue that reaches ${min}:1 on ${toHex(bgC)})${name ? `; it is ${name} in ${colorsFile}, shared by every rule that uses it, so a new token may be better` : ""}`
              : `no lightness of this hue reaches ${min}:1 on ${toHex(bgC)}; change the background or use another hue`);
        } });
      }

      // 3. non-text parts: borders and outlines
      for (const [prop, value, line] of borderDecls) {
        const whole = /-color$/.test(prop);
        const c = colourIn(value, R, whole);
        if (!c) continue;
        if (c.colour && c.colour.a === 0) continue;
        const meaning = MEANING_CLASSES.has(sub.base) || MEANING_STATE.test(part) || prop.startsWith("outline");
        out.push({ id: `contrast.part.${f}:${line}:${prop}:${part}`, about: `${f}:${line} ${part} ${prop} ${meaning ? "reaches 3:1 against the ground" : "(decoration)"}`, warn: (!meaning || disabled) || undefined, check: () => {
          if (c.unresolved) return fail(f, line, `${f}:${line} ${part} sets ${prop} to ${c.unresolved}, which does not resolve to a colour, so its contrast cannot be measured`, "use a colour token that resolves to a hex colour");
          if (!ground) return fail(f, line, `${f}:${line} ${part}: --color-ground does not resolve`, `fix --color-ground in ${colorsFile}`);
          const col = over(c.colour, ground);
          const got = ratio(col, ground);
          if (got >= AA_PART) return null;
          const name = tokenOf(c.raw);
          const fix = nearestPassing(col, ground, AA_PART);
          const what = meaning ? "a part that carries meaning" : "a decorative line";
          return fail(f, line,
            `${f}:${line} ${part}: ${prop} ${toHex(col)} (${name || c.raw}) on the ground ${toHex(ground)} is ${round2(got)}:1; ${what} needs ${AA_PART}:1 (WCAG AA)${meaning ? "" : "; decoration only warns"}${disabled && meaning ? "; a disabled state is exempt, so it only warns" : ""}`,
            fix ? `use a colour of at least ${AA_PART}:1 such as ${fix} (the nearest value of the same hue)${name ? `; ${name} is shared, so a different token for this part may be better` : ""}` : `no lightness of this hue reaches ${AA_PART}:1; use another hue`);
        } });
      }
    }
  }

  // 4. never colour alone
  const marks = (t.manifest && t.manifest.marks) || {};
  const glyph = (v) => typeof v === "string" && v.trim().length > 0;
  for (const s of ["fine", "waiting", "trouble"]) {
    out.push({ id: `contrast.marks.state.${s}`, about: `marks.state.${s} is a glyph, so a state is never shown by colour alone`, check: () =>
      glyph(marks.state && marks.state[s]) ? null
        : fail("theme.yaml", 1, `theme.yaml has no glyph for marks.state.${s}; the '${s}' state would be told by colour alone`, `give marks.state.${s} a character that differs from the others, e.g. '● ', '○ ', '✕ '`) });
  }
  out.push({ id: "contrast.marks.state.distinct", about: "the three state marks differ from each other", check: () => {
    const g = ["fine", "waiting", "trouble"].map((s) => marks.state && marks.state[s]).filter(glyph).map((v) => v.trim());
    return new Set(g).size === g.length ? null : fail("theme.yaml", 1, `two of marks.state fine, waiting and trouble are the same glyph (${g.join(" ")}), so only colour tells them apart`, "give each state its own glyph");
  } });
  out.push({ id: "contrast.marks.danger", about: "marks.danger is a glyph, so danger is never shown by colour alone", check: () =>
    glyph(marks.danger) ? null : fail("theme.yaml", 1, "theme.yaml has no marks.danger, or it is empty; a dangerous action would be told by colour alone", "give marks.danger a character such as '! '") });

  // 5. reduced motion: every duration is set to nothing in the viewer's reduced-motion setting
  const REDUCE = /prefers-reduced-motion\s*:\s*reduce/;
  const zero = (v) => { const s = R.sub(v); return s !== null && /^0*\.?0*(ms|s)?$/.test(s) && /\d/.test(s) && parseFloat(s) === 0; };
  for (const [tok, defs] of t.tokens) {
    if (!tok.startsWith("--duration-")) continue;
    const base = defs.find((d) => !d.at) || defs[0];
    out.push({ id: `contrast.motion.${tok}`, about: `${tok} becomes 0 under prefers-reduced-motion`, check: () => {
      if (base && !base.at && zero(base.value)) return null;   // already no time at all
      const reduced = defs.filter((d) => d.at && REDUCE.test(d.at));
      if (!reduced.length) return fail(base.file, base.line, `${base.file}:${base.line} ${tok} is ${base.value} and no @media (prefers-reduced-motion: reduce) block sets it, so viewers who ask for no motion still get it`,
        `add @media (prefers-reduced-motion: reduce) { :root { ${tok}: var(--duration-instant); } } to ${base.file}`);
      const last = reduced[reduced.length - 1];
      return zero(last.value) ? null : fail(last.file, last.line, `${last.file}:${last.line} under reduced motion ${tok} is ${last.value}, which is not 0`, `set ${tok} to var(--duration-instant) inside the reduced-motion block`);
    } });
  }

  // formula checks: known values for the maths this suite stands on. They are about the code, not a theme, so they run
  // once (with the first theme), not once per theme
  const first = readdirSync(t.repo).filter((n) => /^daegon_[a-z0-9_]+$/.test(n)).sort()[0] === t.name;
  if (first) out.push(...formulaCases());
  return out;
}

// ---------- unit cases for the formula (known values from the WCAG definition) ----------
export function formulaCases() {
  const near = (got, want, tol = 0.005) => Math.abs(got - want) <= tol;
  const rt = (a, b) => ratio(parseColor(a), parseColor(b));
  const mk = (id, about, fn) => ({ id: `contrast.formula.${id}`, about, check: () => { const says = fn(); return says ? { file: "tests/suites/contrast.mjs", line: 1, says, fix: "fix the contrast helpers in tests/suites/contrast.mjs" } : null; } });
  const eq = (got, want) => got === want ? null : `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`;
  return [
    mk("white_on_black", "white on black is 21:1", () => near(rt("#ffffff", "#000000"), 21, 0.0001) ? null : `got ${rt("#ffffff", "#000000")}, wanted 21`),
    mk("black_on_white", "the ratio is the same either way round", () => near(rt("#000000", "#ffffff"), 21, 0.0001) ? null : `got ${rt("#000000", "#ffffff")}, wanted 21`),
    mk("same_colour", "a colour on itself is 1:1", () => near(rt("#4f4f4c", "#4f4f4c"), 1, 0.0001) ? null : "not 1"),
    mk("777_on_white", "#777777 on white is about 4.48", () => near(rt("#777777", "#ffffff"), 4.48) ? null : `got ${rt("#777777", "#ffffff")}`),
    mk("767676_on_white", "#767676 on white is about 4.54", () => near(rt("#767676", "#ffffff"), 4.54) ? null : `got ${rt("#767676", "#ffffff")}`),
    mk("777_just_fails", "#777777 on white fails 4.5 and #767676 passes it", () => rt("#777777", "#fff") < AA_TEXT && rt("#767676", "#fff") >= AA_TEXT ? null : "the boundary is wrong"),
    mk("dim_on_ground", "the first theme's dim text on its ground is about 2.4", () => near(rt("#4f4f4c", "#0b0b0c"), 2.4, 0.1) ? null : `got ${rt("#4f4f4c", "#0b0b0c")}`),
    mk("shown_never_rounds_up", "4.499 is shown as 4.49, never 4.50, so a failing value is never shown as the threshold", () => eq(round2(4.499), "4.49")),
    mk("hex3", "#fff reads as white", () => eq(toHex(parseColor("#fff")), "#ffffff")),
    mk("hex4", "#f008 reads as red at half alpha", () => { const c = parseColor("#f008"); return c && c.r === 255 && c.g === 0 && near(c.a, 0.533, 0.01) ? null : JSON.stringify(c); }),
    mk("hex6", "#0b0b0c reads as 11,11,12", () => { const c = parseColor("#0b0b0c"); return c && c.r === 11 && c.b === 12 && c.a === 1 ? null : JSON.stringify(c); }),
    mk("hex8", "#ffffff80 reads as white at about half alpha", () => { const c = parseColor("#ffffff80"); return c && near(c.a, 0.502, 0.01) ? null : JSON.stringify(c); }),
    mk("rgb", "rgb(255, 0, 0) reads as red", () => eq(toHex(parseColor("rgb(255, 0, 0)")), "#ff0000")),
    mk("rgba", "rgba(0, 0, 0, 0.5) keeps its alpha", () => eq(parseColor("rgba(0, 0, 0, 0.5)").a, 0.5)),
    mk("rgb_space_syntax", "rgb(255 255 255 / 50%) reads", () => { const c = parseColor("rgb(255 255 255 / 50%)"); return c && c.a === 0.5 ? null : JSON.stringify(c); }),
    mk("not_a_colour", "text that is not a colour reads as nothing", () => parseColor("12px") === null && parseColor("#12") === null && parseColor("#12345") === null ? null : "accepted a non-colour"),
    mk("alpha_over", "white at half alpha over black is mid grey", () => eq(toHex(over(parseColor("rgba(255,255,255,0.5)"), parseColor("#000"))), "#808080")),
    mk("large_threshold", "24px is large; 18.66px is large only when bold; 18px bold is not", () =>
      isLarge(24, false) && isLarge(18.66, true) && !isLarge(18.66, false) && !isLarge(18, true) && !isLarge(23.9, false) ? null : "the large-text rule is wrong"),
    mk("threshold_values", "large text needs 3, normal text 4.5", () => thresholdFor(24, false) === 3 && thresholdFor(15, false) === 4.5 && thresholdFor(null, false) === 4.5 ? null : "wrong thresholds"),
    mk("nearest_passing", "the suggested fix reaches the threshold and keeps its hue", () => {
      const bg = parseColor("#0b0b0c"), fg = parseColor("#4f4f4c");
      const hex = nearestPassing(fg, bg, 4.5);
      if (!hex) return "no fix found";
      const c = parseColor(hex);
      if (ratio(c, bg) < 4.5) return `${hex} does not reach 4.5`;
      return ratio(c, bg) < 4.5 + 0.35 && Math.abs(rgbToHsl(c)[0] - rgbToHsl(fg)[0]) < 20 ? null : `${hex} is not the nearest value of the same hue`;
    }),
    mk("nearest_passing_light_bg", "on a light background the fix darkens the text", () => {
      const hex = nearestPassing(parseColor("#aaaaaa"), parseColor("#e9e9e6"), 4.5);
      return hex && luminance(parseColor(hex)) < luminance(parseColor("#aaaaaa")) && ratio(parseColor(hex), parseColor("#e9e9e6")) >= 4.5 ? null : `got ${hex}`;
    }),
  ];
}
