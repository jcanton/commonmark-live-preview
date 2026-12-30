import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildBaseline, mergeToDisk } from "../src/baseline.js";
import { toEditor } from "../src/transform.js";

const config = { listIndent: true };

const DISK =
  "# Title\n\n" +
  "A paragraph that was wrapped\nby a formatter at some width.\n\n" +
  "- item one\n  - child that is\n    wrapped as well\n- item two\n\n" +
  "Last paragraph.\n";

function baselineFor(disk: string) {
  return buildBaseline(disk, toEditor(disk, config));
}

describe("buildBaseline", () => {
  it("matches every editor line to the disk lines it came from", () => {
    const base = baselineFor(DISK);
    assert.ok(base.groups);
    assert.equal(base.groups!.length, base.editor.split("\n").length);
    assert.deepEqual(base.groups![2], ["A paragraph that was wrapped", "by a formatter at some width."]);
    assert.deepEqual(base.groups![5], ["  - child that is", "    wrapped as well"]);
  });

  it("copes with a missing trailing newline", () => {
    const base = baselineFor("one\ntwo\n\nthree");
    assert.equal(base.disk, "one\ntwo\n\nthree");
    assert.equal(base.editor, "one two\n\nthree");
    assert.ok(base.groups);
  });

  it("matches wrapped blockquotes, whose markers are dropped when lines are joined", () => {
    const base = baselineFor("> a\n> b\n>\n> > c\n> > d\n");
    assert.deepEqual(base.groups, [["> a", "> b"], [">"], ["> > c", "> > d"], [""]]);
  });

  it("gives up cleanly when the lines can't be matched", () => {
    const base = buildBaseline("a b c\n", "totally different\n");
    assert.equal(base.groups, null);
  });
});

describe("mergeToDisk", () => {
  it("returns the original disk text when nothing changed", () => {
    const base = baselineFor(DISK);
    assert.equal(mergeToDisk(base, base.editor).disk, DISK);
  });

  it("keeps untouched lines exactly as they were on disk", () => {
    const base = baselineFor(DISK);
    const edited = base.editor.replace("Last paragraph.", "Last paragraph, edited.");
    const merged = mergeToDisk(base, edited);
    assert.equal(merged.disk, DISK.replace("Last paragraph.", "Last paragraph, edited."));
  });

  it("keeps untouched lines without a trailing newline and next to wrapped quotes", () => {
    const disk = "> [!note] Title\n> a\n> b\n\none\ntwo\n\n- x\n  - y\n\nlast";
    const base = baselineFor(disk);
    assert.equal(mergeToDisk(base, base.editor.replace("last", "LAST")).disk, disk.replace("last", "LAST"));
  });

  it("writes an edited paragraph as a single line without wrapping it", () => {
    const base = baselineFor(DISK);
    const edited = base.editor.replace("wrapped by a formatter", "rewrapped by a formatter");
    const merged = mergeToDisk(base, edited);
    assert.ok(merged.disk.includes("A paragraph that was rewrapped by a formatter at some width.\n"));
    assert.ok(merged.disk.includes("- item one\n  - child that is\n    wrapped as well\n- item two\n"));
  });

  it("writes new lines as the editor has them, including 4-space list indents", () => {
    const base = baselineFor(DISK);
    const edited = base.editor.replace("- item two\n", "- item two\n    - new child\n");
    const merged = mergeToDisk(base, edited);
    assert.ok(merged.disk.includes("- item two\n    - new child\n"));
    assert.ok(merged.disk.includes("  - child that is\n    wrapped as well\n"));
  });

  it("drops deleted lines", () => {
    const base = baselineFor(DISK);
    const edited = base.editor.replace("# Title\n\n", "");
    assert.equal(mergeToDisk(base, edited).disk, DISK.replace("# Title\n\n", ""));
  });

  it("keeps working after repeated edits", () => {
    let base = baselineFor(DISK);
    base = mergeToDisk(base, base.editor.replace("Last paragraph.", "Changed."));
    base = mergeToDisk(base, base.editor.replace("# Title", "# New title"));
    assert.equal(base.disk, DISK.replace("Last paragraph.", "Changed.").replace("# Title", "# New title"));
  });

  it("matches repeated identical lines by position", () => {
    const disk = "- a\n  more a\n\n- a\n  other a\n";
    const base = baselineFor(disk);
    const edited = base.editor.replace("- a more a", "- a more a!");
    assert.equal(mergeToDisk(base, edited).disk, "- a more a!\n\n- a\n  other a\n");
  });

  it("writes the editor text as is when the baseline has no line matching", () => {
    const base = buildBaseline("a b c\n", "totally different\n");
    const merged = mergeToDisk(base, "totally different!\n");
    assert.equal(merged.disk, "totally different!\n");
  });

  it("is stable: merging the same editor text twice gives the same result", () => {
    const base = baselineFor(DISK);
    const edited = base.editor.replace("Last paragraph.", "Changed.");
    const once = mergeToDisk(base, edited);
    assert.equal(mergeToDisk(once, edited).disk, once.disk);
  });
});
