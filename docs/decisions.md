# Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-26 | **No backend.** | Sessions are private to one browser, and nothing needs a server. The cost: questions ship inside the app, so developer tools can reveal them. |
| 2026-12-26 | **Time is calculated from a log of events, not counted down.** | A refresh, a crash or a sleeping laptop can't lose or pause time, and the report's timeline comes from the same log. |
| 2026-12-26 | **The incident is in 0.1, not 0.2.** | Full round's 45 minutes include 4 for the incident. |
| 2026-12-26 | **Excalidraw's fonts are copied into the app at build time.** | By default they're downloaded from another site during the session. |
| 2026-12-26 | **A session and its report share one address.** | The report is what a submitted session looks like, so there's nothing to keep in step. |
| 2026-12-26 | **Typed text on the board uses a monospaced font and is wrapped by column.** | The result doesn't depend on whether a font has loaded yet. |
| 2026-12-26 | **Browser tests run in installed Chrome.** | It's the browser the PDF is built for. |
| 2026-12-26 | **Drawing in a zone opens its section.** | Blocking other zones would stop you from fixing an earlier section. This way the clock always counts the section you're working on. |
| 2026-12-26 | **At the Blank level, sections are recognised by their names.** | The report has to say which sections were missed or late. Names it doesn't recognise are listed as extra. |
| 2026-12-26 | **Every problem has at least six deep dives and five incidents.** | Two full rounds in a row then share no deep dive. |
| 2026-12-26 | **The typeface is B612, shipped with the app.** | It was drawn for aircraft cockpit screens, so it suits a control room and stays readable when small. |
| 2026-12-26 | **The incident's tone is generated, and off by default.** | No audio file to ship, and nobody is surprised by sound. |
