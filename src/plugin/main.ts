import { Editor, Menu, Notice, Platform, Plugin, setIcon } from "obsidian";
import { getActiveEditor, getToolbarView, getWorkspaceDocuments, wait } from "../util/util";
import { CommandPicker, openSlider } from "../modals/suggesterModals";
import { cMenuToolbarSettingTab } from "../settings/settingsTab";
import {
  selfDestruct,
  cMenuToolbarPopover,
  isSource,
  quiteFormatbrushes,
  setFontcolor,
  setBackgroundcolor,
  setHeader,
  createFollowingbar,
  setFormateraser,
  isExistoolbar,
  updateToolbarLayout,
  closeToolbarPopups,
} from "../modals/cMenuToolbarModal";
import { buildSettings, cMenuToolbarSettings } from "../settings/settingsData";
import { applyBrushFormat, BrushFormat, brushFormatForCommand, brushFormatName, detectBrushFormat } from "../util/formatBrush";
import addIcons, { removeIcons } from "../icons/customIcons";
import { setMenuVisibility } from "../util/statusBarConstants";
import { fullscreenMode, workplacefullscreenMode } from "../util/fullscreen";

/** Text that is wrapped around the selection by one of the "Toggle ..." commands. */
interface WrapCommand {
  /** Cursor movement (in characters) after the text was inserted. */
  char: number;
  /** Cursor movement (in lines) after the text was inserted. */
  line: number;
  prefix: string;
  suffix: string;
  /** The prefix has to start on a new line. */
  islinehead: boolean;
}

const WRAP_COMMANDS: Record<string, WrapCommand> = {
  hrline: { char: 5, line: 1, prefix: "\n---", suffix: "\n", islinehead: true },
  justify: { char: 17, line: 0, prefix: '<p align="justify">', suffix: "</p>", islinehead: false },
  left: { char: 17, line: 0, prefix: '<p align="left">', suffix: "</p>", islinehead: false },
  right: { char: 17, line: 0, prefix: '<p align="right">', suffix: "</p>", islinehead: false },
  center: { char: 8, line: 0, prefix: "<center>", suffix: "</center>", islinehead: false },
  underline: { char: 3, line: 0, prefix: "<u>", suffix: "</u>", islinehead: false },
  superscript: { char: 5, line: 0, prefix: "<sup>", suffix: "</sup>", islinehead: false },
  subscript: { char: 5, line: 0, prefix: "<sub>", suffix: "</sub>", islinehead: false },
  codeblock: { char: 4, line: 0, prefix: "\n```\n", suffix: "\n```\n", islinehead: false },
};

/**
 * Built-in editor commands that are offered again as commands of this plugin. The wrapper runs the
 * original command, moves the cursor by `char` characters and gives the focus back to the editor.
 */
const EDITOR_COMMANDS: { id: string; name: string; icon: string; char: number }[] = [
  { id: "editor:insert-embed", name: "Add embed", icon: "note-glyph", char: 3 },
  { id: "editor:insert-link", name: "Insert markdown link", icon: "link-glyph", char: 1 },
  { id: "editor:insert-tag", name: "Add tag", icon: "price-tag-glyph", char: 1 },
  { id: "editor:insert-wikilink", name: "Add internal link", icon: "bracket-glyph", char: 2 },
  { id: "editor:toggle-bold", name: "Toggle bold", icon: "bold-glyph", char: 2 },
  { id: "editor:toggle-italics", name: "Toggle italics", icon: "italic-glyph", char: 1 },
  { id: "editor:toggle-strikethrough", name: "Toggle strikethrough", icon: "strikethrough-glyph", char: 2 },
  { id: "editor:toggle-code", name: "Toggle code", icon: "code-glyph", char: 1 },
  { id: "editor:toggle-blockquote", name: "Toggle blockquote", icon: "lucide-text-quote", char: 2 },
  { id: "editor:toggle-bullet-list", name: "Toggle bullet", icon: "bullet-list-glyph", char: 2 },
  { id: "editor:toggle-checklist-status", name: "Toggle checklist status", icon: "checkbox-glyph", char: 4 },
  { id: "editor:toggle-comments", name: "Toggle comment", icon: "percent-sign-glyph", char: 2 },
  { id: "editor:toggle-highlight", name: "Toggle highlight", icon: "highlight-glyph", char: 2 },
  { id: "editor:toggle-numbered-list", name: "Toggle numbered list", icon: "number-list-glyph", char: 3 },
  { id: "editor:insert-callout", name: "Toggle Callout ", icon: "lucide-quote", char: 2 },
  { id: "editor:insert-mathblock", name: "Toggle MathBlock", icon: "lucide-sigma-square", char: 2 },
  { id: "editor:toggle-inline-math", name: "Toggle inline math", icon: "lucide-sigma", char: 2 },
  { id: "editor:insert-table", name: "Toggle table", icon: "lucide-table", char: 2 },
  { id: "editor:swap-line-up", name: "Toggle swap line up", icon: "lucide-corner-right-up", char: 2 },
  { id: "editor:swap-line-down", name: "Toggle swap line down", icon: "lucide-corner-right-down", char: 2 },
  { id: "editor:attach-file", name: "Toggle upload attach file", icon: "lucide-paperclip", char: 2 },
  { id: "editor:clear-formatting", name: "Toggle clear formatting", icon: "lucide-eraser", char: 2 },
  { id: "editor:cycle-list-checklist", name: "Toggle cycle list checklist", icon: "lucide-check-square", char: 2 },
];

/** Undocumented list helpers of the editor; the documented `exec` commands are the fallback. */
interface ListEditing {
  indentList?(): void;
  unindentList?(): void;
}

function applyWrapCommand(command: WrapCommand, editor: Editor) {
  const selectedText = editor.getSelection();
  const curserStart = editor.getCursor("from");
  const curserEnd = editor.getCursor("to");
  let prefix = command.prefix;
  if (command.islinehead && curserStart.ch > 0) // cursor position is not line head
    prefix = "\n" + prefix;
  const suffix = command.suffix || prefix;
  const setCursor = (mode: number) => {
    editor.setCursor(curserStart.line + command.line * mode, curserEnd.ch + command.char * mode);
  };
  const preStart = {
    line: curserStart.line - command.line,
    ch: curserStart.ch - prefix.length,
  };
  const pre = editor.getRange(preStart, curserStart);

  if (pre == prefix.trimStart()) {
    const sufEnd = {
      line: curserStart.line + command.line,
      ch: curserEnd.ch + suffix.length,
    };
    const suf = editor.getRange(curserEnd, sufEnd);
    if (suf == suffix.trimEnd()) {
      editor.replaceRange(selectedText, preStart, sufEnd); // codeblock leave blank lines
      return setCursor(-1);
    }
  }
  editor.replaceSelection(`${prefix}${selectedText}${suffix}`);
  return setCursor(1);
}

export default class cMenuToolbarPlugin extends Plugin {
  settings!: cMenuToolbarSettings;
  settingTab!: cMenuToolbarSettingTab;
  statusBarIcon: HTMLElement | null = null;

  /** Format brushes: while one is on, every new selection gets the corresponding formatting. */
  EN_BG_Format_Brush = false;
  EN_FontColor_Format_Brush = false;
  EN_Text_Format_Brush = false;
  /** The notice that is shown while a format brush is on. */
  Temp_Notice: Notice | null = null;

  /** Only an allow-listed formatting descriptor is remembered in memory. */
  formatBrush: BrushFormat | null = null;
  private lastBrushFormat: BrushFormat | null = null;
  private formatBrushEditor: Editor | null = null;

  private unloaded = false;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.settingTab = new cMenuToolbarSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);

    addIcons();
    this.generateCommands();
    this.app.workspace.onLayoutReady(() => {
      this.setupStatusBar();
      // Pop-out windows that are already open when the plugin is enabled.
      getWorkspaceDocuments(this.app).forEach((doc) => { if (doc !== document) this.init_evt(doc); });
    });

    this.init_evt(document);
    this.registerEvent(this.app.workspace.on("window-open", (_workspaceWindow, win) => this.init_evt(win.document)));

    this.registerEvent(this.app.workspace.on("active-leaf-change", this.handlecMenuToolbar));
    this.registerEvent(this.app.workspace.on("layout-change", this.handlecMenuToolbar_layout));
    this.registerEvent(this.app.workspace.on("resize", this.handlecMenuToolbar_resize));

    if (this.settings.cMenuVisibility) this.scheduleRefresh();
  }

  onunload(): void {
    this.unloaded = true;
    quiteFormatbrushes(this);
    selfDestruct(this.app);
    removeIcons();
    getWorkspaceDocuments(this.app).forEach((doc) => doc.body.classList.remove("auto-hide-header"));
  }

  /** Rebuilds the toolbar (and the settings tab, if it is open) from the current settings. */
  refreshToolbar = (): void => {
    if (this.unloaded) return;
    selfDestruct(this.app);
    if (this.settings.cMenuVisibility) cMenuToolbarPopover(this.app, this);
    this.settingTab.redisplayIfVisible();
  };

  /** Calls {@link refreshToolbar} after `delay` milliseconds. */
  scheduleRefresh(delay = 100): void {
    window.setTimeout(this.refreshToolbar, delay);
  }

  async toggleVisibility(): Promise<void> {
    this.settings.cMenuVisibility = !this.settings.cMenuVisibility;
    if (this.settings.cMenuVisibility) this.scheduleRefresh();
    else {
      quiteFormatbrushes(this);
      setMenuVisibility(false);
    }
    selfDestruct(this.app);
    await this.saveSettings();
  }

  isLoadMobile(): boolean {
    const screenWidth = window.innerWidth > 0 ? window.innerWidth : screen.width;
    // mobile device with a screen width <= 768px: toolbar is off by default
    return !(Platform.isMobileApp && !this.settings.isLoadOnMobile && screenWidth <= 768);
  }

  private isBrushActive(): boolean {
    return this.EN_FontColor_Format_Brush || this.EN_BG_Format_Brush || this.EN_Text_Format_Brush || this.formatBrush !== null;
  }

  rememberBrushFormat(commandId: string) {
    const format = brushFormatForCommand(commandId, this.settings.cMenuFontColor, this.settings.cMenuBackgroundColor);
    if (format) this.lastBrushFormat = format;
  }

  private syncBrushIndicator() {
    getWorkspaceDocuments(this.app).forEach((doc) => {
      doc.body.classList.toggle("cMenuToolbar-format-brush-active", this.formatBrush !== null);
      doc.querySelectorAll(".cMenuToolbar-format-brush").forEach((button) =>
        button.setAttribute("aria-pressed", String(this.formatBrush !== null)));
    });
  }

  /** Called by the existing shared brush cancellation path. */
  clearFormatBrush() {
    this.formatBrush = null;
    this.formatBrushEditor = null;
    this.syncBrushIndicator();
  }

  toggleFormatBrush() {
    if (this.formatBrush) {
      quiteFormatbrushes(this);
      return;
    }
    const editor = getActiveEditor(this.app);
    if (!editor || !isSource(this.app)) {
      new Notice("Open a note for editing to use the Format Brush.");
      return;
    }
    const format = detectBrushFormat(editor) ?? this.lastBrushFormat;
    if (!format) {
      new Notice("Select formatted text, place the cursor in it, or use a formatting button first.");
      return;
    }
    quiteFormatbrushes(this);
    this.formatBrush = format;
    this.lastBrushFormat = format;
    this.formatBrushEditor = editor;
    this.syncBrushIndicator();
    this.Temp_Notice = new Notice(
      `Format Brush ON — ${brushFormatName(format)}. Select text to apply. Click the brush again, press Escape, or use the middle/right mouse button to stop.`,
      0
    );
  }

  private hideFollowingToolbar() {
    if (this.settings.positionStyle !== "following") return;
    const toolbar = isExistoolbar(this.app, this.settings);
    if (toolbar) {
      closeToolbarPopups(toolbar);
      toolbar.style.visibility = "hidden";
    }
  }

  /** Registers the DOM events of one window (the main window or a pop-out window). */
  init_evt(container: Document) {
    const inToolbar = (target: EventTarget | null) =>
      (target as Element | null)?.closest?.("#cMenuToolbarModalBar") != null;
    this.registerDomEvent(container, "pointerdown", (e: PointerEvent) => {
      if (!inToolbar(e.target)) closeToolbarPopups(container);
    });
    this.registerDomEvent(container, "mouseup", (e: MouseEvent) => {
      // middle or right mouse button switches the format brushes off
      if (e.button) {
        if (this.isBrushActive()) quiteFormatbrushes(this);
        return;
      }
      if (inToolbar(e.target)) return;

      const view = getToolbarView(this.app);
      const editor = getActiveEditor(this.app);
      if (!view || !editor) {
        if (this.isBrushActive()) quiteFormatbrushes(this);
        return;
      }
      if (this.formatBrush && (editor !== this.formatBrushEditor || !isSource(this.app) ||
          !view.containerEl.contains(e.target as Node | null))) {
        quiteFormatbrushes(this);
        return;
      }

      if (!editor.hasFocus()) {
        if (this.isBrushActive()) quiteFormatbrushes(this);
        return;
      }
      if (!editor.getSelection()) {
        this.hideFollowingToolbar();
        return;
      }
      if (this.formatBrush) {
        applyBrushFormat(editor, this.formatBrush);
        this.hideFollowingToolbar();
      } else if (this.EN_FontColor_Format_Brush) {
        setFontcolor(this.app, this.settings.cMenuFontColor);
      } else if (this.EN_BG_Format_Brush) {
        setBackgroundcolor(this.app, this.settings.cMenuBackgroundColor);
      } else if (this.EN_Text_Format_Brush) {
        setFormateraser(this.app, this);
      } else if (this.settings.positionStyle == "following") {
        createFollowingbar(this.app, this.settings);
      }
    });

    this.registerDomEvent(container, "keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeToolbarPopups(container);
        if (this.isBrushActive()) quiteFormatbrushes(this);
      }
      if (!e.shiftKey && !inToolbar(e.target)) this.hideFollowingToolbar();
    });

    this.registerDomEvent(container, "wheel", (e: WheelEvent) => {
      if (!inToolbar(e.target)) this.hideFollowingToolbar();
    });
  }

  generateCommands() {
    const app = this.app;
    const focusEditor = () => app.commands.executeCommandById("editor:focus");
    /** Runs `action` with the active editor; does nothing if there is none. */
    const withEditor = (action: (editor: Editor) => void | Promise<void>) => () => {
      const editor = getActiveEditor(app);
      if (editor) return action(editor);
    };

    this.addCommand({
      id: "hide-show-menu",
      name: "Hide/show ",
      icon: "cMenuToolbar",
      callback: () => this.toggleVisibility(),
    });
    this.addCommand({
      id: "toggle-format-brush",
      name: "Format Brush",
      icon: "paintbrush",
      callback: () => this.toggleFormatBrush(),
    });
    this.addCommand({
      id: "format-eraser",
      name: "Format Eraser",
      icon: "lucide-eraser",
      callback: () => setFormateraser(app, this),
    });
    this.addCommand({
      id: "off-Format-Brush",
      name: "OFF Format Brush",
      callback: () => quiteFormatbrushes(this),
    });
    this.addCommand({
      id: "change-font-color",
      name: "Change font color[html]",
      icon: "lucide-baseline",
      callback: () => setFontcolor(app, this.settings.cMenuFontColor ?? "#2DC26B"),
    });
    this.addCommand({
      id: "change-background-color",
      name: "Change Backgroundcolor[html]",
      icon: "lucide-highlighter",
      callback: () => setBackgroundcolor(app, this.settings.cMenuBackgroundColor ?? "#FA541C"),
    });
    this.addCommand({
      id: "indent-list",
      name: "indent list",
      icon: "indent-glyph",
      callback: withEditor((editor: Editor & ListEditing) => {
        if (editor.indentList) editor.indentList();
        else editor.exec("indentMore");
      }),
    });
    this.addCommand({
      id: "undent-list",
      name: "unindent-list",
      icon: "unindent-glyph",
      callback: withEditor((editor: Editor & ListEditing) => {
        if (editor.unindentList) editor.unindentList();
        else editor.exec("indentLess");
      }),
    });
    this.addCommand({
      id: "editor-undo",
      name: "undo editor",
      icon: "undo-glyph",
      callback: withEditor((editor) => editor.undo()),
    });
    this.addCommand({
      id: "editor-redo",
      name: "redo editor",
      icon: "redo-glyph",
      callback: withEditor((editor) => editor.redo()),
    });
    // The clipboard is only accessed when the user runs one of the following three commands.
    this.addCommand({
      id: "editor-copy",
      name: "copy editor",
      icon: "lucide-copy",
      callback: withEditor(async (editor) => {
        try {
          await window.navigator.clipboard.writeText(editor.getSelection());
          focusEditor();
        } catch (error) {
          console.error("Copy failed:", error);
        }
      }),
    });
    this.addCommand({
      id: "editor-paste",
      name: "paste editor",
      icon: "lucide-clipboard-type",
      callback: withEditor(async (editor) => {
        try {
          const text = await window.navigator.clipboard.readText();
          if (text) editor.replaceSelection(text);
          focusEditor();
        } catch (error) {
          console.error("Paste failed:", error);
        }
      }),
    });
    this.addCommand({
      id: "editor-cut",
      name: "cut editor",
      icon: "lucide-scissors",
      callback: withEditor(async (editor) => {
        try {
          await window.navigator.clipboard.writeText(editor.getSelection());
          editor.replaceSelection("");
          focusEditor();
        } catch (error) {
          console.error("Cut failed:", error);
        }
      }),
    });
    this.addCommand({
      id: "fullscreen-focus",
      name: "Fullscreen focus mode",
      icon: "fullscreen",
      hotkeys: [{ modifiers: ["Mod", "Shift"], key: "F11" }],
      callback: () => fullscreenMode(app),
    });
    this.addCommand({
      id: "workplace-fullscreen-focus",
      name: "workplace-Fullscreen ",
      icon: "exit-fullscreen",
      hotkeys: [{ modifiers: ["Mod"], key: "F11" }],
      callback: () => workplacefullscreenMode(app),
    });

    this.addCommand({
      id: "header0-text",
      name: "Remove header level",
      icon: "heading-glyph",
      hotkeys: [{ modifiers: ["Mod"], key: "`" }],
      callback: () => setHeader(app, ""),
    });
    for (let level = 1; level <= 6; level++) {
      this.addCommand({
        id: `header${level}-text`,
        name: `Header ${level}`,
        icon: `header-${level}`,
        callback: () => setHeader(app, "#".repeat(level)),
      });
    }

    for (const [type, wrapCommand] of Object.entries(WRAP_COMMANDS)) {
      this.addCommand({
        id: type,
        name: `Toggle ${type}`,
        icon: `${type}-glyph`,
        callback: withEditor(async (editor) => {
          applyWrapCommand(wrapCommand, editor);
          await wait(10);
          focusEditor();
        }),
      });
    }

    // Enhance editor commands
    for (const editorCommand of EDITOR_COMMANDS) {
      this.addCommand({
        id: editorCommand.id,
        name: editorCommand.name,
        icon: editorCommand.icon,
        callback: withEditor(async (editor) => {
          const curserEnd = editor.getCursor("to");
          app.commands.executeCommandById(editorCommand.id);
          if (editorCommand.id !== "editor:insert-link") {
            editor.setCursor(curserEnd.line, curserEnd.ch + editorCommand.char);
          }
          await wait(10);
          focusEditor();
        }),
      });
    }
  }

  setupStatusBar() {
    const statusBarIcon = this.addStatusBarItem();
    this.statusBarIcon = statusBarIcon;
    statusBarIcon.addClass("cMenuToolbar-statusbar-button");
    setIcon(statusBarIcon, "cMenuToolbar");

    this.registerDomEvent(statusBarIcon, "click", (event: MouseEvent) => {
      const menu = new Menu();
      menu.addItem((item) =>
        item
          .setTitle("Show toolbar")
          .setChecked(this.settings.cMenuVisibility)
          .onClick(() => this.toggleVisibility())
      );
      menu.addSeparator();
      menu.addItem((item) =>
        item
          .setTitle("Add command")
          .setIcon("lucide-plus")
          .onClick(() => new CommandPicker(this).open())
      );
      menu.addItem((item) =>
        item
          .setTitle("Refresh toolbar")
          .setIcon("lucide-refresh-cw")
          .onClick(() => this.scheduleRefresh())
      );
      menu.addItem((item) =>
        item
          .setTitle("Adjust position")
          .setIcon("sliders")
          .onClick(() => new openSlider(this).open())
      );
      menu.showAtMouseEvent(event);
    });
  }

  handlecMenuToolbar = () => {
    if (this.formatBrush && getActiveEditor(this.app) !== this.formatBrushEditor) quiteFormatbrushes(this);
    getWorkspaceDocuments(this.app).forEach(closeToolbarPopups);
    if (!this.settings.cMenuVisibility) return;
    const toolbar = isExistoolbar(this.app, this.settings);
    if (toolbar) {
      toolbar.style.visibility = this.settings.positionStyle != "following" ? "visible" : "hidden";
      updateToolbarLayout(toolbar);
    } else {
      window.setTimeout(() => {
        if (!this.unloaded) cMenuToolbarPopover(this.app, this);
      }, 100);
    }
  };

  handlecMenuToolbar_layout = () => {
    if (!this.settings.cMenuVisibility) return;
    const toolbar = isExistoolbar(this.app, this.settings);
    if (!isSource(this.app)) {
      if (this.formatBrush) quiteFormatbrushes(this);
      // no source mode
      if (toolbar) {
        closeToolbarPopups(toolbar);
        toolbar.style.visibility = "hidden";
      }
    } else if (toolbar) {
      toolbar.style.visibility = this.settings.positionStyle == "following" ? "hidden" : "visible";
      updateToolbarLayout(toolbar);
    } else {
      window.setTimeout(() => {
        if (!this.unloaded) cMenuToolbarPopover(this.app, this);
      }, 100);
    }
  };

  handlecMenuToolbar_resize = () => {
    if (!this.settings.cMenuVisibility || this.settings.positionStyle != "top") return;
    if (!isSource(this.app)) return;

    const toolbar = isExistoolbar(this.app, this.settings);
    if (toolbar) updateToolbarLayout(toolbar);
  };

  async loadSettings() {
    this.settings = buildSettings(await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}
