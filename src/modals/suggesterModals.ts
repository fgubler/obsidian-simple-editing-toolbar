import type cMenuToolbarPlugin from "../plugin/main";
import { appIcons } from "../icons/appIcons";
import { Command, FuzzyMatch, FuzzySuggestModal, Modal, Notice, SliderComponent, TextAreaComponent, TextComponent, debounce, setIcon } from "obsidian";
import { setBottomValue } from "../util/statusBarConstants";
import { MAX_ICON_MARKUP_LENGTH } from "../util/svg";
import type { ToolbarCommand } from "../settings/settingsData";

/**
 * Writes one property of a toolbar entry and adds the entry to the top level of the toolbar if it
 * is not part of it yet.
 */
function updateToolbarCommand(
  plugin: cMenuToolbarPlugin,
  command: ToolbarCommand,
  issub: boolean,
  property: "icon" | "name",
  value: string
): void {
  const menuCommands = plugin.settings.menuCommands;
  // `command` is either the stored object itself or a new command that is not on the toolbar yet.
  command[property] = value;
  if (!issub && !menuCommands.includes(command)) menuCommands.push(command);
}

export class ChooseFromIconList extends FuzzySuggestModal<string> {
  plugin: cMenuToolbarPlugin;
  command: ToolbarCommand;
  issub: boolean;

  constructor(plugin: cMenuToolbarPlugin, command: ToolbarCommand, issub: boolean = false) {
    super(plugin.app);
    this.plugin = plugin;
    this.command = command;
    this.issub = issub;
    this.setPlaceholder("Choose an icon");
  }

  private capitalJoin(text: string): string {
    return text
      .split(" ")
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.substring(1))
      .join(" ");
  }

  getItems(): string[] {
    return appIcons;
  }

  getItemText(item: string): string {
    return this.capitalJoin(
      item
        .replace(/([A-Z])/g, " $1")
        .trim()
        .replace(/-/gi, " ")
    );
  }

  renderSuggestion(icon: FuzzyMatch<string>, iconItem: HTMLElement): void {
    const span = createSpan({ cls: "cMenuToolbarIconPick" });
    iconItem.appendChild(span);
    setIcon(span, icon.item);
    super.renderSuggestion(icon, iconItem);
  }

  async onChooseItem(item: string): Promise<void> {
    if (item === "Custom") {
      new CustomIcon(this.plugin, this.command, this.issub).open();
      return;
    }
    updateToolbarCommand(this.plugin, this.command, this.issub, "icon", item);
    await this.plugin.saveSettings();
    this.plugin.scheduleRefresh();
  }
}

export class CommandPicker extends FuzzySuggestModal<Command> {
  constructor(private plugin: cMenuToolbarPlugin) {
    super(plugin.app);
    this.setPlaceholder("Choose a command");
  }

  getItems(): Command[] {
    return this.app.commands.listCommands();
  }

  getItemText(item: Command): string {
    return item.name;
  }

  async onChooseItem(item: Command): Promise<void> {
    const menuCommands = this.plugin.settings.menuCommands;
    if (menuCommands.some((command) => command.id == item.id)) {
      new Notice(`The command "${item.name}" already exists`, 3000);
      return;
    }
    // Only id, name and icon are stored - not the whole command object.
    const command: ToolbarCommand = { id: item.id, name: item.name, icon: item.icon };
    if (command.icon) {
      menuCommands.push(command);
      await this.plugin.saveSettings();
      this.plugin.scheduleRefresh();
    } else {
      new ChooseFromIconList(this.plugin, command, false).open();
    }
  }
}

export class CustomIcon extends Modal {
  constructor(private plugin: cMenuToolbarPlugin, private item: ToolbarCommand, private issub: boolean) {
    super(plugin.app);
    this.containerEl.addClass("cMenuToolbar-Modal");
    this.containerEl.addClass("customicon");
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("b", { text: "Enter the icon code, it looks like <svg>.... </svg> format" });
    contentEl.createEl("p", {
      text: "Only plain shapes are kept (svg, g, path, circle, ellipse, line, polyline, polygon, rect); scripts, links and external references are removed.",
    });
    const textComponent = new TextAreaComponent(contentEl);
    textComponent.inputEl.classList.add("wideInputPromptInputEl");
    textComponent
      .setPlaceholder("")
      .setValue(this.item.icon ?? "")
      .onChange(debounce(async (value: string) => {
        // Very large markup is not worth storing: it would be parsed again on every refresh.
        if (value.length > MAX_ICON_MARKUP_LENGTH) return;
        updateToolbarCommand(this.plugin, this.item, this.issub, "icon", value);
        await this.plugin.saveSettings();
      }, 100, true));
  }

  onClose() {
    this.contentEl.empty();
    this.plugin.scheduleRefresh();
  }
}

export class ChangeCmdname extends Modal {
  constructor(private plugin: cMenuToolbarPlugin, private item: ToolbarCommand, private issub: boolean) {
    super(plugin.app);
    this.containerEl.addClass("cMenuToolbar-Modal");
    this.containerEl.addClass("changename");
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("b", { text: "Please enter a new name:" });

    const textComponent = new TextComponent(contentEl);
    textComponent.inputEl.classList.add("InputPromptInputEl");
    textComponent
      .setPlaceholder("")
      .setValue(this.item.name ?? "")
      .onChange(debounce(async (value: string) => {
        updateToolbarCommand(this.plugin, this.item, this.issub, "name", value);
        await this.plugin.saveSettings();
      }, 100, true));
  }

  onClose() {
    this.contentEl.empty();
    this.plugin.scheduleRefresh();
  }
}

/** Slider to move the toolbar (vertical offset in "top" mode, distance from the bottom otherwise). */
export class openSlider extends Modal {
  constructor(private plugin: cMenuToolbarPlugin) {
    super(plugin.app);
    this.containerEl.addClass("cMenuToolbar-Modal");
  }

  onOpen() {
    const { contentEl } = this;
    const settings = this.plugin.settings;
    const isTop = settings.positionStyle == "top";
    contentEl.createEl("p", { text: "Drag the slider to move the position" });

    const apply = debounce(async (value: number) => {
      // In "top" mode the slider shows pixels, the setting is stored in em.
      settings.cMenuBottomValue = isTop ? value / 5 + 4.25 : value;
      setBottomValue(settings);
      await this.plugin.saveSettings();
      this.plugin.scheduleRefresh();
    }, 100, true);

    const slider = new SliderComponent(contentEl);
    if (isTop) slider.setLimits(0, 80, 0.5).setValue((settings.cMenuBottomValue - 4.25) * 5);
    else slider.setLimits(2, 18, 0.25).setValue(settings.cMenuBottomValue);
    slider.onChange(apply).setDynamicTooltip();
  }

  onClose() {
    this.contentEl.empty();
  }
}
