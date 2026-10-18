import { expandIndents } from "./indent";
import { unwrap } from "./unwrap";

export interface TransformConfig {
  listIndent: boolean;
}

/** Disk form -> what the editor shows. Only whitespace changes. */
export function toEditor(text: string, config: TransformConfig): string {
  const unwrapped = unwrap(text);
  return config.listIndent ? expandIndents(unwrapped) : unwrapped;
}
