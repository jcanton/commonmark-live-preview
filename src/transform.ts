import { collapseIndents, expandIndents } from "./indent";
import { unwrap, wrap } from "./wrap";

export interface TransformConfig {
  columns: number;
  listIndent: boolean;
}

/** Disk form -> what the editor shows. */
export function toEditor(text: string, config: TransformConfig): string {
  const unwrapped = unwrap(text);
  return config.listIndent ? expandIndents(unwrapped) : unwrapped;
}

/** What the editor shows -> disk form. */
export function toDisk(text: string, config: TransformConfig): string {
  return wrap(config.listIndent ? collapseIndents(text) : text, config.columns);
}
