import { MarkdownView } from "obsidian";
import { around } from "monkey-around";
import { buildBaseline, mergeToDisk } from "./baseline";
import { toEditorState } from "./jump";
import type { JumpState } from "./jump";
import { toEditor } from "./transform";
import type CommonMarkLivePreviewPlugin from "./main";

/**
 * Monkey-patch MarkdownView.prototype to intercept file load, save,
 * and mode switching.
 *
 * - setViewData: show the file in the editor form (unwrapped paragraphs, 4-space
 *   lists) and remember how it looked on disk.
 * - getViewData: write the original disk text back for everything that wasn't
 *   edited. The plugin never wraps or indents files itself.
 * - setMode: after switching back to the editor, convert this.data back to the
 *   editor form.  Obsidian's setMode() calls editMode.set(this.data) directly
 *   (bypassing setViewData), and this.data contains the disk text left behind by
 *   the save() that runs when leaving source mode.
 * - setHighlight, of the source mode: where links to headings and blocks, search
 *   results and the outline end up, with positions on disk.
 *
 * Returns an uninstall function that removes the patches.
 */
export function patchMarkdownView(plugin: CommonMarkLivePreviewPlugin): () => void {
  const uninstallViewData = around(MarkdownView.prototype, {
    setViewData(oldMethod) {
      return function (this: MarkdownView, data: string, clear: boolean) {
        const config = plugin.getConfigForFile(this.file);
        if (config && this.file) {
          const editorText = toEditor(data, config);
          plugin.baselines.set(this.file.path, buildBaseline(data, editorText));
          data = editorText;
        }
        return oldMethod.call(this, data, clear);
      };
    },
    getViewData(oldMethod) {
      return function (this: MarkdownView) {
        const data: string = oldMethod.call(this);
        const config = plugin.getConfigForFile(this.file);
        const baseline = this.file ? plugin.baselines.get(this.file.path) : undefined;
        if (config && this.file && baseline) {
          const merged = mergeToDisk(baseline, data);
          plugin.baselines.set(this.file.path, merged);
          return merged.disk;
        }
        return data;
      };
    },
  });

  // setMode is an internal method (not in the public typings), so we
  // patch it via a separate `around` call with a type cast.
  const uninstallSetMode = around(
    MarkdownView.prototype as Record<string, any>,
    {
      setMode(oldMethod: (mode: unknown) => Promise<boolean>) {
        return async function (
          this: MarkdownView,
          mode: unknown
        ): Promise<boolean> {
          const result = await oldMethod.call(this, mode);

          // After the mode switch, if we're now in source (editor) mode,
          // this.data may still hold the disk text that save() stored.
          // Convert it to the editor form and push that into the editor.
          if (
            result &&
            this.currentMode &&
            (this.currentMode as any).type === "source"
          ) {
            const config = plugin.getConfigForFile(this.file);
            if (config && this.file && this.data !== null) {
              const baseline = plugin.baselines.get(this.file.path);
              const known = baseline !== undefined && baseline.disk === this.data;
              const clean = known ? baseline.editor : toEditor(this.data, config);
              if (!known) plugin.baselines.set(this.file.path, buildBaseline(this.data, clean));
              if (clean !== this.data) {
                this.data = clean;
                this.currentMode.set(clean, false);
              }
            }
          }

          return result;
        };
      },
    }
  );

  // The source mode's class isn't exported, so patch it once there is an instance
  let uninstallHighlight: (() => void) | null = null;
  const uninstallJumps = around(MarkdownView.prototype as Record<string, any>, {
    setEphemeralState(oldMethod: (state: unknown) => void) {
      return function (this: MarkdownView, state: unknown) {
        const { editMode } = this as any;
        if (!uninstallHighlight && editMode?.setHighlight) {
          uninstallHighlight = around(Object.getPrototypeOf(editMode), {
            setHighlight(oldHighlight: (state: JumpState) => void) {
              return function (this: { view: MarkdownView }, jump: JumpState) {
                const file = this.view?.file;
                const baseline = file ? plugin.baselines.get(file.path) : undefined;
                const shown = baseline && plugin.getConfigForFile(file);
                return oldHighlight.call(this, shown ? toEditorState(baseline, jump) : jump);
              };
            },
          });
        }
        return oldMethod.call(this, state);
      };
    },
  });

  return () => {
    uninstallViewData();
    uninstallSetMode();
    uninstallJumps();
    uninstallHighlight?.();
  };
}
