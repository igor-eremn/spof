import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { problems } from "../src/problems";
import { reviewPrompt, TEMPLATE } from "../src/report/reviewPrompt";
import type { Session } from "../src/session/types";

it("uses the README's words", () => {
  expect(readFileSync("README.md", "utf8")).toContain(TEMPLATE);
});

it("fills in everything", () => {
  const p = problems[0]!;
  const text = (twistId: string | null) => reviewPrompt({ mode: "standard", twistId } as Session, p, "Senior");
  expect(text(null)).toContain("The candidate had 35 minutes");
  expect(text(null)).toContain("Target level: Senior.");
  expect(text(null)).toContain("Twist: None");
  expect(text("url-t1")).toContain(`Twist: ${p.twists[0]!.text}`);
  expect(text(null)).toContain(p.reference.mustCover.at(-1));
  expect(text(null)).not.toMatch(/\{\w+\}/);
});
