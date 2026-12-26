import { App, ButtonComponent, Editor, Hotkey, Notice, Platform, TooltipOptions } from "obsidian";
import type cMenuToolbarPlugin from "../plugin/main";
import { setBottomValue } from "../util/statusBarConstants";
import {
  BACKGROUND_COLOR_COLUMNS,
  FONT_COLOR_COLUMNS,
  backgroundColorRows,
  buildColorPalette,
  fontColorRows,
} from "../util/colorPalette";
import { getActiveEditor, getActiveViewContainer, getToolbarView, getWorkspaceDocuments, isSafeColor } from "../util/util";
import { renderIcon } from "../util/svg";
import {
  BACKGROUND_COLOR_COMMAND_ID,
  CUSTOM_COLOR_SLOTS,
  DIVIDER_ID,
  FONT_COLOR_COMMAND_ID,
  FORMAT_BRUSH_COMMAND_ID,
  ToolbarCommand,
  cMenuToolbarSettings,
} from "../settings/settingsData";

const TOOLBAR_ID = "cMenuToolbarModalBar";
const POPOVER_ID = "cMenuToolbarPopoverBar";
const TOOLBAR_SELECTOR = `#${TOOLBAR_ID}, #${POPOVER_ID}`;
const toolbarLayouts = new WeakMap<HTMLElement, () => void>();

/** Reflow the existing top toolbar when its editor pane changes width. */
export function updateToolbarLayout(toolbar: HTMLElement) {
  toolbarLayouts.get(toolbar)?.();
}

const ERASER_BRUSH_NOTICE =
  "Clear formatting brush ON!\nClick the middle or right mouse button to switch the formatting brush off";

const MORE_ICON = `<svg width="14" height="14" version="1.1" viewBox="0 0 1024 1024"><path fill="#666" d="M510.29 14.13 q17.09 -15.07 40.2 -14.07 q23.12 1 39.2 18.08 l334.66 385.92 q25.12 30.15 34.16 66.83 q9.04 36.68 0.5 73.87 q-8.54 37.19 -32.66 67.34 l-335.67 390.94 q-15.07 18.09 -38.69 20.1 q-23.62 2.01 -41.71 -13.07 q-18.08 -15.08 -20.09 -38.19 q-2.01 -23.12 13.06 -41.21 l334.66 -390.94 q11.06 -13.06 11.56 -29.65 q0.5 -16.58 -10.55 -29.64 l-334.67 -386.92 q-15.07 -17.09 -13.56 -40.7 q1.51 -23.62 19.59 -38.7 ZM81.17 14.13 q17.08 -15.07 40.19 -14.07 q23.11 1 39.2 18.08 l334.66 385.92 q25.12 30.15 34.16 66.83 q9.04 36.68 0.5 73.87 q-8.54 37.19 -32.66 67.34 l-335.67 390.94 q-15.07 18.09 -38.69 20.6 q-23.61 2.51 -41.7 -12.57 q-18.09 -15.08 -20.1 -38.69 q-2.01 -23.62 13.06 -41.71 l334.66 -390.94 q11.06 -13.06 11.56 -29.65 q0.5 -16.58 -10.55 -29.64 l-334.66 -386.92 q-15.08 -17.09 -13.57 -40.7 q1.51 -23.62 19.6 -38.7 Z"/></svg>`;

function removeToolbars(root: ParentNode) {
  root.querySelectorAll(TOOLBAR_SELECTOR).forEach((element) => element.remove());
}

/** Removes the toolbar of the active window. */
export function resetToolbar() {
  removeToolbars(activeDocument);
}

/** Removes every toolbar from all windows. */
export function selfDestruct(app: App) {
  getWorkspaceDocuments(app).forEach(removeToolbars);
}

export function isExistoolbar(app: App, settings: cMenuToolbarSettings): HTMLElement | null {
  if (settings.positionStyle == "top") {
    // In "top" mode every view has its own toolbar.
    return getActiveViewContainer(app)?.querySelector<HTMLElement>("#" + TOOLBAR_ID) ?? null;
  }
  return activeDocument.getElementById(TOOLBAR_ID);
}

function formatHotkey(hotkey: Hotkey | undefined, mark: string): string {
  if (!hotkey?.key) return "";
  const keys = [...(hotkey.modifiers ?? []), hotkey.key].join("+");
  return mark + keys.replace("Mod", Platform.isMacOS ? "Cmd" : "Ctrl") + mark;
}

/** Hotkey of a command for the tooltip; user defined hotkeys are marked with asterisks. */
function getHotkey(app: App, commandId: string): string {
  const command = app.commands.findCommand(commandId);
  if (!command) return "";
  const customKeys = app.hotkeyManager?.customKeys?.[command.id];
  return customKeys ? formatHotkey(customKeys[0], "*") : formatHotkey(command.hotkeys?.[0], "");
}

function getTooltip(app: App, command: ToolbarCommand): string {
  const hotkey = getHotkey(app, command.id);
  return hotkey ? `${command.name}(${hotkey})` : command.name;
}

interface Coords {
  left: number;
  top: number;
}

/** Editor internals that have no public counterpart: screen coordinates of a document position. */
interface EditorInternals {
  cm?: { coordsAtPos?(offset: number): Coords | null };
  containerEl?: HTMLElement;
}

export const getCoords = (editor: Editor): Coords | null => {
  const cursorFrom = editor.getCursor("head");
  if (cursorFrom.ch !== editor.getCursor("from").ch) cursorFrom.ch = Math.max(0, cursorFrom.ch - 1);
  return (editor as Editor & EditorInternals).cm?.coordsAtPos?.(editor.posToOffset(cursorFrom)) ?? null;
};

/** True if the active view is a markdown view in editing ("source") mode. */
export function isSource(app: App): boolean {
  return getToolbarView(app)?.getMode() === "source";
}

function focusEditor(app: App) {
  app.commands.executeCommandById("editor:focus");
}

function setIconColor(elementId: string, color: string) {
  activeDocument.querySelectorAll<HTMLElement>("#" + elementId).forEach((element) => {
    element.style.fill = color;
  });
}

export function setFontcolor(app: App, color: string) {
  //from https://github.com/obsidian-canzi/Enhanced-editing
  const editor = getActiveEditor(app);
  if (!editor || !isSafeColor(color)) return;
  let selectText = editor.getSelection();

  const _html0 = /\<font color=[0-9a-zA-Z#]+[^\<\>]*\>[^\<\>]+\<\/font\>/g;
  const _html1 = /^\<font color=[0-9a-zA-Z#]+[^\<\>]*\>([^\<\>]+)\<\/font\>$/;
  const _html2 = '<font color="' + color + '">$1</font>';
  const _html3 = /\<font color=[^\<]*$|^[^\>]*font\>/g; // does the selection contain only one side of the tag?

  if (_html3.test(selectText)) {
    return;
  } else if (_html0.test(selectText)) {
    if (_html1.test(selectText)) {
      selectText = selectText.replace(/<font color="[^"]+">|<\/font>/g, ''); // remove the old colour before applying the new one
      selectText = selectText.replace(_html1, _html2);
    } else {
      selectText = selectText.replace(
        /\<font color=[0-9a-zA-Z#]+[^\<\>]*?\>|\<\/font\>/g,
        ""
      );
    }
  } else {
    selectText = selectText.replace(/<font color=["'#0-9a-zA-Z]+>[^<]+<\/font>/g, ''); // remove the old colour before applying the new one
    selectText = selectText.replace(/^(.+)$/gm, _html2);
  }
  editor.replaceSelection(selectText);
  editor.exec("goRight");
  focusEditor(app);
}

export function setBackgroundcolor(app: App, color: string) {
  //from https://github.com/obsidian-canzi/Enhanced-editing
  const editor = getActiveEditor(app);
  if (!editor || !isSafeColor(color)) return;
  let selectText = editor.getSelection();

  const _html0 =
    /\<span style=[\"'][^\<\>]+:[0-9a-zA-Z#]+[\"'][^\<\>]*\>[^\<\>]+\<\/span\>/g;
  const _html1 =
    /^\<span style=[\"'][^\<\>]+:[0-9a-zA-Z#]+[\"'][^\<\>]*\>([^\<\>]+)\<\/span\>$/;
  const _html2 = '<span style="background:' + color + '">$1</span>';
  const _html3 = /\<span style=[^\<]*$|^[^\>]*span\>/g; // does the selection contain only one side of the tag?
  if (_html3.test(selectText)) {
    return;
  } else if (_html0.test(selectText)) {
    if (_html1.test(selectText)) {
      selectText = selectText.replace(_html1, _html2);
    } else {
      selectText = selectText.replace(
        /\<span style=[\"'][^\<\>]+:[0-9a-zA-Z#]+[\"'][^\<\>]*\>|\<\/span\>/g,
        ""
      );
    }
  } else {
    selectText = selectText.replace(/^(.+)$/gm, _html2);
  }
  editor.replaceSelection(selectText);
  editor.exec("goRight");
  focusEditor(app);
}

export function quiteFormatbrushes(plugin: cMenuToolbarPlugin) {
  //from https://github.com/obsidian-canzi/Enhanced-editing
  // switch all format brushes off
  plugin.Temp_Notice?.hide();
  plugin.Temp_Notice = null;
  plugin.EN_BG_Format_Brush = false;
  plugin.EN_FontColor_Format_Brush = false;
  plugin.EN_Text_Format_Brush = false;
  plugin.clearFormatBrush();
}

export function setHeader(app: App, _str: string) {
  //from https://github.com/obsidian-canzi/Enhanced-editing
  const editor = getActiveEditor(app);
  if (!editor) return;
  const cursor = editor.getCursor();
  const linetext = editor.getLine(cursor.line);
  let newstr: string;
  const regex = /^(\>*(\[[!\w]+\])?\s*)#+\s/;
  const matchstr = linetext.match(regex)?.[0].trim();
  if (_str == matchstr || _str == "") {
    // same level as before or "no heading": remove the heading
    newstr = linetext.replace(regex, "$1");
  } else {
    // list / quote: convert to plain text first, then to a heading
    newstr = _str + " " + linetext.replace(/^\s*(#*|\>|\-|\d+\.)\s*/m, "");
  }

  const linend =
    newstr != ""
      ? editor.getRange(cursor, { line: cursor.line, ch: linetext.length })
      : editor.getRange(cursor, { line: cursor.line, ch: 0 });
  editor.setLine(cursor.line, newstr);
  editor.setCursor({ line: cursor.line, ch: Math.max(0, newstr.length - linend.length) });
}

export function setFormateraser(app: App, plugin: cMenuToolbarPlugin) {
  const editor = getActiveEditor(app);
  if (!editor) return;

  let selectText = editor.getSelection();
  if (selectText == null || selectText == "") {
    // nothing selected: switch the "clear formatting" brush on
    quiteFormatbrushes(plugin);
    plugin.EN_Text_Format_Brush = true;
    plugin.Temp_Notice = new Notice(ERASER_BRUSH_NOTICE, 0);
  } else {
    const mdText = /(^#+\s|^#(?=\s)|^\>|^\- \[( |x)\]|^\+ |\<[^\<\>]+?\>|^1\. |^\s*\- |^\-+$|^\*+$)/mg;
    selectText = selectText.replace(mdText, "");
    selectText = selectText.replace(/^[ ]+|[ ]+$/mg, "");
    selectText = selectText.replace(/\!?\[\[([^\[\]\|]*\|)*([^\(\)\[\]]+)\]\]/g, "$2");
    selectText = selectText.replace(/\!?\[+([^\[\]\(\)]+)\]+\(([^\(\)]+)\)/g, "$1");
    selectText = selectText.replace(/`([^`]+)`/g, "$1");
    selectText = selectText.replace(/_([^_]+)_/g, "$1");
    selectText = selectText.replace(/==([^=]+)==/g, "$1");
    selectText = selectText.replace(/\*\*\*([^\*]+)\*\*\*/g, "$1");
    selectText = selectText.replace(/\*\*?([^\*]+)\*\*?/g, "$1");
    selectText = selectText.replace(/~~([^~]+)~~/g, "$1");

    editor.replaceSelection(selectText);
    focusEditor(app);
  }
}

/** Positions the toolbar next to the selection ("following" mode). */
export const createFollowingbar = (app: App, settings: cMenuToolbarSettings) => {
  const cMenuToolbarModalBar = isExistoolbar(app, settings);
  if (!cMenuToolbarModalBar) return;

  const editor = isSource(app) ? getActiveEditor(app) : null;
  if (!editor) {
    closeToolbarPopups(cMenuToolbarModalBar);
    cMenuToolbarModalBar.style.visibility = "hidden";
    return;
  }

  cMenuToolbarModalBar.style.visibility = editor.somethingSelected() ? "visible" : "hidden";
  cMenuToolbarModalBar.style.height = (settings.aestheticStyle === "tiny") ? 30 + "px" : 40 + "px";
  cMenuToolbarModalBar.addClass("cMenuToolbarFlex");
  cMenuToolbarModalBar.removeClass("cMenuToolbarGrid");

  if (cMenuToolbarModalBar.style.visibility !== "visible") {
    closeToolbarPopups(cMenuToolbarModalBar);
    return;
  }

  const coords = getCoords(editor);
  const editorEl = (editor as Editor & EditorInternals).containerEl ?? getToolbarView(app)?.contentEl;
  if (!coords || !editorEl) return;

  const editorRect = editorEl.getBoundingClientRect();
  const toolbarWidth = cMenuToolbarModalBar.offsetWidth;
  const toolbarHeight = cMenuToolbarModalBar.offsetHeight;
  const isSelectionFromBottomToTop = editor.getCursor("head").ch == editor.getCursor("from").ch;
  const rightMargin = 12;

  const sideDockWidth = activeDocument.getElementsByClassName("mod-left-split")[0]?.clientWidth ?? 0;
  const sideDockRibbonWidth = activeDocument.getElementsByClassName("side-dock-ribbon mod-left")[0]?.clientWidth ?? 0;
  const leftSideDockWidth = sideDockWidth + sideDockRibbonWidth;

  let leftPosition = coords.left - leftSideDockWidth;
  if (leftPosition + toolbarWidth + rightMargin >= editorRect.right)
    leftPosition = Math.max(0, editorRect.right - toolbarWidth - leftSideDockWidth - rightMargin);

  let topPosition = 0;
  if (isSelectionFromBottomToTop) {
    topPosition = coords.top - toolbarHeight - 10;
    if (topPosition <= editorRect.top) topPosition = editorRect.top + toolbarHeight;
  } else {
    topPosition = coords.top + 25;
    if (topPosition >= editorRect.bottom - toolbarHeight) topPosition = editorRect.bottom - 2 * toolbarHeight;
  }

  cMenuToolbarModalBar.style.left = leftPosition + "px";
  cMenuToolbarModalBar.style.top = topPosition + "px";
};

/** Opens this plugin's settings tab and highlights one of its settings. */
function openColorSettings(app: App, plugin: cMenuToolbarPlugin, settingClass: string) {
  const setting = app.setting;
  if (!setting) return;
  setting.open();
  setting.openTabById(plugin.manifest.id);
  window.setTimeout(() => {
    setting.activeTab?.containerEl.querySelector("." + settingClass)?.addClass("toolbar-cta");
  }, 200);
}

/** Builds the toolbar for the active view, unless it already exists. */
export function cMenuToolbarPopover(app: App, plugin: cMenuToolbarPlugin): void {
  const settings = plugin.settings;
  if (!plugin.isLoadMobile()) return;
  const view = getToolbarView(app);
  if (!view) return;
  if (isExistoolbar(app, settings)) return;

  generateMenu(app, plugin, view.containerEl);
  setBottomValue(settings);
  setIconColor("change-font-color-icon", settings.cMenuFontColor);
  setIconColor("change-background-color-icon", settings.cMenuBackgroundColor);
}

/** Close dropdowns without depending on CSS hover state or class-name order. */
function closeSubmenus(root: ParentNode) {
  root.querySelectorAll<HTMLElement>(".cMenuToolbar-submenu").forEach((panel) => { panel.hidden = true; });
  root.querySelectorAll<HTMLElement>(".cMenuToolbar-submenu-trigger").forEach((trigger) =>
    trigger.setAttribute("aria-expanded", "false"));
}

/** Also closes the overflow row (used when clicking away, closing a view or executing commands). */
export function closeToolbarPopups(root: ParentNode) {
  closeSubmenus(root);
  root.querySelectorAll<HTMLElement>("#" + POPOVER_ID).forEach((panel) => { panel.hidden = true; });
  root.querySelectorAll<HTMLElement>(".cMenuToolbar-more-trigger").forEach((trigger) =>
    trigger.setAttribute("aria-expanded", "false"));
}

/** Keep the popup within the available editor/window width and open above the trigger if needed. */
function positionSubmenu(panel: HTMLElement, trigger: HTMLElement, bounds: HTMLElement, preferAbove: boolean) {
  const viewport = panel.ownerDocument.documentElement;
  const rect = bounds.getBoundingClientRect();
  const leftLimit = Math.max(4, rect.left + 4);
  const rightLimit = Math.min(viewport.clientWidth - 4, rect.right - 4);
  panel.style.maxWidth = Math.max(1, rightLimit - leftLimit) + "px";
  panel.style.maxHeight = Math.max(1, viewport.clientHeight - 8) + "px";
  panel.style.left = "0";
  panel.classList.toggle("opens-above", preferAbove);
  let popupRect = panel.getBoundingClientRect();
  const triggerRect = trigger.getBoundingClientRect();
  if (preferAbove && popupRect.top < 4 && viewport.clientHeight - triggerRect.bottom > triggerRect.top) {
    panel.classList.remove("opens-above");
  } else if (!preferAbove && popupRect.bottom > viewport.clientHeight - 4 && triggerRect.top > viewport.clientHeight - triggerRect.bottom) {
    panel.classList.add("opens-above");
  }
  popupRect = panel.getBoundingClientRect();
  const left = Math.max(leftLimit, Math.min(popupRect.left, rightLimit - popupRect.width));
  panel.style.left = (left - popupRect.left) + "px";
  const above = panel.classList.contains("opens-above");
  panel.style.maxHeight = Math.max(1, above ? triggerRect.top - 8 : viewport.clientHeight - triggerRect.bottom - 8) + "px";
}

function generateMenu(app: App, plugin: cMenuToolbarPlugin, viewEl: HTMLElement) {
  const settings = plugin.settings;
  const isTop = settings.positionStyle === "top";
  const doc = viewEl.ownerDocument;
  const cMenuToolbar = doc.createElement("div");
  cMenuToolbar.id = TOOLBAR_ID;
  cMenuToolbar.classList.add(
    settings.aestheticStyle === "default" ? "cMenuToolbarDefaultAesthetic" :
    settings.aestheticStyle === "tiny" ? "cMenuToolbarTinyAesthetic" : "cMenuToolbarGlassAesthetic"
  );
  cMenuToolbar.setAttribute("role", "toolbar");
  cMenuToolbar.setAttribute("aria-label", "Editing toolbar");

  let bounds: HTMLElement = doc.documentElement;
  if (isTop) {
    const markdownDom = viewEl.querySelector<HTMLElement>(".markdown-source-view");
    if (!markdownDom) return;
    bounds = markdownDom;
    cMenuToolbar.style.top = (settings.cMenuBottomValue - 4.25) * 5 + "px";
    cMenuToolbar.classList.add("top");
    if (settings.autohide) cMenuToolbar.classList.add("autohide");
    markdownDom.prepend(cMenuToolbar);
  } else {
    cMenuToolbar.style.bottom = settings.cMenuBottomValue + "em";
    cMenuToolbar.style.gridTemplateColumns = `repeat(${settings.cMenuNumRows}, max-content)`;
    if (settings.positionStyle === "following") cMenuToolbar.classList.add("cMenuToolbarFlex");
    if (settings.appendMethod === "body") doc.body.appendChild(cMenuToolbar);
    else {
      const workspaceRoot = doc.body.querySelector<HTMLElement>(".mod-vertical.mod-root");
      if (!workspaceRoot) return;
      workspaceRoot.prepend(cMenuToolbar);
      bounds = workspaceRoot;
    }
  }

  // Keep the editor's selection when clicking any toolbar control with a mouse.
  cMenuToolbar.addEventListener("mousedown", (event) => {
    if (event.button === 0) event.preventDefault();
  });

  const runCommand = (id: string) => {
    closeToolbarPopups(cMenuToolbar);
    if (app.commands.executeCommandById(id)) plugin.rememberBrushFormat(id);
    cMenuToolbar.style.visibility = settings.cMenuVisibility && settings.positionStyle !== "following" ? "visible" : "hidden";
  };
  const tooltipOptions = (index: number): TooltipOptions | undefined =>
    !isTop && index < settings.cMenuNumRows ? { placement: "top" } : undefined;

  const createButton = (parent: HTMLElement, icon: string | undefined, label: string, index: number, commandId?: string) => {
    const button = new ButtonComponent(parent).setTooltip(label, tooltipOptions(index));
    // ButtonComponent may have its own classes. Never rely on their order or replacement semantics.
    button.buttonEl.classList.add("cMenuToolbar-button");
    button.buttonEl.setAttribute("aria-label", label);
    if (commandId === FORMAT_BRUSH_COMMAND_ID) {
      button.buttonEl.classList.add("cMenuToolbar-format-brush");
      button.buttonEl.setAttribute("aria-pressed", String(plugin.formatBrush !== null));
    }
    renderIcon(button.buttonEl, icon);
    return button;
  };

  const makeGroup = () => {
    const group = cMenuToolbar.createDiv("cMenuToolbar-group");
    return group;
  };

  const makeSubmenu = (group: HTMLElement, trigger: ButtonComponent, preferAbove: boolean) => {
    const panel = group.createDiv("cMenuToolbar-submenu");
    panel.hidden = true;
    trigger.buttonEl.classList.add("cMenuToolbar-submenu-trigger");
    trigger.buttonEl.setAttribute("aria-expanded", "false");
    trigger.onClick(() => {
      const wasHidden = panel.hidden;
      closeSubmenus(cMenuToolbar);
      if (wasHidden) {
        panel.hidden = false;
        trigger.buttonEl.setAttribute("aria-expanded", "true");
        positionSubmenu(panel, trigger.buttonEl, bounds, preferAbove);
      }
    });
    return panel;
  };

  const addDivider = (parent: HTMLElement) => {
    const divider = parent.createDiv("cMenuToolbar-toolbar-divider");
    divider.setAttribute("role", "separator");
  };

  const addSubmenuButton = (item: ToolbarCommand, index: number) => {
    const group = makeGroup();
    const button = createButton(group, item.icon, item.name, index);
    const subCommands = item.SubmenuCommands ?? [];
    if (subCommands.length === 0) {
      button.setDisabled(true);
      return;
    }
    button.buttonEl.classList.add("cMenuToolbar-has-submenu");
    const submenu = makeSubmenu(group, button, !isTop);
    for (const subitem of subCommands) {
      if (subitem.id === DIVIDER_ID) addDivider(submenu);
      else createButton(submenu, subitem.icon, getTooltip(app, subitem), index, subitem.id)
        .onClick(() => runCommand(subitem.id));
    }
  };

  /** Split colour control: the icon applies the last colour; the arrow opens the palette. */
  const addColorButton = (item: ToolbarCommand, index: number, isFontColor: boolean) => {
    const group = makeGroup();
    createButton(group, item.icon, getTooltip(app, item), index).onClick(() => runCommand(item.id));
    const toggle = createButton(group, "chevron-down", isFontColor ? "Font colours" : "Background colours", index);
    toggle.buttonEl.classList.add("cMenuToolbar-color-arrow");
    const submenu = makeSubmenu(group, toggle, !isTop);
    submenu.classList.add("cMenuToolbar-color-submenu");

    const customColors = CUSTOM_COLOR_SLOTS
      .map((slot) => (isFontColor ? settings[`custom_fc${slot}`] : settings[`custom_bg${slot}`]))
      .map((color) => (isFontColor && typeof color === "string" ? color.slice(0, 7) : color))
      .filter(isSafeColor);

    const onPick = (color: string) => {
      closeToolbarPopups(cMenuToolbar);
      if (isFontColor) {
        settings.cMenuFontColor = color;
        setFontcolor(app, color);
        setIconColor("change-font-color-icon", color);
      } else {
        settings.cMenuBackgroundColor = color;
        setBackgroundcolor(app, color);
        setIconColor("change-background-color-icon", color);
      }
      plugin.rememberBrushFormat(item.id);
      if (settings.positionStyle === "following") cMenuToolbar.style.visibility = "hidden";
      void plugin.saveSettings();
    };

    const wrapper = isFontColor
      ? buildColorPalette(submenu, "x-color-picker-table", FONT_COLOR_COLUMNS, fontColorRows(customColors), onPick)
      : buildColorPalette(submenu, "x-backgroundcolor-picker-table", BACKGROUND_COLOR_COLUMNS, backgroundColorRows(customColors), onPick);
    createButton(wrapper, "paintbrush", "Format Brush", index).onClick(() => {
      closeToolbarPopups(cMenuToolbar);
      quiteFormatbrushes(plugin);
      if (isFontColor) plugin.EN_FontColor_Format_Brush = true;
      else plugin.EN_BG_Format_Brush = true;
      plugin.Temp_Notice = new Notice(
        isFontColor ? "Font colour formatting brush ON!" : "Background colour formatting brush ON!",
        0
      );
    });
    createButton(wrapper, "palette", isFontColor ? "Custom font colours" : "Custom background colours", index)
      .onClick(() => {
        closeToolbarPopups(cMenuToolbar);
        openColorSettings(app, plugin, isFontColor ? "custom_font" : "custom_bg");
      });
  };

  settings.menuCommands.forEach((item, index) => {
    if (item.SubmenuCommands) addSubmenuButton(item, index);
    else if (item.id === FONT_COLOR_COMMAND_ID) addColorButton(item, index, true);
    else if (item.id === BACKGROUND_COLOR_COMMAND_ID) addColorButton(item, index, false);
    else if (item.id === DIVIDER_ID) addDivider(cMenuToolbar);
    else createButton(cMenuToolbar, item.icon, getTooltip(app, item), index, item.id)
      .onClick(() => runCommand(item.id));
  });

  if (isTop) {
    const items = Array.from(cMenuToolbar.children) as HTMLElement[];
    const more = createButton(cMenuToolbar, MORE_ICON, "More", 0);
    more.buttonEl.classList.add("cMenuToolbar-more-trigger");
    more.buttonEl.setAttribute("aria-expanded", "false");
    const overflow = cMenuToolbar.createDiv();
    overflow.id = POPOVER_ID;
    overflow.hidden = true;
    more.onClick(() => {
      const wasHidden = overflow.hidden;
      closeToolbarPopups(cMenuToolbar);
      overflow.hidden = !wasHidden;
      more.buttonEl.setAttribute("aria-expanded", String(wasHidden));
    });

    // Use measured item widths, including split colour controls and dividers.
    // The overflow panel is out of flow, so it never expands the primary row.
    let lastWidth = -1;
    const layout = () => {
      if (cMenuToolbar.clientWidth === lastWidth || cMenuToolbar.clientWidth === 0) return;
      lastWidth = cMenuToolbar.clientWidth;
      closeToolbarPopups(cMenuToolbar);
      for (const item of items) cMenuToolbar.insertBefore(item, more.buttonEl);
      more.buttonEl.hidden = true;
      const style = doc.defaultView!.getComputedStyle(cMenuToolbar);
      const gap = parseFloat(style.columnGap) || 0;
      const available = cMenuToolbar.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      const widths = items.map((item) => item.getBoundingClientRect().width + gap);
      const total = widths.reduce((sum, width) => sum + width, 0);
      if (total - gap <= available) return;
      more.buttonEl.hidden = false;
      const reserve = more.buttonEl.getBoundingClientRect().width + gap;
      let used = 0;
      let split = 0;
      while (split < items.length && used + widths[split] + reserve - gap <= available) {
        used += widths[split++];
      }
      for (const item of items.slice(split)) overflow.appendChild(item);
    };
    toolbarLayouts.set(cMenuToolbar, layout);
    layout();
  }
}
