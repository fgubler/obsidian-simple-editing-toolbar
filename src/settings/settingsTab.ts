import type cMenuToolbarPlugin from "../plugin/main";
import { CommandPicker, ChooseFromIconList, ChangeCmdname } from "../modals/suggesterModals";
import { App, Setting, PluginSettingTab, debounce } from "obsidian";
import {
  APPEND_METHODS,
  AESTHETIC_STYLES,
  POSITION_STYLES,
  CUSTOM_COLOR_SLOTS,
  DIVIDER_ID,
  ToolbarCommand,
} from "../settings/settingsData";
import Sortable from "sortablejs";
import { GenNonDuplicateID } from "../util/util";
import { renderIcon } from "../util/svg";

const HEX_COLOR = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

/** "#rrggbb" part of a "#rrggbb" or "#rrggbbaa" colour (black for anything else). */
function rgbPart(color: string): string {
  return HEX_COLOR.test(color) ? color.slice(0, 7) : "#000000";
}

/** "aa" part of a "#rrggbbaa" colour, or "" if the colour is opaque. */
function alphaPart(color: string): string {
  return HEX_COLOR.test(color) ? color.slice(7) : "";
}

function alphaToPercent(color: string): number {
  const alpha = alphaPart(color);
  return alpha ? Math.round((parseInt(alpha, 16) / 255) * 100) : 100;
}

function percentToAlpha(percent: number): string {
  if (percent >= 100) return "";
  return Math.round((Math.max(0, percent) / 100) * 255).toString(16).padStart(2, "0").toUpperCase();
}

export class cMenuToolbarSettingTab extends PluginSettingTab {
  plugin: cMenuToolbarPlugin;
  private sortables: Sortable[] = [];
  constructor(app: App, plugin: cMenuToolbarPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  /** Re-renders the tab after the toolbar configuration changed, but only while it is on screen. */
  redisplayIfVisible(): void {
    if (this.containerEl.isConnected && this.containerEl.isShown()) this.display();
  }

  private destroySortables(): void {
    this.sortables.forEach((sortable) => sortable.destroy());
    this.sortables = [];
  }

  display(): void {
    const { containerEl } = this;
    // The tab is rebuilt after most changes: keep the scroll position.
    const scrollTop = containerEl.scrollTop;
    this.destroySortables();
    containerEl.empty();
    new Setting(containerEl)
      .setName("Toolbar append method")
      .setDesc(
        "Choose where the toolbar will append upon regeneration. To see the change, hit the refresh button below, or in the status bar menu."
      )
      .addDropdown((dropdown) => {
        let methods: Record<string, string> = {};
        APPEND_METHODS.map((method) => (methods[method] = method));
        dropdown.addOptions(methods);
        dropdown
          .setValue(this.plugin.settings.appendMethod)
          .onChange((appendMethod) => {
            this.plugin.settings.appendMethod = appendMethod;
            this.plugin.saveSettings();
          });
      });
    new Setting(containerEl)
      .setName("Toolbar aesthetic"
      )
      .setDesc(
        "Choose between a glass, tiny and default style for the toolbar. To see the change, hit the refresh button below, or in the status bar menu."
      )
      .addDropdown((dropdown) => {
        let aesthetics: Record<string, string> = {};
        AESTHETIC_STYLES.map(
          (aesthetic) => (aesthetics[aesthetic] = aesthetic)
        );
        dropdown.addOptions(aesthetics);
        dropdown
          .setValue(this.plugin.settings.aestheticStyle)
          .onChange((aestheticStyle: string) => {
            this.plugin.settings.aestheticStyle = aestheticStyle;
            this.plugin.saveSettings();
            this.plugin.scheduleRefresh(100);
          });
      });
    new Setting(containerEl)
      .setName("Toolbar position"
      )
      .setDesc("Choose between a fixed position, following the cursor, or the top of the editor."
      )
      .addDropdown((dropdown) => {
        let positions: Record<string, string> = {};
        POSITION_STYLES.map((position: string) => (positions[position] = position));
        dropdown.addOptions(positions);
        dropdown
          .setValue(this.plugin.settings.positionStyle)
          .onChange((positionStyle: string) => {
            this.plugin.settings.positionStyle = positionStyle;
            this.plugin.saveSettings();
            this.plugin.refreshToolbar();
          });
      });
    if (this.plugin.settings.positionStyle == "top") {
      new Setting(containerEl)
        .setName("Toolbar auto-hide"
        )
        .setDesc(
          "The toolbar is displayed when the mouse moves over it, otherwise it is automatically hidden"
        )
        .addToggle(toggle => toggle.setValue(this.plugin.settings?.autohide)
          .onChange((value) => {
            this.plugin.settings.autohide = value;
            this.plugin.saveSettings();
            this.plugin.scheduleRefresh(100);
          }));
    }
    if (this.plugin.settings.positionStyle == "fixed") {
      new Setting(containerEl)
        .setName("Toolbar columns"
        )
        .setDesc(
          "Choose the number of columns per row to display on the toolbar. To see the change, hit the refresh button below, or in the status bar menu."
        )
        .addSlider((slider) => {
          slider
            .setLimits(1, 32, 1)
            .setValue(this.plugin.settings.cMenuNumRows)
            .onChange(
              debounce(
                async (value: number) => {
                  this.plugin.settings.cMenuNumRows = value;
                  await this.plugin.saveSettings();
                },
                100,
                true
              )
            )
            .setDynamicTooltip();
        });
    }


    new Setting(containerEl)
      .setName("Enable on small mobile screens"
      )
      .setDesc(
        "Show the toolbar on mobile devices with a screen width of 768px or less. Off by default."
      )
      .addToggle(toggle => toggle.setValue(this.plugin.settings?.isLoadOnMobile??false)
        .onChange((value) => {
          this.plugin.settings.isLoadOnMobile = value;
          this.plugin.saveSettings();
          this.plugin.scheduleRefresh(100);
        }));
    new Setting(containerEl)
      .setName("Toolbar refresh"
      )
      .setDesc(
        "The toolbar will only refresh automatically after you have either added or deleted a command from it. To see the effect of the settings above use the refresh button. If you forget to refresh in settings, no worries. There is also a refresh button in the status bar menu."
      )
      .addButton((reloadButton) => {
        reloadButton
          .setIcon("cMenuToolbarReload")
          .setClass("cMenuToolbarSettingsButton")
          .setClass("cMenuToolbarSettingsButtonRefresh")
          .setTooltip("Refresh")
          .onClick(() => {
            this.plugin.scheduleRefresh(100);
          });
      });

    const addColorPickers = (setting: Setting, prefix: "custom_bg" | "custom_fc") => {
      CUSTOM_COLOR_SLOTS.forEach((slot) => {
        const key = `${prefix}${slot}` as const;
        setting.addColorPicker((picker) => {
          picker
            .setValue(rgbPart(this.plugin.settings[key]))
            .onChange(async (value) => {
              // The native picker has no alpha channel. Background colours keep the opacity that was
              // stored before; font colours are always opaque.
              const alpha = prefix == "custom_bg" ? alphaPart(this.plugin.settings[key]) : "";
              this.plugin.settings[key] = value + alpha;
              await this.plugin.saveSettings();
            });
        });
      });
    };

    new Setting(containerEl)
      .setName("Custom background colours")
      .setDesc("Click on a colour to change it")
      .setClass("custom_bg")
      .then((setting) => addColorPickers(setting, "custom_bg"));

    new Setting(containerEl)
      .setName("Custom background opacity")
      .setDesc("Moving this slider sets the same opacity (in percent) for all five custom background colours.")
      .addSlider((slider) => {
        slider
          .setLimits(5, 100, 5)
          .setValue(alphaToPercent(this.plugin.settings.custom_bg1))
          .setDynamicTooltip()
          .onChange(
            debounce(
              async (percent: number) => {
                CUSTOM_COLOR_SLOTS.forEach((slot) => {
                  const key = `custom_bg${slot}` as const;
                  const color = this.plugin.settings[key];
                  // Colours in another notation (e.g. from a hand-edited settings file) are left alone.
                  if (HEX_COLOR.test(color)) this.plugin.settings[key] = rgbPart(color) + percentToAlpha(percent);
                });
                await this.plugin.saveSettings();
              },
              100,
              true
            )
          );
      });

    new Setting(containerEl)
      .setName("Custom font colours")
      .setDesc("Click on a colour to change it")
      .setClass("custom_font")
      .then((setting) => addColorPickers(setting, "custom_fc"));

    new Setting(containerEl)
      .setName("Toolbar commands"
      )
      .setDesc(
        "Add a command onto the toolbar from Obsidian's commands library. To reorder the commands, drag and drop the command items. To delete them, use the delete button to the right of the command item. The toolbar will not automatically refresh after reordering commands. Use the refresh button above."
      )
      .addButton((addButton) => {
        addButton
          .setIcon("cMenuToolbarAdd")
          .setTooltip("Add")
          .setClass("cMenuToolbarSettingsButton")
          .setClass("cMenuToolbarSettingsButtonAdd")
          .onClick(() => {
            new CommandPicker(this.plugin).open();
            this.plugin.scheduleRefresh(100);
          });
      });
    const cMenuToolbarCommandsContainer = containerEl.createEl("div", {
      cls: "cMenuToolbarSettingsTabsContainer",
    });
    // Maps every sortable list element to the part of the configuration it shows.
    const lists = new Map<HTMLElement, ToolbarCommand[]>();
    lists.set(cMenuToolbarCommandsContainer, this.plugin.settings.menuCommands);
    const onSort = (listEl: HTMLElement) => (evt: Sortable.SortableEvent) => {
      // When an item moves between two lists the event fires on both; it is handled on the target list.
      if (evt.to === listEl) {
        const from = lists.get(evt.from);
        const to = lists.get(evt.to);
        if (from && to && evt.oldIndex !== undefined && evt.newIndex !== undefined) {
          const [moved] = from.splice(evt.oldIndex, 1);
          if (moved) {
            to.splice(evt.newIndex, 0, moved);
            void this.plugin.saveSettings();
          }
        }
      }
      this.plugin.scheduleRefresh(300);
    };
    let dragele = "";
    this.sortables.push(Sortable.create(cMenuToolbarCommandsContainer, {
      group: "item",
      animation: 500,
      draggable: ".setting-item",
      ghostClass: "sortable-ghost",
      chosenClass: "sortable-chosen",
      dragClass: "sortable-drag",
      dragoverBubble: false,
      forceFallback: true,
      fallbackOnBody: true,
      swapThreshold: 0.7,
      fallbackClass: "sortable-fallback",
      easing: "cubic-bezier(1, 0, 0, 1)",
      onSort: onSort(cMenuToolbarCommandsContainer),
      onStart: function (evt) {
        dragele = evt.item.className;
      },
    }));


    this.plugin.settings.menuCommands.forEach((newCommand: ToolbarCommand, index: number) => {
      const setting = new Setting(cMenuToolbarCommandsContainer)

      const subCommands = newCommand.SubmenuCommands;
      if (subCommands) {

        setting.settingEl.setAttribute("data-id", newCommand.id)
        setting
          .setClass("cMenuToolbarCommandItem")
          .setClass("cMenuToolbarCommandsubItem")
          .setName(newCommand.name)
          .addButton((addicon) => {
            addicon
              .setClass("cMenuToolbarSettingsIcon")
              .onClick(async () => {
                new ChooseFromIconList(this.plugin, newCommand, false).open();
              });
            renderIcon(addicon.buttonEl, newCommand.icon);
          })
          .addButton((deleteButton) => {
            deleteButton
              .setIcon("cMenuToolbarDelete")
              .setTooltip("Delete")
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonDelete")
              .onClick(async () => {
                this.plugin.settings.menuCommands.remove(newCommand);
                await this.plugin.saveSettings();
                this.display();
                this.plugin.scheduleRefresh(100);
              });
          });



        const cMenuToolbarCommandsContainer_sub = setting.settingEl.createEl("div", {
          cls: "cMenuToolbarSettingsTabsContainer_sub",
        });
        lists.set(cMenuToolbarCommandsContainer_sub, subCommands);
        this.sortables.push(Sortable.create(cMenuToolbarCommandsContainer_sub, {
          group: {
            name: "item",
            pull: true,
            put: function () {
              if (dragele.includes("cMenuToolbarCommandsubItem"))
                return false;
              else return true;
            }

          },
          draggable: ".setting-item",
          animation: 150,
          ghostClass: "sortable-ghost",
          chosenClass: "sortable-chosen",
          dragClass: "sortable-drag",
          dragoverBubble: false,
          fallbackOnBody: true,
          swapThreshold: 0.7,
          forceFallback: true,
          fallbackClass: "sortable-fallback",
          easing: "cubic-bezier(1, 0, 0, 1)",
          onStart: (evt) => {
            dragele = evt.item.className;
          },
          onSort: onSort(cMenuToolbarCommandsContainer_sub),
        }));



        subCommands.forEach((subCommand: ToolbarCommand) => {
          const subsetting = new Setting(cMenuToolbarCommandsContainer_sub)

          subsetting
            .setClass("cMenuToolbarCommandItem")
            .addButton((addicon) => {
              addicon
                .setClass("cMenuToolbarSettingsIcon")
                .onClick(async () => {
                  new ChooseFromIconList(this.plugin, subCommand, true).open();
                });

              renderIcon(addicon.buttonEl, subCommand.icon);
            })
            .setName(subCommand.name)
            .addButton((changename) => {
              changename
                .setIcon("pencil")
                .setTooltip("Change Command name")
                .setClass("cMenuToolbarSettingsButton")
                .onClick(async () => {
                  new ChangeCmdname(this.plugin, subCommand, true).open();
                });
            })
            .addButton((deleteButton) => {
              deleteButton
                .setIcon("cMenuToolbarDelete")
                .setTooltip("Delete")
                .setClass("cMenuToolbarSettingsButton")
                .setClass("cMenuToolbarSettingsButtonDelete")
                .onClick(async () => {
                  subCommands.remove(subCommand);
                  await this.plugin.saveSettings();
                  this.display();
                  this.plugin.scheduleRefresh(100);
                });
            });

        });
      } else {
        setting
          .addButton((addicon) => {
            addicon
              .setClass("cMenuToolbarSettingsIcon")
              .onClick(async () => {
                new ChooseFromIconList(this.plugin, newCommand, false).open();
              });
            renderIcon(addicon.buttonEl, newCommand.icon);
          })

        if (newCommand.id == DIVIDER_ID) setting.setClass("cMenuToolbar-Divider-Line");
        setting
          .setClass("cMenuToolbarCommandItem")
          .setName(newCommand.name)
          .addButton((changename) => {
            changename
              .setIcon("pencil")
              .setTooltip("Change Command name")
              .setClass("cMenuToolbarSettingsButton")
              .onClick(async () => {
                new ChangeCmdname(this.plugin, newCommand, false).open();
              });
          })
          .addButton((addsubButton) => {
            addsubButton
              .setIcon("cMenuToolbarSub")
              .setTooltip("Add submenu")
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonaddsub")
              .onClick(async () => {
                const submenu: ToolbarCommand =
                  { id: "SubmenuCommands-" + GenNonDuplicateID(1), name: "submenu", icon: "lucide-list-filter", SubmenuCommands: [] };
                this.plugin.settings.menuCommands.splice(index + 1, 0, submenu);
                await this.plugin.saveSettings();
                this.display();
                this.plugin.scheduleRefresh(100);
              });
          })
          .addButton((addsubButton) => {
            addsubButton
              .setIcon("vertical-split")
              .setTooltip("add hr")
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonaddsub")
              .onClick(async () => {
                const dividermenu: ToolbarCommand =
                  { id: DIVIDER_ID, name: "HR", icon: "vertical-split" };
                this.plugin.settings.menuCommands.splice(index + 1, 0, dividermenu);
                await this.plugin.saveSettings();
                this.display();
                this.plugin.scheduleRefresh(100);

              });
          })
          .addButton((deleteButton) => {
            deleteButton
              .setIcon("cMenuToolbarDelete")
              .setTooltip("Delete")
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonDelete")
              .onClick(async () => {
                this.plugin.settings.menuCommands.remove(newCommand);
                await this.plugin.saveSettings();
                this.display();
                this.plugin.scheduleRefresh(100);
              });
          });


      }
    });

    containerEl.scrollTop = scrollTop;
  }

  hide(): void {
    this.destroySortables();
    super.hide();
    this.plugin.scheduleRefresh(100);
  }
}




