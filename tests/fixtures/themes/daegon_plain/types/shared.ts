// Shapes shared by daegon_terminal's components: what the builder hands a component. Types only; no styling, no logic.

/** The theme's marks (theme.json "marks"): the characters that tell state without colour. */
export interface Marks {
  selected: string;
  path_separator: string;
  danger: string;
  log: string;
  reply: string;
  field: string;
  empty_value: string;
  state: Record<string, string>;
}

/** What every interactive component is told to do when pointed at or chosen. */
export interface Handlers {
  onPoint: () => void;
  onChoose: () => void;
}
