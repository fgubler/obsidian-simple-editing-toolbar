// Uses the existing build-time Rollup and a locally installed Chromium, not an npm browser dependency.
import { rollup } from "rollup";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "toolbar-test-"));
try {
  const bundle = await rollup({
    input: "tests/toolbar-browser.mjs",
    plugins: [{
      name: "mock-obsidian",
      resolveId(id) {
        if (id === "obsidian") return resolve("tests/obsidian-stub.mjs");
        return null;
      },
    }],
  });
  const { output } = await bundle.generate({ format: "iife" });
  await bundle.close();
  const css = readFileSync("styles.css", "utf8");
  const html = `<!doctype html><html><head><meta charset="utf-8">
<style>
:root{--background-primary:#fff;--background-secondary:#f5f5f5;--background-modifier-border:#bbb;--background-modifier-hover:#eee;--text-normal:#222;--text-muted:#555;--interactive-accent:#7161ef;--radius-s:4px;--radius-m:6px}
body{margin:0;font:14px system-ui}
.mod-root{position:relative;width:100%;height:800px}
.markdown-source-view{position:relative;display:flex;flex-direction:column;width:900px;height:720px}
button{display:flex;padding:15px;box-shadow:0 0 2px #999;font:inherit}
button svg{width:24px;height:24px}
${css}
</style></head><body><div class="mod-vertical mod-root"><div id="view"><div class="markdown-source-view"><p>Editor contents</p></div></div></div><pre id="result">Test not run</pre>
<script src="test.js"></script></body></html>`;
  const path = join(dir, "test.html");
  writeFileSync(path, html);
  writeFileSync(join(dir, "test.js"), output[0].code);
  const chromium = process.env.CHROME_BIN || "chromium";
  const result = spawnSync(chromium, [
    "--headless", ...(process.env.CHROME_NO_SANDBOX === "1" ? ["--no-sandbox"] : []), "--disable-gpu", "--disable-dev-shm-usage",
    "--no-first-run", "--disable-background-networking", "--disable-component-update",
    "--window-size=1200,900", `--user-data-dir=${join(dir, "profile")}`,
    "--dump-dom", pathToFileURL(path).href,
  ], { encoding: "utf8", timeout: 40000, maxBuffer: 8 * 1024 * 1024 });
  const report = result.stdout?.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
  if (result.error || result.status !== 0 || !result.stdout?.includes('data-result="pass"')) {
    console.error(report || result.error || result.stderr || "Browser returned no report");
    process.exitCode = 1;
  } else console.log(report);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
