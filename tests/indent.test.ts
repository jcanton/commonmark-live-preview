import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { collapseIndents, expandIndents } from "../src/indent.js";
import { unwrap, wrap } from "../src/wrap.js";

// Disk form: children indented by the parent's marker width (2 for "- ", 3 for "1. ").
// Editor form: children indented by 4 spaces per level, which Obsidian renders correctly.

describe("expandIndents (disk -> editor)", () => {
  it("expands nested bullets from 2 to 4 spaces per level", () => {
    const disk = "- a\n  - b\n    - c\n";
    const editor = "- a\n    - b\n        - c\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("expands children of numbered items from 3 to 4 spaces", () => {
    const disk = "1. a\n   - b\n     - c\n";
    const editor = "1. a\n    - b\n        - c\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("uses the marker width for wider numbers", () => {
    const disk = "10. a\n    - b\n";
    assert.equal(expandIndents(disk), "10. a\n    - b\n");
  });

  it("keeps children of 3-digit numbers inside the item", () => {
    const disk = "100. a\n     - b\n";
    assert.equal(expandIndents(disk), "100. a\n     - b\n");
  });

  it("handles siblings and returning to a shallower level", () => {
    const disk = "- a\n  - b\n  - c\n    - d\n- e\n  - f\n";
    const editor = "- a\n    - b\n    - c\n        - d\n- e\n    - f\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("handles mixed ordered and unordered nesting", () => {
    const disk = "- a\n  1. b\n     - c\n";
    const editor = "- a\n    1. b\n        - c\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("normalises disk files that already use 4 spaces", () => {
    const editor = "- a\n    - b\n";
    assert.equal(expandIndents(editor), editor);
  });

  it("is idempotent", () => {
    const disk = "- a\n  - b\n1. x\n   - y\n";
    const once = expandIndents(disk);
    assert.equal(expandIndents(once), once);
  });

  it("shifts hard-break continuation lines with their item", () => {
    const disk = "- a\\\n  more\n  - b\\\n    more b\n";
    const editor = "- a\\\n  more\n    - b\\\n      more b\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("shifts paragraphs inside list items after a blank line", () => {
    const disk = "- a\n\n  second paragraph\n\n  - b\n\n    para of b\n";
    const editor = "- a\n\n  second paragraph\n\n    - b\n\n      para of b\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("shifts fenced code blocks inside list items", () => {
    const disk = "- a\n  - b\n\n    ```\n    code\n      indented\n    ```\n";
    const editor = "- a\n    - b\n\n      ```\n      code\n        indented\n      ```\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("does not treat list-looking lines in a fence as items", () => {
    const disk = "- a\n  ```\n  - not a list\n    - nor this\n  ```\n  - b\n";
    const editor = "- a\n  ```\n  - not a list\n    - nor this\n  ```\n    - b\n";
    assert.equal(expandIndents(disk), editor);
  });

  it("leaves top-level fences and code untouched", () => {
    const text = "```\n- a\n  - b\n```\n\n    - indented code\n      - more\n";
    assert.equal(expandIndents(text), text);
  });

  it("leaves frontmatter untouched", () => {
    const text = "---\nlist:\n  - a\n  - b\n---\n\n- x\n  - y\n";
    const expected = "---\nlist:\n  - a\n  - b\n---\n\n- x\n    - y\n";
    assert.equal(expandIndents(text), expected);
  });

  it("leaves prose, headings and tables untouched", () => {
    const text = "# Title\n\nSome text\n\n| a | b |\n|---|---|\n| 1 | 2 |\n";
    assert.equal(expandIndents(text), text);
  });

  it("does not treat thematic breaks or emphasis as list markers", () => {
    const text = "- a\n\n---\n\n*emphasis* text\n\n- - -\n";
    assert.equal(expandIndents(text), text);
  });

  it("leaves lazy continuation lines alone", () => {
    const text = "- a\nlazy continuation\n  - b\n";
    assert.equal(expandIndents(text), "- a\nlazy continuation\n    - b\n");
  });

  it("ends the list at a heading", () => {
    const text = "- a\n# Heading\n  - not a child\n";
    assert.equal(expandIndents(text), text);
  });

  it("shifts blockquotes inside list items", () => {
    const disk = "- a\n  > quote\n";
    assert.equal(expandIndents(disk), "- a\n  > quote\n");
    const nested = "- a\n  - b\n    > quote\n";
    assert.equal(expandIndents(nested), "- a\n    - b\n      > quote\n");
  });

  it("does not touch lists inside blockquotes", () => {
    const text = "> - a\n>   - b\n";
    assert.equal(expandIndents(text), text);
  });

  it("returns documents containing tab indentation unchanged", () => {
    const text = "- a\n\t- b\n  - c\n";
    assert.equal(expandIndents(text), text);
  });

  it("preserves a missing trailing newline", () => {
    assert.equal(expandIndents("- a\n  - b"), "- a\n    - b");
  });

  it("handles empty input", () => {
    assert.equal(expandIndents(""), "");
  });
});

describe("collapseIndents (editor -> disk)", () => {
  it("collapses nested bullets from 4 to 2 spaces per level", () => {
    const editor = "- a\n    - b\n        - c\n";
    assert.equal(collapseIndents(editor), "- a\n  - b\n    - c\n");
  });

  it("collapses children of numbered items to 3 spaces", () => {
    const editor = "1. a\n    - b\n        - c\n";
    assert.equal(collapseIndents(editor), "1. a\n   - b\n     - c\n");
  });

  it("round-trips canonical disk text", () => {
    const disk =
      "- a\n  - b\n    - c\n- d\n\n1. x\n   - y\n\n10. p\n    - q\n\n  \n" +
      "- k\n\n  para\n\n  ```\n  code\n  ```\n";
    assert.equal(collapseIndents(expandIndents(disk)), disk);
  });

  it("round-trips editor text", () => {
    const editor = "- a\n    - b\n        - c\n1. x\n    - y\n";
    assert.equal(expandIndents(collapseIndents(editor)), editor);
  });

  it("returns documents containing tab indentation unchanged", () => {
    const text = "- a\n\t- b\n";
    assert.equal(collapseIndents(text), text);
  });
});

describe("combined with unwrap and wrap", () => {
  it("loads a hard-wrapped nested list into the 4-space editor form", () => {
    const disk =
      "- First item that is long\n  and continues here\n  - Child that\n    wraps too\n";
    const editor = expandIndents(unwrap(disk));
    assert.equal(
      editor,
      "- First item that is long and continues here\n    - Child that wraps too\n",
    );
  });

  it("saves the 4-space editor form as a wrapped 2-space list", () => {
    const editor =
      "- First item that is long and continues here\n    - Child that wraps too\n";
    const disk = wrap(collapseIndents(editor), 23);
    assert.equal(
      disk,
      "- First item that is\n  long and continues\n  here\n  - Child that wraps\n    too\n",
    );
  });

  it("round-trips a wrapped numbered list", () => {
    const disk =
      "1. First item that is long\n   and continues here\n   - Child item that is\n     also wrapped\n";
    const editor = expandIndents(unwrap(disk));
    assert.equal(wrap(collapseIndents(editor), 26), disk);
  });
});
