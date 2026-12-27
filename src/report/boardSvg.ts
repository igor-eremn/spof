import { exportToSvg } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

const REFERENCES = ["clip-path", "mask", "href"];

/**
 * Draws a board as SVG on white. Both boards share element ids, and Excalidraw uses those for clip
 * paths and masks, so each board gets its own prefix. Otherwise the second would use the first's.
 */
export async function boardSvg(elements: readonly unknown[], prefix: string): Promise<string> {
  const svg = await exportToSvg({
    elements: elements as readonly ExcalidrawElement[] as never,
    appState: { exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false },
    files: null,
  });
  for (const node of svg.querySelectorAll("*")) {
    if (node.id) node.id = prefix + node.id;
    for (const name of REFERENCES) {
      const value = node.getAttribute(name);
      if (value) node.setAttribute(name, value.replace(/^(url\(["']?)?#/, (start: string) => start + prefix));
    }
  }
  svg.setAttribute("role", "img");
  return svg.outerHTML;
}
