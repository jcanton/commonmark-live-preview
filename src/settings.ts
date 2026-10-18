import { App, PluginSettingTab, Setting } from "obsidian";
import type HardWrapPlugin from "./main";

export interface HardWrapSettings {
  enabled: boolean;
  listIndent: boolean;
}

export const DEFAULT_SETTINGS: HardWrapSettings = {
  enabled: true,
  listIndent: true,
};

export class HardWrapSettingTab extends PluginSettingTab {
  plugin: HardWrapPlugin;

  constructor(app: App, plugin: HardWrapPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Show hard-wrapped text unwrapped")
      .setDesc("Show paragraphs wrapped in the file as single lines in the editor. The plugin never reformats files, wrapping on disk is up to your formatter (Prettier).")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Show compact list indents as 4 spaces")
      .setDesc(
        "Obsidian's Live Preview mis-renders nested lists indented by fewer than 4 spaces, so the editor shows 4 spaces per level " +
          "for lists that are indented by the marker width (2 under \"- \", 3 under \"1. \") in the file. Documents indented with tabs are left alone."
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.listIndent).onChange(async (value) => {
          this.plugin.settings.listIndent = value;
          await this.plugin.saveSettings();
        })
      );

    containerEl.createEl("p", {
      text: 'Per-file opt-out: add "hard-wrap: false" to a file\'s frontmatter.',
      cls: "setting-item-description",
    });
  }
}
