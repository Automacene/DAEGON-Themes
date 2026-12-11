// Button (molecule): the action of a screen. Outline by default; filled when pointed at, selected or armed. A danger
// button carries the theme's danger mark before its label, and while armed shows the theme's armed label.
// Looks come only from Button.css (token variables); this file only builds the element and wires its handlers.
import type { Handlers, Marks } from "../types/shared.ts";

export interface ButtonProps extends Handlers {
  label: string;
  marks: Marks;
  selected?: boolean;
  danger?: boolean;
  armed?: boolean;
  armedLabel?: string;   // the theme's danger.armed_label, with {label} replaced
}

export function Button(p: ButtonProps): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "btn";
  if (p.selected) b.classList.add("is-selected");
  if (p.armed) b.classList.add("is-armed");
  if (p.danger) {
    b.classList.add("btn-danger");
    const mark = document.createElement("span");
    mark.className = "mark";
    mark.textContent = p.marks.danger;
    b.append(mark);
  }
  b.append(p.armed && p.armedLabel ? p.armedLabel : p.label);
  b.addEventListener("mouseenter", p.onPoint);
  b.addEventListener("click", p.onChoose);
  return b;
}
