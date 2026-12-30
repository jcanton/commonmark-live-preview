import { codeFenceMarker, isATXHeading, isBlank, isThematicBreak, spanEnd } from "./unwrap";

/**
 * List indentation, for display only.
 *
 * CommonMark nests a list item under its parent's content, so a nested item is
 * indented by the parent's marker width (2 under "- ", 3 under "1. "). Obsidian's
 * Live Preview only draws nested lists correctly with 4 spaces per level, and its Tab key always inserts
 * 4. So the editor shows 4 spaces per level (more if the parent marker is wider
 * than that). The file on disk is never written with this form by the plugin
 * unless the lines were edited, see baseline.ts.
 *
 * Only leading whitespace is rewritten. Lists inside blockquotes and
 * documents indented with tabs are left alone.
 */

/** List marker at the start of a line whose indentation was already removed. */
const MARKER_RE = /^([-*+]|\d{1,9}[.)])([ \t]+|$)/;

/** Spaces per level in the editor form. */
const EDITOR_INDENT = 4;

interface Item {
  /** Column where the item's content starts, in the source text. */
  srcContent: number;
  /** Indentation of the item's marker, in the output text. */
  dstIndent: number;
  /** Width of the marker and the spaces after it. */
  markerWidth: number;
}

/** Disk form -> editor form. */
export function expandIndents(text: string): string {
  const normalized = text.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const result: string[] = [];
  const stack: Item[] = [];
  let i = 0;

  // --- Frontmatter ---
  if (lines[0] === "---") {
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

  let prevBlank = true;
  let inIndentedCode = false;
  let fence: { char: string; count: number; delta: number } | null = null;
  let span = { end: -1, delta: 0 };

  for (; i < lines.length; i++) {
    const line = lines[i];

    // --- Inside math, a comment or Templater code: shift every line like the first ---
    if (i <= span.end) {
      result.push(shiftLine(line, span.delta));
      prevBlank = false;
      continue;
    }

    // --- Inside a fenced code block: shift every line like the opening fence ---
    if (fence) {
      result.push(shiftLine(line, fence.delta));
      const trimmed = line.trim();
      if (trimmed.length >= fence.count && trimmed === fence.char.repeat(trimmed.length)) {
        fence = null;
        prevBlank = false;
      }
      continue;
    }

    if (isBlank(line)) {
      result.push(line);
      prevBlank = true;
      continue;
    }

    if (/^ *\t/.test(line)) return normalized; // tab indentation: don't guess

    const indent = line.length - line.trimStart().length;
    const body = line.slice(indent);
    const marker = !isThematicBreak(body) ? MARKER_RE.exec(body) : null;
    const blockStart =
      isATXHeading(body) || isThematicBreak(body) || codeFenceMarker(body) !== null || body.startsWith(">");

    // --- Lazy paragraph continuation: belongs to the innermost paragraph ---
    const top = stack[stack.length - 1];
    if (!prevBlank && !marker && !blockStart && top && indent < top.srcContent) {
      result.push(line);
      span = { end: spanEnd(lines, i, lines.length), delta: 0 };
      continue;
    }

    while (stack.length > 0 && indent < stack[stack.length - 1].srcContent) {
      stack.pop();
    }

    // --- Top-level indented code block ---
    if (stack.length === 0 && indent >= 4 && (prevBlank || inIndentedCode)) {
      inIndentedCode = true;
      result.push(line);
      prevBlank = false;
      continue;
    }
    inIndentedCode = false;

    const parent = stack[stack.length - 1];

    if (marker) {
      const spaces = marker[2].length;
      const markerWidth = marker[1].length + (spaces === 0 || spaces > 4 ? 1 : spaces);
      const dstIndent = parent
        ? parent.dstIndent + Math.max(EDITOR_INDENT, parent.markerWidth)
        : indent;
      result.push(" ".repeat(dstIndent) + body);
      span = { end: spanEnd(lines, i, lines.length), delta: dstIndent - indent };
      stack.push({ srcContent: indent + markerWidth, dstIndent, markerWidth });
    } else {
      // Content belonging to the enclosing item keeps its offset from the item's content column.
      const dstIndent = parent ? parent.dstIndent + parent.markerWidth + (indent - parent.srcContent) : indent;
      result.push(" ".repeat(dstIndent) + body);
      const opening = codeFenceMarker(body);
      if (opening) fence = { ...opening, delta: dstIndent - indent };
      else span = { end: spanEnd(lines, i, lines.length), delta: dstIndent - indent };
    }
    prevBlank = false;
  }

  return result.join("\n");
}

/** Move a line by `delta` columns, without touching blank lines or eating non-space characters. */
function shiftLine(line: string, delta: number): string {
  if (delta === 0 || isBlank(line)) return line;
  if (delta > 0) return " ".repeat(delta) + line;
  let strip = 0;
  while (strip < -delta && line[strip] === " ") strip++;
  return line.slice(strip);
}
