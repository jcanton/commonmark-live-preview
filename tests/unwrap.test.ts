import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { unwrap } from "../src/unwrap.js";

function u(text: string): string {
  return unwrap(text.endsWith("\n") ? text : text + "\n");
}

// -----------------------------------------------------------------------
// Basic paragraphs
// -----------------------------------------------------------------------
describe("basic paragraphs", () => {
  it("unwraps a hard-wrapped paragraph into one line", () => {
    const input = "This is a long\nparagraph that has\nbeen hard-wrapped.\n";
    assert.equal(unwrap(input), "This is a long paragraph that has been hard-wrapped.\n");
  });

  it("preserves blank lines between paragraphs", () => {
    const input = "First paragraph\nstill first.\n\nSecond paragraph\nstill second.\n";
    const expected = "First paragraph still first.\n\nSecond paragraph still second.\n";
    assert.equal(unwrap(input), expected);
  });

  it("handles file with only a newline", () => {
    assert.equal(unwrap("\n"), "\n");
  });
});

// -----------------------------------------------------------------------
// Frontmatter
// -----------------------------------------------------------------------
describe("frontmatter", () => {
  it("unwraps body after frontmatter", () => {
    const input = "---\ntitle: Test\n---\n\nFirst line of\na paragraph.\n";
    assert.equal(unwrap(input), "---\ntitle: Test\n---\n\nFirst line of a paragraph.\n");
  });
});

// -----------------------------------------------------------------------
// Code blocks
// -----------------------------------------------------------------------
describe("code blocks", () => {
  it("preserves fenced code blocks (tildes)", () => {
    const input = "~~~\nCode here\nmore code\n~~~\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves code block with info string", () => {
    const input = "```python\ndef foo():\n    return 42\n```\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves indented code blocks", () => {
    const input = "    This is indented code\n    that should stay as-is.\n";
    assert.equal(unwrap(input), input);
  });

  it("does not treat indented text as code when preceded by paragraph", () => {
    // Indented code needs a blank line before it; if preceded by paragraph
    // text, it's a continuation. But our simple heuristic checks
    // paragraphBuffer === null, so this should work:
    const input = "Normal text.\n\n    Indented code.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Headings
// -----------------------------------------------------------------------
describe("headings", () => {
  it("ATX headings are never joined with adjacent text", () => {
    const input = "# Heading\n\nParagraph after\nheading.\n";
    const expected = "# Heading\n\nParagraph after heading.\n";
    assert.equal(unwrap(input), expected);
  });

  it("preserves setext heading underlines", () => {
    const input = "My Heading\n==========\n\nParagraph.\n";
    assert.equal(unwrap(input), input);
  });

  it("setext heading with --- is not confused with thematic break", () => {
    const input = "My Heading\n----------\n\nParagraph.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Lists
// -----------------------------------------------------------------------
describe("lists", () => {
  it("unwraps continuation lines in unordered list items", () => {
    const input = "- This is a list item\n  that continues on\n  the next line.\n";
    const expected = "- This is a list item that continues on the next line.\n";
    assert.equal(unwrap(input), expected);
  });

  it("unwraps continuation lines in ordered list items", () => {
    const input = "1. First item that is\n   quite long.\n2. Second item.\n";
    const expected = "1. First item that is quite long.\n2. Second item.\n";
    assert.equal(unwrap(input), expected);
  });

  it("preserves nested lists", () => {
    const input = "- Outer item\n  - Inner item that is\n    a continuation.\n";
    const result = unwrap(input);
    assert.ok(result.includes("- Outer item"));
    assert.ok(result.includes("  - Inner item that is a continuation."));
  });

  it("handles loose list items (blank line between items)", () => {
    const input = "- First item.\n\n- Second item.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Blockquotes
// -----------------------------------------------------------------------
describe("blockquotes", () => {
  it("unwraps paragraphs inside blockquotes", () => {
    const input = "> This is a blockquote\n> that spans multiple\n> lines.\n";
    const expected = "> This is a blockquote that spans multiple lines.\n";
    assert.equal(unwrap(input), expected);
  });

  it("preserves blank lines inside blockquotes", () => {
    const input = "> First paragraph.\n> \n> Second paragraph.\n";
    // After unwrap, should still have two paragraphs
    const result = unwrap(input);
    assert.ok(result.includes("> First paragraph."));
    assert.ok(result.includes("> Second paragraph."));
  });

  it("handles nested blockquotes", () => {
    const input = "> > Nested quote\n> > continues here.\n";
    const result = unwrap(input);
    assert.ok(result.includes("> > Nested quote continues here."));
  });

  it("handles callouts", () => {
    const input = "> [!note]\n> This is a callout\n> with wrapped text.\n";
    const result = unwrap(input);
    assert.ok(result.includes("> [!note]"));
    assert.ok(result.includes("> This is a callout with wrapped text."));
  });
});

// -----------------------------------------------------------------------
// Tables
// -----------------------------------------------------------------------
describe("tables", () => {
  it("does not join table rows with surrounding text", () => {
    const input = "Paragraph before.\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\nParagraph after.\n";
    const result = unwrap(input);
    assert.ok(result.includes("| A | B |"));
    assert.ok(result.includes("Paragraph before."));
    assert.ok(result.includes("Paragraph after."));
  });
});

// -----------------------------------------------------------------------
// Hard line breaks
// -----------------------------------------------------------------------
describe("hard line breaks", () => {
  it("preserves trailing backslash hard breaks", () => {
    const input = "Line one\\\nLine two.\n";
    const result = unwrap(input);
    // The backslash should prevent joining
    assert.ok(result.includes("Line one\\"));
    assert.ok(result.includes("Line two."));
  });

  it("preserves trailing two-space hard breaks", () => {
    const input = "Line one  \nLine two.\n";
    const result = unwrap(input);
    assert.ok(result.includes("Line one  "));
    assert.ok(result.includes("Line two."));
  });
});

// -----------------------------------------------------------------------
// Inline elements (wrap should not break them)
// -----------------------------------------------------------------------
// -----------------------------------------------------------------------
// Footnotes
// -----------------------------------------------------------------------
describe("footnotes", () => {
  it("unwraps footnote definition continuations", () => {
    const input = "[^1]: This is a footnote\n      that continues.\n";
    const expected = "[^1]: This is a footnote that continues.\n";
    assert.equal(unwrap(input), expected);
  });

});

// -----------------------------------------------------------------------
// Thematic breaks
// -----------------------------------------------------------------------
describe("thematic breaks", () => {
  it("preserves --- thematic break", () => {
    const input = "Paragraph one.\n\n---\n\nParagraph two.\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves *** thematic break", () => {
    const input = "Paragraph one.\n\n***\n\nParagraph two.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// HTML blocks
// -----------------------------------------------------------------------
describe("HTML blocks", () => {
  it("preserves HTML block content", () => {
    const input = "<div>\nThis should not be\njoined together.\n</div>\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves HTML comments", () => {
    const input = "<!-- This is a\nmultiline comment -->\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Mixed content
// -----------------------------------------------------------------------
describe("mixed content", () => {
  it("handles a complex document", () => {
    const input = [
      "---",
      "title: Test",
      "---",
      "",
      "# Introduction",
      "",
      "This is a paragraph that",
      "has been hard-wrapped at",
      "a short line width.",
      "",
      "- List item one that",
      "  continues here.",
      "- Item two.",
      "",
      "> A blockquote that",
      "> spans lines.",
      "",
      "```",
      "code stays",
      "exactly as is",
      "```",
      "",
      "| A | B |",
      "| - | - |",
      "| 1 | 2 |",
      "",
      "Final paragraph.",
      "",
    ].join("\n");

    const unwrapped = unwrap(input);

    // Paragraph joined
    assert.ok(unwrapped.includes("This is a paragraph that has been hard-wrapped at a short line width."));
    // List item joined
    assert.ok(unwrapped.includes("- List item one that continues here."));
    // Blockquote joined
    assert.ok(unwrapped.includes("> A blockquote that spans lines."));
    // Code preserved
    assert.ok(unwrapped.includes("code stays\nexactly as is"));
    // Table preserved
    assert.ok(unwrapped.includes("| A | B |"));
    // Heading preserved
    assert.ok(unwrapped.includes("# Introduction"));
    // Frontmatter preserved
    assert.ok(unwrapped.includes("title: Test"));
  });

});

// -----------------------------------------------------------------------
// Tab indentation
// -----------------------------------------------------------------------
describe("tab indentation", () => {
  it("unwraps a tab-indented nested list item correctly", () => {
    // Simulates what Obsidian produces when user presses Tab to indent a list item.
    // After unwrap, the tab is consumed as indentation; wrap normalizes to spaces.
    const input = "- Parent item.\n\t- Nested item that is long enough to wrap.\n";
    const result = unwrap(input);
    assert.ok(result.includes("- Parent item."), "Parent item preserved");
    // The nested item must NOT be joined onto the parent's line
    const lines = result.trimEnd().split("\n");
    assert.ok(lines.length >= 2, `Expected at least 2 lines, got ${lines.length}`);
    assert.equal(lines[0], "- Parent item.");
    // The nested item should be recognized as a sub-list
    assert.ok(lines[1].includes("- Nested item"), `Nested item on own line: "${lines[1]}"`);
  });

  it("handles tab-indented continuation lines in list items", () => {
    // A list item whose continuation uses a tab for indentation
    const input = "- Short item.\n\t- Nested item.\n- Another item.\n";
    const result = unwrap(input);
    const lines = result.trimEnd().split("\n");
    assert.equal(lines[0], "- Short item.");
    assert.ok(lines[1].includes("- Nested item."), `Expected nested marker on line 2, got: "${lines[1]}"`);
    assert.ok(lines[2].includes("- Another item."));
  });

  it("tab-indented continuation line is recognized and joined", () => {
    // A tab-indented continuation line under a list item should be
    // recognized as indented (tab = 4 columns >= content indent of 2)
    const input = "- Item.\n\tContinuation via tab.\n";
    const result = unwrap(input);
    // The tab is consumed as indentation; the continuation text is joined
    assert.ok(result.includes("- Item."), "Item preserved");
    assert.ok(result.includes("Continuation via tab."), "Continuation text preserved");
    // Should be joined into one list item
    const lines = result.trimEnd().split("\n");
    assert.equal(lines.length, 1, `Expected 1 line, got ${lines.length}: ${JSON.stringify(lines)}`);
  });
});

// -----------------------------------------------------------------------
// Windows line endings
// -----------------------------------------------------------------------
describe("line endings", () => {
  it("handles \\r\\n line endings", () => {
    const input = "Line one\r\nline two.\r\n\r\nParagraph two.\r\n";
    const result = unwrap(input);
    assert.equal(result, "Line one line two.\n\nParagraph two.\n");
  });
});

// -----------------------------------------------------------------------
// Unwrap idempotence: unwrap(unwrap(x)) === unwrap(x)
// -----------------------------------------------------------------------
describe("unwrap idempotence", () => {
  it("paragraph already on one line", () => {
    const input = "Already a single long line.\n";
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });

  it("complex document", () => {
    const input = [
      "---",
      "title: Test",
      "---",
      "",
      "# Heading",
      "",
      "A long paragraph already on one line.",
      "",
      "- List item one.",
      "- List item two.",
      "",
      "> A blockquote on one line.",
      "",
      "```",
      "code block",
      "```",
      "",
      "| A | B |",
      "| - | - |",
      "| 1 | 2 |",
      "",
    ].join("\n");
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });

  it("hard-wrapped input", () => {
    const input = "This is a paragraph\nthat has been hard-wrapped\nat a short line width.\n";
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });

  it("content with hard line breaks", () => {
    const input = "Line one\\\nLine two.\n\nLine three  \nLine four.\n";
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });
});

// -----------------------------------------------------------------------
// Mode-switch round-trip: unwrap(wrap(unwrap(x))) === unwrap(x)
// This simulates the reader-mode-and-back lifecycle:
//   load from disk → unwrap → editor;  save → wrap → this.data;
//   switch back → unwrap(this.data) → editor
// -----------------------------------------------------------------------
// -----------------------------------------------------------------------
// Whitespace preservation in wrap round-trips
// wrap() should not silently normalise whitespace that the user typed.
// These tests assert exact round-trip: unwrap(wrap(x)) === x  when x is
// already in unwrapped (editor) form.
// -----------------------------------------------------------------------
describe("whitespace preservation through wrap", () => {
  it("does not double-space when unwrapping a line with trailing space", () => {
    // A trailing space before a soft line break should not produce "  " at
    // the join point — the trailing space is meaningless in CommonMark.
    const input = "foo \nbar\n";
    assert.equal(unwrap(input), "foo bar\n");
  });

});

describe("math, comments and Templater code", () => {
  const verbatim = [
    ["a math block", "$$\nx = 1 % note\ny = 2\n$$\n"],
    ["math opened after text", "so $$x = 1\n+ 2$$ holds\n"],
    ["an Obsidian comment", "%%\nhidden\nmore\n%%\n"],
    ["Templater code with blank lines", "<%*\nlet a = 1; // one\n\n  - b\nlet b = 2;\n_%>\n"],
    ["math in a list item", "- item\n  $$\n  x\n  y\n  $$\n"],
    ["math in a blockquote", "> $$\n> x\n> y\n> $$\n"],
  ];
  for (const [name, input] of verbatim) {
    it(`leaves ${name} alone`, () => assert.equal(unwrap(input), input));
  }

  it("still joins the paragraphs around it", () => {
    assert.equal(unwrap("a\nb\n$$\nx\n$$\nc\nd\n"), "a b\n$$\nx\n$$\nc d\n");
  });

  it("joins lines with inline math, code and complete tags", () => {
    assert.equal(unwrap("a $$x$$ b\n`$$` c\n<% d %> e\nf\n"), "a $$x$$ b `$$` c <% d %> e f\n");
  });

  it("ignores an opening marker that is never closed", () => {
    assert.equal(unwrap("costs $$ a\nb\n\nc\nd\n"), "costs $$ a b\n\nc d\n");
  });

  it("doesn't end a span inside a code fence", () => {
    const input = "costs $$ a\n\n```sh\necho $$\nls\n```\n\nc\nd\n";
    assert.equal(unwrap(input), input.replace("c\nd", "c d"));
  });
});

describe("images on their own line", () => {
  it("keeps them apart from the text around them", () => {
    const input = "a\nb\n![[one.png|300]]\nc\nd\n![alt](two_(1).png)\n![[x.png]] ![[y.png]]\n";
    assert.equal(unwrap(input), input.replace("a\nb", "a b").replace("c\nd", "c d"));
  });

  it("does so in lists and callouts", () => {
    const input = "- a\n  ![[one.png]]\n\n> [!note] Title\n> ![[two.png]]\n> text\n";
    assert.equal(unwrap(input), input);
  });

  it("still joins images within text", () => {
    assert.equal(unwrap("see ![[one.png]]\nand ![[two.png]] here\n"), "see ![[one.png]] and ![[two.png]] here\n");
  });
});
