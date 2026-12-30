import { App, PluginSettingTab, Setting } from "obsidian";
import type CommonMarkLivePreviewPlugin from "./main";

export interface CommonMarkLivePreviewSettings {
  enabled: boolean;
  listIndent: boolean;
  /** Command that formats stdin to stdout, empty for none. */
  formatter: string;
}

export const DEFAULT_SETTINGS: CommonMarkLivePreviewSettings = {
  enabled: true,
  listIndent: true,
  formatter: "prettier --stdin-filepath {file}",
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
          this.plugin.refresh();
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
          this.plugin.refresh();
        })
      );

    new Setting(containerEl)
      .setName("Formatter")
      .setDesc(
        "Runs when you save with Cmd/Ctrl+S or :w in vim mode, not when Obsidian saves by itself. It gets the note on stdin and its path " +
          "as {file}, and starts in the vault's folder. Leave empty to only save. Desktop only."
      )
      .addText((text) =>
        text.setValue(this.plugin.settings.formatter).onChange(async (value) => {
          this.plugin.settings.formatter = value;
          await this.plugin.saveSettings();
        })
      );

    containerEl.createEl("p", {
      text: 'Per-file opt-out: add "commonmark-live-preview: false" to a file\'s frontmatter.',
      cls: "setting-item-description",
    });
  }
}
