# Simple Editing Toolbar

A small, **offline**, **English-only** editing toolbar for [Obsidian](https://obsidian.md): a Word-like bar with
formatting buttons above (or next to) the editor, so that Markdown formatting does not require memorising hotkeys.

![Demo of the toolbar](editing-toolbar-demo.gif)

This is a reduced fork of [Editing Toolbar](https://github.com/PKM-er/obsidian-editing-toolbar) by Cuman, frozen at
its release **2.4.16** (which in turn is based on [cMenu](https://github.com/chetachiezikeuzor/cMenu-Plugin)).
Later upstream features are intentionally excluded, except for the independently implemented standalone Format Brush.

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
- **Format Brush:** copy the formatting from selected text (or from the format around the cursor), then select
  other text to apply it repeatedly. Click the paintbrush again, press Escape, or use the middle/right mouse
  button to stop. With no detectable source format, the brush uses the last supported toolbar formatting action.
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
| Format Brush | Copies a recognised format (e.g. bold, italic, highlight, colour, heading or list) without copying the source text |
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
- The Format Brush uses a local, allow-listed formatting descriptor in memory; it does not copy text to the
  clipboard, store note contents or replay arbitrary commands. It applies one recognised format at a time.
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

### Development mode

For live development, clone the repository directly into your test vault's
`.obsidian/plugins/simple-editing-toolbar/` directory, just like other Obsidian plugins.
Install the pinned dependencies and run:

```sh
npm ci --ignore-scripts
npm run dev
```

Rollup's native watch mode builds `main.js` immediately and rebuilds it when the TypeScript
sources, TypeScript configuration, stylesheet or manifest change. No separate watcher or copying
script is needed. Compilation errors leave the previous bundle intact; fix the error to continue.
Stop watching with Ctrl+C.

Enable the plugin in Obsidian. If you already use a development hot-reload mechanism, it can pick up the generated
files; otherwise reload the plugin (disable and re-enable it) or reload Obsidian after a successful build.
The watcher itself does not install or require a hot-reload plugin. If you develop outside the vault,
copy the installation files manually after building.

### Why Rollup?

TypeScript emits separate JavaScript modules; Rollup combines them into the single CommonJS `main.js` used by Obsidian.
It is a build-time tool only, leaving the Obsidian-provided API as the sole runtime import. Keeping the bundler lets us
retain the modular TypeScript sources, the three-file installation and a readable, unminified build.


### Creating a release

The [release workflow](.github/workflows/release.yml) automatically creates a version tag and a
draft release whenever a push to `master` contains a manifest version that has not yet been tagged.

1. For a new version, update `manifest.json`, `package.json` and `package-lock.json`, and
   add its minimum supported Obsidian version to `versions.json`.
2. Commit and merge the changes into `master`. GitHub Actions checks the versions, installs the
   locked dependencies with lifecycle scripts disabled, runs `npm run build` and verifies all
   three installation files.
3. Only after a successful build, the workflow creates the matching version tag (e.g. `1.0.3`)
   on GitHub and attaches `main.js`, `manifest.json` and `styles.css` to a draft release.
4. Review the draft under **Releases**, then publish it when ready.

Subsequent pushes with an already tagged version do not create another release or move the tag.
The traditional method of manually pushing a version tag (with no leading `v`) also works.
If release creation failed after the tag was created, rerun the workflow for the tagged
commit. If only some files were uploaded, the workflow reports an incomplete draft instead
of treating it as a successful release. Review the incomplete draft and, if appropriate,
delete only that draft (keep the tag). Then rerun the failed workflow or use GitHub CLI
(for example, `gh workflow run release.yml --ref 1.0.3`).

No generated files need to be committed, and no personal access token or additional
repository secret is needed by the workflow. The GitHub-provided token creates the tag
and draft release in the same run.

### Toolbar regression test

With Chromium installed locally, run:

```sh
npm run test:toolbar
```

Set `CHROME_BIN` to your Chromium/Chrome executable if it is not named `chromium`.
The test runs the compiled toolbar and its stylesheet in a headless browser with a minimal mocked Obsidian API.
It checks all three styles, submenu and colour palette interaction, the overflow row, fixed/following positioning,
and Format Brush selection, application, cancellation and migration
without adding a dependency to the plugin or requiring an Obsidian vault. It does not replace testing inside Obsidian.

## Credits and licence

Licensed under the Mozilla Public License 2.0, see [LICENSE](LICENSE). (Upstream's `package.json` mentions MIT, but
the licence file shipped with the code is MPL 2.0, so that is what this fork follows.)

Credits to Cuman (Editing Toolbar), Chetachi Ezikeuzor (cMenu) and the
[Enhanced Editing](https://github.com/obsidian-canzi/Enhanced-editing) plugin, from which some formatting commands
originate.
