import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildBaseline } from "../src/baseline.js";
import { toEditorState } from "../src/jump.js";
import { toEditor } from "../src/transform.js";

const DISK = "one\ntwo\n\n> a\n> b\n\n- x\n  - y\n    z\n\n## Target\n\nlast\nline\n";
const base = buildBaseline(DISK, toEditor(DISK, { listIndent: true }));
const lines = base.editor.split("\n");

function shown(text: string): string {
  const from = DISK.indexOf(text);
  const { match } = toEditorState(base, { match: { content: DISK, matches: [[from, from + text.length]] } });
  return match!.content.slice(...match!.matches[0]);
}

describe("toEditorState", () => {
  it("moves a heading's location to its line in the editor", () => {
    const line = DISK.split("\n").indexOf("## Target");
    const state = toEditorState(base, { line, startLoc: { line, col: 0 }, endLoc: { line, col: 9 } });
    const target = lines.indexOf("## Target");
    assert.deepEqual(state, { line: target, startLoc: { line: target, col: 0 }, endLoc: { line: target, col: 9 } });
  });

  it("keeps an open end", () => {
    assert.equal(toEditorState(base, { startLoc: { line: 0, col: 0 }, endLoc: null }).endLoc, null);
  });

  it("moves search results", () => {
    for (const text of ["two", "b", "y", "z", "Target", "last", "line"]) assert.equal(shown(text), text);
    assert.equal(shown("last\nline"), "last line");
  });

  it("leaves other state and results of an older text alone", () => {
    const state = { focus: true, match: { content: "old", matches: [[0, 1]] as [number, number][] } };
    assert.deepEqual(toEditorState(base, state), state);
  });
});
