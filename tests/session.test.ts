import { describe, expect, it } from "vitest";
import {
  addSection, canEdit, endIncident, lock, openFollowUp, openSection, setBoard, setText, startSession, submit, tick,
} from "../src/session/actions";
import { formatTime } from "../src/app/Clock";
import { currentSection, has, remaining, spent, totalRemaining } from "../src/session/clock";
import { fieldsOf, formatCheck, totalBudgetMs } from "../src/session/sections";
import type { Level, Mode, Problem, Question, Session, Variant } from "../src/session/types";

const min = (n: number) => n * 60_000;
const T0 = 1_800_000_000_000;
const q = (id: string): Question => ({ id, text: id, stresses: [] });
const problem: Problem = {
  id: "p", title: "P", difficulty: "easy", prompt: "p", scale: [], usesDataFlow: true, twists: [q("t1"), q("t2")],
  deepDives: ["d1", "d2", "d3", "d4"].map((id) => ({ ...q(id), followUps: [q(`${id}-f`)] })),
  incidents: [q("i1"), q("i2")],
  reference: { mustCover: [], strongSignals: [], commonMistakes: [] },
};
const start = (mode: Mode = "full", random = () => 0.5, used = new Set<string>(), variant: Variant = "classic", level: Level = "names") =>
  startSession({ id: "s", problem, generalIncidents: [q("g1")], mode, variant, level, now: T0, random, used });
/** Runs the app for a while, as an open tab would. */
const run = (s: Session, from: number, to: number) => {
  for (let t = from; t < to; t += 1000) s = tick(s, t);
  return tick(s, to);
};
const locked = (at = T0 + min(20)) => lock(tick(start(), at), at, []);
const dd = (s: Session) => s.deepDives[0]!.id;

describe("clock", () => {
  it("counts time for the open section and adds up revisits", () => {
    let s = openSection(start(), "entities", T0 + min(3));
    s = openSection(s, "requirements", T0 + min(4));
    const reloaded = JSON.parse(JSON.stringify(s)) as Session;
    for (const each of [s, reloaded]) {
      expect(spent(each, T0 + min(6)).requirements).toBe(min(5));
      expect(spent(each, T0 + min(6)).entities).toBe(min(1));
      expect(remaining(each, "requirements", T0 + min(7))).toBe(-min(1));
      expect(totalRemaining(each, T0 + min(6))).toBe(min(39));
    }
  });
  it("keeps counting through a long gap, and records it as time away", () => {
    const s = tick(tick(start(), T0 + 1000), T0 + 1000 + min(120));
    expect(spent(s, T0 + 1000 + min(120)).requirements).toBe(1000 + min(120));
    expect(s.events.filter((e) => e.type === "away")).toEqual([{ type: "away", at: T0 + 1000, until: T0 + 1000 + min(120) }]);
  });
  it("ignores a one-second gap", () => {
    expect(tick(start(), T0 + 1000).events).toHaveLength(1);
  });
  it("records a short absence when the tab was hidden", () => {
    expect(tick(start(), T0 + 1000, 0).events.at(-1)).toEqual({ type: "away", at: T0, until: T0 + 1000 });
  });
  it("shares the design budget with data flow", () => {
    let s = openSection(start(), "dataFlow", T0);
    s = openSection(s, "design", T0 + min(4));
    expect(remaining(s, "design", T0 + min(5))).toBe(min(10));
    expect(remaining(s, "dataFlow", T0 + min(5))).toBe(min(10));
  });
  it("gives back no time when the computer's clock moves backwards", () => {
    const s = tick(start(), T0 + min(4));
    expect(remaining(s, "requirements", T0 - min(60))).toBe(min(1));
    const moved = openSection(tick(s, T0 - min(60)), "entities", T0 - min(60));
    expect(spent(moved, T0 - min(60))).toMatchObject({ requirements: min(4), entities: 0 });
  });
  it("stops at submit", () => {
    const s = submit(start("blank"), T0 + min(5));
    expect(spent(s, T0 + min(500)).requirements).toBe(min(5));
  });
});

it("formats time left and time over", () => {
  expect([formatTime(min(5)), formatTime(1), formatTime(0), formatTime(-1), formatTime(-61_000)]).toEqual(["05:00", "00:01", "00:00", "00:00", "01:01"]);
});

describe("lock", () => {
  it("freezes sections 1 to 5 and the main board", () => {
    const s = locked();
    expect(currentSection(s)).toBe("deepDives");
    expect(canEdit(s, "design.walkthrough")).toBe(false);
    expect(setText(s, "requirements.functional", "x")).toBe(s);
    expect(setBoard(s, "main", [1])).toBe(s);
    expect(setBoard(s, "deepDive", [1]).deepDiveBoard).toEqual([1]);
    expect(openSection(s, "requirements", T0 + min(21))).toBe(s);
  });
  it("happens once, and never in blank mode", () => {
    const s = locked();
    expect(lock(s, T0 + min(21), [])).toBe(s);
    const blank = start("blank");
    expect(lock(blank, T0, [])).toBe(blank);
    expect(blank.deepDives).toEqual([]);
    expect(blank.incidentId).toBeNull();
  });
  it("keeps later sections closed until then", () => {
    const s = start();
    expect(openSection(s, "deepDives", T0)).toBe(s);
    expect(openSection(s, "final", T0)).toBe(s);
    expect(openSection(s, "incident", T0)).toBe(s);
    expect(canEdit(s, `dd.${dd(s)}.choice`)).toBe(false);
    expect(openFollowUp(s, dd(s), T0)).toBe(s);
  });
});

describe("follow-ups", () => {
  it("freeze the answer above and nothing else", () => {
    const before = locked();
    expect(canEdit(before, `fu.${dd(before)}.answer`)).toBe(false);
    const s = openFollowUp(before, dd(before), T0 + min(21));
    expect(canEdit(s, `dd.${dd(s)}.choice`)).toBe(false);
    expect(canEdit(s, `fu.${dd(s)}.answer`)).toBe(true);
    expect(canEdit(s, `dd.${s.deepDives[1]!.id}.choice`)).toBe(true);
    expect(openFollowUp(s, dd(s), T0 + min(22))).toBe(s);
  });
});

describe("incident", () => {
  it("is due between 25% and 75% of the deep dive time", () => {
    expect(start("full", () => 0).incidentAfterMs).toBe(min(3));
    expect(Math.abs(start("full", () => 0.999).incidentAfterMs - min(9))).toBeLessThan(1000);
  });
  it("arrives on time, and the deep dive clock waits for it", () => {
    const at = T0 + min(20);
    const before = run(locked(at), at, at + min(6) - 1000);
    expect(has(before, "incidentStart")).toBe(false);
    const s = run(before, at + min(6) - 1000, at + min(8));
    expect(currentSection(s)).toBe("incident");
    expect(spent(s, at + min(8))).toMatchObject({ deepDives: min(6), incident: min(2) });
    expect(canEdit(s, "incident.first")).toBe(true);
    expect(canEdit(s, `dd.${dd(s)}.choice`)).toBe(false);
    expect(openSection(s, "final", at + min(8))).toBe(s);
    expect(submit(s, at + min(8))).toBe(s);
    const after = run(endIncident(s, at + min(8)), at + min(8), at + min(12));
    expect(currentSection(after)).toBe("deepDives");
    expect(spent(after, at + min(12)).deepDives).toBe(min(10));
    expect(canEdit(after, "incident.first")).toBe(false);
    expect(after.events.filter((e) => e.type === "incidentStart")).toHaveLength(1);
  });
  it("can't be avoided by finishing early", () => {
    const at = T0 + min(21);
    for (const s of [openSection(locked(), "final", at), submit(locked(), at)]) {
      expect(currentSection(s)).toBe("incident");
      const done = openSection(endIncident(s, at + 1), "final", at + 2);
      expect(currentSection(done)).toBe("final");
      expect(has(submit(done, at + 3), "submit")).toBe(true);
    }
  });
});

describe("submit", () => {
  it("needs the lock first in a full round, unless submitting as it is", () => {
    const s = start();
    expect(submit(s, T0 + 1)).toBe(s);
    expect(has(submit(s, T0 + 1, true), "submit")).toBe(true);
  });
  it("records the time away when submitting as it is, without starting the incident", () => {
    const s = submit(locked(), T0 + min(200), true);
    expect(s.events.slice(-2).map((e) => e.type)).toEqual(["away", "submit"]);
  });
  it("freezes everything", () => {
    const s = submit(locked(), T0 + min(21), true);
    const at = T0 + min(22);
    for (const next of [
      tick(s, at), openSection(s, "final", at), openFollowUp(s, dd(s), at), endIncident(s, at),
      setText(s, `dd.${dd(s)}.choice`, "x"), setBoard(s, "deepDive", [1]), submit(s, at, true),
    ]) expect(next).toBe(s);
  });
});

describe("picking questions", () => {
  it("prefers unused ones, and still works when all are used", () => {
    for (const r of [0, 0.3, 0.7, 0.999]) {
      const s = start("full", () => r, new Set(["d2", "i1", "g1"]));
      expect(s.deepDives.map((d) => d.id).sort()).toEqual(["d1", "d3", "d4"]);
      expect(s.incidentId).toBe("i2");
      expect(s.deepDives[0]!.followUpId).toBe(`${dd(s)}-f`);
    }
    const all = new Set(["d1", "d2", "d3", "d4", "i1", "i2", "g1"]);
    expect(start("full", () => 0.5, all).deepDives).toHaveLength(3);
    expect(start("full", () => 0.5, all).incidentId).not.toBeNull();
  });
});

describe("modes", () => {
  it("have the minutes and questions the README promises", () => {
    const facts = (["blank", "standard", "full", "redraw"] as const).map((mode) => {
      const s = start(mode);
      return [totalBudgetMs(mode) / min(1), s.deepDives.length, s.incidentId !== null];
    });
    expect(facts).toEqual([[25, 0, false], [35, 2, true], [45, 3, true], [10, 0, false]]);
  });
  it("redraw is one section without text, whatever the level", () => {
    const s = start("redraw", () => 0.5, new Set(), "classic", "blank");
    expect(currentSection(s)).toBe("design");
    expect(fieldsOf(s, "design")).toEqual([]);
    expect(openSection(s, "requirements", T0 + 1)).toBe(s);
    expect(has(submit(s, T0 + 1), "submit")).toBe(true);
  });
});

describe("twists", () => {
  const twist = (variant: Variant, random = () => 0.5, used = new Set<string>()) => start("blank", random, used, variant).twistId;
  it("follow the choice in the lobby", () => {
    expect(twist("classic")).toBeNull();
    expect(["t1", "t2"]).toContain(twist("twisted"));
    expect(twist("surprise", () => 0.9)).toBeNull();
    expect(twist("surprise", () => 0.1)).not.toBeNull();
    expect(twist("twisted", () => 0.5, new Set(["t1"]))).toBe("t2");
  });
});

describe("blank level", () => {
  const blank = () => start("full", () => 0.5, new Set(), "classic", "blank");
  it("has no sections until someone adds them, and recognises the format's", () => {
    const empty = blank();
    expect(currentSection(empty)).toBe("unnamed");
    expect(openSection(empty, "requirements", T0 + 1)).toBe(empty);
    expect(addSection(empty, "  ", T0 + 1)).toBe(empty);
    let s = empty;
    ["Scope", "API design", "Data model", "Risks", "Endpoints"].forEach((name, i) => (s = addSection(s, name, T0 + min(i + 1))));
    expect(s.ownSections.map((own) => own.id)).toEqual(["requirements", "api", "entities", "extra4", "extra5"]);
    expect(currentSection(s)).toBe("extra5");
    expect(spent(s, T0 + min(7))).toMatchObject({ unnamed: min(1), requirements: min(1), extra4: min(1), extra5: min(2) });
    expect(totalRemaining(s, T0 + min(7))).toBe(min(38));
    expect(fieldsOf(s, "extra4")).toEqual([{ key: "extra4.notes", label: "Notes" }]);
    expect(canEdit(s, "extra4.notes")).toBe(true);
    expect(formatCheck(s)).toEqual({ missed: ["4 Data flow", "5 High-level design"], late: ["Data model"], extra: ["Risks", "Endpoints"] });
  });
  it("is the only level where sections can be added, and only before the lock", () => {
    const named = start();
    expect(addSection(named, "Scope", T0 + 1)).toBe(named);
    const s = lock(blank(), T0 + 1, []);
    expect(addSection(s, "Scope", T0 + 2)).toBe(s);
  });
});
