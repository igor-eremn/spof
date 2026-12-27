import { useEffect, useState } from "react";
import { findProblem, generalIncidents, problems } from "../problems";
import { startSession, submit } from "../session/actions";
import { totalSpent } from "../session/clock";
import { LEVEL_NAMES, MINUTE, MODE_NAMES, totalBudgetMs } from "../session/sections";
import type { Level, Mode, Session, Variant } from "../session/types";
import { getFinished, getSession, getUnfinished, lockName, putSession, usedQuestionIds } from "../storage/db";

const MODE_NOTES: Record<Mode, string> = {
  blank: "Requirements to high-level design. For a problem you haven't studied yet.",
  standard: "Two deep dives with follow-ups, and one incident.",
  full: "Three deep dives with follow-ups, and one incident.",
  redraw: "The board only, from memory. For a problem you've done before.",
};

const VARIANTS: Record<Variant, [name: string, note: string]> = {
  classic: ["Classic", "The problem as it's usually asked."],
  twisted: ["Twisted", "One rule changes, and the usual answer breaks."],
  surprise: ["Surprise me", "Classic or twisted. You find out when the clock starts."],
};

const LEVEL_NOTES: Record<Level, string> = {
  labelled: "Section names, and a line on what belongs in each.",
  names: "Section names.",
  blank: "Nothing. You add and name each section yourself.",
};

const goTo = (id: string) => {
  location.hash = `#/session/${id}`;
};

export function Lobby() {
  const [problemId, setProblemId] = useState(problems[0]!.id);
  const [mode, setMode] = useState<Mode>("full");
  const [variant, setVariant] = useState<Variant>("classic");
  const [level, setLevel] = useState<Level>("labelled");
  const [unfinished, setUnfinished] = useState<Session | null | undefined>();
  const [finished, setFinished] = useState<Session[]>([]);
  const [error, setError] = useState("");

  const run = (work: () => Promise<void>, message: string) => {
    setError("");
    work().catch(() => setError(message));
  };

  useEffect(() => {
    run(
      async () => {
        setUnfinished((await getUnfinished()) ?? null);
        setFinished(await getFinished());
      },
      "This browser isn't letting SPOF save sessions, so a session can't start. Private windows and blocked site data can cause this.",
    );
  }, []);

  const start = () =>
    run(async () => {
      const open = await getUnfinished();
      if (open) return setUnfinished(open);
      const session = startSession({
        id: crypto.randomUUID(),
        problem: findProblem(problemId)!,
        generalIncidents,
        mode,
        variant,
        level,
        now: Date.now(),
        random: Math.random,
        used: await usedQuestionIds(problemId),
      });
      await putSession(session);
      goTo(session.id);
    }, "The session couldn't be saved, so it hasn't started. Check that this browser has free space, then try again.");

  const submitAsItIs = (id: string) =>
    run(async () => {
      const done = await navigator.locks.request(lockName(id), { ifAvailable: true }, async (lock) => {
        if (!lock) return false;
        await putSession(submit((await getSession(id))!, Date.now(), true));
        return true;
      });
      if (done) goTo(id);
      else setError("This session is open in another tab. Submit it there.");
    }, "The session couldn't be submitted. Nothing was lost; try again.");

  return (
    <main className="lobby">
      <h1>SPOF</h1>
      <p className="tagline">A system design exam room where the only thing that can fail is you.</p>
      {error && <p role="alert" className="warning">{error}</p>}

      {unfinished && (
        <section className="panel" aria-label="Unfinished session">
          <h2>{findProblem(unfinished.problemId)!.title} is still running</h2>
          <p>
            {MODE_NAMES[unfinished.mode]}, started {new Date(unfinished.startedAt).toLocaleString()}. The clock hasn't
            stopped.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => goTo(unfinished.id)}>Resume</button>
            <button onClick={() => submitAsItIs(unfinished.id)}>Submit as it is</button>
          </div>
        </section>
      )}

      {unfinished === null && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <Choices
            legend="Problem"
            value={problemId}
            onChange={setProblemId}
            options={problems.map((p) => ({ value: p.id, name: p.title, aside: p.difficulty }))}
          />
          <Choices
            legend="Version"
            value={variant}
            onChange={setVariant}
            options={(["classic", "twisted", "surprise"] as const).map((v) => ({ value: v, name: VARIANTS[v][0], note: VARIANTS[v][1] }))}
          />
          <Choices
            legend="Mode"
            value={mode}
            onChange={setMode}
            options={(["blank", "standard", "full", "redraw"] as const).map((m) => ({
              value: m, name: MODE_NAMES[m], note: MODE_NOTES[m], aside: `${totalBudgetMs(m) / MINUTE} min`,
            }))}
          />
          {mode !== "redraw" && (
            <Choices
              legend="What the board shows"
              value={level}
              onChange={setLevel}
              options={(["labelled", "names", "blank"] as const).map((l) => ({ value: l, name: LEVEL_NAMES[l], note: LEVEL_NOTES[l] }))}
            />
          )}
          <button className="primary">Start the clock</button>
          <p className="quiet">There's no pause button. Your work stays in this browser.</p>
        </form>
      )}

      {finished.length > 0 && (
        <section className="past" aria-label="Past sessions">
          <h2>Past sessions</h2>
          <ul>
            {finished.map((s) => (
              <li key={s.id}>
                <a href={`#/session/${s.id}`}>
                  <span>{findProblem(s.problemId)!.title}{s.twistId && ", twisted"}</span>
                  <small>{MODE_NAMES[s.mode]}</small>
                  <small>{new Date(s.startedAt).toLocaleDateString()}</small>
                  <small>{Math.round(totalSpent(s, 0) / MINUTE)} min</small>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

type Option<T> = { value: T; name: string; note?: string; aside?: string };

function Choices<T extends string>(p: { legend: string; value: T; onChange: (value: T) => void; options: Option<T>[] }) {
  return (
    <fieldset>
      <legend>{p.legend}</legend>
      {p.options.map(({ value, name, note, aside }) => (
        <label key={value} className="choice">
          <input type="radio" name={p.legend} checked={value === p.value} onChange={() => p.onChange(value)} />
          <span>{name}{note && <em>{note}</em>}</span>
          {aside && <small>{aside}</small>}
        </label>
      ))}
    </fieldset>
  );
}
