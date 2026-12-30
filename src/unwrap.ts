/**
 * Unwrap logic.
 *
 * A pure function with no Obsidian dependency. It turns markdown that is
 * hard-wrapped on disk into the "one line per paragraph" form the editor shows.
 * It only ever changes whitespace.
 *
 * Design principle: match CommonMark soft-line-break semantics. A single
 * newline inside a paragraph is a soft break that renders as a space in HTML.
 * We join those soft breaks when showing a file (unwrap). Putting them back is
 * not our job, files are never reformatted.
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Normalize line endings to \n */
function normalizeEndings(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/** Check if a line is a blank line (empty or only whitespace). */
export function isBlank(line: string): boolean {
  return /^\s*$/.test(line);
}

/** ATX heading: 1-6 '#' followed by space (or end of line for empty heading). */
export function isATXHeading(line: string): boolean {
  return /^#{1,6}(\s|$)/.test(line);
}

/** Thematic break: 3+ of the same char (-, *, _) with optional spaces. */
export function isThematicBreak(line: string): boolean {
  return /^[ ]{0,3}([-*_])[ ]*(\1[ ]*){2,}$/.test(line);
}

/** Setext heading underline: one or more = or - (with up to 3 leading spaces). */
function isSetextUnderline(line: string): boolean {
  return /^[ ]{0,3}(=+|-+)\s*$/.test(line);
}

/** Code fence opening/closing: 3+ backticks or tildes. */
const CODE_FENCE_RE = /^[ ]{0,3}(`{3,}|~{3,})/;
export function codeFenceMarker(line: string): { char: string; count: number } | null {
  const m = CODE_FENCE_RE.exec(line);
  if (!m) return null;
  return { char: m[1][0], count: m[1].length };
}

/** Indented code block: 4+ spaces or a tab (only relevant at top level, not in lists). */
function isIndentedCode(line: string): boolean {
  return /^(    |\t)/.test(line);
}

/** Table row: contains a pipe character. Heuristic: starts with | or has | between content. */
function isTableRow(line: string): boolean {
  // A table separator row like |---|---| or a data row like | a | b |
  return /^\|/.test(line.trimStart()) || /\|/.test(line);
}

/** Table separator row: like |---|---| or ---|--- */
function isTableSeparator(line: string): boolean {
  return /^[ ]{0,3}\|?[ :-]*-{3,}[ :-]*(\|[ :-]*-{3,}[ :-]*)*\|?\s*$/.test(line);
}

/** Images or other embeds with a line of their own, which keep it although CommonMark would join it. */
function isImageLine(line: string): boolean {
  return /^\s*(!(\[\[[^\]]+\]\]|\[[^\]]*\]\([^()]*(\([^()]*\)[^()]*)*\))\s*)+$/.test(line);
}

/** Blockquote prefix: > optionally followed by space. */
const BLOCKQUOTE_RE = /^[ ]{0,3}>([ ]?)/;
function blockquotePrefix(line: string): { rest: string; prefix: string } | null {
  const m = BLOCKQUOTE_RE.exec(line);
  if (!m) return null;
  const prefixLen = m[0].length;
  return { rest: line.slice(prefixLen), prefix: line.slice(0, prefixLen) };
}

/** Unordered list marker: -, *, + followed by 1+ spaces. */
const UL_MARKER_RE = /^([ \t]{0,3})([-*+])([ \t]+)/;
/** Ordered list marker: digits followed by . or ) then 1+ spaces. */
const OL_MARKER_RE = /^([ \t]{0,3})(\d{1,9}[.)])([ \t]+)/;
/** Footnote definition: [^id]: */
const FOOTNOTE_RE = /^(\[\^[^\]]+\]:)([ \t]+)/;

interface ListMarkerInfo {
  /** Full prefix string (indent + marker + spaces) — the matched characters */
  fullPrefix: string;
  /** Column width of the full prefix (accounts for tabs) */
  contentIndent: number;
}

/** Compute the column width of a string, expanding tabs to tab stops. */
function columnWidth(s: string, tabSize: number = 4): number {
  let col = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\t") {
      col = Math.floor(col / tabSize + 1) * tabSize;
    } else {
      col++;
    }
  }
  return col;
}

function listMarker(line: string): ListMarkerInfo | null {
  let m = UL_MARKER_RE.exec(line);
  if (m) {
    const fullPrefix = m[0];
    return { fullPrefix, contentIndent: columnWidth(fullPrefix) };
  }
  m = OL_MARKER_RE.exec(line);
  if (m) {
    const fullPrefix = m[0];
    return { fullPrefix, contentIndent: columnWidth(fullPrefix) };
  }
  return null;
}

function footnoteMarker(line: string): ListMarkerInfo | null {
  const m = FOOTNOTE_RE.exec(line);
  if (!m) return null;
  const fullPrefix = m[0];
  return { fullPrefix, contentIndent: columnWidth(fullPrefix) };
}

/**
 * Check if a line is an HTML block start (simplified — CommonMark types 1-7).
 * We only need to detect the *start* to enter verbatim mode.
 */
function isHTMLBlockStart(line: string): boolean {
  const trimmed = line.trimStart();
  // Type 1: <pre, <script, <style, <textarea (case-insensitive)
  if (/^<(pre|script|style|textarea)[\s>]/i.test(trimmed)) return true;
  // Type 2: <!-- comment
  if (/^<!--/.test(trimmed)) return true;
  // Type 3: <?
  if (/^<\?/.test(trimmed)) return true;
  // Type 4: <!LETTER
  if (/^<![A-Z]/.test(trimmed)) return true;
  // Type 5: <![CDATA[
  if (/^<!\[CDATA\[/i.test(trimmed)) return true;
  // Type 6: Block-level HTML tags
  if (/^<\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:\s|\/?>|$)/i.test(trimmed)) return true;
  // Type 7: Open or closing tag alone on line (simplified)
  if (/^<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?\/?>\s*$/.test(trimmed)) return true;
  return false;
}

function isHTMLBlockEnd(line: string, startType: number): boolean {
  switch (startType) {
    case 1: return /<\/(pre|script|style|textarea)>/i.test(line);
    case 2: return /-->/.test(line);
    case 3: return /\?>/.test(line);
    case 4: return />/.test(line);
    case 5: return /\]\]>/.test(line);
    default: return isBlank(line);
  }
}

function htmlBlockType(line: string): number {
  const trimmed = line.trimStart();
  if (/^<(pre|script|style|textarea)[\s>]/i.test(trimmed)) return 1;
  if (/^<!--/.test(trimmed)) return 2;
  if (/^<\?/.test(trimmed)) return 3;
  if (/^<![A-Z]/.test(trimmed)) return 4;
  if (/^<!\[CDATA\[/i.test(trimmed)) return 5;
  if (/^<\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:\s|\/?>|$)/i.test(trimmed)) return 6;
  return 7;
}

/** Math, Obsidian comments and Templater code: joining their lines can change what they do. */
const SPANS = [
  ["$$", "$$"],
  ["%%", "%%"],
  ["<%", "%>"],
];

/** The marker that closes the span left open at the end of a line, or null. */
function openSpan(line: string): string | null {
  let rest = line.replace(/(`+)[^`]+\1/g, ""); // inline code
  for (;;) {
    let first: { start: number; open: string; close: string } | null = null;
    for (const [open, close] of SPANS) {
      const start = rest.indexOf(open);
      if (start >= 0 && (!first || start < first.start)) first = { start, open, close };
    }
    if (!first) return null;
    rest = rest.slice(first.start + first.open.length);
    const end = rest.indexOf(first.close);
    if (end < 0) return first.close;
    rest = rest.slice(end + first.close.length);
  }
}

/** Last line of the multi-line span that opens on lines[start], or -1 if there is none. */
export function spanEnd(lines: string[], start: number, end: number): number {
  let close = openSpan(lines[start]);
  for (let i = start + 1; close && i < end; i++) {
    // A marker inside a code block doesn't close anything
    if (close !== "%>" && codeFenceMarker(lines[i])) return -1;
    const at = lines[i].indexOf(close);
    if (at < 0) continue;
    close = openSpan(lines[i].slice(at + close.length));
    if (!close) return i;
  }
  return -1;
}

/**
 * Does the line end with a hard line break?
 * - Trailing backslash: `\` at end of line
 * - Two or more trailing spaces before the newline
 */
function hasHardBreak(line: string): boolean {
  return /\\\s*$/.test(line) || /  +$/.test(line);
}

/**
 * Check if `line` could be a lazy continuation of a blockquote — i.e.
 * it is a plain text line that doesn't start with `>` but could continue
 * a paragraph inside a blockquote per CommonMark laziness rules.
 * For our purposes, we don't support lazy continuation during unwrap
 * because it is ambiguous without a full parse. We require the `>` prefix.
 */

// ---------------------------------------------------------------------------
// Unwrap
// ---------------------------------------------------------------------------

/**
 * Join hard-wrapped lines within paragraphs into single lines.
 * Preserves all structural markdown elements verbatim.
 */
export function unwrap(text: string): string {
  text = normalizeEndings(text);
  const lines = text.split("\n");
  // Remove trailing empty element from final \n
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  const result: string[] = [];
  let i = 0;

  // --- Frontmatter ---
  if (lines.length > 0 && lines[0] === "---") {
    result.push(lines[0]);
    i = 1;
    while (i < lines.length) {
      result.push(lines[i]);
      if (lines[i] === "---" || lines[i] === "...") {
        i++;
        break;
      }
      i++;
    }
  }

  unwrapLines(lines, i, lines.length, result, null);

  return result.join("\n") + "\n";
}

/**
 * Core recursive unwrap processor.
 * Processes lines[start..end) and appends to result.
 * `containerPrefix` is a prefix to prepend to every output line (for blockquotes).
 */
function unwrapLines(
  lines: string[],
  start: number,
  end: number,
  result: string[],
  containerPrefix: string | null,
): void {
  let i = start;
  let paragraphBuffer: string | null = null;

  function flushParagraph(): void {
    if (paragraphBuffer !== null) {
      if (containerPrefix !== null) {
        result.push(containerPrefix + paragraphBuffer);
      } else {
        result.push(paragraphBuffer);
      }
      paragraphBuffer = null;
    }
  }

  function emitLine(line: string): void {
    flushParagraph();
    if (containerPrefix !== null) {
      result.push(containerPrefix + line);
    } else {
      result.push(line);
    }
  }

  // Track if we're in a table context
  let inTable = false;

  while (i < end) {
    const effective = lines[i];

    // --- Code fence ---
    const fence = codeFenceMarker(effective);
    if (fence) {
      flushParagraph();
      inTable = false;
      emitLine(effective);
      i++;
      // Consume until closing fence
      while (i < end) {
        const inner = lines[i];
        emitLine(inner);
        const closeFence = codeFenceMarker(inner);
        if (closeFence && closeFence.char === fence.char && closeFence.count >= fence.count && inner.trim() === inner.trimStart().slice(0, closeFence.count)) {
          // Closing fence: same char, at least same count, no info string
          if (/^[ ]{0,3}(`{3,}|~{3,})\s*$/.test(inner)) {
            i++;
            break;
          }
        }
        i++;
      }
      continue;
    }

    // --- Blank line ---
    if (isBlank(effective)) {
      flushParagraph();
      inTable = false;
      emitLine(effective);
      i++;
      continue;
    }

    // --- Math, comment or Templater code over several lines ---
    // Inside a blockquote or list item the recursion finds it
    if (!blockquotePrefix(effective) && !listMarker(effective) && !footnoteMarker(effective)) {
      const last = spanEnd(lines, i, end);
      if (last >= 0) {
        inTable = false;
        while (i <= last) emitLine(lines[i++]);
        continue;
      }
    }

    // --- Image on its own line ---
    if (isImageLine(effective)) {
      inTable = false;
      emitLine(effective);
      i++;
      continue;
    }

    // --- ATX heading ---
    if (isATXHeading(effective)) {
      flushParagraph();
      inTable = false;
      emitLine(effective);
      i++;
      continue;
    }

    // --- Thematic break ---
    // Must check before setext underline since --- could be either.
    // A thematic break needs a preceding blank line or start of doc,
    // but we check it structurally: if it matches thematic break pattern
    // and the previous output line is blank or doesn't exist, treat as
    // thematic break. Otherwise if previous line is text, it's setext.
    if (isThematicBreak(effective) && !inTable) {
      // Check if this could be a setext underline instead
      if (paragraphBuffer !== null && /^[ ]{0,3}-+\s*$/.test(effective)) {
        // This is a setext heading underline — emit the paragraph buffer
        // as the heading text, then the underline
        flushParagraph();
        emitLine(effective);
        i++;
        continue;
      }
      flushParagraph();
      emitLine(effective);
      i++;
      continue;
    }

    // --- Setext heading underline ---
    if (isSetextUnderline(effective) && paragraphBuffer !== null) {
      flushParagraph();
      emitLine(effective);
      inTable = false;
      i++;
      continue;
    }

    // --- Table ---
    if (isTableRow(effective)) {
      // If we have a paragraph buffer and the next line is a table separator,
      // the buffer is actually the table header
      if (paragraphBuffer !== null && !inTable) {
        // Check if the current line is a separator — if so, the buffer is a header
        if (isTableSeparator(effective)) {
          // paragraphBuffer is the header row
          flushParagraph();
          emitLine(effective);
          inTable = true;
          i++;
          continue;
        }
        // Or if the buffer itself looks like a table row and this is a separator
      }
      if (inTable || isTableSeparator(effective)) {
        flushParagraph();
        inTable = true;
        emitLine(effective);
        i++;
        continue;
      }
      // A line with | in it but not part of a table — could be paragraph text
      // containing a pipe. Check if it looks like a table: if the previous
      // line was a table row or if this line starts with |
      if (effective.trimStart().startsWith("|")) {
        flushParagraph();
        inTable = true;
        emitLine(effective);
        i++;
        continue;
      }
      // Fall through to paragraph handling — this is just text with a pipe
    } else {
      inTable = false;
    }

    // --- HTML block ---
    if (isHTMLBlockStart(effective)) {
      flushParagraph();
      inTable = false;
      const htype = htmlBlockType(effective);
      emitLine(effective);
      i++;
      if (htype <= 5) {
        // Types 1-5: consume until specific end condition
        while (i < end) {
          const inner = lines[i];
          emitLine(inner);
          if (isHTMLBlockEnd(inner, htype)) {
            i++;
            break;
          }
          i++;
        }
      } else {
        // Types 6-7: consume until blank line
        while (i < end) {
          const inner = lines[i];
          if (isBlank(inner)) break;
          emitLine(inner);
          i++;
        }
      }
      continue;
    }

    // --- Indented code block (not inside blockquotes — list context is handled
    //     by stripping indentation before recursion) ---
    if (containerPrefix === null && isIndentedCode(effective) && paragraphBuffer === null) {
      flushParagraph();
      inTable = false;
      emitLine(effective);
      i++;
      continue;
    }

    // --- Blockquote ---
    const bq = blockquotePrefix(effective);
    if (bq) {
      flushParagraph();
      inTable = false;
      // Collect all consecutive blockquote lines (with > prefix)
      const innerLines: string[] = [];
      const bqPrefixStr = normalizeBlockquotePrefix(effective);
      innerLines.push(bq.rest);
      i++;
      while (i < end) {
        const nextLine = lines[i];
        const nextBq = blockquotePrefix(nextLine);
        if (nextBq) {
          innerLines.push(nextBq.rest);
          i++;
        } else if (!isBlank(nextLine) && paragraphContinues(nextLine)) {
          // Lazy continuation: a non-blank line without > that continues
          // a paragraph inside the blockquote
          innerLines.push(nextLine);
          i++;
        } else {
          break;
        }
      }
      // Recursively unwrap the inner content
      const innerResult: string[] = [];
      unwrapLines(innerLines, 0, innerLines.length, innerResult, null);
      for (const innerLine of innerResult) {
        if (isBlank(innerLine)) {
          result.push(bqPrefixStr);
        } else {
          result.push(bqPrefixStr + innerLine);
        }
      }
      continue;
    }

    // --- List item ---
    const lm = listMarker(effective) || footnoteMarker(effective);
    if (lm) {
      flushParagraph();
      inTable = false;
      // Collect the list item content: first line after marker, then
      // continuation lines indented to contentIndent
      const firstLineContent = effective.slice(lm.fullPrefix.length);
      const innerLines: string[] = [firstLineContent];
      const indent = lm.contentIndent;
      i++;
      while (i < end) {
        const nextLine = lines[i];
        // Blank line might be part of the list item (loose list) or end it
        if (isBlank(nextLine)) {
          // Check if the line after the blank is still indented (loose list)
          if (i + 1 < end) {
            const afterBlank = lines[i + 1];
            if (afterBlank.length >= indent && /^\s+/.test(afterBlank) && getIndentLevel(afterBlank) >= indent) {
              innerLines.push(""); // blank line within list item
              i++;
              continue;
            }
          }
          break; // blank line ends the list item
        }
        // Check if this is a continuation line (indented enough)
        if (getIndentLevel(nextLine) >= indent) {
          innerLines.push(deindent(nextLine, indent));
          i++;
        } else if (!isBlank(nextLine) && paragraphContinues(nextLine) && !listMarker(nextLine) && !footnoteMarker(nextLine)) {
          // Lazy continuation
          innerLines.push(nextLine);
          i++;
        } else {
          break;
        }
      }
      // Recursively unwrap the inner content
      const innerResult: string[] = [];
      unwrapLines(innerLines, 0, innerLines.length, innerResult, null);
      // Emit: first line gets the marker prefix, rest get indent
      const indentStr = " ".repeat(indent);
      for (let j = 0; j < innerResult.length; j++) {
        if (j === 0) {
          emitLine(lm.fullPrefix + innerResult[j]);
        } else if (isBlank(innerResult[j])) {
          emitLine("");
        } else {
          emitLine(indentStr + innerResult[j]);
        }
      }
      continue;
    }

    // --- Callout header (inside blockquote recursion) ---
    if (isCalloutHeader(effective)) {
      flushParagraph();
      inTable = false;
      emitLine(effective);
      i++;
      continue;
    }

    // --- Paragraph text ---
    inTable = false;
    if (paragraphBuffer === null) {
      paragraphBuffer = effective;
    } else if (hasHardBreak(paragraphBuffer)) {
      // Previous line ended with a hard break — don't join
      flushParagraph();
      paragraphBuffer = effective;
    } else {
      // Join: append this line to the paragraph buffer with a space.
      // Trim trailing whitespace from the buffer first — a single trailing
      // space before a soft line break has no CommonMark meaning, and
      // keeping it would produce a double space at the join point.
      paragraphBuffer = paragraphBuffer.trimEnd() + " " + effective;
    }
    i++;
  }

  flushParagraph();
}

/**
 * Get the column width of leading whitespace, treating tabs as expanding
 * to the next tab stop (multiples of tabSize).
 */
function getIndentLevel(line: string, tabSize: number = 4): number {
  let col = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === " ") {
      col++;
    } else if (line[i] === "\t") {
      col = Math.floor(col / tabSize + 1) * tabSize;
    } else {
      break;
    }
  }
  return col;
}

/**
 * Strip up to `columns` columns of leading whitespace from a line.
 * Tab-aware: a tab expands to the next tab stop. Never consumes
 * non-whitespace characters. If the line has less indentation than
 * requested, all leading whitespace is stripped. If a tab overshoots
 * the target, the tab is consumed entirely (the overshoot was purely
 * serving as indentation, not content).
 */
function deindent(line: string, columns: number, tabSize: number = 4): string {
  let col = 0;
  let i = 0;
  while (i < line.length && col < columns) {
    if (line[i] === " ") {
      col++;
      i++;
    } else if (line[i] === "\t") {
      col = Math.floor(col / tabSize + 1) * tabSize;
      i++;
    } else {
      break; // non-whitespace
    }
  }
  return line.slice(i);
}

/** Normalize blockquote prefix to "> " */
function normalizeBlockquotePrefix(line: string): string {
  // We standardize to "> " as the prefix
  return "> ";
}

/** Obsidian callout header: [!type] optionally followed by title text. */
function isCalloutHeader(line: string): boolean {
  return /^\[![\w-]+\]/.test(line.trimStart());
}

/** Check if a line could be a lazy paragraph continuation (no structural markers). */
function paragraphContinues(line: string): boolean {
  if (isBlank(line)) return false;
  if (isATXHeading(line)) return false;
  if (isThematicBreak(line)) return false;
  if (isSetextUnderline(line)) return false;
  if (codeFenceMarker(line)) return false;
  if (isHTMLBlockStart(line)) return false;
  if (blockquotePrefix(line)) return false;
  if (listMarker(line)) return false;
  if (footnoteMarker(line)) return false;
  if (isCalloutHeader(line)) return false;
  return true;
}
