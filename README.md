<img src="public/logo.svg" alt="" width="72" height="72">

# SPOF

**Single Point of Failure: a system design exam room where the only thing that can fail is you.**

*No hints. No AI. Just you.*

Pick a problem, start the clock and design it alone on a sectioned whiteboard. Survive the follow-up questions and one incident you didn't see coming. Leave with a PDF that any AI or human can review.

Most practice tools put an AI beside you while you work. SPOF keeps it out of the room until you've finished.

[![The lobby: a large clock at 45:00, the plan for a full round, and the list of problems](docs/media/lobby.png)](docs/media/demo.mp4)

[Watch the demo](docs/media/demo.mp4) (under a minute, no sound).

| | |
|---|---|
| ![High-level design with three connected boxes on the board](docs/media/design.png) | ![An incident slides over the work and the screen edge turns red](docs/media/incident.png) |
| Every section has its own zone, clock and text field | The incident arrives when it likes |

## Run it

You need Node 22 or newer. SPOF is built for Chrome on a computer.

```bash
npm install
npm run dev
```

Then open <http://localhost:5173/spof/>. `npm test` checks the rules and the problems. `npm run e2e` plays whole sessions in Chrome.

Want to add a problem? See [CONTRIBUTING.md](CONTRIBUTING.md).

### Link to a problem

A link can fill in the lobby for you. It never starts the clock.

```
http://localhost:5173/spof/#/new/url-shortener?mode=blank&version=classic&board=labelled
```

The name after `new/` is the problem's file name in `src/problems/`, without `.json`. Anything left out or misspelled falls back to the default.

| Option | Values | Default |
|---|---|---|
| `mode` | `blank`, `standard`, `full`, `redraw` | `full` |
| `version` | `classic`, `twisted`, `surprise` | `classic` |
| `board` | `labelled`, `names`, `blank` | `labelled` |

## Features

- **Classic or twisted problems.** Take the standard URL shortener, or one where every link dies after 24 hours and its code gets reused.
- **A whiteboard with sections.** Requirements, entities, API and high-level design each have their own zone, always in the same order.
- **A text field for every section.** What you type also appears in its zone, so the board fills up as it would in a real interview.
- **Deep dives after you commit.** They stay sealed until you lock the high-level design.
- **Follow-up questions.** Answer a deep dive and the next question pushes on it, as an interviewer would.
- **One random incident.** A tricky question interrupts you at a time you can't predict.
- **Real time pressure.** Sessions run from 25 to 45 minutes, plus a 10-minute redraw. There's no pause button.
- **One PDF.** Every board, every answer and where your time went.
- **Ready for review.** A built-in prompt tells an AI how to judge how close you got and what to study next.
- **Local first.** No account, server or API key. Sessions stay in your browser.

## How a session works

1. **Pick** a problem, a mode, and classic, twisted or surprise me.
2. **Design** section by section on the board and in the text fields.
3. **Lock** the high-level design. A snapshot is saved and the deep dives open.
4. **Defend** it through the deep dives and their follow-ups.
5. **Handle the incident** when it arrives.
6. **Submit** and save the PDF.
7. **Review** by giving the PDF and the copied prompt to an AI, a friend or a mentor.

## The delivery format

Every session uses the same order, so that after enough blank pages you follow it without thinking.

| # | Section | What goes in it |
|---|---|---|
| 1 | **Requirements** | Top three features, quality targets with numbers, what's out of scope |
| 2 | **Core entities** | The main things the system stores and moves |
| 3 | **API** | The contract between the system and its users |
| 4 | **Data flow** (optional) | Ordered steps, for pipelines such as a web crawler |
| 5 | **High-level design** | Boxes, arrows, and how one request travels through them |
| 6 | **Deep dives** | Bottlenecks, edge cases and quality targets, with trade-offs |

The order follows Hello Interview's [delivery framework](https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery). SPOF isn't affiliated with Hello Interview.

### Learning the format

The help fades as you improve. Choose a level in the lobby:

| Level | What the board shows |
|---|---|
| **Labelled** | Section names, plus one line on what belongs in each |
| **Names only** | Section names |
| **Blank** | Nothing. You create and name each section yourself |

At the Blank level, the PDF shows which sections you missed or did out of order.

## Modes

| Minutes for | Blank page | Standard | Full round | Redraw |
|---|---|---|---|---|
| Requirements | 5 | 4 | 5 | – |
| Core entities | 2 | 2 | 2 | – |
| API | 4 | 4 | 5 | – |
| High-level design | 14 | 12 | 15 | 10 |
| Deep dives and follow-ups | – | 8 | 12 | – |
| Incident | – | 3 | 4 | – |
| Final check | – | 2 | 2 | – |
| **Total** | **25** | **35** | **45** | **10** |

- **Blank page** is for a problem you haven't studied yet.
- **Redraw** is board only, from memory.
- Data flow takes its time from the high-level design.
- You can move on early. Going over is recorded, not blocked.

---

# Build spec

Everything below is for whoever builds this, human or AI agent. Finish one milestone and check its "done when" line before starting the next.

## Stack

- React, TypeScript (strict) and Vite
- `@excalidraw/excalidraw` for the boards (MIT licence)
- IndexedDB, through `idb`, for sessions and autosave
- Print stylesheet and the browser's "Save as PDF" for export
- Vitest for logic, Playwright for the main flow
- GitHub Pages for hosting, as a static site

There is no backend. Adding one needs a written reason in `docs/decisions.md`.

## Screens

| Screen | What it does |
|---|---|
| **Lobby** | Problem list, classic / twisted / surprise me, mode, label level, past sessions, Start |
| **Session** | Section list and clock on top, text on the left, board on the right, adjustable split |
| **Lock** | Confirms that the high-level design will be frozen, then opens the deep dives |
| **Report** | PDF preview, Save as PDF, Copy review prompt, reference points |

## The boards

There are two boards per session.

**Main board**, used until the lock:

```
+----------------+----------------------------------+
| 1 Requirements |                                  |
+----------------+                                  |
| 2 Entities     |       5 High-level design        |
+----------------+                                  |
| 3 API          |                                  |
+----------------+                                  |
| 4 Data flow    |                                  |
+----------------+----------------------------------+
```

**Deep dive board**, used after the lock. It starts as a copy of the high-level design, so changes never touch the locked version.

- Zones are Excalidraw frames with fixed ids. At the Blank level there are no frames until the user adds one.
- Text goes one way, from a section's field to its zone. The mirrored text is locked on the board, so there's only one place to edit it.
- Drawing is allowed in every zone. Starting to draw in a zone opens its section, so the clock and the text fields follow.
- Choosing a section moves the board to its zone and puts the cursor in its field.

## Text fields

| Section | Fields |
|---|---|
| Requirements | Functional (top 3), non-functional (with numbers), out of scope |
| Core entities | List, with the important fields of each |
| API | Endpoints or messages, with request and response |
| Data flow | Ordered steps |
| High-level design | How one request moves through the board |
| Each deep dive | Options considered, choice, what that choice costs |
| Each follow-up | One short answer |
| Incident | First action, the fix, how to stop it happening again |
| Final check | Weakest point, and what I'd do with another hour |

## Questions during a session

| Type | When it appears | How many |
|---|---|---|
| **Twist** | At the start, as part of the problem | 0 or 1 |
| **Deep dive** | After the lock | 2 in Standard, 3 in Full round |
| **Follow-up** | After its deep dive is answered | 1 per deep dive |
| **Incident** | At a random moment after the lock | 1 |

- **Surprise me** decides between classic and twisted, and doesn't say which until Start.
- **Follow-ups** are written for the problem, not generated live. Opening one freezes the deep dive answer above it.
- **The incident** is drawn from the problem's own list plus a general list that fits any problem. It arrives between 25% and 75% of the way through the deep dive time, interrupts whatever is open, and starts its own clock.
- Random choices favour questions this browser hasn't used for that problem. They're stored at Start, so a refresh can't reroll them.

## Session rules

These rules are the product. Test them.

1. Twists, deep dives, follow-ups and incidents are never visible before they're due.
2. The app stores timestamps, not a running counter. A refresh or a sleeping laptop must not reset or pause the clock.
3. There is no pause button. Time away from the tab is recorded in the report.
4. After the lock, the main board and its text are read-only.
5. When time ends, a banner appears and work can continue. Overtime is shown in the report.
6. Reference points unlock only after Submit.
7. Everything autosaves. Closing the browser loses at most two seconds of work.

## Problem format

One JSON file per problem in `src/problems/`, checked by a schema at build time.

```ts
type Problem = {
  id: string;                 // "url-shortener"
  title: string;
  difficulty: "easy" | "medium" | "hard";
  prompt: string;             // 2-4 sentences, as an interviewer would say it
  scale: string[];            // facts given only if they change the design
  usesDataFlow: boolean;
  twists: Question[];         // at least 3
  deepDives: (Question & { followUps: Question[] })[]; // at least 6, with 2 follow-ups each
  incidents: Question[];      // at least 5
  reference: {                // locked until Submit
    mustCover: string[];      // a working answer needs these
    strongSignals: string[];  // what a senior answer adds
    commonMistakes: string[];
  };
};

type Question = {
  id: string;
  text: string;
  stresses: string[];         // e.g. ["expiry", "cache invalidation"]
};
```

### Example: URL shortener

**Prompt:** Design a service that turns long links into short ones and sends visitors to the original address.

**Twist:** Every link expires 24 hours after it's created, and an expired code can be used again.

| Deep dive | Follow-up |
|---|---|
| How do you guarantee that two links never get the same code? | The machine handing out codes dies. What happens to the next request? |
| How do you keep redirects fast with far more reads than writes? | A link was just disabled for phishing. How soon does every visitor stop being redirected? |
| The product team wants click counts for the last hour. How, without slowing redirects? | The counts are 3% too high. Where would you look first? |

**Incidents:**
- One link is shown on live TV and gets 200,000 visits a second.
- Someone creates ten million spam links overnight.
- A release sent visitors to the wrong pages for six minutes, and browsers cached those redirects.

**General incidents, for any problem:**
- Your main database is read-only for the next 20 minutes. What still works?
- The monthly bill tripled and traffic didn't. What do you check?
- Remove one component from your design. Which one, and what do you lose?

### Writing new problems with AI

Problems are generated ahead of time, so the app needs no API key. Keep the generation prompt in `docs/problem-prompt.md`. If you'll practise a problem yourself, have the AI write the file and run the schema check without reading it.

Write every problem in original words. Don't copy text, diagrams or answers from courses or other sites.

## The PDF

It's styled as an incident report. Order:

1. **Cover:** problem, twist, mode, label level, date, planned and actual minutes
2. **Timeline:** one bar per section, planned against actual, with the lock, the incident, overtime and time away marked
3. **Written sections**, in the order they were done
4. **Main board**, on its own landscape page
5. **Deep dives**, each with its follow-up
6. **Incident**, with the minute it arrived
7. **Deep dive board**, on its own landscape page
8. **Final check**
9. **Boards as text**

Rules:

- Text must be selectable. Never export a page as one image.
- Boards go in as SVG, on a white background, whatever theme the app uses.
- Leave empty sections in, marked "Left empty". A gap is useful feedback.
- File name: `spof-url-shortener-2027-01-04.pdf`

### Boards as text

AI models can misread arrows in a picture, so the report also lists each board in words. Build it from Excalidraw's data: shapes with their labels, and arrows with the shapes they're attached to.

```
Components: Client, API Gateway, Link Service, Redis, Postgres
Client -> API Gateway: GET /{code}
Link Service -> Redis: look up code
Link Service -> Postgres: on cache miss
Unattached arrows: 1
```

An arrow that isn't attached to a shape is counted, never guessed at.

## Review prompt

The report screen copies this, with the problem's reference points filled in.

```
You are reviewing a timed system design interview answer. The PDF is attached.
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

4. Hire, lean hire, lean no hire or no hire, with one sentence why.
```

Compare scores only between reviews done with the same prompt and the same model. Treat them as a direction, not a grade.

A human reviewer needs only the PDF. The seven scoring lines work as a checklist for them too.

## Look

A control room at night. Near-black background, off-white text, a large monospaced clock, and one signal red.

- **Red is rare.** Use it for the last two minutes of a section, overtime and the incident. Nothing else.
- **The incident should feel like being paged.** The screen edge turns red and the question slides over the work. One short sound, off by default.
- **The logo** is a small network of grey dots with a single red one that every line passes through.
- **The report is the opposite:** white, plain and good on paper.
- Respect reduced-motion settings, and never rely on red alone to carry meaning.

## Milestones

### 0.1 Usable
Three problems (URL shortener, rate limiter, notification system), Blank page and Full round modes, sectioned main board, deep dive board, text fields, clock, lock, deep dives with follow-ups, one random incident, autosave and PDF.
**Done when:** a full 45-minute session survives a refresh and produces a PDF with selectable text and both boards.

### 0.2 Unpredictable
Twists, surprise me, Standard and Redraw modes, label levels, boards as text, review prompt, past sessions.
**Done when:** two sessions on the same problem ask different questions, and an AI that sees only the PDF lists every component and connection correctly.

### 0.3 Public
Ten problems, the full look, live demo, screenshots, short demo video, contribution guide for problems.
**Done when:** someone else finishes a session without asking a question.

### Not now
Accounts, cloud sync, AI inside the app, voice, leaderboards, real-time collaboration.

## Repo layout

```
src/
  app/          screens and routing
  session/      clock, section rules, lock, question picking (no React)
  board/        Excalidraw wrapper, zones, SVG export, boards as text
  report/       print layout and review prompt
  problems/     one JSON file per problem, general incidents, schema
  storage/      IndexedDB
docs/
  decisions.md
  problem-prompt.md
  media/        screenshots and the demo video
tests/
```

`session/` holds the rules and must not import React, so it can be tested without a browser.

## Repo details

- **Name:** `spof`
- **Description:** Single Point of Failure: a system design exam room. Timed, no hints, random incidents, ends in a PDF anyone can review.
- **Topics:** `system-design`, `interview-prep`, `whiteboard`, `excalidraw`, `react`, `typescript`, `local-first`

## Licence

MIT
