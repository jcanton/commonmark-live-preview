# Hard Wrap view for Obsidian

Show Markdown files that are hard-wrapped on disk as soft-wrapped paragraphs in
Obsidian's editor, with nested lists that Live Preview draws correctly. The
plugin only changes what the editor shows. It never wraps or indents files
itself, that stays with your formatter (Prettier).

This is a fork of [alethiophile/obsidian-hard-wrap](https://github.com/alethiophile/obsidian-hard-wrap).
The original wraps files itself on every save. This version doesn't, so there's
only one tool deciding what files look like on disk.

## What it does

- **Unwrapped paragraphs:** paragraphs, blockquotes, list items, footnotes and
  callouts that are wrapped in the file show as single lines in the editor, so
  Obsidian's own wrapping isn't doubled by the file's.
- **4-space lists:** Obsidian's Live Preview mis-renders nested lists indented
  by fewer than 4 spaces (as Prettier writes them with `tabWidth: 2`: 2 under
  `- `, 3 under `1. `), and its Tab key always inserts 4. The editor shows 4
  spaces per level instead.

Only whitespace is changed, never the text.

## Saving

The plugin remembers how each file looked on disk next to what the editor shows
for it. On save:

- Lines you haven't touched are written back exactly as they were on disk.
- Lines you edited are written as the editor has them: a paragraph as a single
  long line, a new nested list item with 4 spaces.

Those edited lines stay that way until your formatter runs. Prettier is what
turns them into wrapped, compactly indented text again.

### With Format with Prettier

The [Format with Prettier](https://community.obsidian.md/plugins/format-with-prettier)
plugin formats the editor on save by replacing the whole document. This plugin
rewrites that replacement before it is applied:

- The formatted text becomes the file's disk text, so saving writes exactly what
  Prettier produced.
- The editor shows the unwrapped, 4-space form of it, applied as the smallest
  change from what the editor has. If Prettier changed nothing meaningful, the
  document isn't touched: no flashing, and the cursor and scroll position stay.
- Undo reverts the whole format in one step.

Use your normal Prettier settings (for example `proseWrap: "always"`,
`printWidth: 80`, `tabWidth: 2`). Nothing in this plugin needs to match them.

## Configuration

In Settings > Hard Wrap (list indent):

| Setting                               | Default | Description                       |
|---------------------------------------|---------|-----------------------------------|
| Show hard-wrapped text unwrapped      | on      | Master toggle                     |
| Show compact list indents as 4 spaces | on      | See [4-space lists](#what-it-does) |

Per-file opt-out: add `hard-wrap: false` to the file's frontmatter.

## How it works

The plugin monkey-patches `MarkdownView.prototype` using
[monkey-around](https://github.com/pjeby/monkey-around):

- **On load** (`setViewData`): the text goes through `unwrap` and the list indent
  expansion before reaching the editor. The original text and the converted text
  are stored as the file's baseline, with a mapping from each editor line to the
  disk lines it came from.
- **On save** (`getViewData`): the editor's text is compared with the baseline
  line by line. Unchanged lines map back to their original disk lines, changed
  lines are written as they are. Obsidian also calls `getViewData` for change
  detection and for merging external changes, which needs a stable answer, so
  an unedited editor returns the disk text unchanged.
- **On mode switch** (`setMode`): when switching back to source mode, `this.data`
  is converted back to the editor form. Obsidian's `setMode` bypasses
  `setViewData` and feeds `this.data` directly to the editor.

A CodeMirror transaction filter handles whole-document replacements that didn't
come from the user (formatters), as described above.

## What gets unwrapped

The transform follows CommonMark soft-line-break semantics. Anything a markdown
renderer would join into a single paragraph is joined:

- Plain paragraphs
- Blockquote content (including nested blockquotes)
- List item content (unordered, ordered, nested)
- Footnote definitions
- Callout body text

Everything else passes through verbatim: frontmatter, fenced and indented code
blocks, headings, tables, thematic breaks, HTML blocks and callout headers.
Hard line breaks (trailing `\` or two trailing spaces) are preserved.

List indentation is only changed for lists outside blockquotes and callouts, and
not at all in documents indented with tabs.

## Build

Requires Node.js >= 18.

```sh
npm install
npm run build        # production build → main.js
npm run dev          # watch mode (rebuilds on change)
npm test             # run unit tests
```

The build uses esbuild. Output is a single `main.js` (CommonJS). The
`obsidian` package and `@codemirror/*` are externals (provided by
Obsidian at runtime). `monkey-around` is bundled.

## Known limitations

- **Search**: Obsidian indexes on-disk (hard-wrapped) content. A search
  for a phrase that spans a wrap boundary won't match.
- **Edited lines stay unformatted on disk** until your formatter runs, so a file
  you edited and autosaved without running Prettier has long lines and 4-space
  indents in the edited places.
- **Unmatched baselines**: if the editor text can't be matched to the disk text
  line by line (this shouldn't happen, since only whitespace differs), edited
  files are saved exactly as the editor shows them.
- Lists inside blockquotes and callouts keep the indentation they have on disk,
  so Live Preview may still mis-render them if it's under 4 spaces.

## Note on code authorship

This plugin and its documentation were substantially created using AI. They have
been tested and reviewed by the human author.
