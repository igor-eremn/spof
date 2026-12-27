import { useEffect, useState } from "react";
import { findProblem, generalIncidents, problems } from "../problems";
import { startSession, submit } from "../session/actions";
import { MODE_NAMES, totalBudgetMs, MINUTE } from "../session/sections";
import type { Mode, Session } from "../session/types";
import { getSession, getUnfinished, lockName, putSession, usedQuestionIds } from "../storage/db";

const MODE_NOTES: Record<Mode, string> = {
  blank: "Requirements to high-level design. For a problem you haven't studied yet.",
  full: "Everything: deep dives, follow-ups and one incident.",
};

const goTo = (id: string) => {
  location.hash = `#/session/${id}`;
};

export function Lobby() {
  const [problemId, setProblemId] = useState(problems[0]!.id);
  const [mode, setMode] = useState<Mode>("full");
  const [unfinished, setUnfinished] = useState<Session | null | undefined>();
  const [error, setError] = useState("");

  const run = (work: () => Promise<void>, message: string) => {
    setError("");
    work().catch(() => setError(message));
  };

  useEffect(() => {
    run(
      async () => setUnfinished((await getUnfinished()) ?? null),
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
          <fieldset>
            <legend>Problem</legend>
            {problems.map((p) => (
              <label key={p.id} className="choice">
                <input type="radio" name="problem" checked={p.id === problemId} onChange={() => setProblemId(p.id)} />
                <span>{p.title}</span>
                <small>{p.difficulty}</small>
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Mode</legend>
            {(["full", "blank"] as const).map((m) => (
              <label key={m} className="choice">
                <input type="radio" name="mode" checked={m === mode} onChange={() => setMode(m)} />
                <span>{MODE_NAMES[m]}<em>{MODE_NOTES[m]}</em></span>
                <small>{totalBudgetMs(m) / MINUTE} min</small>
              </label>
            ))}
          </fieldset>
          <button className="primary">Start the clock</button>
          <p className="quiet">There's no pause button. Your work stays in this browser.</p>
        </form>
      )}
    </main>
  );
}
