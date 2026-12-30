import { MarkdownView } from "obsidian";
import { around } from "monkey-around";
import { buildBaseline, mergeToDisk } from "./baseline";
import type { Baseline } from "./baseline";
import { toEditorState } from "./jump";
import type { JumpState } from "./jump";
import { toEditor } from "./transform";
import type CommonMarkLivePreviewPlugin from "./main";

/** The source mode of a MarkdownView (source view and Live Preview), which isn't in the public typings. */
interface SourceMode {
  view: MarkdownView;
  get(): string;
  set(text: string, clear: boolean): void;
  setHighlight(state: JumpState): void;
}

/**
 * Monkey-patch the source mode, so that only the editor itself has the editor form
 * (unwrapped paragraphs, 4-space lists). The rest of Obsidian goes through these
 * methods and just has the disk text: saving, reading view, other panes with the
 * file and `view.data`.
 *
 * - set: show the text in the editor form and remember how it looked on disk.
 * - get: give the original disk text back for everything that wasn't edited. The
 *   plugin never wraps or indents files itself.
 * - setHighlight: where links to headings and blocks, search results and the
 *   outline end up, with positions on disk.
 *
 * A view has a baseline for as long as its editor has the editor form. `get` goes by
 * that and not by the settings, which may have changed since.
 *
 * Returns an uninstall function that removes the patches.
 */
export function patchSourceMode(plugin: CommonMarkLivePreviewPlugin): () => void {
  const { baselines } = plugin;
  let uninstallMode: (() => void) | null = null;

  const patchMode = (view: MarkdownView): void => {
    uninstallMode ??= around(Object.getPrototypeOf(sourceMode(view)) as SourceMode, {
      get(oldMethod) {
        return function (this: SourceMode) {
          const text = oldMethod.call(this);
          const baseline = baselines.get(this.view);
          return baseline ? mergeToDisk(baseline, text).disk : text;
        };
      },
      set(oldMethod) {
        return function (this: SourceMode, text: string, clear: boolean) {
          // Coming back from reading view: keep the editor as it is
          if (!clear && baselines.has(this.view) && text === this.get()) return;

          const config = plugin.getConfigForFile(this.view.file);
          const editorText = config ? toEditor(text, config) : text;
          if (config) baselines.set(this.view, buildBaseline(text, editorText));
          else baselines.delete(this.view);

          plugin.isSettingText = true;
          try {
            oldMethod.call(this, editorText, clear);
          } finally {
            plugin.isSettingText = false;
          }
        };
      },
      setHighlight(oldMethod) {
        return function (this: SourceMode, state: JumpState) {
          const baseline = currentBaseline(plugin, this.view);
          oldMethod.call(this, baseline ? toEditorState(baseline, state) : state);
        };
      },
    });
  };

  // The source mode's class isn't exported, so patch it once there is an instance
  const uninstallOnload = around(MarkdownView.prototype, {
    onload(oldMethod) {
      return function (this: MarkdownView) {
        patchMode(this);
        return oldMethod.call(this);
      };
    },
  });
  const [open] = plugin.markdownViews();
  if (open) patchMode(open);

  return () => {
    uninstallOnload();
    uninstallMode?.();
  };
}

export function sourceMode(view: MarkdownView): SourceMode {
  return (view as any).editMode;
}

/** The baseline for the text that is in the editor now, undefined if that isn't in the editor form. */
function currentBaseline(plugin: CommonMarkLivePreviewPlugin, view: MarkdownView): Baseline | undefined {
  const baseline = plugin.baselines.get(view);
  return baseline && mergeToDisk(baseline, view.editor.getValue());
}
