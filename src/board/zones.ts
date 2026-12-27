import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { boardSections, FIELDS, SECTION_NAMES } from "../session/sections";
import type { SectionId } from "../session/types";

export type BoardElement = ExcalidrawElement;

type BoardSection = Exclude<SectionId, "deepDives" | "incident" | "final">;

const HEIGHT = 1200;
const LEFT_WIDTH = 460;
const DESIGN_WIDTH = 1300;
const GAP = 40;
const PADDING = 12;

const FONT_SIZE = 14;
const LINE_HEIGHT = 1.25;
const MONOSPACE = 8; // Excalidraw's "Comic Shanns"
const CHARACTER_WIDTH = FONT_SIZE * 0.6; // a little wider than the font, so lines never overflow
/** Space for the walkthrough along the bottom of the design zone. */
const STRIP_HEIGHT = 200;

export function zoneBounds(section: SectionId, usesDataFlow: boolean) {
  if (section === "design") return { x: LEFT_WIDTH + GAP, y: 0, width: DESIGN_WIDTH, height: HEIGHT };
  const left = boardSections(usesDataFlow).filter((s) => s !== "design");
  const height = (HEIGHT - GAP * (left.length - 1)) / left.length;
  return { x: 0, y: left.indexOf(section) * (height + GAP), width: LEFT_WIDTH, height };
}

/** Wraps by column count, so the result doesn't depend on when the font loads. */
export function wrap(text: string, columns: number): string {
  return text
    .split("\n")
    .flatMap((line) => {
      const lines: string[] = [];
      let rest = line;
      while (rest.length > columns) {
        const space = rest.lastIndexOf(" ", columns);
        const end = space > 0 && rest.slice(0, space).trim() ? space : columns;
        lines.push(rest.slice(0, end));
        rest = rest.slice(end).replace(/^ /, "");
      }
      return [...lines, rest];
    })
    .join("\n");
}

function zoneText(section: BoardSection, text: Record<string, string>): string {
  const filled = FIELDS[section].filter((f) => text[f.key]?.trim());
  if (FIELDS[section].length === 1) return filled.map((f) => text[f.key]).join("");
  return filled.map((f) => `${f.label}\n${text[f.key]}`).join("\n\n");
}

/** What a section's zone should look like: its frame, and its typed text if there is any. */
function zoneElements(section: BoardSection, text: Record<string, string>, usesDataFlow: boolean) {
  const bounds = zoneBounds(section, usesDataFlow);
  const frame = { id: `zone-${section}`, type: "frame", ...bounds, name: SECTION_NAMES[section], locked: true };
  const typed = zoneText(section, text);
  if (!typed) return { frame };
  const width = bounds.width - PADDING * 2;
  const wrapped = wrap(typed, Math.floor(width / CHARACTER_WIDTH));
  return {
    frame,
    typed: {
      id: `zone-text-${section}`,
      type: "text",
      x: bounds.x + PADDING,
      y: section === "design" ? bounds.height - STRIP_HEIGHT : bounds.y + PADDING,
      width,
      height: wrapped.split("\n").length * FONT_SIZE * LINE_HEIGHT,
      text: wrapped,
      originalText: wrapped,
      autoResize: false,
      fontSize: FONT_SIZE,
      fontFamily: MONOSPACE,
      lineHeight: LINE_HEIGHT,
      frameId: frame.id,
      locked: true,
    },
  };
}

/**
 * Puts the zones and their typed text back as they should be, and leaves drawings untouched.
 * Returns the same array when nothing was wrong. New zone elements hold only the properties set
 * above; pass the result through Excalidraw's restoreElements.
 */
export function withZones(
  elements: readonly BoardElement[],
  text: Record<string, string>,
  usesDataFlow: boolean,
): readonly BoardElement[] {
  const existing = new Map(elements.map((e) => [e.id, e]));
  const zones = (boardSections(usesDataFlow) as BoardSection[]).map((s) => zoneElements(s, text, usesDataFlow));
  const keep = (wanted: object & { id: string }) => {
    const current = existing.get(wanted.id) as Record<string, unknown> | undefined;
    const same = current && Object.entries(wanted).every(([key, value]) => current[key] === value);
    return (same ? current : wanted) as unknown as BoardElement;
  };
  const typed = zones.flatMap((z) => (z.typed ? [keep(z.typed)] : []));
  const frames = zones.map((z) => keep(z.frame));
  const drawings = elements.filter((e) => !e.id.startsWith("zone-"));
  const inPlace = new Set([...typed, ...frames, ...drawings]);
  if (inPlace.size === elements.length && elements.every((e) => inPlace.has(e))) return elements;
  return [...typed, ...drawings, ...frames];
}

/** The section whose zone is under a point, if any. */
export function sectionAt(elements: readonly BoardElement[], { x, y }: { x: number; y: number }): SectionId | null {
  const zone = elements.find(
    (e) => e.id.startsWith("zone-") && e.type === "frame" && x >= e.x && x <= e.x + e.width && y >= e.y && y <= e.y + e.height,
  );
  return zone ? (zone.id.slice("zone-".length) as SectionId) : null;
}

/** The deep dive board's starting point: everything that isn't in zones 1 to 4. */
export function deepDiveCopy(main: readonly BoardElement[]): BoardElement[] {
  const inLeftZone = (e: BoardElement) =>
    (e.frameId ?? "zone-design") !== "zone-design" || (e.type === "frame" && e.id !== "zone-design");
  const dropped = new Set(main.filter(inLeftZone).map((e) => e.id));
  const kept = main.filter((e) => !dropped.has(e.id) && !(e.type === "text" && dropped.has(e.containerId ?? "")));
  const ids = new Set(kept.map((e) => e.id));
  // Excalidraw changes elements in place, so the locked board must not share any with this one.
  return structuredClone(kept).map((e) => {
    const boundElements = e.boundElements?.filter((b) => ids.has(b.id)) ?? null;
    if (e.type !== "arrow") return { ...e, boundElements };
    const attached = <T extends { elementId: string }>(binding: T | null) =>
      binding && ids.has(binding.elementId) ? binding : null;
    return { ...e, boundElements, startBinding: attached(e.startBinding), endBinding: attached(e.endBinding) } as BoardElement;
  });
}
