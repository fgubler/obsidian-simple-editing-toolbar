const banner = `/*
Simple Editing Toolbar - bundled with rollup, intentionally NOT minified so it can be read and audited.
Source: see the plugin's repository.
*/`;

export default {
  // TypeScript is compiled by `tsc` into .build/ first (see "build" script).
  input: ".build/plugin/main.js",
  output: {
    file: "main.js",
    format: "cjs",
    exports: "default",
    banner,
  },
  // The plugin has no runtime dependencies: only the API provided by Obsidian itself is imported.
  external: ["obsidian"],
};
