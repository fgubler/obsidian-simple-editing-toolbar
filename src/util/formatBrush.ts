import type { Editor } from "obsidian";
import { isSafeColor } from "./util";

/** In-memory, allow-listed formatting only. Never store the source text or an executable command. */
type SimpleFormat =
  | "bold" | "bold-italic" | "italic" | "strikethrough" | "highlight" | "code"
  | "underline" | "superscript" | "subscript" | "center" | "left" | "right" | "justify"
  | "blockquote" | "bullet-list" | "numbered-list" | "checklist";

export type BrushFormat =
  | { kind: SimpleFormat }
  | { kind: "font-color" | "background-color"; color: string }
  | { kind: "heading"; level: number }
  | { kind: "callout"; callout: string };

// Bound markup recognition work even for unusually long pasted lines or selections.
const MAX_SCAN_LENGTH = 16_384;
const SAFE_CALLOUT = /^[a-z0-9-]{1,32}$/i;

type InlineMatch = { format: BrushFormat; start: number; end: number; body: string };
type Rule = { pattern: RegExp; format: (match: RegExpMatchArray) => BrushFormat | null; bodyIndex?: number };
const simpleRule = (pattern: RegExp, kind: SimpleFormat): Rule => ({ pattern, format: () => ({ kind }) });

// Match only known, paired delimiters. No arbitrary HTML, CSS, links or
// metadata from a source selection are ever copied into the target note.
const INLINE_RULES: Rule[] = [
  simpleRule(/(?<!\*)\*\*\*([^*\n]+)\*\*\*(?!\*)/g, "bold-italic"),
  simpleRule(/(?<![\w_])___([^_\n]+)___(?![\w_])/g, "bold-italic"),
  simpleRule(/(?<!\*)\*\*([^*\n]+)\*\*(?!\*)/g, "bold"),
  simpleRule(/(?<![\w_])__([^_\n]+)__(?![\w_])/g, "bold"),
  simpleRule(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "italic"),
  simpleRule(/(?<![\w_])_([^_\n]+)_(?![\w_])/g, "italic"),
  simpleRule(/(?<!~)~~([^~\n]+)~~(?!~)/g, "strikethrough"),
  simpleRule(/(?<!=)==([^=\n]+)==(?!=)/g, "highlight"),
  { pattern: /(?<!`)(`+)(?!`)([^\n]+?)(?<!`)\1(?!`)/g, bodyIndex: 2, format: () => ({ kind: "code" }) },
  simpleRule(/<u>([^\n]+?)<\/u>/gi, "underline"),
  simpleRule(/<sup>([^\n]+?)<\/sup>/gi, "superscript"),
  simpleRule(/<sub>([^\n]+?)<\/sub>/gi, "subscript"),
  simpleRule(/<center>([\s\S]+?)<\/center>/gi, "center"),
  simpleRule(/<p align="left">([\s\S]+?)<\/p>/gi, "left"),
  simpleRule(/<p align="right">([\s\S]+?)<\/p>/gi, "right"),
  simpleRule(/<p align="justify">([\s\S]+?)<\/p>/gi, "justify"),
  {
    pattern: /<font\s+color\s*=\s*(["'])([^"'<>]+)\1\s*>([\s\S]+?)<\/font>/gi,
    bodyIndex: 3,
    format: (m) => isSafeColor(m[2].trim()) ? { kind: "font-color", color: m[2].trim() } : null,
  },
  {
    pattern: /<(span|mark)\s+style\s*=\s*(["'])\s*background(?:-color)?\s*:\s*([^"'<>;]+?)\s*;?\s*\2\s*>([\s\S]+?)<\/\1>/gi,
    bodyIndex: 4,
    format: (m) => isSafeColor(m[3].trim()) ? { kind: "background-color", color: m[3].trim() } : null,
  },
];

function inlineMatches(text: string): InlineMatch[] {
  if (text.length > MAX_SCAN_LENGTH) return [];
  const ranges: InlineMatch[] = [];
  for (const rule of INLINE_RULES) {
    for (const match of text.matchAll(rule.pattern)) {
      const format = rule.format(match);
      const start = match.index;
      // An escaped Markdown delimiter is literal text, not formatting.
      let escapes = 0;
      for (let i = start - 1; i >= 0 && text[i] === "\\"; i--) escapes++;
      if (!format || escapes % 2) continue;
      const body = match[rule.bodyIndex ?? 1];
      if (!body.trim()) continue;
      ranges.push({ format, start, end: start + match[0].length, body });
    }
  }
  return ranges;
}

function wholeInlineFormat(text: string): InlineMatch | undefined {
  return inlineMatches(text).find((m) => m.start === 0 && m.end === text.length);
}

function blockFormat(text: string): BrushFormat | null {
  const heading = text.match(/^ {0,3}(#{1,6})[ \t]+\S/);
  if (heading) return { kind: "heading", level: heading[1].length };
  const callout = text.match(/^ {0,3}>\s*\[!([a-z0-9-]{1,32})\]/i);
  if (callout) return { kind: "callout", callout: callout[1].toLowerCase() };
  if (/^ {0,3}>[ \t]?/.test(text)) return { kind: "blockquote" };
  if (/^\s*[-+*] \[[ xX]\] /.test(text)) return { kind: "checklist" };
  if (/^\s*[-+*] /.test(text)) return { kind: "bullet-list" };
  if (/^\s*\d+[.)] /.test(text)) return { kind: "numbered-list" };
  return null;
}

function surroundingInlineFormats(editor: Editor): InlineMatch[] {
  const from = editor.getCursor("from");
  const to = editor.getCursor("to");
  if (from.line !== to.line) return [];
  const empty = from.ch === to.ch;
  return inlineMatches(editor.getLine(from.line)).filter(({ start, end }) =>
    empty ? start < from.ch && end > to.ch : start <= from.ch && end >= to.ch
  ).sort((a, b) =>
    Number(b.format.kind === "code") - Number(a.format.kind === "code") ||
    (a.end - a.start) - (b.end - b.start));
}

/** Copy a selected format, or the nearest enclosing format in Live Preview / source mode. */
export function detectBrushFormat(editor: Editor): BrushFormat | null {
  const selection = editor.getSelection().trim();
  const surrounding = surroundingInlineFormats(editor)[0];
  if (surrounding?.format.kind === "code") return surrounding.format;
  const exact = wholeInlineFormat(selection);
  if (exact) return exact.format;
  if (surrounding) return surrounding.format;
  const from = editor.getCursor("from");
  // For a selected portion of a heading/list, infer its line-level formatting too.
  return (from.ch === 0 ? blockFormat(selection) : null) ?? blockFormat(editor.getLine(from.line));
}

const COMMAND_FORMATS: Record<string, SimpleFormat> = {
  "editor:toggle-bold": "bold",
  "editor:toggle-italics": "italic",
  "editor:toggle-strikethrough": "strikethrough",
  "editor:toggle-highlight": "highlight",
  "editor:toggle-code": "code",
  "editor:toggle-underline": "underline",
  "underline": "underline",
  "superscript": "superscript",
  "subscript": "subscript",
  "center": "center",
  "left": "left",
  "right": "right",
  "justify": "justify",
  "editor:toggle-blockquote": "blockquote",
  "editor:toggle-bullet-list": "bullet-list",
  "editor:toggle-numbered-list": "numbered-list",
  "editor:toggle-checklist-status": "checklist",
};

export function brushFormatForCommand(id: string, fontColor: string, backgroundColor: string): BrushFormat | null {
  const command = id.replace(/^simple-editing-toolbar:/, "");
  if (Object.prototype.hasOwnProperty.call(COMMAND_FORMATS, command)) {
    return { kind: COMMAND_FORMATS[command] };
  }
  const heading = command.match(/^(?:header([1-6])-text|editor:set-heading-([1-6]))$/);
  if (heading) return { kind: "heading", level: Number(heading[1] ?? heading[2]) };
  if (command === "change-font-color" && isSafeColor(fontColor)) return { kind: "font-color", color: fontColor };
  if (command === "change-background-color" && isSafeColor(backgroundColor)) return { kind: "background-color", color: backgroundColor };
  // In particular, clipboard, file, plugin and arbitrary third-party commands
  // are never recorded or replayed by a format brush.
  return null;
}

export function brushFormatName(format: BrushFormat): string {
  if (format.kind === "heading") return `Heading ${format.level}`;
  if (format.kind === "callout") return `Callout: ${format.callout}`;
  if ("color" in format) return `${format.kind.replace(/-/g, " ")} (${format.color})`;
  return format.kind.replace(/-/g, " ");
}

function sameFormat(a: BrushFormat, b: BrushFormat): boolean {
  if (a.kind !== b.kind) return false;
  if ("color" in a && "color" in b) return a.color.toLowerCase() === b.color.toLowerCase();
  if (a.kind === "heading" && b.kind === "heading") return a.level === b.level;
  if (a.kind === "callout" && b.kind === "callout") return a.callout === b.callout;
  return true;
}

const WRAPPERS: Partial<Record<SimpleFormat, readonly [string, string]>> = {
  bold: ["**", "**"],
  "bold-italic": ["***", "***"],
  italic: ["*", "*"],
  strikethrough: ["~~", "~~"],
  highlight: ["==", "=="],
  underline: ["<u>", "</u>"],
  superscript: ["<sup>", "</sup>"],
  subscript: ["<sub>", "</sub>"],
  center: ["<center>", "</center>"],
  left: ['<p align="left">', "</p>"],
  right: ['<p align="right">', "</p>"],
  justify: ['<p align="justify">', "</p>"],
};

function wrapLine(line: string, format: BrushFormat): string {
  const parts = line.match(/^(\s*)([\s\S]*?\S)(\s*)$/);
  if (!parts) return line;
  const [, before, content, after] = parts;
  const existing = wholeInlineFormat(content);
  if (existing && sameFormat(existing.format, format)) return line;
  let body = content;
  // If the entire target already has a different colour of the same kind,
  // replace just that wrapper rather than growing nested colour tags.
  if (existing && "color" in format && existing.format.kind === format.kind) body = existing.body;
  let wrapped: string;
  if ("color" in format) {
    if (!isSafeColor(format.color)) return line;
    wrapped = format.kind === "font-color"
      ? `<font color="${format.color}">${body}</font>`
      : `<span style="background:${format.color}">${body}</span>`;
  } else if (format.kind === "code") {
    let longest = 0;
    for (const match of body.matchAll(/`+/g)) longest = Math.max(longest, match[0].length);
    const delimiter = "`".repeat(longest + 1);
    const pad = body.startsWith("`") || body.endsWith("`") ? " " : "";
    wrapped = delimiter + pad + body + pad + delimiter;
  } else {
    if (format.kind === "heading" || format.kind === "callout") return line;
    const pair = WRAPPERS[format.kind];
    if (!pair) return line;
    wrapped = pair[0] + body + pair[1];
  }
  return before + wrapped + after;
}

function lineFormat(line: string, format: BrushFormat, index: number): string {
  if (!line.trim()) return line;
  if (format.kind === "heading") {
    if (!Number.isInteger(format.level) || format.level < 1 || format.level > 6) return line;
    return line.replace(/^( {0,3})(?:#{1,6}[ \t]+)?/, "$1" + "#".repeat(format.level) + " ");
  }
  if (format.kind === "blockquote") return /^ {0,3}>/.test(line) ? line : "> " + line;
  if (blockFormat(line)?.kind === format.kind) return line;
  const list = format.kind === "bullet-list" ? "- " : format.kind === "numbered-list" ? `${index + 1}. ` : "- [ ] ";
  return line.replace(/^(\s*)(?:(?:[-+*]|\d+[.)]) (?:\[[ xX]\] )?)?/, (_, indent: string) => indent + list);
}

function applyBlock(editor: Editor, format: BrushFormat): boolean {
  const from = editor.getCursor("from");
  const to = editor.getCursor("to");
  const endLine = to.ch === 0 && to.line > from.line ? to.line - 1 : to.line;
  const lines: string[] = [];
  for (let i = from.line; i <= endLine; i++) lines.push(editor.getLine(i));
  let replacement: string;
  if (format.kind === "callout") {
    if (!SAFE_CALLOUT.test(format.callout)) return false;
    if (/^ {0,3}>\s*\[![a-z0-9-]{1,32}\]/i.test(lines[0])) {
      lines[0] = lines[0].replace(/^( {0,3}>\s*\[!)[a-z0-9-]{1,32}(\])/i, (_, prefix: string, suffix: string) => prefix + format.callout + suffix);
      replacement = lines.join("\n");
    } else {
      replacement = `> [!${format.callout}]\n` + lines.map((line) => "> " + line.replace(/^ {0,3}> ?/, "")).join("\n");
    }
  } else {
    replacement = lines.map((line, i) => lineFormat(line, format, i)).join("\n");
  }
  const start = { line: from.line, ch: 0 };
  const end = { line: endLine, ch: editor.getLine(endLine).length };
  if (replacement === editor.getRange(start, end)) return false;
  editor.replaceRange(replacement, start, end);
  return true;
}

/** Apply only the captured format to the current selection. No command execution or source text. */
export function applyBrushFormat(editor: Editor, format: BrushFormat): boolean {
  const selected = editor.getSelection();
  if (!selected.trim()) return false;
  if (format.kind === "heading" || format.kind === "callout" || format.kind === "blockquote" ||
      format.kind === "bullet-list" || format.kind === "numbered-list" || format.kind === "checklist") {
    return applyBlock(editor, format);
  }
  if (surroundingInlineFormats(editor).some((match) => sameFormat(match.format, format))) return false;
  const replacement = selected.split("\n").map((line) => wrapLine(line, format)).join("\n");
  if (replacement === selected) return false;
  editor.replaceSelection(replacement);
  return true;
}
