import type { Mode, SectionId } from "./types";

export const MINUTE = 60_000;

export const SECTION_NAMES: Record<SectionId, string> = {
  requirements: "1 Requirements",
  entities: "2 Core entities",
  api: "3 API",
  dataFlow: "4 Data flow",
  design: "5 High-level design",
  deepDives: "6 Deep dives",
  incident: "Incident",
  final: "Final check",
};

export const MODE_NAMES: Record<Mode, string> = { blank: "Blank page", full: "Full round" };

// Data flow has no minutes of its own: it uses the high-level design's.
const MINUTES: Record<Mode, Partial<Record<SectionId, number>>> = {
  blank: { requirements: 5, entities: 2, api: 4, design: 14 },
  full: { requirements: 5, entities: 2, api: 5, design: 15, deepDives: 12, incident: 4, final: 2 },
};

export const budgetMs = (mode: Mode, section: SectionId) => (MINUTES[mode][section] ?? 0) * MINUTE;

export const totalBudgetMs = (mode: Mode) =>
  Object.values(MINUTES[mode]).reduce((sum, minutes) => sum + minutes, 0) * MINUTE;

/** Sections drawn on the main board, in order. */
export const boardSections = (usesDataFlow: boolean): SectionId[] =>
  usesDataFlow
    ? ["requirements", "entities", "api", "dataFlow", "design"]
    : ["requirements", "entities", "api", "design"];

export type Field = { key: string; label: string };

export const FIELDS: Record<Exclude<SectionId, "deepDives">, Field[]> = {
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

export const deepDiveFields = (id: string): Field[] => [
  { key: `dd.${id}.options`, label: "Options considered" },
  { key: `dd.${id}.choice`, label: "Choice" },
  { key: `dd.${id}.cost`, label: "What that choice costs" },
];

export const followUpKey = (deepDiveId: string) => `fu.${deepDiveId}.answer`;
