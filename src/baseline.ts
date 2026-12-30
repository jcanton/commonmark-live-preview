/**
 * Remembers how a file looked on disk next to what the editor shows for it, so
 * saving can write back the original text for everything that wasn't edited.
 * The plugin never reformats: wrapping and indentation on disk belong to
 * whatever formatter or linter the user runs.
 */
export interface Baseline {
  /** The file's text as it is on disk. */
  disk: string;
  /** What the editor shows for it. */
  editor: string;
  /** For each line of `editor`, the disk lines it came from. Null if they couldn't be matched up. */
  groups: string[][] | null;
}

/** Above this many cells the line diff is skipped and the changed region is treated as new text. */
const MAX_DIFF_CELLS = 4_000_000;

export function buildBaseline(disk: string, editor: string): Baseline {
  return { disk, editor, groups: matchLines(disk, editor) };
}

/**
 * Work out which disk lines each editor line came from. Showing the editor form
 * only changes whitespace (soft wraps and indentation) and drops the ">" of joined
 * blockquote lines, so lines are matched by counting all other characters.
 */
function matchLines(disk: string, editor: string): string[][] | null {
  const diskLines = disk.split("\n");
  const editorLines = editor.split("\n");
  const groups: string[][] = [];
  let next = 0;

  for (const line of editorLines) {
    const wanted = solidLength(line);
    const group: string[] = [];
    if (wanted === 0) {
      // Blank lines map one to one
      if (next === diskLines.length) return null;
      group.push(diskLines[next++]);
    } else {
      let seen = 0;
      while (seen < wanted && next < diskLines.length) {
        const diskLine = diskLines[next++];
        seen += solidLength(diskLine);
        group.push(diskLine);
      }
      if (seen !== wanted) return null;
    }
    groups.push(group);
  }

  if (next !== diskLines.length || flatten(groups).join("\n") !== disk) return null;
  return groups;
}

/**
 * The disk text for the editor's current text. Lines that are unchanged since
 * the baseline keep their original disk lines, everything else is written as the
 * editor has it.
 */
export function mergeToDisk(base: Baseline, editor: string): Baseline {
  if (editor === base.editor) return base;

  const newLines = editor.split("\n");
  const oldGroups = base.groups;
  if (!oldGroups) return { disk: editor, editor, groups: newLines.map((line) => [line]) };

  const matches = matchingLines(base.editor.split("\n"), newLines);
  const groups = newLines.map((line, j) => {
    const i = matches.get(j);
    return i === undefined ? [line] : oldGroups[i];
  });

  return { disk: flatten(groups).join("\n"), editor, groups };
}

/** Which old line each unchanged new line was, as a map from new index to old index. */
export function matchingLines(oldLines: string[], newLines: string[]): Map<number, number> {
  const shortest = Math.min(oldLines.length, newLines.length);
  let prefix = 0;
  while (prefix < shortest && oldLines[prefix] === newLines[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < shortest - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix++;
  }

  const oldEnd = oldLines.length - suffix;
  const newEnd = newLines.length - suffix;
  const matches = commonLines(oldLines, prefix, oldEnd, newLines, prefix, newEnd);
  for (let i = 0; i < prefix; i++) matches.set(i, i);
  for (let i = 0; i < suffix; i++) matches.set(newEnd + i, oldEnd + i);
  return matches;
}

/** Longest common subsequence of two line ranges, as a map from new index to old index. */
function commonLines(
  oldLines: string[],
  oldStart: number,
  oldEnd: number,
  newLines: string[],
  newStart: number,
  newEnd: number
): Map<number, number> {
  const matches = new Map<number, number>();
  const rows = oldEnd - oldStart;
  const cols = newEnd - newStart;
  if (rows === 0 || cols === 0 || rows * cols > MAX_DIFF_CELLS) return matches;

  // length[i][j]: LCS length of oldLines[oldStart + i ..] and newLines[newStart + j ..]
  const width = cols + 1;
  const length = new Uint32Array((rows + 1) * width);
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      length[i * width + j] =
        oldLines[oldStart + i] === newLines[newStart + j]
          ? length[(i + 1) * width + j + 1] + 1
          : Math.max(length[(i + 1) * width + j], length[i * width + j + 1]);
    }
  }

  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (oldLines[oldStart + i] === newLines[newStart + j]) {
      matches.set(newStart + j, oldStart + i);
      i++;
      j++;
    } else if (length[(i + 1) * width + j] >= length[i * width + j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return matches;
}

export function solidLength(line: string): number {
  return line.replace(/[\s>]/g, "").length;
}

function flatten(groups: string[][]): string[] {
  const lines: string[] = [];
  for (const group of groups) {
    for (const line of group) lines.push(line);
  }
  return lines;
}
