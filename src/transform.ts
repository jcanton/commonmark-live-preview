import { expandIndents } from "./indent";
import { unwrap } from "./unwrap";

export interface TransformConfig {
  listIndent: boolean;
}

/** Disk form -> what the editor shows. Only whitespace changes. */
export function toEditor(text: string, config: TransformConfig): string {
  let unwrapped = unwrap(text);
  // unwrap() always ends with a newline, the file may not
  if (!/[\r\n]$/.test(text)) unwrapped = unwrapped.slice(0, -1);
  return config.listIndent ? expandIndents(unwrapped) : unwrapped;
}
