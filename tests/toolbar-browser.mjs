import Plugin from "../.build/plugin/main.js";
import { cMenuToolbarPopover, resetToolbar, updateToolbarLayout, createFollowingbar } from "../.build/modals/cMenuToolbarModal.js";
import { buildSettings } from "../.build/settings/settingsData.js";

let passed = 0;
const check = (condition, message) => {
  if (!condition) throw new Error(message);
  passed++;
};
const visible = (el) => el && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden" && el.getClientRects().length > 0;
const click = (el) => { if (!el) throw new Error("Missing button"); el.click(); };
const q = (selector, root = document) => root.querySelector(selector);
const qa = (selector, root = document) => [...root.querySelectorAll(selector)];

function makeEl(tag, options) {
  const el = document.createElement(tag);
  if (typeof options === "string") el.className = options;
  else if (options) {
    if (options.cls) el.className = options.cls;
    if (options.text !== undefined) el.textContent = options.text;
  }
  return el;
}
HTMLElement.prototype.createEl = function(tag, opts) {
  const el = makeEl(tag, opts);
  this.append(el);
  return el;
};
HTMLElement.prototype.createDiv = function(opts) { return this.createEl("div", opts); };
HTMLElement.prototype.createSpan = function(opts) { return this.createEl("span", opts); };
HTMLElement.prototype.empty = function() { this.replaceChildren(); };
HTMLElement.prototype.addClass = function(...classes) { this.classList.add(...classes); };
HTMLElement.prototype.removeClass = function(...classes) { this.classList.remove(...classes); };
window.activeDocument = document;

const view = { containerEl: q("#view"), contentEl: q(".markdown-source-view"), getMode: () => "source" };
const editor = {
  getSelection: () => "selected text",
  replaceSelection: (text) => { editor.lastReplacement = text; },
  exec() {},
  hasFocus: () => true,
  somethingSelected: () => true,
  getCursor: () => ({ ch: 2, line: 0 }),
  posToOffset: () => 2,
  cm: { coordsAtPos: () => ({ left: 350, top: 400 }) },
  containerEl: view.contentEl,
};
const calls = [];
const app = {
  workspace: {
    getActiveViewOfType: () => view,
    activeEditor: { editor },
    iterateAllLeaves: (callback) => callback({ view }),
  },
  commands: {
    findCommand: () => undefined,
    executeCommandById: (id) => calls.push(id),
  },
};
const plugin = new Plugin(app);
plugin.init_evt(document);

function render(settings = {}) {
  resetToolbar();
  plugin.settings = buildSettings(settings);
  cMenuToolbarPopover(app, plugin);
  const toolbar = q("#cMenuToolbarModalBar");
  check(toolbar !== null, "Toolbar was created");
  return toolbar;
}

try {
  let toolbar = render();
  const primaryButtons = () => qa(":scope > button, :scope > .cMenuToolbar-group > button", toolbar).filter(visible);
  const list = () => q('button[aria-label="submenu-list"]', toolbar);
  const listPanel = () => list().parentElement.querySelector(".cMenuToolbar-submenu");
  const more = () => q(".cMenuToolbar-more-trigger", toolbar);
  const overflow = () => q("#cMenuToolbarPopoverBar", toolbar);
  const font = () => q('button[aria-label="Font colours"]', toolbar);
  const fontPanel = () => font().parentElement.querySelector(".cMenuToolbar-submenu");
  const headingPanel = () => q('button[aria-label="Header 1"]', toolbar).parentElement;

  // Measure whole top-level items, not the two adjacent buttons in a colour control.
  // The normal gap is added between items; space-around distributes all extra room
  // evenly and leaves matching half-spaces at the two ends.
  function checkEvenSpacing(label) {
    const items = [...toolbar.children].filter(el => visible(el) && el !== overflow());
    const rects = items.map(el => el.getBoundingClientRect());
    const row = toolbar.getBoundingClientRect();
    const gaps = rects.slice(1).map((rect, i) => rect.left - rects[i].right);
    const left = rects[0].left - row.left;
    const right = row.right - rects.at(-1).right;
    check(Math.abs(left - right) <= 1, label + " balanced row margins");
    check(Math.max(...gaps) - Math.min(...gaps) <= 1, label + " equal spaces between command groups");
    check(right <= 30, label + " distributes controls across the full width");
  }

  for (const style of ["default", "tiny", "glass"]) {
    toolbar = render({ aestheticStyle: style });
    check(!visible(more()), style + " unnecessary More button");
    check(qa(".cMenuToolbar-submenu", toolbar).every((p) => p.hidden && !visible(p)), style + " all panels hidden");
    check(!q("button button", toolbar), style + " invalid nested buttons");
    check(primaryButtons().length > 12, style + " icon row");
    check(new Set(primaryButtons().map((b) => Math.round(b.getBoundingClientRect().top + b.offsetHeight / 2))).size === 1, style + " one line");
    check(qa(".cMenuToolbar-button > svg", toolbar).every((svg) => svg.getBoundingClientRect().width <= 19.1), style + " bounded icons");
    checkEvenSpacing(style);
    click(list());
    check(visible(listPanel()), style + " list dropdown opens");
    check(primaryButtons().every((b) => b.getBoundingClientRect().bottom <= toolbar.getBoundingClientRect().bottom), style + " row unchanged");
    check(qa(".cMenuToolbar-submenu", toolbar).filter(visible).length === 1, style + " only one panel open");
    check(list().getAttribute("aria-expanded") === "true", style + " expanded state");
    const indent = q('button[aria-label="indent list"]', listPanel());
    check(visible(indent), style + " indent visible");
    calls.length = 0;
    click(indent);
    check(calls.join() === "simple-editing-toolbar:indent-list", style + " indent executes exactly once");
    check(!visible(listPanel()), style + " closes after command");
    click(list());
    const headingTrigger = q(".cMenuToolbar-submenu-trigger", headingPanel().parentElement);
    click(headingTrigger);
    check(!visible(listPanel()) && visible(headingPanel()), style + " heading dropdown switches panels");
    click(q('button[aria-label="Header 1"]', headingPanel()));
    check(calls.at(-1) === "simple-editing-toolbar:header1-text" && !visible(headingPanel()), style + " heading command executes");
    click(list());
    click(font());
    check(!visible(listPanel()) && visible(fontPanel()), style + " palette switches dropdown");
    check(calls.length === 2, style + " palette toggle does not apply colour");
    check(visible(q("td", fontPanel())), style + " swatches visible");
    click(q("td", fontPanel()));
    check(editor.lastReplacement === '<font color="#ffffff">selected text</font>', style + " color applied");
    check(!visible(fontPanel()), style + " closes after color");
    click(list());
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    check(!visible(listPanel()), style + " outside click closes");
    click(list());
    list().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    check(!visible(listPanel()), style + " Escape closes");
    click(list());
    click(list());
    check(!visible(listPanel()), style + " second click closes");
  }
  view.contentEl.style.width = "1150px";
  updateToolbarLayout(toolbar);
  checkEvenSpacing("wide pane");

  // Use the real measured widths to move whole groups, including the colour split controls.
  view.contentEl.style.width = "350px";
  updateToolbarLayout(toolbar);
  check(visible(more()), "More on narrow pane");
  check(!visible(overflow()), "Overflow initially hidden");
  checkEvenSpacing("narrow pane with More");
  check(primaryButtons().every((b) => b.getBoundingClientRect().right <= toolbar.getBoundingClientRect().right + 0.5), "Toolbar fits narrow pane");
  click(more());
  check(visible(overflow()), "Overflow opens");
  check(overflow().contains(list()) && overflow().contains(font()), "Groups kept together in overflow");
  const overflowHeight = overflow().offsetHeight;
  click(list());
  check(visible(listPanel()), "Nested overflow dropdown opens");
  check(overflow().offsetHeight === overflowHeight, "Submenu does not resize overflow row");
  check(listPanel().getBoundingClientRect().right <= view.contentEl.getBoundingClientRect().right + 0.5, "Popup within pane");
  click(more());
  check(!visible(overflow()) && !visible(listPanel()), "Closing overflow closes its submenu");
  view.contentEl.style.width = "900px";
  updateToolbarLayout(toolbar);
  check(!visible(more()) && primaryButtons().length > 12, "Expanding pane restores icon row");
  checkEvenSpacing("expanded pane");

  toolbar = render({ positionStyle: "fixed" });
  click(list());
  check(visible(listPanel()) && listPanel().classList.contains("opens-above"), "Fixed menu opens above");
  const mouse = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
  list().dispatchEvent(mouse);
  check(mouse.defaultPrevented, "Mouse click preserves editor selection");

  toolbar = render({ positionStyle: "following" });
  createFollowingbar(app, plugin.settings);
  check(visible(toolbar), "Following toolbar appears on selection");
  click(list());
  check(visible(listPanel()), "Following toolbar dropdown opens");
  click(q('button[aria-label="indent list"]', listPanel()));
  check(!visible(toolbar) && !visible(listPanel()), "Following toolbar hides after command");

  toolbar = render({ autohide: true });
  click(list());
  check(visible(listPanel()) && list().getAttribute("aria-expanded") === "true", "Auto-hide popup can be opened");

  document.body.dataset.result = "pass";
  q("#result").textContent = `PASS: ${passed} checks`;
} catch (e) {
  document.body.dataset.result = "fail";
  q("#result").textContent = `FAIL after ${passed} checks: ${e.stack}`;
}
