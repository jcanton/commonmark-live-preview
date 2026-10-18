import { Annotation, EditorState, Transaction } from "@codemirror/state";
import type { Extension, TransactionSpec } from "@codemirror/state";
import { MarkdownView, editorInfoField } from "obsidian";
import { buildBaseline } from "./baseline";
import type CommonMarkLivePreviewPlugin from "./main";
import { toEditor } from "./transform";

const ownChange = Annotation.define<boolean>();

/**
 * Keep the editor in the editor form when something else replaces the whole
 * document, such as a format-on-save plugin calling `editor.setValue` with text
 * that is wrapped and compactly indented. Without this the editor shows that
 * text as is, with its soft wraps and 2-space lists, until the next reload or
 * mode switch.
 *
 * The replacement is rewritten before it is applied: the formatted text is
 * converted to the editor form and applied as the smallest change from what the
 * editor has now. The formatted text itself is remembered as the file's disk
 * text, so saving writes exactly what the formatter produced. If the formatter
 * changed nothing that matters, the document isn't touched at all, so there is
 * no re-render, the cursor and scroll position stay put, and undo reverts the
 * whole format in one step.
 *
 * Typing and pasting are not touched, only whole-document replacements that
 * didn't come from the user.
 */
export function normalizeReplacedDocument(plugin: CommonMarkLivePreviewPlugin): Extension {
  // Set while a formatter is expected to follow its `setValue` with `setCursor`.
  let ignoreCursorMoves = false;

  return EditorState.transactionFilter.of((tr): Transaction | readonly TransactionSpec[] => {
    if (tr.annotation(ownChange) || tr.annotation(Transaction.userEvent)) return tr;

    // A formatter sets the cursor using line and column in its own output,
    // which doesn't match the normalized text.
    if (ignoreCursorMoves && !tr.docChanged && tr.selection) return [];

    if (!tr.docChanged) return tr;

    const oldDoc = tr.startState.doc;
    let replacesAll = false;
    tr.changes.iterChanges((fromA, toA) => {
      if (fromA === 0 && toA === oldDoc.length) replacesAll = true;
    });
    if (!replacesAll) return tr;

    const file = tr.startState.field(editorInfoField, false)?.file ?? null;
    const config = plugin.getConfigForFile(file);
    if (!file || !config) return tr;

    const formatted = tr.newDoc.toString();
    let normalized = toEditor(formatted, config);
    if (!formatted.endsWith("\n") && normalized.endsWith("\n")) normalized = normalized.slice(0, -1);
    if (normalized === formatted) return tr;

    // The formatter's text is what belongs on disk. The editor shows the normalized form of it.
    plugin.baselines.set(file.path, buildBaseline(formatted, normalized));

    ignoreCursorMoves = true;
    setTimeout(() => {
      ignoreCursorMoves = false;
      // If the editor text didn't change, nothing else would trigger a save
      const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
      if (view?.file?.path === file.path) view.requestSave();
    }, 0);

    return [
      {
        changes: smallestChange(oldDoc.toString(), normalized) ?? undefined,
        effects: tr.effects,
        annotations: ownChange.of(true),
      },
    ];
  });
}

/** Replace only the part between the common start and end of two texts. */
function smallestChange(before: string, after: string): { from: number; to: number; insert: string } | null {
  if (before === after) return null;

  let start = 0;
  const shortest = Math.min(before.length, after.length);
  while (start < shortest && before[start] === after[start]) start++;
  if (start > 0 && isHighSurrogate(before.charCodeAt(start - 1))) start--;

  let end = 0;
  while (end < shortest - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  if (end > 0 && isLowSurrogate(before.charCodeAt(before.length - end))) end--;

  return { from: start, to: before.length - end, insert: after.slice(start, after.length - end) };
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}
