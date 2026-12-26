// Minimal Obsidian DOM/API stand-in for browser layout regression tests, never bundled into the plugin.
export class ItemView {}
export class MarkdownView extends ItemView {}
export class Plugin {
  constructor(app) { this.app = app; this.registeredCommands = new Map(); }
  addCommand(command) { this.registeredCommands.set(command.id, command); }
  registerDomEvent(target, type, callback) { target.addEventListener(type, callback); }
  async saveData() {}
}
export class PluginSettingTab {}
export class Modal {}
export class FuzzySuggestModal extends Modal {}
export class SliderComponent {}
export class TextAreaComponent {}
export class TextComponent {}
export class Setting {}
export class Menu {}
export class Notice { hide() {} }
export const Platform = { isMobileApp: false, isMacOS: false };
export const debounce = (fn) => fn;
export function addIcon() {}
export function removeIcon() {}
export function setIcon(el, icon) {
  // Give API icons a realistic size and class; the real custom SVGs use the plugin's sanitizer.
  el.replaceChildren();
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "24");
  svg.setAttribute("height", "24");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "svg-icon");
  svg.setAttribute("data-icon", icon);
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", "M4 6h16M4 12h16M4 18h16");
  path.setAttribute("stroke", "currentColor");
  svg.append(path);
  el.append(svg);
}
export class ButtonComponent {
  constructor(parent) {
    this.buttonEl = parent.ownerDocument.createElement("button");
    // Simulate Obsidian/theme classes existing before the plugin's class.
    this.buttonEl.className = "mod-default existing-class";
    parent.append(this.buttonEl);
  }
  setTooltip(label) { this.buttonEl.setAttribute("aria-label", label); return this; }
  setClass(cls) { this.buttonEl.classList.add(cls); return this; }
  setIcon(icon) { setIcon(this.buttonEl, icon); return this; }
  setDisabled(disabled) { this.buttonEl.disabled = disabled; return this; }
  onClick(callback) { this.buttonEl.addEventListener("click", callback); return this; }
}
