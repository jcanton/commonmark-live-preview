import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { lineChanges } from "../src/changes.js";

function apply(text: string, changes: ReturnType<typeof lineChanges>): string {
  for (const { from, to, insert } of [...changes].reverse()) text = text.slice(0, from) + insert + text.slice(to);
  return text;
}

describe("lineChanges", () => {
  const texts = ["", "a", "a\n", "a\nb\nc\n", "a\nB\nc", "x\na\nc\n", "\n\na\n", "c\nb\na\n", "a\n😀 b\n", "a\n😁 b\n"];
  for (const before of texts) {
    for (const after of texts) {
      it(`turns ${JSON.stringify(before)} into ${JSON.stringify(after)}`, () => {
        assert.equal(apply(before, lineChanges(before, after)), after);
      });
    }
  }

  it("leaves the lines between two changes alone", () => {
    assert.deepEqual(lineChanges("* a\ntext\n* b\n", "- a\ntext\n- b\n"), [
      { from: 0, to: 1, insert: "-" },
      { from: 9, to: 10, insert: "-" },
    ]);
  });
});
