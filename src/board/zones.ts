import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { drawnSections, fieldsOf, HINTS, sectionName } from "../session/sections";
import type { DrawnSection, FormatSection, SectionId, Session } from "../session/types";

export type BoardElement = ExcalidrawElement;

/** A zone on the main board: where it is, its label, and the typed text it shows. */
export type Zone = {
  id: DrawnSection;
  name: string;
  hint: string;
  text: string;
  bounds: { x: number; y: number; width: number; height: number };
};

const HEIGHT = 1200;
const LEFT_WIDTH = 460;
/** Small enough that labels stay readable when the whole zone fits beside the text on a laptop. */
const DESIGN = { width: 1200, height: 900 };
const GAP = 40;
const PADDING = 12;
const EXTRA_HEIGHT = 380;

const FONT_SIZE = 14;
const LINE_HEIGHT = 1.25;
const MONOSPACE = 8; // Excalidraw's "Comic Shanns"
const CHARACTER_WIDTH = FONT_SIZE * 0.6; // a little wider than the font, so lines never overflow
const HINT_COLOUR = "#868e96"; // readable on the dark board and on white paper
/** Space for the walkthrough along the bottom of the design zone. */
const STRIP_HEIGHT = 150;

const LEFT: FormatSection[] = ["requirements", "entities", "api", "dataFlow"];

function zoneBounds(id: DrawnSection, usesDataFlow: boolean, extrasBefore: number) {
  if (id === "design") return { x: LEFT_WIDTH + GAP, y: 0, ...DESIGN };
  const row = LEFT.indexOf(id as FormatSection);
  if (row < 0) {
    // Sections outside the format go in rows below the board.
    const x = (extrasBefore % 4) * (LEFT_WIDTH + GAP);
    const y = HEIGHT + GAP + Math.floor(extrasBefore / 4) * (EXTRA_HEIGHT + GAP);
    return { x, y, width: LEFT_WIDTH, height: EXTRA_HEIGHT };
  }
  const rows = usesDataFlow ? 4 : 3;
  const height = (HEIGHT - GAP * (rows - 1)) / rows;
  return { x: 0, y: row * (height + GAP), width: LEFT_WIDTH, height };
}

export function zonesOf(s: Session): Zone[] {
  const ids = drawnSections(s);
  return ids.map((id, i) => {
    const fields = fieldsOf(s, id);
    const filled = fields.filter((f) => s.text[f.key]?.trim());
    return {
      id,
      name: sectionName(s, id),
      hint: s.level === "labelled" ? HINTS[id as FormatSection] : "",
      text:
        fields.length === 1
          ? filled.map((f) => s.text[f.key]).join("")
          : filled.map((f) => `${f.label}\n${s.text[f.key]}`).join("\n\n"),
      bounds: zoneBounds(id, s.usesDataFlow, ids.slice(0, i).filter((other) => other.startsWith("extra")).length),
    };
  });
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

/** What a zone should look like: its frame, its hint and its typed text. */
function zoneElements({ id, name, hint, text, bounds }: Zone) {
  const frameId = `zone-${id}`;
  const width = bounds.width - PADDING * 2;
  const label = (kind: string, content: string, y: number, strokeColor: string) => {
    const wrapped = wrap(content, Math.floor(width / CHARACTER_WIDTH));
    return {
      id: `zone-${kind}-${id}`,
      type: "text",
      x: bounds.x + PADDING,
      y,
      width,
      height: wrapped.split("\n").length * FONT_SIZE * LINE_HEIGHT,
      text: wrapped,
      originalText: wrapped,
      autoResize: false,
      fontSize: FONT_SIZE,
      fontFamily: MONOSPACE,
      lineHeight: LINE_HEIGHT,
      strokeColor,
      frameId,
      locked: true,
    };
  };
  const top = bounds.y + PADDING;
  const hintLabel = hint && label("hint", hint, top, HINT_COLOUR);
  const textTop = id === "design" ? bounds.height - STRIP_HEIGHT : hintLabel ? top + hintLabel.height + PADDING : top;
  return {
    labels: [...(hintLabel ? [hintLabel] : []), ...(text ? [label("text", text, textTop, "#1e1e1e")] : [])],
    frame: { id: frameId, type: "frame", ...bounds, name, locked: true },
  };
}

/**
 * Puts the zones and their typed text back as they should be, and leaves drawings untouched.
 * Returns the same array when nothing was wrong. New zone elements hold only the properties set
 * above; pass the result through Excalidraw's restoreElements.
 */
export function withZones(elements: readonly BoardElement[], wantedZones: Zone[]): readonly BoardElement[] {
  const existing = new Map(elements.map((e) => [e.id, e]));
  const zones = wantedZones.map(zoneElements);
  const keep = (wanted: object & { id: string }) => {
    const current = existing.get(wanted.id) as Record<string, unknown> | undefined;
    const same = current && Object.entries(wanted).every(([key, value]) => current[key] === value);
    // The version must rise, or Board can't tell that the text changed and won't save it.
    return (same ? current : { ...wanted, version: Number(current?.version ?? 0) + 1 }) as unknown as BoardElement;
  };
  const labels = zones.flatMap((z) => z.labels.map(keep));
  const frames = zones.map((z) => keep(z.frame));
  const drawings = elements.filter((e) => !e.id.startsWith("zone-"));
  const inPlace = new Set([...labels, ...frames, ...drawings]);
  if (inPlace.size === elements.length && elements.every((e) => inPlace.has(e))) return elements;
  return [...labels, ...drawings, ...frames];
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
  const left = new Set(LEFT.map((id) => `zone-${id}`));
  const inLeftZone = (e: BoardElement) => left.has(e.id) || left.has(e.frameId ?? "");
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
