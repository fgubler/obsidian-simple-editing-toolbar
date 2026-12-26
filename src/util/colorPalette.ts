/**
 * The colour tables shown below the "font colour" and "background colour" toolbar buttons.
 * They are built with DOM methods (no HTML strings), so no setting value can end up as markup.
 */

export interface PaletteRow {
  /** Header text; a row with a header has no colours. An empty header is a spacer. */
  header?: string;
  /** CSS class of the row ("top", "in", "bottom"). */
  cls?: string;
  colors?: string[];
}

export const FONT_COLOR_COLUMNS = 10;
export const BACKGROUND_COLOR_COLUMNS = 5;

export function fontColorRows(customColors: string[]): PaletteRow[] {
  return [
    { header: "Theme Colors" },
    { colors: ["#ffffff", "#000000", "#eeece1", "#1f497d", "#4f81bd", "#c0504d", "#9bbb59", "#8064a2", "#4bacc6", "#f79646"] },
    { header: "" },
    { cls: "top", colors: ["#f2f2f2", "#7f7f7f", "#ddd9c3", "#c6d9f0", "#dbe5f1", "#f2dcdb", "#ebf1dd", "#e5e0ec", "#dbeef3", "#fdeada"] },
    { cls: "in", colors: ["#d8d8d8", "#595959", "#c4bd97", "#8db3e2", "#b8cce4", "#e5b9b7", "#d7e3bc", "#ccc1d9", "#b7dde8", "#fbd5b5"] },
    { cls: "in", colors: ["#bfbfbf", "#3f3f3f", "#938953", "#548dd4", "#95b3d7", "#d99694", "#c3d69b", "#b2a2c7", "#92cddc", "#fac08f"] },
    { cls: "in", colors: ["#a5a5a5", "#262626", "#494429", "#17365d", "#366092", "#953734", "#76923c", "#5f497a", "#31859b", "#e36c09"] },
    { cls: "bottom", colors: ["#7f7f7f", "#0c0c0c", "#1d1b10", "#0f243e", "#244061", "#632423", "#4f6128", "#3f3151", "#205867", "#974806"] },
    { header: "" },
    { header: "Standard Colors" },
    { colors: ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"] },
    { header: "Custom Font Colors" },
    { colors: customColors },
  ];
}

export function backgroundColorRows(customColors: string[]): PaletteRow[] {
  return [
    { header: "Translucent Colors" },
    { cls: "top", colors: ["rgba(140, 140, 140, 0.12)", "rgba(92, 92, 92, 0.2)", "rgba(163, 67, 31, 0.2)", "rgba(240, 107, 5, 0.2)", "rgba(240, 200, 0, 0.2)"] },
    { cls: "bottom", colors: ["rgba(3, 135, 102, 0.2)", "rgba(3, 135, 102, 0.2)", "rgba(5, 117, 197, 0.2)", "rgba(74, 82, 199, 0.2)", "rgba(136, 49, 204, 0.2)"] },
    { header: "Highlighter Colors" },
    { cls: "top", colors: ["#fff88f", "#d3f8b6", "#affad1", "#b1ffff", "#fdbfff"] },
    { cls: "bottom", colors: ["#d2cbff", "#40a9ff", "#ff4d4f", "#d4b106", "#9254de"] },
    { header: "Custom Colors" },
    { cls: "bottom", colors: customColors },
  ];
}

/**
 * Builds `div.x-color-picker-wrapper > div.x-color-picker > table#tableId` inside `parent` and
 * returns the wrapper. `onPick` is called with the colour of the clicked cell.
 */
export function buildColorPalette(
  parent: HTMLElement,
  tableId: string,
  columns: number,
  rows: PaletteRow[],
  onPick: (color: string) => void
): HTMLElement {
  const wrapper = parent.createDiv({ cls: "x-color-picker-wrapper" });
  const table = wrapper.createDiv({ cls: "x-color-picker" }).createEl("table", { cls: "x-color-picker-table" });
  table.id = tableId;
  const body = table.createEl("tbody");

  for (const row of rows) {
    const tr = body.createEl("tr", { cls: row.cls });
    if (row.header !== undefined) {
      const th = tr.createEl("th", { text: row.header, cls: row.header ? "ui-widget-content" : undefined });
      th.colSpan = columns;
      continue;
    }
    for (const color of row.colors ?? []) {
      const td = tr.createEl("td");
      td.style.backgroundColor = color;
      td.setAttribute("role", "button");
      td.setAttribute("aria-label", color);
      td.tabIndex = 0;
      td.addEventListener("click", () => onPick(color));
      td.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onPick(color);
        }
      });
    }
  }
  return wrapper;
}
