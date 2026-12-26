import { setIcon } from "obsidian";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Purely graphical SVG elements. Anything else (script, image, use, foreignObject, style, a, ...) is dropped. */
const ALLOWED_ELEMENTS = new Set([
  "svg", "g", "path", "circle", "ellipse", "line", "polyline", "polygon", "rect", "title",
]);

/** Presentation and geometry attributes. No event handlers, no href, no external references. */
const ALLOWED_ATTRIBUTES = new Set([
  "viewBox", "width", "height", "version", "focusable", "id",
  "fill", "fill-rule", "fill-opacity", "clip-rule", "opacity",
  "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit",
  "stroke-dasharray", "stroke-dashoffset", "stroke-opacity",
  "transform", "d", "points", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2",
]);

const SAFE_COLOR = /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i;
/** The only ids the plugin needs: the parts of the two colour icons that are recoloured. */
const ALLOWED_IDS = new Set(["change-font-color-icon", "change-background-color-icon"]);
const MAX_NODES = 500;
/** Longer markup is not parsed at all. */
export const MAX_ICON_MARKUP_LENGTH = 100000;

/** True if the icon value is inline SVG markup rather than the id of a registered icon. */
export function isSvgMarkup(icon: string | undefined): icon is string {
  return !!icon && /<svg[\s>]/i.test(icon);
}

/** Only `fill` and `stroke` with plain colour values survive from a style attribute. */
function sanitizeStyle(style: string): string {
  return style
    .split(";")
    .map((declaration) => {
      const separator = declaration.indexOf(":");
      if (separator < 0) return "";
      const property = declaration.slice(0, separator).trim().toLowerCase();
      const value = declaration.slice(separator + 1).trim();
      return (property === "fill" || property === "stroke") && SAFE_COLOR.test(value) ? `${property}:${value}` : "";
    })
    .filter(Boolean)
    .join(";");
}

function isSafeAttributeValue(name: string, value: string): boolean {
  if (value.length > 20000) return false;
  if (name === "id") return ALLOWED_IDS.has(value);
  if (name === "fill" || name === "stroke") return SAFE_COLOR.test(value);
  // No url(...) references, no CSS/character escapes, no scripts, no markup.
  return !/url\s*\(|javascript:|[<>\\&]/i.test(value);
}

/**
 * Converts user supplied SVG markup into a detached SVG element that only contains allow-listed
 * elements and attributes. The markup is parsed in an inert document (nothing is executed or
 * loaded) and then copied node by node.
 */
export function sanitizeSvg(markup: string): SVGSVGElement | null {
  if (markup.length > MAX_ICON_MARKUP_LENGTH) return null;
  const source = new DOMParser().parseFromString(markup, "text/html").body.querySelector("svg");
  if (!source) return null;

  let budget = MAX_NODES;
  const copy = (from: Element): SVGElement | null => {
    if (!ALLOWED_ELEMENTS.has(from.localName.toLowerCase()) || budget-- <= 0) return null;
    const to = document.createElementNS(SVG_NS, from.localName.toLowerCase());
    for (const attribute of Array.from(from.attributes)) {
      if (attribute.name === "style") {
        const style = sanitizeStyle(attribute.value);
        if (style) to.setAttribute("style", style);
      } else if (ALLOWED_ATTRIBUTES.has(attribute.name) && isSafeAttributeValue(attribute.name, attribute.value)) {
        to.setAttribute(attribute.name, attribute.value);
      }
    }
    if (from.localName.toLowerCase() === "title") {
      to.textContent = from.textContent;
      return to;
    }
    for (const child of Array.from(from.children)) {
      const childCopy = copy(child);
      if (childCopy) to.appendChild(childCopy);
    }
    return to;
  };

  const svg = copy(source) as SVGSVGElement | null;
  // Older stock/custom icons use a fixed pixel canvas rather than a viewBox.
  // Preserve their proportions when a toolbar style scales the icon down.
  if (svg && !svg.hasAttribute("viewBox")) {
    const width = svg.getAttribute("width") ?? "";
    const height = svg.getAttribute("height") ?? "";
    if (/^\d+(?:\.\d+)?$/.test(width) && /^\d+(?:\.\d+)?$/.test(height)
        && Number(width) > 0 && Number(height) > 0) {
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    }
  }
  return svg;
}

/**
 * Shows an icon in `el`, replacing its content. `icon` is either the id of a registered icon or
 * inline SVG markup from the plugin settings, which is sanitised first.
 */
export function renderIcon(el: HTMLElement, icon: string | undefined): void {
  el.empty();
  if (!icon) return;
  if (isSvgMarkup(icon)) {
    const svg = sanitizeSvg(icon);
    if (svg) el.appendChild(svg);
  } else {
    setIcon(el, icon);
  }
}
