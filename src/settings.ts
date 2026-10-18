import { App, PluginSettingTab, Setting } from "obsidian";
import type CommonMarkLivePreviewPlugin from "./main";

export interface CommonMarkLivePreviewSettings {
  enabled: boolean;
  listIndent: boolean;
}

export const DEFAULT_SETTINGS: CommonMarkLivePreviewSettings = {
  enabled: true,
  listIndent: true,
};

export class CommonMarkLivePreviewSettingTab extends PluginSettingTab {
  plugin: CommonMarkLivePreviewPlugin;

  constructor(app: App, plugin: CommonMarkLivePreviewPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Render soft line breaks as spaces")
      .setDesc(
        "CommonMark renders a single line break inside a paragraph as a space. Show paragraphs that are wrapped in the file as single lines " +
          "in the editor. Files are never reformatted."
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Render nested lists with 4-space indents")
      .setDesc(
        "CommonMark nests a list item under its parent's content (2 spaces under \"- \", 3 under \"1. \"), but Live Preview only draws " +
          "lists indented by 4 spaces correctly. The editor shows 4 spaces per level for such lists, lines you don't edit stay as they are in the file. " +
          "Documents indented with tabs are left alone."
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.listIndent).onChange(async (value) => {
          this.plugin.settings.listIndent = value;
          await this.plugin.saveSettings();
        })
      );

    containerEl.createEl("p", {
      text: 'Per-file opt-out: add "commonmark-live-preview: false" to a file\'s frontmatter.',
      cls: "setting-item-description",
    });
  }
}
