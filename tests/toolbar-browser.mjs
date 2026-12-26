import Plugin from "../.build/plugin/main.js";
import { cMenuToolbarPopover, resetToolbar, updateToolbarLayout, createFollowingbar } from "../.build/modals/cMenuToolbarModal.js";
import { buildSettings, DEFAULT_SETTINGS, FORMAT_BRUSH_COMMAND_ID } from "../.build/settings/settingsData.js";

import { applyBrushFormat, detectBrushFormat, brushFormatForCommand } from "../.build/util/formatBrush.js";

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
  lines: ["selected text"],
  from: { line: 0, ch: 0 },
  to: { line: 0, ch: 13 },
  getSelection: () => editor.getRange(editor.from, editor.to),
  getLine: (line) => editor.lines[line],
  getRange(from, to) {
    return editor.lines.slice(from.line, to.line + 1).map((line, i) =>
      line.slice(i === 0 ? from.ch : 0, i === to.line - from.line ? to.ch : undefined)
    ).join("\n");
  },
  replaceRange(text, from, to) { editor.lastReplacement = text; editor.lastRange = { from, to }; },
  replaceSelection: (text) => { editor.lastReplacement = text; },
  exec() {},
  hasFocus: () => true,
  somethingSelected: () => editor.getSelection().length > 0,
  getCursor: (kind) => kind === "from" ? editor.from : kind === "to" ? editor.to : { ch: 2, line: 0 },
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
    executeCommandById: (id) => {
      calls.push(id);
      if (id === FORMAT_BRUSH_COMMAND_ID) plugin.registeredCommands.get("toggle-format-brush").callback();
      return true;
    },
  },
};
const plugin = new Plugin(app);
plugin.init_evt(document);
plugin.generateCommands();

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

  // The standalone brush is part of a fresh toolbar and added once to older layouts.
  const legacy = DEFAULT_SETTINGS.menuCommands.filter(item => item.id !== FORMAT_BRUSH_COMMAND_ID);
  const migrated = buildSettings({ menuCommands: legacy });
  check(migrated.menuCommands[2].id === FORMAT_BRUSH_COMMAND_ID && migrated.formatBrushAdded, "Old toolbar gets brush before eraser");
  check(buildSettings({ ...migrated, menuCommands: legacy }).menuCommands.every(item => item.id !== FORMAT_BRUSH_COMMAND_ID), "Deliberate deletion stays deleted");
  check(buildSettings({ menuCommands: [] }).menuCommands.length === 0, "Empty custom toolbar preserved");
  const nested = { id: "SubmenuCommands-brush", name: "brush", icon: "paintbrush", SubmenuCommands: [DEFAULT_SETTINGS.menuCommands[2]] };
  check(buildSettings({ menuCommands: [nested] }).menuCommands.length === 1, "Nested existing brush not duplicated");

  function select(lines, fromCh = 0, toCh, toLine = 0) {
    editor.lines = typeof lines === "string" ? lines.split("\n") : lines;
    editor.from = { line: 0, ch: fromCh };
    editor.to = { line: toLine, ch: toCh ?? editor.lines[toLine].length };
    editor.lastReplacement = undefined;
  }
  const mouseup = (button = 0, target = view.contentEl) => target.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button }));
  const escape = () => view.contentEl.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
  toolbar = render();
  const brush = q(".cMenuToolbar-format-brush", toolbar);
  check(visible(brush) && brush.getAttribute("aria-pressed") === "false", "Standalone brush visible and inactive");
  check(primaryButtons()[2] === brush, "Brush before eraser");
  select("**source text**", 2, 13);
  click(brush);
  check(plugin.formatBrush?.kind === "bold" && brush.getAttribute("aria-pressed") === "true", "Capture bold from rendered selection");
  check(document.body.classList.contains("cMenuToolbar-format-brush-active"), "Active brush cursor class");
  check(JSON.stringify(plugin.formatBrush) === '{"kind":"bold"}', "Store descriptor, not selected source");
  select("first target");
  calls.length = 0;
  mouseup();
  check(editor.lastReplacement === "**first target**", "Applies copied formatting only");
  check(calls.length === 0, "Brush applies no Obsidian commands");
  select("second target");
  mouseup();
  check(editor.lastReplacement === "**second target**", "Repeated application");
  select("**already bold**", 2, 14);
  mouseup();
  check(editor.lastReplacement === undefined, "Do not toggle off existing formatting");
  escape();
  check(!plugin.formatBrush && brush.getAttribute("aria-pressed") === "false", "Escape cancels brush");
  check(!document.body.classList.contains("cMenuToolbar-format-brush-active"), "Cursor restored");
  select("no change");
  mouseup();
  check(editor.lastReplacement === undefined, "No application after cancellation");

  select('prefix <font color="#aabbcc">source</font> suffix', 31, 31);
  click(brush);
  check(plugin.formatBrush?.kind === "font-color" && plugin.formatBrush.color === "#aabbcc", "Cursor inside font colour captures colour");
  select("target");
  mouseup();
  check(editor.lastReplacement === '<font color="#aabbcc">target</font>', "Preserve source colour");
  select('<font color="#123456">other</font>');
  mouseup();
  check(editor.lastReplacement === '<font color="#aabbcc">other</font>', "Replace different whole-target colour");
  mouseup(2);
  check(!plugin.formatBrush, "Right mouse cancels");

  select("plain");
  click(q('button[aria-label="Toggle bold"]', toolbar));
  plugin.rememberBrushFormat("editor:paste");
  plugin.rememberBrushFormat("third-party:dangerous-action");
  select("plain", 1, 1);
  click(brush);
  check(plugin.formatBrush?.kind === "bold", "Fallback to last supported toolbar formatting command");
  click(brush);
  check(!plugin.formatBrush, "Second click toggles off");
  click(brush);
  mouseup(1);
  check(!plugin.formatBrush, "Middle mouse cancels");
  click(brush);
  select("outside");
  mouseup(0, document.body);
  check(!plugin.formatBrush && editor.lastReplacement === undefined, "No application outside current editor");

  select("plain", 1, 1);
  click(brush);
  click(font());
  click(q('button[aria-label="Format Brush"]', fontPanel()));
  check(!plugin.formatBrush && plugin.EN_FontColor_Format_Brush, "Colour brush replaces general brush");
  escape();
  check(!plugin.EN_FontColor_Format_Brush, "Escape cancels colour brush too");

  // Formatting coverage and safe parsing.
  for (const [source, format, target] of [
    ["*source*", "italic", "*target*"],
    ["***source***", "bold-italic", "***target***"],
    ["~~source~~", "strikethrough", "~~target~~"],
    ["==source==", "highlight", "==target=="],
    ["<u>source</u>", "underline", "<u>target</u>"],
    ["<sup>source</sup>", "superscript", "<sup>target</sup>"],
    ["<sub>source</sub>", "subscript", "<sub>target</sub>"],
    ["`source`", "code", "`target`"],
    ["``a`b``", "code", "`target`"],
    ['<span style="background:#123abc">source</span>', "background-color", '<span style="background:#123abc">target</span>'],
  ]) {
    select(source);
    const descriptor = detectBrushFormat(editor);
    check(descriptor?.kind === format, "Detect " + format);
    select("target");
    check(applyBrushFormat(editor, descriptor) && editor.lastReplacement === target, "Apply " + format);
  }
  select("`**source**`", 1, 11);
  check(detectBrushFormat(editor)?.kind === "code", "Literal Markdown inside code is not bold");
  select('<font color="url(https://example.invalid)">source</font>');
  check(!detectBrushFormat(editor), "Unsafe CSS not captured");
  select('<font color="#123456" onclick="alert(1)">source</font>');
  check(!detectBrushFormat(editor), "Arbitrary HTML attributes not captured");
  select("text");
  check(!applyBrushFormat(editor, { kind: "font-color", color: "url(https://example.invalid)" }), "Reject unsafe colour at application");
  check(!brushFormatForCommand("third-party:toggle-bold", "#123abc", "#123abc"), "Ignore unrelated commands");

  select("### heading", 4, 11);
  const heading = detectBrushFormat(editor);
  check(heading?.kind === "heading" && heading.level === 3, "Capture heading level from selection");
  select("## target");
  check(applyBrushFormat(editor, heading) && editor.lastReplacement === "### target", "Replace heading level");
  select("one\ntwo", 0, 3, 1);
  check(applyBrushFormat(editor, { kind: "numbered-list" }) && editor.lastReplacement === "1. one\n2. two", "Apply numbered list to selected lines");
  select("- [x] checked");
  check(!applyBrushFormat(editor, { kind: "checklist" }), "Already-checked task preserved");
  select("9. item");
  check(!applyBrushFormat(editor, { kind: "numbered-list" }), "Existing numbering preserved");
  select("> [!note] heading");
  check(applyBrushFormat(editor, { kind: "callout", callout: "1type" }) && editor.lastReplacement === "> [!1type] heading", "Replace safe callout type");
  select("  one\ntwo  ", 0, 5, 1);
  check(applyBrushFormat(editor, { kind: "bold" }) && editor.lastReplacement === "  **one**\n**two**  ", "Multi-line formatting preserves spaces");

  document.body.dataset.result = "pass";
  q("#result").textContent = `PASS: ${passed} checks`;
} catch (e) {
  document.body.dataset.result = "fail";
  q("#result").textContent = `FAIL after ${passed} checks: ${e.stack}`;
}
