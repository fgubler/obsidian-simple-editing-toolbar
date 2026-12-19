import { App, ButtonComponent, Editor, Hotkey, MarkdownView, Notice, Platform, TooltipOptions } from "obsidian";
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
  ToolbarCommand,
  cMenuToolbarSettings,
} from "../settings/settingsData";

const TOOLBAR_ID = "cMenuToolbarModalBar";
const POPOVER_ID = "cMenuToolbarPopoverBar";
const TOOLBAR_SELECTOR = `#${TOOLBAR_ID}, #${POPOVER_ID}`;
const BUTTON_WIDTH = 26;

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

/** True if the active view is a supported view in editing ("source") mode. */
export function isSource(app: App): boolean {
  const view = getToolbarView(app);
  if (!view) return false;
  if (view instanceof MarkdownView) return view.getMode() === "source";
  // Third-party view (Thino): it may or may not offer getMode().
  return (view as { getMode?: () => string }).getMode?.() === "source";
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
    cMenuToolbarModalBar.style.visibility = "hidden";
    return;
  }

  cMenuToolbarModalBar.style.visibility = editor.somethingSelected() ? "visible" : "hidden";
  cMenuToolbarModalBar.style.height = (settings.aestheticStyle === "tiny") ? 30 + "px" : 40 + "px";
  cMenuToolbarModalBar.addClass("cMenuToolbarFlex");
  cMenuToolbarModalBar.removeClass("cMenuToolbarGrid");

  if (cMenuToolbarModalBar.style.visibility !== "visible") return;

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

function generateMenu(app: App, plugin: cMenuToolbarPlugin, viewEl: HTMLElement) {
  const settings = plugin.settings;
  const isTop = settings.positionStyle == "top";
  let btnwidth = 0;
  let leafwidth = 0;
  let needsMoreButton = false;

  const cMenuToolbar = createEl("div");
  if (isTop) {
    const topem = (Number(settings.cMenuBottomValue) - 4.25) * 5;
    cMenuToolbar.setAttribute(
      "style",
      `position: relative; grid-template-columns: repeat(auto-fit, minmax(28px, 1fr));top: ${topem}px;`
    );
    cMenuToolbar.addClass("top");
    if (settings.autohide) cMenuToolbar.addClass("autohide");
  } else {
    cMenuToolbar.setAttribute(
      "style",
      `left: calc(50% - calc(${cMenuToolbar.offsetWidth}px / 2)); bottom: ${Number(settings.cMenuBottomValue)}em; grid-template-columns: ${"1fr ".repeat(Number(settings.cMenuNumRows))}`
    );
  }
  cMenuToolbar.setAttribute("id", TOOLBAR_ID);

  // second-level popover bar
  const PopoverMenu = createEl("div");
  PopoverMenu.addClass("cMenuToolbarpopover");
  PopoverMenu.addClass("cMenuToolbarTinyAesthetic");
  PopoverMenu.setAttribute("id", POPOVER_ID);
  PopoverMenu.style.visibility = "hidden";
  PopoverMenu.style.height = "0";

  if (settings.aestheticStyle == "default") {
    cMenuToolbar.addClass("cMenuToolbarDefaultAesthetic");
  } else if (settings.aestheticStyle == "tiny") {
    cMenuToolbar.addClass("cMenuToolbarTinyAesthetic");
  } else {
    cMenuToolbar.addClass("cMenuToolbarGlassAesthetic");
  }

  if (isTop) {
    const markdownDom = viewEl.querySelector<HTMLElement>(".markdown-source-view");
    if (!markdownDom) return;
    if (!viewEl.querySelector("#" + POPOVER_ID)) {
      markdownDom.insertAdjacentElement("afterbegin", PopoverMenu);
    }
    markdownDom.insertAdjacentElement("afterbegin", cMenuToolbar);
    leafwidth = markdownDom.offsetWidth;
  } else if (settings.appendMethod == "body") {
    activeDocument.body.appendChild(cMenuToolbar);
  } else {
    const workspaceRoot = activeDocument.body.querySelector(".mod-vertical.mod-root");
    if (!workspaceRoot) return;
    workspaceRoot.insertAdjacentElement("afterbegin", cMenuToolbar);
  }

  const cMenuToolbarPopoverBar = viewEl.querySelector<HTMLElement>("#" + POPOVER_ID);

  /** After a command ran: the toolbar stays visible unless it is switched off or follows the cursor. */
  const updateVisibility = () => {
    const visible = settings.cMenuVisibility && settings.positionStyle != "following";
    cMenuToolbar.style.visibility = visible ? "visible" : "hidden";
  };

  const runCommand = (id: string) => {
    app.commands.executeCommandById(id);
    updateVisibility();
  };

  /** The bar a new button goes to: the popover bar once the toolbar is wider than the view. */
  const nextContainer = (): HTMLElement => {
    if (btnwidth >= leafwidth - BUTTON_WIDTH * 4 && leafwidth > 100 && cMenuToolbarPopoverBar) {
      needsMoreButton = true;
      return cMenuToolbarPopoverBar;
    }
    return cMenuToolbar;
  };

  /** Buttons of the first row of a floating toolbar show their tooltip above the button. */
  const tooltipOptions = (index: number): TooltipOptions | undefined =>
    !isTop && index < settings.cMenuNumRows ? { placement: "top" } : undefined;

  const addSubmenuButton = (item: ToolbarCommand, index: number) => {
    const button = new ButtonComponent(nextContainer());
    button.setClass("cMenuToolbarCommandsubItem" + index);
    if (index >= settings.cMenuNumRows) button.setClass("cMenuToolbarSecond");
    renderIcon(button.buttonEl, item.icon);
    btnwidth += BUTTON_WIDTH + 2;

    const subCommands = item.SubmenuCommands ?? [];
    if (subCommands.length == 0) return;
    const submenu = createDiv("subitem");
    for (const subitem of subCommands) {
      const subButton = new ButtonComponent(submenu)
        .setTooltip(getTooltip(app, subitem), tooltipOptions(index))
        .setClass("menu-item")
        .onClick(() => runCommand(subitem.id));
      if (subitem.id == DIVIDER_ID) subButton.setClass("cMenuToolbar-Divider-Line");
      renderIcon(subButton.buttonEl, subitem.icon);
    }
    button.buttonEl.insertAdjacentElement("afterbegin", submenu);
  };

  /** A colour button: runs the command with the last colour and offers a palette as submenu. */
  const addColorButton = (item: ToolbarCommand, isFontColor: boolean) => {
    const button = new ButtonComponent(cMenuToolbar);
    button
      .setClass("cMenuToolbarCommandsubItem-font-color")
      .setTooltip(isFontColor ? "Font Colors" : "Background color")
      .onClick(() => runCommand(item.id));
    renderIcon(button.buttonEl, item.icon);
    btnwidth += BUTTON_WIDTH;

    const submenu = createDiv("subitem");
    const customColors = CUSTOM_COLOR_SLOTS
      .map((slot) => (isFontColor ? settings[`custom_fc${slot}`] : settings[`custom_bg${slot}`]))
      // Font colours are written into a <font color> attribute, which has no alpha channel.
      .map((color) => (isFontColor && typeof color === "string" ? color.slice(0, 7) : color))
      .filter(isSafeColor);

    const onPick = (color: string) => {
      if (isFontColor) {
        settings.cMenuFontColor = color;
        setFontcolor(app, color);
        setIconColor("change-font-color-icon", color);
      } else {
        settings.cMenuBackgroundColor = color;
        setBackgroundcolor(app, color);
        setIconColor("change-background-color-icon", color);
      }
      void plugin.saveSettings();
    };

    const wrapper = isFontColor
      ? buildColorPalette(submenu, "x-color-picker-table", FONT_COLOR_COLUMNS, fontColorRows(customColors), onPick)
      : buildColorPalette(submenu, "x-backgroundcolor-picker-table", BACKGROUND_COLOR_COLUMNS, backgroundColorRows(customColors), onPick);
    button.buttonEl.insertAdjacentElement("afterbegin", submenu);

    new ButtonComponent(wrapper)
      .setIcon("paintbrush")
      .setTooltip("Format Brush")
      .onClick((event) => {
        // Do not let the click reach the colour button, which would apply the colour as well.
        event.stopPropagation();
        quiteFormatbrushes(plugin);
        if (isFontColor) plugin.EN_FontColor_Format_Brush = true;
        else plugin.EN_BG_Format_Brush = true;
        plugin.Temp_Notice = new Notice(
          isFontColor ? "Font colour formatting brush ON!" : "Background colour formatting brush ON!",
          0
        );
      });
    new ButtonComponent(wrapper)
      .setIcon("palette")
      .setTooltip(isFontColor ? "Custom font colours" : "Custom background colours")
      .onClick((event) => {
        event.stopPropagation();
        openColorSettings(app, plugin, isFontColor ? "custom_font" : "custom_bg");
      });
  };

  const addCommandButton = (item: ToolbarCommand, index: number) => {
    const button = new ButtonComponent(nextContainer());
    button.setTooltip(getTooltip(app, item), tooltipOptions(index)).onClick(() => runCommand(item.id));
    button.setClass("cMenuToolbarCommandItem");
    if (index >= settings.cMenuNumRows) button.setClass("cMenuToolbarSecond");
    if (item.id == DIVIDER_ID) button.setClass("cMenuToolbar-Divider-Line");
    renderIcon(button.buttonEl, item.icon);
    btnwidth += BUTTON_WIDTH;
  };

  settings.menuCommands.forEach((item, index) => {
    if (item.SubmenuCommands) addSubmenuButton(item, index);
    else if (item.id == FONT_COLOR_COMMAND_ID) addColorButton(item, true);
    else if (item.id == BACKGROUND_COLOR_COMMAND_ID) addColorButton(item, false);
    else addCommandButton(item, index);
  });

  if (needsMoreButton && cMenuToolbarPopoverBar) {
    const cMoreMenu = cMenuToolbar.createEl("span");
    cMoreMenu.addClass("more-menu");
    const morebutton = new ButtonComponent(cMoreMenu);
    morebutton
      .setClass("cMenuToolbarCommandItem")
      .setTooltip("More")
      .onClick(() => {
        const hidden = cMenuToolbarPopoverBar.style.visibility == "hidden";
        cMenuToolbarPopoverBar.style.visibility = hidden ? "visible" : "hidden";
        cMenuToolbarPopoverBar.style.height = hidden ? "32px" : "0";
      });
    renderIcon(morebutton.buttonEl, MORE_ICON);
  }

  if (Math.abs(settings.cMenuWidth - btnwidth) > 30) {
    settings.cMenuWidth = btnwidth;
    window.setTimeout(() => { void plugin.saveSettings(); }, 100);
  }
}
