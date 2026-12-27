# Prompt for writing a new problem

Give this to an AI that can write files in the repo. If you'll practise the problem yourself, don't open the file. Run `npm test` instead: failures name the field, never the question.

After it's written, add the file to `src/problems/index.ts`.

```
Write a system design interview problem about: {topic}

Save it as src/problems/{id}.json, matching the Problem type in
src/session/types.ts. Use src/problems/url-shortener.json as the example of
the format. Then add it to src/problems/index.ts and run npm test.

Do not show me any of the file's contents, in your reply or in a diff.

Rules:
- Write everything in original words. Don't copy text from courses, books or
  other sites.
- prompt: 2 to 4 sentences, as an interviewer would say them. Don't hint at
  the solution.
- scale: only facts that change the design.
- usesDataFlow: true only for pipelines, where the order of steps matters.
- twists: at least 3. Each must break an ordinary answer to the problem, not
  add a feature to it.
- deepDives: at least 6, on different weak points, so that two full rounds
  share none. Each has at least two follow-ups that push on a likely answer.
- incidents: at least 5. Each is a surprise during operation, in one or two
  sentences, with a calm first action to find.
- reference.mustCover: what a working answer needs. Allow for more than one
  correct design.
- reference.strongSignals: what a senior answer adds.
- reference.commonMistakes: mistakes people really make on this problem.
- Every question id is unique, with a short prefix for the problem.
```
