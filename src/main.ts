import { MarkdownView, Plugin, TFile } from "obsidian";
import { CommonMarkLivePreviewSettingTab, DEFAULT_SETTINGS } from "./settings";
import type { CommonMarkLivePreviewSettings } from "./settings";
import type { Baseline } from "./baseline";
import { formatOnManualSave } from "./format";
import { normalizeReplacedDocument } from "./normalize";
import { patchMarkdownView } from "./patch";
import type { TransformConfig } from "./transform";

export default class CommonMarkLivePreviewPlugin extends Plugin {
  settings: CommonMarkLivePreviewSettings = DEFAULT_SETTINGS;

  /** Per file path: how the file looked on disk next to what the editor shows for it. */
  readonly baselines = new Map<string, Baseline>();

  private unpatch: (() => void) | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new CommonMarkLivePreviewSettingTab(this.app, this));

    // Apply monkey-patches
    this.unpatch = patchMarkdownView(this);
    this.registerEditorExtension(normalizeReplacedDocument(this));
    this.register(formatOnManualSave(this));

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        const baseline = this.baselines.get(oldPath);
        if (baseline) {
          this.baselines.delete(oldPath);
          this.baselines.set(file.path, baseline);
        }
      })
    );
    this.registerEvent(this.app.vault.on("delete", (file) => this.baselines.delete(file.path)));
  }

  async onunload(): Promise<void> {
    // Force-save all open markdown files before removing the patch, so their
    // on-disk text is written while the baselines are still known.
    const leaves = this.app.workspace.getLeavesOfType("markdown");
    for (const leaf of leaves) {
      const view = leaf.view;
      if (view instanceof MarkdownView) {
        try {
          await view.save();
        } catch {
          // Best effort — don't block unload
        }
      }
    }

    // Remove monkey-patches
    if (this.unpatch) {
      this.unpatch();
      this.unpatch = null;
    }
    this.baselines.clear();
  }

  /**
   * Determine how a file is shown. Returns null if the plugin is disabled for it.
   *
   * Priority:
   * 1. Frontmatter `commonmark-live-preview: false` (per-file opt-out)
   * 2. Global plugin settings
   */
  getConfigForFile(file: TFile | null): TransformConfig | null {
    if (!this.settings.enabled) return null;
    if (!file) return null;

    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (fm && "commonmark-live-preview" in fm) {
      const val = fm["commonmark-live-preview"];
      if (val === false || val === "false") return null;
    }

    return { listIndent: this.settings.listIndent };
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
