# Simple Editing Toolbar

A small, **offline**, **English-only** editing toolbar for [Obsidian](https://obsidian.md): a Word-like bar with
formatting buttons above (or next to) the editor, so that Markdown formatting does not require memorising hotkeys.

![Demo of the toolbar](editing-toolbar-demo.gif)

This is a reduced fork of [Editing Toolbar](https://github.com/PKM-er/obsidian-editing-toolbar) by Cuman, frozen at
its release **2.4.16** (which in turn is based on [cMenu](https://github.com/chetachiezikeuzor/cMenu-Plugin)).
Everything that was added upstream after 2.4.16 is intentionally not part of this plugin.

## What is different from upstream

- **No network access.** The plugin contains no code that contacts any server, loads remote resources or opens
  links. It needs no internet connection.
- **English only.** The translation layer and all other languages were removed.
- **Minimal dependencies.** No runtime dependencies: `main.js` contains only the plugin's own code. Three
  build-time dependencies (`typescript`, `rollup`, the `obsidian` type definitions). Versions are pinned and locked.
- **Readable build.** `main.js` is bundled but not minified, so it can be audited.
- **Own plugin id** (`simple-editing-toolbar`), so Obsidian never offers the upstream plugin as an "update".
- **Current Obsidian API**, strict TypeScript, and custom SVG icons are sanitised before they are displayed.
- The colour picker library was replaced by Obsidian's native colour picker.

## Features

- Toolbar position: **top** of the editor, **fixed** (floating at the bottom) or **following** the text selection.
- Three looks: default, tiny, glass. Optional auto-hide for the top toolbar.
- Any Obsidian command can be added to the toolbar; commands can be renamed, reordered with move buttons, grouped
  in submenus, separated by dividers and given another icon (built-in icons or your own SVG).
- Click a grouped command to open its compact submenu. Click outside, press Escape or choose a command to close it.
- Font colour and background colour palettes (click the arrow; click the main colour icon to reuse the last colour)
  with five custom colours each, and "format brushes" that apply a
  colour (or clear the formatting) on every new selection until switched off with the middle or right mouse button.
- A status bar button (desktop and tablets; phones have no status bar) to show/hide the toolbar, add a command,
  refresh the toolbar and adjust its position.
- In the top position, when the toolbar is wider than the editor, the remaining buttons move to a second row
  behind a "more" button.

### Built-in commands

| Command | What it does |
| --- | --- |
| Header 1–6, Remove header level (``Ctrl/Cmd+` ``) | Sets or removes the heading level of the current line |
| Toggle underline / superscript / subscript | Wraps the selection in `<u>`, `<sup>`, `<sub>` |
| Toggle left / right / center / justify | Wraps the selection in `<p align="...">` or `<center>` |
| Toggle codeblock, Toggle hrline | Inserts a fenced code block or a `---` divider |
| Change font color, Change background color | Wraps the selection in `<font color>` / `<span style="background:...">` |
| Format Eraser | Removes Markdown/HTML formatting from the selection |
| indent / unindent list, undo, redo, copy, cut, paste | Editor actions as toolbar buttons |
| Fullscreen focus mode (`Ctrl/Cmd+Shift+F11`) | Shows the editor area in fullscreen |
| Workplace fullscreen (`Ctrl/Cmd+F11`) | Hides both sidebars and the ribbon |

The names in the table are descriptive; the exact command names in the command palette differ slightly.

Obsidian's own editor commands (bold, italics, lists, links, tables, ...) are also offered as toolbar-friendly
variants that return the focus to the editor.

## Privacy

- No telemetry, no update checks, no remote assets.
- The clipboard is only read or written when you run the copy, cut or paste command.
- Settings are stored only in the plugin's `data.json` inside your vault.
- A few undocumented Obsidian internals are used because no public API exists for them: running and listing
  commands, reading the hotkey of a toolbar command for its tooltip, opening the plugin's settings tab, cursor
  coordinates and the editor element for the "following" toolbar, the editor's list indent/unindent helpers,
  and showing/hiding the ribbon in workspace fullscreen. None of this data leaves the application.
- Custom SVG icons are reduced to plain shapes before they are displayed; a damaged settings file falls back to
  defaults value by value.

## Installation

The plugin is not in the community plugin list. Install it manually:

1. Download `main.js`, `manifest.json` and `styles.css` from a release of this repository, or build them yourself.
2. Copy the three files to `<your vault>/.obsidian/plugins/simple-editing-toolbar/`.
3. Enable **Simple Editing Toolbar** under *Settings → Community plugins*.

Do not enable this plugin and the original Editing Toolbar at the same time; they use the same element names.

To take over the settings of the original plugin, copy its `data.json` into the new plugin folder. Command ids are
migrated automatically.

## Building

Requires Node.js 22.22 or newer (tested with Node.js 24).

```sh
npm ci --ignore-scripts
npm run build
```

`npm run build` compiles the TypeScript sources with `tsc` and bundles them with rollup into `main.js`.

### Toolbar regression test

With Chromium installed locally, run:

```sh
npm run test:toolbar
```

Set `CHROME_BIN` to your Chromium/Chrome executable if it is not named `chromium`.
The test runs the compiled toolbar and its stylesheet in a headless browser with a minimal mocked Obsidian API.
It checks all three styles, submenu and colour palette interaction, the overflow row, and fixed/following positioning
without adding a dependency to the plugin or requiring an Obsidian vault. It does not replace testing inside Obsidian.

## Credits and licence

Licensed under the Mozilla Public License 2.0, see [LICENSE](LICENSE). (Upstream's `package.json` mentions MIT, but
the licence file shipped with the code is MPL 2.0, so that is what this fork follows.)

Credits to Cuman (Editing Toolbar), Chetachi Ezikeuzor (cMenu) and the
[Enhanced Editing](https://github.com/obsidian-canzi/Enhanced-editing) plugin, from which some formatting commands
originate.
