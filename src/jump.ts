import type { Baseline } from "./baseline";
import { solidLength } from "./baseline";

/** A position as Obsidian's metadata cache has it. */
interface Loc {
  line: number;
  col: number;
}

/** The parts of a view's ephemeral state that say where to jump to. */
export interface JumpState {
  line?: number;
  startLoc?: Loc;
  endLoc?: Loc | null;
  match?: { content: string; matches: [number, number][] };
}

/**
 * Obsidian jumps to headings, blocks and search results by their position on
 * disk. Translate that to the position in the editor.
 */
export function toEditorState<T extends JumpState>(base: Baseline, state: T): T {
  const { startLoc, endLoc, line, match } = state;
  const result = { ...state };
  if (startLoc) result.startLoc = toEditorLoc(base, startLoc, true);
  if (endLoc) result.endLoc = toEditorLoc(base, endLoc, false);
  if (line !== undefined && line >= 0) result.line = toEditorLoc(base, { line, col: 0 }, false).line;
  if (match && match.content === base.disk) {
    const convert = (offset: number, isStart: boolean): number => {
      const before = base.disk.slice(0, offset).split("\n");
      const loc = toEditorLoc(base, { line: before.length - 1, col: before[before.length - 1].length }, isStart);
      const lines = base.editor.split("\n").slice(0, loc.line);
      return lines.reduce((sum, text) => sum + text.length + 1, loc.col);
    };
    result.match = {
      content: base.editor,
      matches: match.matches.map(([from, to]) => [convert(from, true), convert(to, false)]),
    };
  }
  return result;
}

function toEditorLoc(base: Baseline, loc: Loc, isStart: boolean): Loc {
  if (!base.groups) return loc;
  let first = 0;
  for (let line = 0; line < base.groups.length; line++) {
    const group = base.groups[line];
    if (loc.line >= first + group.length) {
      first += group.length;
      continue;
    }
    // Only whitespace and ">" differ, so count the other characters up to the position
    const above = group.slice(0, loc.line - first);
    const wanted = solidLength(above.join("") + group[loc.line - first].slice(0, loc.col));
    const text = base.editor.split("\n")[line];
    let col = 0;
    for (let seen = 0; seen < wanted; col++) seen += solidLength(text[col]);
    if (isStart && loc.col + wanted > 0) while (/\s/.test(text[col] ?? "")) col++;
    return { line, col };
  }
  return loc;
}
