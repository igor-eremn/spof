import type { ExcalidrawArrowElement, ExcalidrawElement, ExcalidrawTextElement } from "@excalidraw/excalidraw/element/types";

const SHAPES = ["rectangle", "ellipse", "diamond"];

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const textOf = (e: ExcalidrawTextElement) => oneLine(e.originalText || e.text);

const contains = (shape: ExcalidrawElement, e: ExcalidrawElement) => {
  const x = e.x + e.width / 2;
  const y = e.y + e.height / 2;
  return x >= shape.x && x <= shape.x + shape.width && y >= shape.y && y <= shape.y + shape.height;
};

/**
 * A board in words, one fact per line, for readers that can't follow arrows in a picture.
 * An arrow that isn't attached at both ends is counted, never guessed at.
 */
export function boardText(board: readonly unknown[]): string[] {
  const elements = (board as readonly ExcalidrawElement[]).filter((e) => !e.id.startsWith("zone-"));
  const texts = elements.filter((e) => e.type === "text");
  const arrows = elements.filter((e): e is ExcalidrawArrowElement => e.type === "arrow");
  const shapes = elements.filter((e) => SHAPES.includes(e.type));

  const labels = new Map(texts.flatMap((t) => (t.containerId ? [[t.containerId, textOf(t)] as const] : [])));
  // Text placed on top of an unlabelled shape, instead of typed into it, is its label too.
  const loose = texts.filter((t) => {
    if (t.containerId) return false;
    const [around] = shapes
      .filter((s) => !labels.has(s.id) && contains(s, t))
      .sort((a, b) => a.width * a.height - b.width * b.height);
    if (around) labels.set(around.id, textOf(t));
    return !around;
  });

  const attached = new Set(arrows.flatMap((a) => [a.startBinding?.elementId, a.endBinding?.elementId]));
  const seen = new Map<string, number>();
  const names = new Map<string, string>();
  for (const e of [...shapes, ...loose.filter((t) => attached.has(t.id))]) {
    const name = e.type === "text" ? textOf(e) : labels.get(e.id) || `unnamed ${e.type}`;
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    names.set(e.id, count > 1 ? `${name} (${count})` : name);
  }

  const connections: string[] = [];
  let unattached = 0;
  for (const a of arrows) {
    const start = names.get(a.startBinding?.elementId ?? "");
    const end = names.get(a.endBinding?.elementId ?? "");
    if (!start || !end) {
      unattached++;
      continue;
    }
    const label = labels.get(a.id);
    const backwards = a.startArrowhead && !a.endArrowhead;
    const link = a.startArrowhead && a.endArrowhead ? "<->" : a.startArrowhead || a.endArrowhead ? "->" : "--";
    connections.push(`${backwards ? end : start} ${link} ${backwards ? start : end}${label ? `: ${label}` : ""}`);
  }

  const lines = elements.filter((e) => e.type === "line").length;
  const other = loose.filter((t) => !attached.has(t.id)).map(textOf);
  return [
    `Components: ${[...names.values()].join(", ") || "none"}`,
    ...connections,
    ...(unattached ? [`Unattached arrows: ${unattached}`] : []),
    ...(lines ? [`Lines without arrowheads or attachments: ${lines}`] : []),
    ...(other.length ? [`Other text: ${other.join("; ")}`] : []),
  ];
}
