import { budgetMs, totalBudgetMs } from "./sections";
import type { SectionId, Session, SessionEvent } from "./types";

export const has = (s: Session, type: SessionEvent["type"]) => s.events.some((e) => e.type === type);

export const incidentOpen = (s: Session) => has(s, "incidentStart") && !has(s, "incidentEnd");

export const followUpOpen = (s: Session, deepDiveId: string) =>
  s.events.some((e) => e.type === "followUp" && e.deepDiveId === deepDiveId);

/** The section under the incident, if one is open. */
const openedSection = (s: Session): SectionId => {
  const last = s.events.findLast((e) => e.type === "open");
  return last?.type === "open" ? last.section : "unnamed";
};

export const currentSection = (s: Session): SectionId => (incidentOpen(s) ? "incident" : openedSection(s));

/**
 * The session's own time. It never runs backwards.
 * shortcut: if the computer's clock is set back, the session waits until it catches up; use a
 * monotonic clock alongside if people start cheating this way.
 */
export const sessionNow = (s: Session, now: number) => Math.max(now, s.lastSeenAt, s.events.at(-1)?.at ?? 0);

/** Milliseconds spent in each section, calculated from the event log. */
export function spent(s: Session, now: number): Record<SectionId, number> {
  const total: Record<SectionId, number> = {
    requirements: 0, entities: 0, api: 0, dataFlow: 0, design: 0, deepDives: 0, incident: 0, final: 0, unnamed: 0,
  };
  let section: SectionId = "unnamed";
  let underIncident: SectionId = section;
  let since = s.startedAt;
  const switchTo = (next: SectionId, at: number) => {
    total[section] = (total[section] ?? 0) + at - since;
    section = next;
    since = at;
  };
  for (const e of s.events) {
    if (e.type === "open") switchTo(e.section, e.at);
    if (e.type === "incidentStart") {
      underIncident = section;
      switchTo("incident", e.at);
    }
    if (e.type === "incidentEnd") switchTo(underIncident, e.at);
    if (e.type === "submit") {
      switchTo(section, e.at);
      return total;
    }
  }
  switchTo(section, sessionNow(s, now));
  return total;
}

/** Time left in a section. Negative means overtime. */
export function remaining(s: Session, section: SectionId, now: number): number {
  const used = spent(s, now);
  if (section === "design" || section === "dataFlow") {
    return budgetMs(s.mode, "design") - used.design - used.dataFlow;
  }
  return budgetMs(s.mode, section) - (used[section] ?? 0);
}

export const totalSpent = (s: Session, now: number) =>
  Object.values(spent(s, now)).reduce((sum, ms) => sum + ms, 0);

export const totalRemaining = (s: Session, now: number) => totalBudgetMs(s.mode) - totalSpent(s, now);
