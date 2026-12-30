import { Annotation, EditorState, Transaction } from "@codemirror/state";
import type { Extension, TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { MarkdownView, editorInfoField } from "obsidian";
import { buildBaseline } from "./baseline";
import { lineChanges } from "./changes";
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
 * converted to the editor form and applied to the lines that differ from what the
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

    if (!tr.docChanged || plugin.isSettingText) return tr;

    const oldDoc = tr.startState.doc;
    let replacesAll = false;
    tr.changes.iterChanges((fromA, toA) => {
      if (fromA === 0 && toA === oldDoc.length) replacesAll = true;
    });
    if (!replacesAll) return tr;

    const view = tr.startState.field(editorInfoField, false);
    if (!(view instanceof MarkdownView) || !plugin.baselines.has(view)) return tr;

    const formatted = tr.newDoc.toString();
    const normalized = toEditor(formatted, plugin.settings);
    if (normalized === formatted) return tr;

    // The formatter's text is what belongs on disk. The editor shows the normalized form of it.
    plugin.baselines.set(view, buildBaseline(formatted, normalized));

    ignoreCursorMoves = true;
    setTimeout(() => {
      ignoreCursorMoves = false;
      // If the editor text didn't change, nothing else would trigger a save
      view.requestSave();
    }, 0);

    return [
      {
        changes: lineChanges(oldDoc.toString(), normalized),
        effects: tr.effects,
        annotations: ownChange.of(true),
      },
    ];
  });
}

/**
 * Show a formatter's output for a file. The text itself is remembered as the
 * file's disk text, the editor gets the editor form of it.
 */
export function showFormatted(plugin: CommonMarkLivePreviewPlugin, view: MarkdownView, formatted: string): void {
  const editor = (view.editor as any).cm as EditorView;
  const shown = plugin.baselines.has(view);
  const text = shown ? toEditor(formatted, plugin.settings) : formatted;
  if (shown) plugin.baselines.set(view, buildBaseline(formatted, text));
  editor.dispatch({
    changes: lineChanges(editor.state.doc.toString(), text),
    annotations: ownChange.of(true),
  });
}
