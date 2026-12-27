import { describe, expect, it } from "vitest";
import { deepDiveCopy, sectionAt, withZones as place, wrap, zonesOf, type BoardElement } from "../src/board/zones";
import type { Level, Session } from "../src/session/types";

const zones = (text: Record<string, string>, usesDataFlow: boolean, level: Level = "names", ownSections: Session["ownSections"] = []) =>
  zonesOf({ mode: "full", level, usesDataFlow, text, ownSections } as unknown as Session);
const withZones = (els: readonly BoardElement[], text: Record<string, string>, usesDataFlow: boolean) => place(els, zones(text, usesDataFlow));
const zoneBounds = (id: string, usesDataFlow: boolean) => zones({}, usesDataFlow).find((z) => z.id === id)!.bounds;

const box = (id: string, extra: object = {}) =>
  ({ id, type: "rectangle", x: 700, y: 100, width: 100, height: 60, frameId: "zone-design", boundElements: null, ...extra }) as unknown as BoardElement;
const ids = (els: readonly BoardElement[]) => els.map((e) => e.id);

describe("withZones", () => {
  const text = { "requirements.functional": "Shorten a link", "requirements.outOfScope": "Accounts", "api.endpoints": "POST /links" };
  it("adds a frame for each section, with its typed text inside", () => {
    const els = withZones([], text, false);
    expect(els.filter((e) => e.type === "frame").map((e) => (e as { name?: string }).name)).toEqual([
      "1 Requirements", "2 Core entities", "3 API", "5 High-level design",
    ]);
    const typed = els.find((e) => e.id === "zone-text-requirements")!;
    expect(typed).toMatchObject({ locked: true, frameId: "zone-requirements" });
    expect((typed as unknown as { text: string }).text).toBe("Functional (top 3)\nShorten a link\n\nOut of scope\nAccounts");
    expect(ids(els)).not.toContain("zone-text-entities");
  });
  it("puts back moved, deleted or edited zones, and leaves drawings alone", () => {
    const drawn = box("a");
    const good = withZones([drawn], text, true);
    const broken = good.filter((e) => e.id !== "zone-api").map((e) => (e.id === "zone-design" ? { ...e, x: e.x + 50 } : e)) as BoardElement[];
    const fixed = withZones(broken, text, true);
    expect(fixed.find((e) => e.id === "a")).toBe(drawn);
    expect([...ids(fixed)].sort()).toEqual([...ids(good)].sort());
    expect(fixed.find((e) => e.id === "zone-design")).toMatchObject(zoneBounds("design", true));
  });
  it("changes nothing when nothing is wrong", () => {
    const els = withZones([box("a")], text, false);
    expect(withZones(els, text, false)).toBe(els);
  });
  it("drops the text when its field is cleared", () => {
    expect(ids(withZones(withZones([], text, false), {}, false))).not.toContain("zone-text-api");
  });
});

it("zones don't overlap", () => {
  const all = (["requirements", "entities", "api", "dataFlow", "design"] as const).map((s) => zoneBounds(s, true));
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBe(true);
  }));
});

it("labelled zones say what belongs in them, above the typed text", () => {
  const els = place([], zones({ "api.endpoints": "POST /links" }, false, "labelled"));
  const hint = els.find((e) => e.id === "zone-hint-api")!;
  const typed = els.find((e) => e.id === "zone-text-api")!;
  expect(hint).toMatchObject({ text: "The contract between the system and its users" });
  expect(typed.y).toBeGreaterThanOrEqual(hint.y + hint.height);
});

it("the blank level shows only the sections someone added, under their names", () => {
  expect(place([], zones({}, true, "blank"))).toEqual([]);
  const own = [{ id: "api", name: "Contract" }, { id: "extra2", name: "Risks" }, { id: "extra3", name: "Costs" }] as const;
  const els = place([], zones({ "extra2.notes": "Hot keys" }, true, "blank", [...own]));
  expect(els.filter((e) => e.type === "frame").map((e) => (e as { name?: string }).name)).toEqual(["Contract", "Risks", "Costs"]);
  expect(els.find((e) => e.id === "zone-text-extra2")).toMatchObject({ text: "Hot keys" });
  expect(els.find((e) => e.id === "zone-extra2")!.x).not.toBe(els.find((e) => e.id === "zone-extra3")!.x);
});

it("sectionAt finds the zone under a point", () => {
  const inside = (s: "entities" | "design") => {
    const z = zoneBounds(s, false);
    return { x: z.x + 5, y: z.y + 5 };
  };
  expect(sectionAt(withZones([], {}, false), inside("entities"))).toBe("entities");
  expect(sectionAt(withZones([], {}, false), inside("design"))).toBe("design");
  expect(sectionAt(withZones([], {}, false), { x: -50, y: -50 })).toBeNull();
});

it("wrap breaks at words, splits long ones and keeps line breaks", () => {
  expect(wrap("one two three\n\nfour", 8)).toBe("one two\nthree\n\nfour");
  expect(wrap("abcdefghij", 4)).toBe("abcd\nefgh\nij");
  expect(wrap("  indented", 20)).toBe("  indented");
});

describe("deepDiveCopy", () => {
  it("drops zones 1 to 4 and detaches arrows from what was dropped", () => {
    const main = withZones([
      box("note", { frameId: "zone-api", boundElements: [{ id: "arrow", type: "arrow" }] }),
      box("label", { type: "text", frameId: null, containerId: "note" }),
      box("svc", { boundElements: [{ id: "arrow", type: "arrow" }, { id: "gone", type: "arrow" }] }),
      box("loose", { frameId: null }),
      box("arrow", { type: "arrow", startBinding: { elementId: "note" }, endBinding: { elementId: "svc" } }),
    ], { "api.endpoints": "x", "design.walkthrough": "y" }, true);
    const copy = deepDiveCopy(main);
    expect(ids(copy).sort()).toEqual(["arrow", "loose", "svc", "zone-design", "zone-text-design"]);
    expect(copy.find((e) => e.id === "arrow")).toMatchObject({ startBinding: null, endBinding: { elementId: "svc" } });
    expect(copy.find((e) => e.id === "svc")!.boundElements).toEqual([{ id: "arrow", type: "arrow" }]);
    expect(copy.find((e) => e.id === "svc")).not.toBe(main.find((e) => e.id === "svc"));
  });
});
