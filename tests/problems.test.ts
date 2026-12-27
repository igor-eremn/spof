import { describe, expect, it } from "vitest";
import { checkProblem, checkQuestions } from "../src/problems/check";
import { findQuestion, generalIncidents, problems } from "../src/problems";

// Failures name the file and field, never the question, so problems stay unseen.
describe("problem files", () => {
  it.each(problems.map((p) => [p.id, p] as const))("%s fits the schema", (_, problem) => {
    expect(checkProblem(problem)).toEqual([]);
  });
  it("there are at least ten, with enough questions that two full rounds share no deep dive", () => {
    expect(problems.length).toBeGreaterThanOrEqual(10);
    const thin = problems.filter((p) => p.deepDives.length < 6 || p.incidents.length < 5 || p.deepDives.some((d) => d.followUps.length < 2));
    expect(thin.map((p) => p.id)).toEqual([]);
  });
  it("general incidents fit the schema", () => {
    expect(checkQuestions(generalIncidents, "general", 1)).toEqual([]);
  });
  it("question ids are unique", () => {
    const ids = [
      ...generalIncidents,
      ...problems.flatMap((p) => [...p.twists, ...p.incidents, ...p.deepDives, ...p.deepDives.flatMap((d) => d.followUps)]),
    ].map((q) => q.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});

describe("checkProblem", () => {
  const good = problems[0]!;
  it("names the bad field", () => {
    expect(checkProblem({ ...good, twists: good.twists.slice(0, 2) })).toEqual(["twists"]);
    expect(checkProblem({ ...good, prompt: undefined })).toEqual(["prompt"]);
    expect(checkProblem({ ...good, difficulty: "extreme" })).toEqual(["difficulty"]);
    expect(checkProblem({ ...good, deepDives: good.deepDives.map((d) => ({ ...d, followUps: [] })) })).toEqual([
      ...good.deepDives.map((_, i) => `deepDives[${i}].followUps`),
    ]);
    expect(checkProblem({ ...good, incidents: [...good.incidents, { id: "x", text: "", stresses: [] }] })).toEqual([`incidents[${good.incidents.length}].text`]);
    expect(checkProblem(null)).toEqual(["(not an object)"]);
  });
});

it("findQuestion finds every kind of question", () => {
  const p = problems[0]!;
  for (const q of [p.incidents[0]!, p.deepDives[0]!, p.deepDives[0]!.followUps[0]!, generalIncidents[0]!]) {
    expect(findQuestion(p, q.id)?.id).toBe(q.id);
  }
});
