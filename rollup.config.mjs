import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

const banner = `/*
Simple Editing Toolbar - bundled with rollup, intentionally NOT minified so it can be read and audited.
Source: see the plugin's repository.
*/`;

export default {
  // Let Rollup own the watch lifecycle; compile TypeScript before bundling.
  plugins: [{
    name: "compile-typescript",
    buildStart() {
      // Watch the whole source directory, including new/deleted files and declarations.
      for (const file of ["src", "tsconfig.json", "styles.css", "manifest.json"]) {
        this.addWatchFile(resolve(file));
      }
      rmSync(".build", { recursive: true, force: true });
      // Invoke the pinned local compiler directly, including on Windows.
      execFileSync(process.execPath, [
        resolve("node_modules/typescript/bin/tsc"), "--noEmitOnError",
      ], { stdio: "inherit" });
    },
  }],
  // Never watch the compiler output: writing it would trigger another build.
  watch: { exclude: ".build/**", buildDelay: 100 },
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
