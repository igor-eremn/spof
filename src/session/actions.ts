import { currentSection, followUpOpen, has, incidentOpen, sessionNow, spent } from "./clock";
import { budgetMs, DEEP_DIVE_COUNT, drawnSections, formatSections, hasDeepDives, matchSection } from "./sections";
import type {
  DrawnSection, Level, Mode, Problem, Question, SectionId, Session, SessionEvent, Variant,
} from "./types";

// Every action returns the same object when it isn't allowed.

const AWAY_GAP_MS = 5000;

/** Random picks, with questions this browser hasn't used yet first. */
function pick<T extends Question>(from: T[], count: number, used: Set<string>, random: () => number): T[] {
  return from
    .map((question) => ({ question, order: random() + (used.has(question.id) ? 1 : 0) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, count)
    .map(({ question }) => question);
}

export function startSession(o: {
  id: string;
  problem: Problem;
  generalIncidents: Question[];
  mode: Mode;
  variant: Variant;
  level: Level;
  now: number;
  random: () => number;
  used: Set<string>;
}): Session {
  const deepDives = pick(o.problem.deepDives, DEEP_DIVE_COUNT[o.mode], o.used, o.random);
  const incidents = pick([...o.problem.incidents, ...o.generalIncidents], hasDeepDives(o.mode) ? 1 : 0, o.used, o.random);
  const twisted = o.variant === "twisted" || (o.variant === "surprise" && o.random() < 0.5);
  // A redraw is one zone, so there are no sections to add or name.
  const level = o.mode === "redraw" ? "names" : o.level;
  const first: SectionId = level === "blank" ? "unnamed" : formatSections(o.mode, o.problem.usesDataFlow)[0]!;
  return {
    id: o.id,
    problemId: o.problem.id,
    mode: o.mode,
    level,
    twistId: twisted ? pick(o.problem.twists, 1, o.used, o.random)[0]!.id : null,
    ownSections: [],
    usesDataFlow: o.problem.usesDataFlow,
    startedAt: o.now,
    lastSeenAt: o.now,
    deepDives: deepDives.map((d) => ({ id: d.id, followUpId: pick(d.followUps, 1, o.used, o.random)[0]!.id })),
    incidentId: incidents[0]?.id ?? null,
    incidentAfterMs: budgetMs(o.mode, "deepDives") * (0.25 + o.random() * 0.5),
    events: [{ type: "open", section: first, at: o.now }],
    text: {},
    mainBoard: [],
    deepDiveBoard: [],
  };
}

const add = (s: Session, ...events: SessionEvent[]): Session => ({ ...s, events: [...s.events, ...events] });

const startIncident = (s: Session, now: number) => add(s, { type: "incidentStart", at: sessionNow(s, now) });

export function openSection(s: Session, section: SectionId, now: number): Session {
  if (has(s, "submit") || incidentOpen(s) || section === currentSection(s)) return s;
  const allowed: SectionId[] = has(s, "lock") ? ["deepDives", "final"] : drawnSections(s);
  if (!allowed.includes(section)) return s;
  // Finishing early doesn't avoid the incident.
  if (section === "final" && !has(s, "incidentStart")) return startIncident(s, now);
  return add(s, { type: "open", section, at: sessionNow(s, now) });
}

/** At the blank level: adds a section under the name someone gave it, and opens it. */
export function addSection(s: Session, typed: string, now: number): Session {
  const name = typed.trim();
  if (s.level !== "blank" || !name || has(s, "lock") || has(s, "submit")) return s;
  const isAdded = (id?: DrawnSection) => s.ownSections.some((own) => own.id === id);
  const match = matchSection(name, formatSections(s.mode, s.usesDataFlow));
  const id: DrawnSection = match && !isAdded(match) ? match : `extra${s.ownSections.length + 1}`;
  return openSection({ ...s, ownSections: [...s.ownSections, { id, name }] }, id, now);
}

export function lock(s: Session, now: number, deepDiveBoard: readonly unknown[]): Session {
  if (!hasDeepDives(s.mode) || has(s, "lock") || has(s, "submit")) return s;
  const at = sessionNow(s, now);
  return { ...add(s, { type: "lock", at }, { type: "open", section: "deepDives", at }), deepDiveBoard };
}

export function openFollowUp(s: Session, deepDiveId: string, now: number): Session {
  if (!canEdit(s, `dd.${deepDiveId}`)) return s;
  return add(s, { type: "followUp", deepDiveId, at: sessionNow(s, now) });
}

export function endIncident(s: Session, now: number): Session {
  if (has(s, "submit") || !incidentOpen(s)) return s;
  return add(s, { type: "incidentEnd", at: sessionNow(s, now) });
}

/** Marks the app as seen now. A gap longer than `gapMs` is recorded as time away. */
function seen(s: Session, now: number, gapMs: number): Session {
  const at = sessionNow(s, now);
  const next = { ...s, lastSeenAt: at };
  return at - s.lastSeenAt > gapMs ? add(next, { type: "away", at: s.lastSeenAt, until: at }) : next;
}

/** `asItIs` ends an unfinished session from the lobby, whatever state it is in. */
export function submit(s: Session, now: number, asItIs = false): Session {
  if (has(s, "submit")) return s;
  if (asItIs) return add(seen(s, now, AWAY_GAP_MS), { type: "submit", at: sessionNow(s, now) });
  if (hasDeepDives(s.mode)) {
    if (!has(s, "lock") || incidentOpen(s)) return s;
    if (!has(s, "incidentStart")) return startIncident(s, now);
  }
  return add(s, { type: "submit", at: sessionNow(s, now) });
}

/** Call regularly while the tab is visible. */
export function tick(s: Session, now: number, gapMs = AWAY_GAP_MS): Session {
  if (has(s, "submit")) return s;
  const next = seen(s, now, gapMs);
  const due = has(s, "lock") && !has(s, "incidentStart") && spent(s, now).deepDives >= s.incidentAfterMs;
  return due ? startIncident(next, now) : next;
}

export function canEdit(s: Session, textKey: string): boolean {
  if (has(s, "submit")) return false;
  const [area, id] = textKey.split(".") as [string, string];
  if (incidentOpen(s)) return area === "incident";
  if (area === "incident") return false;
  if (area === "final") return currentSection(s) === "final";
  const isPicked = has(s, "lock") && s.deepDives.some((d) => d.id === id);
  if (area === "dd") return isPicked && !followUpOpen(s, id);
  if (area === "fu") return isPicked && followUpOpen(s, id);
  return !has(s, "lock");
}

export const setText = (s: Session, key: string, value: string): Session =>
  canEdit(s, key) ? { ...s, text: { ...s.text, [key]: value } } : s;

export function setBoard(s: Session, board: "main" | "deepDive", elements: readonly unknown[]): Session {
  if (has(s, "submit") || (board === "main") === has(s, "lock")) return s;
  return board === "main" ? { ...s, mainBoard: elements } : { ...s, deepDiveBoard: elements };
}
