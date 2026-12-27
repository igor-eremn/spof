import { expect, it } from "vitest";
import { boardText } from "../src/report/boardText";

const shape = (id: string, x = 0, extra: object = {}) => ({ id, type: "rectangle", x, y: 0, width: 100, height: 60, ...extra });
const label = (id: string, containerId: string, text: string) => ({ id, type: "text", containerId, x: 0, y: 0, width: 10, height: 10, text, originalText: text });
const free = (id: string, x: number, text: string) => ({ id, type: "text", containerId: null, x, y: 20, width: 20, height: 10, text, originalText: text });
const arrow = (id: string, from: string | null, to: string | null, extra: object = {}) => ({
  id, type: "arrow", x: 0, y: 0, width: 1, height: 1, startArrowhead: null, endArrowhead: "arrow",
  startBinding: from && { elementId: from }, endBinding: to && { elementId: to }, ...extra,
});

it("lists components and connections", () => {
  expect(
    boardText([
      shape("c"), label("cl", "c", "Client"),
      shape("s", 200, { type: "ellipse" }), label("sl", "s", "Link\nService"),
      shape("r", 400), free("rf", 430, "Redis"),
      arrow("a1", "c", "s"), label("a1l", "a1", "GET /{code}"),
      arrow("a2", "s", "r"),
    ]),
  ).toEqual(["Components: Client, Link Service, Redis", "Client -> Link Service: GET /{code}", "Link Service -> Redis"]);
});

it("reads direction from the arrowheads", () => {
  const two = [shape("a"), label("al", "a", "A"), shape("b", 200), label("bl", "b", "B")];
  const line = (start: string | null, end: string | null) =>
    boardText([...two, arrow("x", "a", "b", { startArrowhead: start, endArrowhead: end })])[1];
  expect([line(null, "arrow"), line("arrow", null), line("arrow", "arrow"), line(null, null)]).toEqual([
    "A -> B", "B -> A", "A <-> B", "A -- B",
  ]);
});

it("counts what isn't attached instead of guessing", () => {
  expect(boardText([shape("a"), label("al", "a", "A"), arrow("x", "a", null), arrow("y", null, null), arrow("z", "a", "gone"), { ...shape("l"), type: "line" }])).toEqual([
    "Components: A", "Unattached arrows: 3", "Lines without arrowheads or attachments: 1",
  ]);
});

it("tells apart components with the same name or none", () => {
  expect(boardText([shape("a"), label("al", "a", "Worker"), shape("b", 200), label("bl", "b", "Worker"), shape("c", 400), shape("d", 600), arrow("x", "b", "d")])).toEqual([
    "Components: Worker, Worker (2), unnamed rectangle, unnamed rectangle (2)", "Worker (2) -> unnamed rectangle (2)",
  ]);
});

it("lists loose text, and leaves out zones and what was typed in the fields", () => {
  expect(boardText([{ ...shape("zone-api"), type: "frame", name: "3 API" }, free("zone-text-api", 0, "typed"), free("n", 900, "Watch the TTL")])).toEqual([
    "Components: none", "Other text: Watch the TTL",
  ]);
});

it("lets an arrow attach to loose text", () => {
  expect(boardText([free("n", 900, "User"), shape("a"), label("al", "a", "API"), arrow("x", "n", "a")])).toEqual([
    "Components: API, User", "User -> API",
  ]);
});
