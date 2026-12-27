export type Question = { id: string; text: string; stresses: string[] };

export type Problem = {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  prompt: string;
  scale: string[];
  usesDataFlow: boolean;
  twists: Question[];
  deepDives: (Question & { followUps: Question[] })[];
  incidents: Question[];
  reference: { mustCover: string[]; strongSignals: string[]; commonMistakes: string[] };
};

export type Mode = "blank" | "standard" | "full" | "redraw";
export type Variant = "classic" | "twisted" | "surprise";
/** How much the board shows. At "blank", people add and name the sections themselves. */
export type Level = "labelled" | "names" | "blank";

/** The delivery format's sections that have a zone on the main board. */
export type FormatSection = "requirements" | "entities" | "api" | "dataFlow" | "design";
/** A section someone added at the blank level that isn't part of the format. */
export type ExtraSection = `extra${number}`;
export type DrawnSection = FormatSection | ExtraSection;
/** "unnamed" is the time before the first section exists, at the blank level. */
export type SectionId = DrawnSection | "deepDives" | "incident" | "final" | "unnamed";

export type SessionEvent =
  | { type: "open"; section: SectionId; at: number }
  | { type: "lock" | "incidentStart" | "incidentEnd" | "submit"; at: number }
  | { type: "followUp"; deepDiveId: string; at: number }
  | { type: "away"; at: number; until: number };

export type Session = {
  id: string;
  problemId: string;
  mode: Mode;
  level: Level;
  usesDataFlow: boolean;
  twistId: string | null;
  startedAt: number;
  /** Last time the app was seen running in a visible tab. */
  lastSeenAt: number;
  deepDives: { id: string; followUpId: string }[];
  incidentId: string | null;
  /** Time in deep dives after which the incident arrives. */
  incidentAfterMs: number;
  /** At the blank level: the sections added so far, in order, with the names people gave them. */
  ownSections: { id: DrawnSection; name: string }[];
  events: SessionEvent[];
  text: Record<string, string>;
  mainBoard: readonly unknown[];
  deepDiveBoard: readonly unknown[];
};
