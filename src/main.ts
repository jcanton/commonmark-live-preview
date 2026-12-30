import { MarkdownView, Plugin, TFile } from "obsidian";
import { CommonMarkLivePreviewSettingTab, DEFAULT_SETTINGS } from "./settings";
import type { CommonMarkLivePreviewSettings } from "./settings";
import type { Baseline } from "./baseline";
import { formatOnManualSave } from "./format";
import { normalizeReplacedDocument } from "./normalize";
import { patchSourceMode, sourceMode } from "./patch";
import type { TransformConfig } from "./transform";

export default class CommonMarkLivePreviewPlugin extends Plugin {
  settings: CommonMarkLivePreviewSettings = DEFAULT_SETTINGS;

  /** How each view's file looked on disk next to what the editor shows for it. */
  readonly baselines = new WeakMap<MarkdownView, Baseline>();

  /** Whether Obsidian is putting a file's text in the editor, already in the editor form. */
  isSettingText = false;

  private unpatch: (() => void) | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new CommonMarkLivePreviewSettingTab(this.app, this));

    // Apply monkey-patches
    this.unpatch = patchSourceMode(this);
    this.registerEditorExtension(normalizeReplacedDocument(this));
    this.register(formatOnManualSave(this));
    // Notes that were open before the plugin was turned on
    if (this.app.workspace.layoutReady) this.refresh();
  }

  onunload(): void {
    // Without the patch the next save writes what the editors have
    const views = this.markdownViews().map((view) => ({ view, disk: sourceMode(view).get() }));
    this.unpatch?.();
    this.unpatch = null;
    for (const { view, disk } of views) this.replaceText(view, disk);
  }

  /** Show the open notes again, after the settings changed. */
  refresh(): void {
    for (const view of this.markdownViews()) this.replaceText(view, sourceMode(view).get());
  }

  /** Put a note's disk text in the editor again. Clears the undo history, which has text in the previous form. */
  private replaceText(view: MarkdownView, disk: string): void {
    this.baselines.delete(view);
    sourceMode(view).set(disk, true);
  }

  markdownViews(): MarkdownView[] {
    const views = this.app.workspace.getLeavesOfType("markdown").map((leaf) => leaf.view);
    return views.filter((view): view is MarkdownView => view instanceof MarkdownView && view.file !== null);
  }

  /**
   * Determine how to show a file that is being loaded. Returns null if the plugin
   * is disabled for it.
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
