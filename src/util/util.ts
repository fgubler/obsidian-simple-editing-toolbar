import { App, Editor, ItemView, MarkdownView } from "obsidian";

export async function wait(delay: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, delay));
}

// GenNonDuplicateID(3) generates an id similar to ix49wl2978w
export function GenNonDuplicateID(randomLength: number): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(3, 3 + randomLength);
}

/** The editor the user is currently working in, if any. */
export function getActiveEditor(app: App): Editor | null {
  return app.workspace.activeEditor?.editor ?? null;
}

/** Container element of the active view (whatever its type). */
export function getActiveViewContainer(app: App): HTMLElement | null {
  return app.workspace.getActiveViewOfType(ItemView)?.containerEl ?? null;
}

/** The active view, if it is one the toolbar supports (a markdown view). */
export function getToolbarView(app: App): MarkdownView | null {
  return app.workspace.getActiveViewOfType(MarkdownView);
}

/** All documents (main window and pop-out windows) that can contain a toolbar. */
export function getWorkspaceDocuments(app: App): Document[] {
  const documents = new Set<Document>([document, activeDocument]);
  app.workspace.iterateAllLeaves((leaf) => documents.add(leaf.view.containerEl.ownerDocument));
  return Array.from(documents);
}

/** "#rgb", "#rgba", "#rrggbb", "#rrggbbaa" or rgb()/rgba() - the only colour notations written into notes. */
export function isSafeColor(color: unknown): color is string {
  return typeof color === "string"
    && /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([\d .,%]{1,40}\))$/i.test(color);
}
