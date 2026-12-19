import "obsidian";

/**
 * Undocumented members of Obsidian's own classes that this plugin relies on, because there is no
 * public API for running/listing commands, reading hotkeys or opening a settings tab. Everything
 * is declared as narrowly as possible and optional members are checked before use.
 *
 * The remaining internals are declared next to their single use: `EditorInternals`
 * (cursor coordinates, modals/cMenuToolbarModal.ts) and `ListEditing` (plugin/main.ts).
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

  interface WorkspaceRibbon {
    show?(): void;
    hide?(): void;
  }
}
