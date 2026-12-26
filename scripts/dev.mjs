// Development watcher using the existing production build and Node's built-in APIs.
import { spawn } from "node:child_process";
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  renameSync, rmSync, watch,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
if (args.length > 1 || args[0]?.startsWith("-")) {
  console.error("Usage: npm run dev -- [path-to-vault-plugin-directory]");
  process.exit(1);
}

const readManifest = (dir) => JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const pluginId = readManifest(root).id;
const destination = args[0] ? resolve(args[0]) : root;

function checkDestination() {
  if (destination === root) return;
  if (basename(destination) !== pluginId) {
    throw new Error(`Destination must be the "${pluginId}" plugin directory.`);
  }
  const manifest = join(destination, "manifest.json");
  if (existsSync(manifest) && readManifest(destination).id !== pluginId) {
    throw new Error("Destination belongs to a different Obsidian plugin; refusing to overwrite it.");
  }
}

checkDestination();
mkdirSync(destination, { recursive: true });
const separateDestination = realpathSync(destination) !== realpathSync(root);

// Only these installation artifacts are deployed. In particular, data.json
// (the user's Obsidian plugin settings) is never read or written.
function deploy() {
  if (!separateDestination) return;
  checkDestination();
  if (readManifest(root).id !== pluginId) {
    throw new Error("Plugin ID changed; restart dev mode before deploying.");
  }
  // Stage all three files first, then publish main.js last, so a reload watcher
  // sees the accompanying files first. A unique temporary directory prevents
  // collisions with other files and is cleaned up even if a copy fails.
  const files = ["styles.css", "manifest.json", "main.js"];
  const staging = mkdtempSync(join(destination, ".toolbar-dev-"));
  try {
    for (const file of files) copyFileSync(join(root, file), join(staging, file));
    for (const file of files) renameSync(join(staging, file), join(destination, file));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

let timer;
let running = false;
let pending = false;
let stopping = false;
const watchers = [];

function schedule() {
  if (stopping) return;
  pending = true;
  clearTimeout(timer);
  timer = setTimeout(() => void rebuild(), 150);
}

function runBuild() {
  return new Promise((resolveBuild) => {
    // npm_execpath points to npm-cli.js, including on Windows. Calling it via
    // Node avoids a shell and works with paths containing spaces.
    const npm = process.env.npm_execpath;
    const child = npm
      ? spawn(process.execPath, [npm, "run", "build"], { cwd: root, stdio: "inherit" })
      : spawn("npm", ["run", "build"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
    child.once("error", (error) => {
      console.error(error.message);
      resolveBuild(false);
    });
    child.once("close", (code) => resolveBuild(code === 0));
  });
}

async function rebuild() {
  if (stopping || running || !pending) return;
  pending = false;
  running = true;
  try {
    console.log("[dev] Rebuilding...");
    if (await runBuild()) {
      if (!stopping && !pending) {
        deploy();
        console.log(`[dev] Build ready: ${destination}`);
      }
    } else if (!stopping) {
      console.error("[dev] Build failed; waiting for further edits.");
    }
  } catch (error) {
    console.error("[dev]", error.message);
  } finally {
    running = false;
    // Edits that arrived during compilation are not lost or built concurrently.
    if (pending && !stopping) schedule();
  }
}

function stop(code = 0) {
  stopping = true;
  clearTimeout(timer);
  for (const watcher of watchers) watcher.close();
  process.exitCode = code;
}

function addWatcher(path, options, callback) {
  const watcher = watch(path, options, callback);
  watchers.push(watcher);
  watcher.on("error", (error) => {
    console.error("[dev] Watcher error:", error.message);
    stop(1);
  });
}

process.once("SIGINT", () => stop());
process.once("SIGTERM", () => stop());

try {
  addWatcher(join(root, "src"), { recursive: true }, schedule);
  const rootInputs = new Set(["styles.css", "manifest.json", "tsconfig.json", "rollup.config.mjs", "package.json"]);
  // Watch the containing directory rather than individual files: editors
  // often save by renaming a temporary file over the original.
  addWatcher(root, {}, (_event, filename) => {
    if (filename == null || rootInputs.has(filename.toString())) schedule();
  });
  console.log(`[dev] Watching source files. Output: ${destination} (Ctrl+C to stop)`);
  pending = true;
  await rebuild();
} catch (error) {
  console.error("[dev]", error.message);
  stop(1);
}
