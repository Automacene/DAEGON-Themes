// Every look comes from the atoms: no colour, size or time written straight into a molecule, an organism or a
// template, and every token they name exists. The designer, 2026-12-10: a colour change is one line in atoms/colors.css.
export const name = "values";

// the CSS named colours (the full list of CSS Color Module 4): none may be written in a component, only a token. Not
// listed on purpose: transparent, currentColor and inherit, which carry no colour of their own.
const NAMED_COLOURS = ("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse " +
  "chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen " +
  "darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray " +
  "dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred " +
  "indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey " +
  "lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon " +
  "mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue " +
  "mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred " +
  "papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna " +
  "silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen").split(" ");
export const NAMED_RE = new RegExp(`(?<![\\w-])(?:${NAMED_COLOURS.join("|")})(?![\\w-])`, "i");
// properties whose value is never a colour, so a word in it (an animation called "tan") is not one
const NOT_COLOUR = /^(font-family|font|animation|animation-name|content|grid-area|grid-template-areas|will-change|transition-property|counter-.*|quotes|list-style-type)$/;

// a raw value: a colour (hex, rgb(), hsl(), a name), or a length or time with a unit, negative or not, in any case
// (0, 100% and unitless numbers are fine)
const RAW = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\b(?:hwb|lab|lch|oklab|oklch|color)\(|(?<![\w-])(?!-?0(?:px|ms|s|rem|em|ch)\b)-?\d*\.?\d+(px|rem|em|ch|ex|vh|vw|vmin|vmax|dvh|svh|lvh|pt|pc|cm|mm|in|ms|s)\b/i;

// the first raw value in one declaration's value (var(...) and quoted text are not raw), or null
export function rawIn(prop, value) {
  const v = value.replace(/var\([^)]*\)/g, "").replace(/"[^"]*"|'[^']*'/g, "");
  const m = v.match(RAW) || (NOT_COLOUR.test(prop) ? null : v.match(NAMED_RE));
  return m ? m[0] : null;
}

export function cases(t) {
  const out = [];
  const files = [...t.css.keys()].filter((f) => /^(molecules|organisms|templates)\//.test(f));
  for (const f of files) for (const r of t.css.get(f).rules) for (const [prop, value, line] of r.decls) {
    if (prop.startsWith("--")) {
      out.push({ id: `values.no_tokens_here.${f}:${line}`, about: `${f}:${line} defines no token`, check: () =>
        ({ file: f, line, says: `${f} defines the token ${prop}; tokens live only in atoms/`, fix: "move it to the atom file of its kind" }) });
      continue;
    }
    out.push({ id: `values.raw.${f}:${line}:${prop}`, about: `${f}:${line} ${prop} uses tokens only`, check: () => {
      const m = rawIn(prop, value);
      return m ? { file: f, line, says: `${f}:${line} writes '${m}' straight into ${prop}`, fix: "use a token from atoms/ (add one there if the design needs a new value)" } : null;
    } });
    for (const v of value.matchAll(/var\((--[\w-]+)/g)) out.push({ id: `values.known.${f}:${line}:${v[1]}`, about: `${f}:${line} names ${v[1]}, which exists`, check: () =>
      t.tokens.has(v[1]) ? null : { file: f, line, says: `${f}:${line} uses ${v[1]}, which no atom defines`, fix: "use a token that exists, or add it to the atom file of its kind" } });
  }
  return out;
}
