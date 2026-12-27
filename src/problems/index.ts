import type { Problem, Question } from "../session/types";
import general from "./general-incidents.json";
import notificationSystem from "./notification-system.json";
import rateLimiter from "./rate-limiter.json";
import urlShortener from "./url-shortener.json";

// The casts are safe because tests/problems.test.ts checks every file before each build.
export const problems = [urlShortener, rateLimiter, notificationSystem] as Problem[];
export const generalIncidents: Question[] = general;

export const findProblem = (id: string) => problems.find((p) => p.id === id);

export const findQuestion = (problem: Problem, id: string): Question | undefined =>
  [...problem.twists, ...problem.deepDives, ...problem.deepDives.flatMap((d) => d.followUps), ...problem.incidents, ...generalIncidents].find(
    (q) => q.id === id,
  );
