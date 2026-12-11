// Turn one parsed workflow (read_workflows) plus the service specs (read_specs), or one DAEGON Control command
// (read_control_catalog), into plugs.
// One workflow gives:
//   one action plug   workflow.<name>.run            (press it: the workflow runs)
//   an input plug     workflow.<name>.input.<field>  (one per input: what you type or pick)
//   a readout plug    workflow.<name>.output.<field> (one per output: what it shows back)
// Ids come from what the plug connects to, never from screen position, so they are the same on every run.
// Shapes and danger are guesses until the source files declare them; each says what it was based on.
const ACTION_SHAPE = "trigger";
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function words(name, rules) {
  const text = name.split("_").filter(Boolean).map((p) => rules.label_words[p] ?? p).join(" ");
  return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export function guessShape(name, typ, rules) {
  const low = name.toLowerCase(), base = String(typ).toLowerCase().split("[")[0];
  if (base !== "string" && base !== "str") return [rules.shape_by_type[base] ?? "text", "type"];   // a name only refines plain text
  for (const rule of rules.shape_by_name)
    if (rule.words.some((w) => new RegExp(`(^|_)${esc(w)}($|_|s$)`).test(low))) return [rule.shape, "name"];
  return [rules.shape_by_type[base] ?? "text", "type"];
}

function guessDanger(name, ops, rules) {
  for (const w of rules.danger_words)
    if ([name, ...ops].some((h) => new RegExp(`(^|_)${esc(w)}`).test(h))) return [true, `name contains '${w}'`];
  return [false, null];
}

function specFor(wf, stepId, specs) {
  const step = wf.steps[stepId ?? ""] || {};
  if (step.kind !== "service") return [null, step];
  return [specs[step.service]?.ops?.[step.op] ?? null, step];
}

export function plugsFor(wf, specs, rules) {
  const name = wf.name, out = [];
  const serviceSteps = Object.values(wf.steps).filter((s) => s.kind === "service");
  const calls = [...new Set([...serviceSteps.map((s) => `${s.service}.${s.op}`),
    ...Object.values(wf.steps).filter((s) => s.kind === "transform").map((s) => s.transform)])];   // each call once, in first-use order
  const ops = serviceSteps.map((s) => s.op);
  const [danger, why] = guessDanger(name, ops, rules);
  const firstOp = serviceSteps.length === 1 ? specs[serviceSteps[0].service]?.ops?.[serviceSteps[0].op] ?? null : null;
  const action = {
    id: `workflow.${name}.run`, plug: "action", shape: ACTION_SHAPE, source: `workflow:${name}`, label: words(name, rules),
    says: firstOp ? firstOp.does : null, calls,
    needs: wf.inputs.map((i) => `workflow.${name}.input.${i.name}`),
    gives: wf.outputs.map((o) => `workflow.${name}.output.${o.name}`),
    danger, danger_basis: why,
  };
  out.push(action);
  for (const i of wf.inputs) {
    let says = null;
    for (const s of serviceSteps) {   // an input usually keeps its name in the service call
      const f = specs[s.service]?.ops?.[s.op]?.fields?.[i.name];
      if (f) { says = f.says; break; }
    }
    const [shape, basis] = guessShape(i.name, i.type, rules);
    out.push({ id: `workflow.${name}.input.${i.name}`, plug: "input", shape, shape_basis: basis, type: i.type, required: i.required,
      default: i.default, source: `workflow:${name}`, label: words(i.name, rules), says, feeds: action.id });
  }
  for (const o of wf.outputs) {
    const [op, step] = specFor(wf, o.step, specs);
    const ret = op?.returns?.[o.field ?? ""] || {};
    const [shape, basis] = guessShape(o.name, o.type, rules);
    out.push({ id: `workflow.${name}.output.${o.name}`, plug: "readout", shape, shape_basis: basis, type: o.type,
      source: `workflow:${name}`, label: words(o.name, rules), says: ret.says ?? null,
      from: step.kind === "service" ? `${step.service}.${step.op}.${o.field}` : (Object.keys(step).length ? `${step.transform}.${o.field}` : null),
      after: action.id });
  }
  return out;
}

// One DAEGON Control command gives an action plug, an input plug per field, and one readout for its result.
// Danger is the catalog's own confirm flag, not a guess.
export function plugsForCommand(cmd, rules) {
  const name = cmd.name, out = [];
  const short = name.includes(".") ? name.slice(name.indexOf(".") + 1) : name;
  const action = {
    id: `control.${name}.run`, plug: "action", shape: ACTION_SHAPE, source: `control:${name}`, group: cmd.group,
    label: words(short.replaceAll("-", "_"), rules), says: cmd.says || null, kind: cmd.kind,
    runs: "daegon " + name.replaceAll(".", " "),
    needs: cmd.fields.map((f) => `control.${name}.input.${f.name}`),
    gives: [`control.${name}.output.result`],
    danger: cmd.confirm, danger_basis: cmd.confirm ? "catalog: a person confirms it" : null,
    at: cmd.at || [],
  };
  out.push(action);
  for (const f of cmd.fields) {
    const shape = f.choices ? "choice" : guessShape(f.name, f.type, rules)[0];
    const plug = { id: `control.${name}.input.${f.name}`, plug: "input", shape, shape_basis: f.choices ? "catalog" : "type",
      type: f.type, required: f.required, default: f.default, source: `control:${name}`, label: words(f.name, rules),
      says: f.says || null, feeds: action.id };
    if (f.choices) plug.choices = f.choices;
    out.push(plug);
  }
  out.push({ id: `control.${name}.output.result`, plug: "readout", shape: "item", shape_basis: "catalog", type: "object",
    source: `control:${name}`, label: "Result", view: cmd.view, says: cmd.view ? `shown as: ${cmd.view}` : null, after: action.id });
  return out;
}
