import type cMenuToolbarPlugin from "../plugin/main";
import { CommandPicker, ChooseFromIconList, ChangeCmdname } from "../modals/suggesterModals";
import { App, Setting, PluginSettingTab, Command } from "obsidian";
import { APPEND_METHODS, AESTHETIC_STYLES, POSITION_STYLES } from "../settings/settingsData";
import { selfDestruct, cMenuToolbarPopover, checkHtml } from "../modals/cMenuToolbarModal";
import Sortable from "sortablejs";
import { debounce } from "obsidian";
import { GenNonDuplicateID } from "../util/util";
import { t } from '../translations/helper';

const CUSTOM_COLOR_SLOTS = [1, 2, 3, 4, 5] as const;
type CustomColorKey = `custom_bg${typeof CUSTOM_COLOR_SLOTS[number]}` | `custom_fc${typeof CUSTOM_COLOR_SLOTS[number]}`;

/** "#rrggbb" part of a "#rrggbb" or "#rrggbbaa" colour. */
function rgbPart(color: string): string {
  return /^#[0-9a-fA-F]{6}/.test(color) ? color.slice(0, 7) : "#000000";
}

/** "aa" part of a "#rrggbbaa" colour, or "" if the colour is opaque. */
function alphaPart(color: string): string {
  return /^#[0-9a-fA-F]{8}$/.test(color) ? color.slice(7) : "";
}

function alphaToPercent(color: string): number {
  const alpha = alphaPart(color);
  return alpha ? Math.round((parseInt(alpha, 16) / 255) * 100) : 100;
}

function percentToAlpha(percent: number): string {
  if (percent >= 100) return "";
  return Math.round((Math.max(0, percent) / 100) * 255).toString(16).padStart(2, "0").toUpperCase();
}

export function getComandindex(item: any, arr: any[]): number {
  let idx;
  arr.forEach((el, index) => {
    if (el.id === item) {
      idx = index;
    }
  });
  return idx;
}

export class cMenuToolbarSettingTab extends PluginSettingTab {
  plugin: cMenuToolbarPlugin;
  appendMethod: string;
  constructor(app: App, plugin: cMenuToolbarPlugin) {
    super(app, plugin);
    this.plugin = plugin;
    addEventListener("cMenuToolbar-NewCommand", () => {
      selfDestruct();
      cMenuToolbarPopover(app, this.plugin);
      this.display();
    });
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h1", { text: "Obsidian Editing Toolbar" });

    containerEl.createEl("span", { text: "     作者： " }).createEl("a", {
      text: "Cuman ✨",
      href: "https://github.com/cumany",
    });
    containerEl.createEl("span", { text: "     教程： " }).createEl("a", {
      text: "pkmer.cn",
      href: "https://pkmer.cn/show/20230329145815",
    });
    containerEl.createEl("h2", { text: t("Plugin Settings") });
    new Setting(containerEl)
      .setName(t('Editing Toolbar append method'))
      .setDesc(
        t('Choose where Editing Toolbar will append upon regeneration. To see the change, hit the refresh button below, or in the status bar menu.')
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
      .setName(t('Editing Toolbar aesthetic')
      )
      .setDesc(
        t('Choose between a glass morphism ,tiny and default style for Editing Toolbar. To see the change, hit the refresh button below, or in the status bar menu.')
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
            setTimeout(() => {
              dispatchEvent(new Event("cMenuToolbar-NewCommand"));
            }, 100);
          });
      });
    new Setting(containerEl)
      .setName(t('Editing Toolbar position')
      )
      .setDesc(t('Choose between fixed position or cursor following mode.')
      )
      .addDropdown((dropdown) => {
        let posotions: Record<string, string> = {};
        POSITION_STYLES.map((posotion: string) => (posotions[posotion] = posotion));
        dropdown.addOptions(posotions);
        dropdown
          .setValue(this.plugin.settings.positionStyle)
          .onChange((positionStyle: string) => {
            this.plugin.settings.positionStyle = positionStyle;
            this.plugin.saveSettings();
            dispatchEvent(new Event("cMenuToolbar-NewCommand"));
          });
      });
    if (this.plugin.settings.positionStyle == "top") {
      new Setting(containerEl)
        .setName(t('Editing Toolbar Auto-hide')
        )
        .setDesc(
          t('The toolbar is displayed when the mouse moves over it, otherwise it is automatically hidden')
        )
        .addToggle(toggle => toggle.setValue(this.plugin.settings?.autohide)
          .onChange((value) => {
            this.plugin.settings.autohide = value;
            this.plugin.saveSettings();
            setTimeout(() => {
              this.display();
              dispatchEvent(new Event("cMenuToolbar-NewCommand"));
            }, 100);
          }));
    }
    if (this.plugin.settings.positionStyle == "fixed") {
      new Setting(containerEl)
        .setName(t('Editing Toolbar columns')
        )
        .setDesc(
          t('Choose the number of columns per row to display on Editing Toolbar. To see the change, hit the refresh button below, or in the status bar menu.')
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
      .setName(t('Mobile enabled or not')
      )
      .setDesc(
        t("Whether to enable on mobile devices with device width less than 768px, the default is disable.")
      )
      .addToggle(toggle => toggle.setValue(this.plugin.settings?.isLoadOnMobile??false)
        .onChange((value) => {
          this.plugin.settings.isLoadOnMobile = value;
          this.plugin.saveSettings();
          setTimeout(() => {
            dispatchEvent(new Event("cMenuToolbar-NewCommand"));
          }, 100);
        }));
    new Setting(containerEl)
      .setName(t('Editing Toolbar refresh')
      )
      .setDesc(
        t("Editing Toolbar will only refresh automatically after you have either added or deleted a command from it. To see UI changes to cMenuToolbar (above settings changes) use the refresh button. If you forget to refresh in settings, no worries. There is also a refresh button in the cMenuToolbar status bar menu.")
      )
      .addButton((reloadButton) => {
        reloadButton
          .setIcon("cMenuToolbarReload")
          .setClass("cMenuToolbarSettingsButton")
          .setClass("cMenuToolbarSettingsButtonRefresh")
          .setTooltip(t("Refresh"))
          .onClick(() => {
            setTimeout(() => {
              dispatchEvent(new Event("cMenuToolbar-NewCommand"));
            }, 100);
            console.log(`%ccMenuToolbar refreshed`, "color: Violet");
          });
      });

    const addColorPickers = (setting: Setting, prefix: "custom_bg" | "custom_fc") => {
      CUSTOM_COLOR_SLOTS.forEach((slot) => {
        const key: CustomColorKey = `${prefix}${slot}`;
        setting.addColorPicker((picker) => {
          picker
            .setValue(rgbPart(this.plugin.settings[key]))
            .onChange(async (value) => {
              // The native picker has no alpha channel: keep the opacity that was stored before.
              this.plugin.settings[key] = value + alphaPart(this.plugin.settings[key]);
              await this.plugin.saveSettings();
            });
        });
      });
    };

    new Setting(containerEl)
      .setName(t('🎨 Set custom background'))
      .setDesc(t('Click on the picker to adjust the colour'))
      .setClass('custom_bg')
      .then((setting) => addColorPickers(setting, "custom_bg"));

    new Setting(containerEl)
      .setName("Custom background opacity")
      .setDesc("Opacity (in percent) that is applied to all five custom background colours.")
      .addSlider((slider) => {
        slider
          .setLimits(10, 100, 5)
          .setValue(alphaToPercent(this.plugin.settings.custom_bg1))
          .setDynamicTooltip()
          .onChange(async (percent) => {
            CUSTOM_COLOR_SLOTS.forEach((slot) => {
              const key: CustomColorKey = `custom_bg${slot}`;
              this.plugin.settings[key] = rgbPart(this.plugin.settings[key]) + percentToAlpha(percent);
            });
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t('🖌️ Set custom font color'))
      .setDesc(t('Click on the picker to adjust the colour'))
      .setClass('custom_font')
      .then((setting) => addColorPickers(setting, "custom_fc"));

    new Setting(containerEl)
      .setName(t('Editing Toolbar commands')
      )
      .setDesc(
        t("Add a command onto Editing Toolbar from Obsidian's commands library. To reorder the commands, drag and drop the command items. To delete them, use the delete buttom to the right of the command item. Editing Toolbar will not automaticaly refresh after reordering commands. Use the refresh button above.")
      )
      .addButton((addButton) => {
        addButton
          .setIcon("cMenuToolbarAdd")
          .setTooltip(t("Add"))
          .setClass("cMenuToolbarSettingsButton")
          .setClass("cMenuToolbarSettingsButtonAdd")
          .onClick(() => {
            new CommandPicker(this.plugin).open();
            setTimeout(() => {
              dispatchEvent(new Event("cMenuToolbar-NewCommand"));
            }, 100);
          });
      });
    const cMenuToolbarCommandsContainer = containerEl.createEl("div", {
      cls: "cMenuToolbarSettingsTabsContainer",
    });
    let dragele = "";
    Sortable.create(cMenuToolbarCommandsContainer, {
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
      onSort: (command) => {
        if (command.from.className === command.to.className) {
          const arrayResult = this.plugin.settings.menuCommands;
          const [removed] = arrayResult.splice(command.oldIndex, 1)
          arrayResult.splice(command.newIndex, 0, removed);
          this.plugin.saveSettings();
        }
        setTimeout(() => {
          dispatchEvent(new Event("cMenuToolbar-NewCommand"));
        }, 300);
      },
      onStart: function (evt) {
        dragele = evt.item.className;
      },

    });


    this.plugin.settings.menuCommands.forEach((newCommand: Command, index: number) => {
      const setting = new Setting(cMenuToolbarCommandsContainer)

      if ("SubmenuCommands" in newCommand) {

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
            checkHtml(newCommand.icon) ? addicon.buttonEl.innerHTML = newCommand.icon : addicon.setIcon(newCommand.icon)
          })
          .addButton((deleteButton) => {
            deleteButton
              .setIcon("cMenuToolbarDelete")
              .setTooltip(t("Delete"))
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonDelete")
              .onClick(async () => {
                this.plugin.settings.menuCommands.remove(newCommand);
                await this.plugin.saveSettings();
                this.display();
                setTimeout(() => {
                  dispatchEvent(new Event("cMenuToolbar-NewCommand"));
                }, 100);
                console.log(`%cCommand '${newCommand.name}' was removed from cMenuToolbar`, "color: #989cab");
              });
          });


        if (newCommand.id == "cMenuToolbar-plugin:change-font-color") return;  //修改字体颜色指令单独处理
        if (newCommand.id == "cMenuToolbar-plugin:change-background-color") return;  //修改字体颜色指令单独处理

        const cMenuToolbarCommandsContainer_sub = setting.settingEl.createEl("div", {
          cls: "cMenuToolbarSettingsTabsContainer_sub",
        });
        Sortable.create(cMenuToolbarCommandsContainer_sub, {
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
          onStart: function () {},
          onSort: (command) => {


            if (command.from.className === command.to.className) {

              const arrayResult = this.plugin.settings.menuCommands;
              const subresult = arrayResult[index]?.SubmenuCommands;


              if (subresult) {

                const [removed] = subresult.splice(command.oldIndex, 1);
                subresult.splice(command.newIndex, 0, removed);
                this.plugin.saveSettings();
              }
            } else if (command.to.className === "cMenuToolbarSettingsTabsContainer") {
              // 从子菜单拖动到父菜单的逻辑
              const arrayResult = this.plugin.settings.menuCommands;

              let cmdindex = getComandindex(command.target.parentElement.dataset["id"], arrayResult);

              const subresult = arrayResult[cmdindex]?.SubmenuCommands;

              if (subresult) {

                  const [removed] = subresult.splice(command.oldIndex, 1);
                  arrayResult.splice(command.newIndex, 0, removed);
                  this.plugin.saveSettings();

              } else {
                console.error('Subresult is undefined.');
              }
            } else if (command.from.className === "cMenuToolbarSettingsTabsContainer") {
              // 从父菜单拖动到子菜单的逻辑
              const arrayResult = this.plugin.settings.menuCommands;
              const fromDatasetId = command.target.parentElement.dataset["id"];



              const cmdindex = getComandindex(fromDatasetId, arrayResult);




              const subresult = arrayResult[cmdindex]?.SubmenuCommands;


              if (subresult) {

                  const [removed] = arrayResult.splice(command.oldIndex, 1);
                  subresult.splice(command.newIndex, 0, removed);
                  this.plugin.saveSettings();

              } else {
                console.error('Subresult is undefined.');
              }
            }
            setTimeout(() => {
              dispatchEvent(new Event("cMenuToolbar-NewCommand"));
            }, 300);

          },

        });



        newCommand.SubmenuCommands.forEach((subCommand: Command) => {
          const subsetting = new Setting(cMenuToolbarCommandsContainer_sub)

          subsetting
            .setClass("cMenuToolbarCommandItem")
            .addButton((addicon) => {
              addicon
                .setClass("cMenuToolbarSettingsIcon")
                .onClick(async () => {
                  new ChooseFromIconList(this.plugin, subCommand, true).open();
                });

              checkHtml(subCommand?.icon) ? addicon.buttonEl.innerHTML = subCommand.icon : addicon.setIcon(subCommand.icon)
            })
            .setName(subCommand.name)
            .addButton((changename) => {
              changename
                .setIcon("pencil")
                .setTooltip(t("Change Command name"))
                .setClass("cMenuToolbarSettingsButton")
                .onClick(async () => {
                  new ChangeCmdname(this.app, this.plugin, subCommand, true).open();
                });
            })
            .addButton((deleteButton) => {
              deleteButton
                .setIcon("cMenuToolbarDelete")
                .setTooltip(t("Delete"))
                .setClass("cMenuToolbarSettingsButton")
                .setClass("cMenuToolbarSettingsButtonDelete")
                .onClick(async () => {
                  newCommand.SubmenuCommands.remove(subCommand);
                  await this.plugin.saveSettings();
                  this.display();
                  setTimeout(() => {
                    dispatchEvent(new Event("cMenuToolbar-NewCommand"));
                  }, 100);
                  console.log(`%cCommand '${newCommand.name}' was removed from cMenuToolbar`, "color: #989cab");
                });
            });
          subsetting.nameEl;

        });
      } else {
        setting
          .addButton((addicon) => {
            addicon
              //    .setIcon(newCommand.icon)
              .setClass("cMenuToolbarSettingsIcon")
              .onClick(async () => {
                new ChooseFromIconList(this.plugin, newCommand, false).open();
              });
            checkHtml(newCommand.icon) ? addicon.buttonEl.innerHTML = newCommand.icon : addicon.setIcon(newCommand.icon)
          })

        if (newCommand.id == "cMenuToolbar-Divider-Line") setting.setClass("cMenuToolbar-Divider-Line")
        setting
          .setClass("cMenuToolbarCommandItem")
          .setName(newCommand.name)
          .addButton((changename) => {
            changename
              .setIcon("pencil")
              .setTooltip(t("Change Command name"))
              .setClass("cMenuToolbarSettingsButton")
              .onClick(async () => {
                new ChangeCmdname(this.app, this.plugin, newCommand, false).open();
              });
          })
          .addButton((addsubButton) => {
            addsubButton
              .setIcon("cMenuToolbarSub")
              .setTooltip(t("Add submenu"))
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonaddsub")
              .onClick(async () => {
                const submenu =
                  { id: "SubmenuCommands-" + GenNonDuplicateID(1), name: "submenu", icon: "remix-Filter3Line", SubmenuCommands: [] };
                this.plugin.settings.menuCommands.splice(index + 1, 0, submenu);
                await this.plugin.saveSettings();
                this.display();
                setTimeout(() => {
                  dispatchEvent(new Event("cMenuToolbar-NewCommand"));
                }, 100);
                console.log(`%cCommand '${submenu.id}' add `, "color: #989cab");
              });
          })
          .addButton((addsubButton) => {
            addsubButton
              .setIcon("vertical-split")
              .setTooltip(t("add hr"))
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonaddsub")
              .onClick(async () => {
                const dividermenu =
                  { id: "cMenuToolbar-Divider-Line", name: "HR", icon: "vertical-split" };
                this.plugin.settings.menuCommands.splice(index + 1, 0, dividermenu);
                await this.plugin.saveSettings();
                this.display();
                setTimeout(() => {
                  dispatchEvent(new Event("cMenuToolbar-NewCommand"));
                }, 100);

              });
          })
          .addButton((deleteButton) => {
            deleteButton
              .setIcon("cMenuToolbarDelete")
              .setTooltip(t("Delete"))
              .setClass("cMenuToolbarSettingsButton")
              .setClass("cMenuToolbarSettingsButtonDelete")
              .onClick(async () => {
                this.plugin.settings.menuCommands.remove(newCommand);
                await this.plugin.saveSettings();
                this.display();
                setTimeout(() => {
                  dispatchEvent(new Event("cMenuToolbar-NewCommand"));
                }, 100);
                console.log(`%cCommand '${newCommand.name}' was removed from cMenuToolbar`, "color: #989cab");
              });
          });


      }
      //    setting.nameEl;
    });




  }
  hide(): void {
    setTimeout(() => {
      dispatchEvent(new Event("cMenuToolbar-NewCommand"));
    }, 100);
  }
}




