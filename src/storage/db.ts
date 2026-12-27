import { openDB, type DBSchema } from "idb";
import { findProblem } from "../problems";
import { followUpOpen, has } from "../session/clock";
import type { Session } from "../session/types";

interface Schema extends DBSchema {
  sessions: { key: string; value: Session };
}

const open = () =>
  openDB<Schema>("spof", 1, { upgrade: (db) => void db.createObjectStore("sessions", { keyPath: "id" }) });

let connection: ReturnType<typeof open> | undefined;
/** Opens the database once. A failure isn't remembered, so the next call tries again. */
const db = () =>
  (connection ??= open().catch((error: unknown) => {
    connection = undefined;
    throw error;
  }));

export const getSession = async (id: string) => (await db()).get("sessions", id);
export const putSession = async (s: Session) => void (await (await db()).put("sessions", s));

/** The most recent session that wasn't submitted. Skips sessions whose problem no longer exists. */
export async function getUnfinished(): Promise<Session | undefined> {
  const all = await (await db()).getAll("sessions");
  return all
    .filter((s) => !has(s, "submit") && findProblem(s.problemId))
    .sort((a, b) => b.startedAt - a.startedAt)[0];
}

/** Questions this browser has shown for a problem. Sealed ones that were never reached don't count. */
export async function usedQuestionIds(problemId: string): Promise<Set<string>> {
  const all = await (await db()).getAll("sessions");
  return new Set(
    all
      .filter((s) => s.problemId === problemId)
      .flatMap((s) => [
        ...(has(s, "lock") ? s.deepDives.map((d) => d.id) : []),
        ...s.deepDives.filter((d) => followUpOpen(s, d.id)).map((d) => d.followUpId),
        ...(s.incidentId && has(s, "incidentStart") ? [s.incidentId] : []),
      ]),
  );
}

/** Held by the tab that has the session open, so that two tabs never overwrite each other. */
export const lockName = (id: string) => `spof-session-${id}`;
