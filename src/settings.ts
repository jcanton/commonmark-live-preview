import { App, PluginSettingTab, Setting } from "obsidian";
import type HardWrapPlugin from "./main";

export interface HardWrapSettings {
  enabled: boolean;
  columns: number;
  listIndent: boolean;
}

export const DEFAULT_SETTINGS: HardWrapSettings = {
  enabled: true,
  columns: 80,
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
      .setName("Enable hard-wrapping")
      .setDesc("Globally enable or disable hard-wrapping on save.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Column width")
      .setDesc("Default number of columns to hard-wrap at (40–200).")
      .addText((text) =>
        text
          .setPlaceholder("80")
          .setValue(String(this.plugin.settings.columns))
          .onChange(async (value) => {
            const num = parseInt(value, 10);
            if (!isNaN(num) && num >= 40 && num <= 200) {
              this.plugin.settings.columns = num;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("Compact list indentation on disk")
      .setDesc(
        "Store nested lists indented by the parent marker's width (2 spaces under \"- \", 3 under \"1. \"), " +
          "while the editor uses 4 spaces per level. Obsidian's Live Preview mis-renders lists indented by fewer than 4 spaces. " +
          "Rewrites existing 4-space lists on the next save. Documents indented with tabs are left alone."
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.listIndent).onChange(async (value) => {
          this.plugin.settings.listIndent = value;
          await this.plugin.saveSettings();
        })
      );

    containerEl.createEl("p", {
      text: 'Per-file override: add "hard-wrap: 80" (or any column width) to a file\'s frontmatter. Use "hard-wrap: false" to disable for a specific file.',
      cls: "setting-item-description",
    });
  }
}
