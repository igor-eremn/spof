import { MINUTE, totalBudgetMs } from "../session/sections";
import type { Problem, Session } from "../session/types";
import { findQuestion } from "../problems";

export const TARGET_LEVELS = ["Junior", "Mid-level", "Senior", "Staff"] as const;
export type TargetLevel = (typeof TARGET_LEVELS)[number];

/** The same words as in the README, so that reviews can be compared. */
export const TEMPLATE = `You are reviewing a timed system design interview answer. The PDF is attached.
The candidate had {minutes} minutes, no hints and no reference material.
Target level: {level}.

Problem: {prompt}
Twist: {twist}
A working answer covers: {mustCover}
A strong answer may add: {strongSignals}
Common mistakes: {commonMistakes}

Rules:
- There is more than one correct design. Judge whether this one works, not
  whether it matches a model answer.
- Quote the PDF as evidence for each score. If something isn't there, say
  "not shown". Don't assume that the candidate knew it.
- Judge only the sections that this mode includes.
- Be direct. Don't soften a weak score.

1. How close is it? List each "working answer" point as covered, partly
   covered or missing, then give the count covered.

2. Score each from 1 to 4 (1 missing, 2 partial, 3 solid, 4 strong):
   - Requirements and scope
   - Entities and API
   - High-level design works end to end
   - Deep dives and follow-ups
   - Incident: calm first action, real fix, prevention
   - Trade-offs: options named, choice explained
   - Delivery: right order, good use of time

3. What to work on:
   - The three biggest gaps, most important first
   - For each gap, the concept to study and one question I should be able to
     answer next time
   - One thing that was good and should be kept

4. Hire, lean hire, lean no hire or no hire, with one sentence why.`;

export function reviewPrompt(s: Session, problem: Problem, level: TargetLevel): string {
  const values: Record<string, string> = {
    minutes: String(totalBudgetMs(s.mode) / MINUTE),
    level,
    prompt: problem.prompt,
    twist: (s.twistId && findQuestion(problem, s.twistId)?.text) || "None",
    mustCover: problem.reference.mustCover.join("; "),
    strongSignals: problem.reference.strongSignals.join("; "),
    commonMistakes: problem.reference.commonMistakes.join("; "),
  };
  return TEMPLATE.replace(/\{(\w+)\}/g, (placeholder, name: string) => values[name] ?? placeholder);
}
