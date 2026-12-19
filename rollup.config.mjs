import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// The only runtime dependency. It is resolved by hand to its ES module build so that no
// resolver/commonjs plugins are needed.
const sortableEntry = require.resolve("sortablejs/modular/sortable.esm.js");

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
  external: ["obsidian"],
  plugins: [
    {
      name: "resolve-sortablejs",
      resolveId(source) {
        return source === "sortablejs" ? sortableEntry : null;
      },
    },
  ],
};
