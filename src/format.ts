import { EditorView } from "@codemirror/view";
import { FileSystemAdapter, MarkdownView, Notice, Platform } from "obsidian";
import { around } from "monkey-around";
import type CommonMarkLivePreviewPlugin from "./main";
import { showFormatted } from "./normalize";

/** Apps started from the Dock don't get the shell's PATH. */
const EXTRA_PATHS = ["/opt/homebrew/bin", "/usr/local/bin", "~/.local/bin", "~/.local/share/nvim/mason/bin"];

/**
 * Run the formatter when the user saves with the save command (Cmd/Ctrl+S) or
 * vim's `:w`. Obsidian's own saves while typing don't format.
 */
export function formatOnManualSave(plugin: CommonMarkLivePreviewPlugin): () => void {
  const save = (): boolean => {
    const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
    if (view) void formatAndSave(plugin, view);
    return view !== null;
  };

  const command = (plugin.app as any).commands.commands["editor:save-file"];
  const uninstall = around(command, {
    checkCallback(oldMethod: any) {
      return function (this: unknown, checking: boolean) {
        return checking ? oldMethod.call(this, checking) : save();
      };
    },
  });

  // Obsidian's vim mode has no :w of its own
  const vim = (window as any).CodeMirrorAdapter?.Vim;
  vim?.defineEx("write", "w", save);

  return () => {
    uninstall();
    // A vim command can't be removed, so leave one that only saves
    vim?.defineEx("write", "w", () => void plugin.app.workspace.getActiveViewOfType(MarkdownView)?.save());
  };
}

async function formatAndSave(plugin: CommonMarkLivePreviewPlugin, view: MarkdownView): Promise<void> {
  const { file } = view;
  const { adapter } = plugin.app.vault;
  await view.save();

  const command = plugin.settings.formatter.trim();
  if (!command || !file || !Platform.isDesktopApp || !(adapter instanceof FileSystemAdapter)) return;
  if (view.getMode() !== "source") return;

  const disk = view.getViewData();
  let formatted: string;
  try {
    formatted = await run(command, disk, adapter.getFullPath(file.path), adapter.getBasePath());
  } catch (error) {
    new Notice(`Formatting failed: ${(error as Error).message}`);
    return;
  }
  // Leave it for the next save if the note changed while the formatter was running
  if (view.file !== file || view.getViewData() !== disk) return;
  if (!formatted || formatted === disk) return;

  showFormatted(plugin, (view.editor as any).cm as EditorView, file, formatted);
  await view.save();
}

/** Pipe `input` through `command`, with {file} replaced by the note's full path. */
function run(command: string, input: string, file: string, cwd: string): Promise<string> {
  const { spawn } = (window as any).require("child_process");
  const { env } = (window as any).process;
  const [program, ...args] = command.split(/\s+/).map((part) => part.replace("{file}", () => file));
  const paths = EXTRA_PATHS.map((path) => path.replace("~", () => env.HOME ?? "~"));
  const PATH = [env.PATH, ...paths].join(Platform.isWin ? ";" : ":");

  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { cwd, env: { ...env, PATH }, timeout: 10_000 });
    let output = "";
    let errors = "";
    child.stdout.setEncoding("utf8").on("data", (data: string) => (output += data));
    child.stderr.setEncoding("utf8").on("data", (data: string) => (errors += data));
    child.on("error", reject);
    child.on("close", (code: number | null) => {
      if (code === 0) resolve(output);
      else reject(new Error(errors.trim().split("\n")[0] || `${program} stopped with ${code ?? "a timeout"}`));
    });
    child.stdin.on("error", () => {}); // the program closed early, its exit code says why
    child.stdin.end(input);
  });
}
