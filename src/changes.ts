import { matchingLines } from "./baseline";

export interface Change {
  from: number;
  to: number;
  insert: string;
}

/**
 * Turn one text into another by changing only the lines that differ, so the
 * cursor and scroll position stay put everywhere else.
 */
export function lineChanges(before: string, after: string): Change[] {
  const oldLines = splitLines(before);
  const newLines = splitLines(after);
  const matches = matchingLines(oldLines, newLines);
  const changes: Change[] = [];
  let i = 0;
  let j = 0;
  let offset = 0;

  while (i < oldLines.length || j < newLines.length) {
    let inserted = "";
    while (j < newLines.length && !matches.has(j)) inserted += newLines[j++];
    const end = matches.get(j) ?? oldLines.length;
    const removed = oldLines.slice(i, end).join("");
    const change = smallestChange(removed, inserted);
    if (change) changes.push({ from: offset + change.from, to: offset + change.to, insert: change.insert });
    offset += removed.length + (oldLines[end]?.length ?? 0);
    i = end + 1;
    j++;
  }
  return changes;
}

/** Lines with their newline. */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

/** Replace only the part between the common start and end of two texts. */
function smallestChange(before: string, after: string): Change | null {
  if (before === after) return null;

  let start = 0;
  const shortest = Math.min(before.length, after.length);
  while (start < shortest && before[start] === after[start]) start++;
  if (start > 0 && isHighSurrogate(before.charCodeAt(start - 1))) start--;

  let end = 0;
  while (end < shortest - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  if (end > 0 && isLowSurrogate(before.charCodeAt(before.length - end))) end--;

  return { from: start, to: before.length - end, insert: after.slice(start, after.length - end) };
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}
