import type { DrawnSection, FormatSection, Level, Mode, SectionId, Session } from "./types";

export const MINUTE = 60_000;

const NAMES: Record<Exclude<SectionId, `extra${number}`>, string> = {
  requirements: "1 Requirements",
  entities: "2 Core entities",
  api: "3 API",
  dataFlow: "4 Data flow",
  design: "5 High-level design",
  deepDives: "6 Deep dives",
  incident: "Incident",
  final: "Final check",
  unnamed: "Before the first section",
};

/** One line on what belongs in each section, shown at the "labelled" level. */
export const HINTS: Record<FormatSection, string> = {
  requirements: "Top three features, targets with numbers, what's out of scope",
  entities: "The main things the system stores and moves",
  api: "The contract between the system and its users",
  dataFlow: "Ordered steps, from input to output",
  design: "Boxes, arrows, and how one request travels through them",
};

export const MODE_NAMES: Record<Mode, string> = {
  blank: "Blank page",
  standard: "Standard",
  full: "Full round",
  redraw: "Redraw",
};

export const LEVEL_NAMES: Record<Level, string> = { labelled: "Labelled", names: "Names only", blank: "Blank" };

// Data flow has no minutes of its own: it uses the high-level design's.
const MINUTES: Record<Mode, Partial<Record<SectionId, number>>> = {
  blank: { requirements: 5, entities: 2, api: 4, design: 14 },
  standard: { requirements: 4, entities: 2, api: 4, design: 12, deepDives: 8, incident: 3, final: 2 },
  full: { requirements: 5, entities: 2, api: 5, design: 15, deepDives: 12, incident: 4, final: 2 },
  redraw: { design: 10 },
};

export const DEEP_DIVE_COUNT: Record<Mode, number> = { blank: 0, standard: 2, full: 3, redraw: 0 };

/** Modes with deep dives also have the lock, an incident and a final check. */
export const hasDeepDives = (mode: Mode) => DEEP_DIVE_COUNT[mode] > 0;

export const budgetMs = (mode: Mode, section: SectionId) => (MINUTES[mode][section] ?? 0) * MINUTE;

/** A mode's sections with their planned time, in order. */
export const planOf = (mode: Mode) =>
  (Object.keys(MINUTES[mode]) as SectionId[]).map((id) => ({ id, name: NAMES[id as keyof typeof NAMES], ms: budgetMs(mode, id) }));

export const totalBudgetMs = (mode: Mode) =>
  Object.values(MINUTES[mode]).reduce<number>((sum, minutes) => sum + (minutes ?? 0), 0) * MINUTE;

/** The sections the delivery format asks for, in order. */
export function formatSections(mode: Mode, usesDataFlow: boolean): FormatSection[] {
  if (mode === "redraw") return ["design"];
  return usesDataFlow
    ? ["requirements", "entities", "api", "dataFlow", "design"]
    : ["requirements", "entities", "api", "design"];
}

/** The sections on this session's main board, in order. */
export const drawnSections = (s: Session): DrawnSection[] =>
  s.level === "blank" ? s.ownSections.map((own) => own.id) : formatSections(s.mode, s.usesDataFlow);

export const sectionName = (s: Session, id: SectionId): string =>
  s.ownSections.find((own) => own.id === id)?.name ?? NAMES[id as keyof typeof NAMES];

const MATCHES: [FormatSection, RegExp][] = [
  ["dataFlow", /data ?flow|pipeline/i],
  ["entities", /entit|data model|schema/i],
  ["api", /\bapis?\b|interface|endpoint|contract/i],
  ["requirements", /requirement|scope|goals|features/i],
  ["design", /design|architecture|\bhld\b|diagram/i],
];

/** Recognises a section of the format from the name someone gave it. */
export const matchSection = (name: string, expected: FormatSection[]): FormatSection | undefined =>
  MATCHES.find(([id, pattern]) => expected.includes(id) && pattern.test(name))?.[0];

/** How the sections someone added compare with the format. */
export function formatCheck(s: Session): { missed: string[]; late: string[]; extra: string[] } {
  const expected = formatSections(s.mode, s.usesDataFlow);
  const added = s.ownSections.map((own) => own.id);
  const place = (id: DrawnSection) => expected.indexOf(id as FormatSection);
  return {
    missed: expected.filter((id) => !added.includes(id)).map((id) => NAMES[id]),
    late: s.ownSections
      .filter(({ id }, i) => place(id) >= 0 && added.slice(0, i).some((earlier) => place(earlier) > place(id)))
      .map((own) => own.name),
    extra: s.ownSections.filter(({ id }) => place(id) < 0).map((own) => own.name),
  };
}

export type Field = { key: string; label: string };

const FIELDS: Record<FormatSection | "incident" | "final", Field[]> = {
  requirements: [
    { key: "requirements.functional", label: "Functional (top 3)" },
    { key: "requirements.nonFunctional", label: "Non-functional (with numbers)" },
    { key: "requirements.outOfScope", label: "Out of scope" },
  ],
  entities: [{ key: "entities.list", label: "Entities, with the important fields of each" }],
  api: [{ key: "api.endpoints", label: "Endpoints or messages, with request and response" }],
  dataFlow: [{ key: "dataFlow.steps", label: "Ordered steps" }],
  design: [{ key: "design.walkthrough", label: "How one request moves through the board" }],
  incident: [
    { key: "incident.first", label: "First action" },
    { key: "incident.fix", label: "The fix" },
    { key: "incident.prevention", label: "How to stop it happening again" },
  ],
  final: [
    { key: "final.weakest", label: "Weakest point" },
    { key: "final.anotherHour", label: "What I'd do with another hour" },
  ],
};

/** A section's text fields. A redraw has none, and the blank level doesn't say what belongs in each. */
export function fieldsOf(s: Session, id: SectionId): Field[] {
  if (id === "incident" || id === "final") return FIELDS[id];
  if (id === "deepDives" || id === "unnamed" || s.mode === "redraw") return [];
  if (s.level === "blank") return [{ key: `${id}.notes`, label: "Notes" }];
  return FIELDS[id as FormatSection];
}

export const deepDiveFields = (id: string): Field[] => [
  { key: `dd.${id}.options`, label: "Options considered" },
  { key: `dd.${id}.choice`, label: "Choice" },
  { key: `dd.${id}.cost`, label: "What that choice costs" },
];

export const followUpKey = (deepDiveId: string) => `fu.${deepDiveId}.answer`;
