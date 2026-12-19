import "obsidian";

/**
 * The few undocumented Obsidian internals this plugin relies on. There is no public API for
 * running/listing commands, reading hotkeys or opening a settings tab. Everything is declared
 * as narrowly as possible and optional members are checked before use.
 */
declare module "obsidian" {
  interface App {
    commands: {
      executeCommandById(id: string): boolean;
      listCommands(): Command[];
      findCommand(id: string): Command | undefined;
    };
    hotkeyManager?: {
      customKeys?: Record<string, Hotkey[] | undefined>;
    };
    setting?: {
      open(): void;
      openTabById(id: string): SettingTab | null;
      activeTab: SettingTab | null;
    };
  }

  interface Workspace {
    /** Custom event fired by the optional Thino plugin when it creates its editor. */
    on(name: "thino-editor-created", callback: () => unknown, ctx?: unknown): EventRef;
  }

  interface WorkspaceRibbon {
    show?(): void;
    hide?(): void;
  }
}
