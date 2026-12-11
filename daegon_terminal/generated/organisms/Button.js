// GENERATED from organisms/Button.ts by build_components.mjs: edit the .ts, not this file.
// Button (molecule): the action of a screen. Outline by default; filled when pointed at, selected or armed. A danger
// button carries the theme's danger mark before its label, and while armed shows the theme's armed label.
// Looks come only from Button.css (token variables); this file only builds the element and wires its handlers.
                                                          

                                               
                
               
                     
                   
                  
                                                                                 
 

export function Button(p             )                    {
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
