# Adding a problem

A problem is one JSON file. You don't need to touch any other code.

If you want to practise the problem yourself, let an AI write it with [docs/problem-prompt.md](docs/problem-prompt.md) and don't open the file. The checks never print a question.

## Steps

1. Copy `src/problems/url-shortener.json` to `src/problems/your-problem.json`. The file name matches the `id` inside.
2. Replace every text. Start each question id with a short prefix for your problem, such as `ch-` for chat.
3. Add the file to `src/problems/index.ts`. Problems are listed from easy to hard, then by title.
4. Run the checks:

   ```bash
   npm test
   ```

   A failure names the file and the field, for example `deepDives[2].followUps`.
5. Play it once, in Full round. Choose Twisted to see a twist too.

## What a problem needs

| Field | At least | What makes a good one |
|---|---|---|
| `prompt` | 2 sentences | What an interviewer would say. It doesn't hint at a solution. |
| `scale` | – | Only numbers that change the design. |
| `usesDataFlow` | – | `true` only for pipelines, where the order of steps matters. |
| `twists` | 3 | Breaks the ordinary answer. A twist isn't an extra feature. |
| `deepDives` | 6 | Each aims at a different weak point. |
| `followUps` | 2 for each deep dive | Pushes on the answer most people would give. |
| `incidents` | 5 | A surprise during operation, with a calm first action to find. |
| `reference` | 1 in each list | Allows for more than one correct design. |

`stresses` names the ideas a question tests, such as `["expiry", "cache invalidation"]`.

## Rules

- **Use your own words.** Don't copy text, diagrams or answers from courses, books or other sites.
- **Don't quote questions in issues or pull requests.** Others may still want to practise them. Name the id instead, such as `ch-d2`.
- **Never change what an id means.** The browser uses ids to remember which questions someone has seen. Give a new question a new id.
