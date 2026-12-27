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

export type Mode = "blank" | "full";

export type SectionId =
  | "requirements"
  | "entities"
  | "api"
  | "dataFlow"
  | "design"
  | "deepDives"
  | "incident"
  | "final";

export type SessionEvent =
  | { type: "open"; section: SectionId; at: number }
  | { type: "lock" | "incidentStart" | "incidentEnd" | "submit"; at: number }
  | { type: "followUp"; deepDiveId: string; at: number }
  | { type: "away"; at: number; until: number };

export type Session = {
  id: string;
  problemId: string;
  mode: Mode;
  usesDataFlow: boolean;
  startedAt: number;
  /** Last time the app was seen running in a visible tab. */
  lastSeenAt: number;
  deepDives: { id: string; followUpId: string }[];
  incidentId: string | null;
  /** Time in deep dives after which the incident arrives. */
  incidentAfterMs: number;
  events: SessionEvent[];
  text: Record<string, string>;
  mainBoard: readonly unknown[];
  deepDiveBoard: readonly unknown[];
};
