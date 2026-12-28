import { useEffect, useState } from "react";
import { findProblem, generalIncidents, problems } from "../problems";
import { startSession, submit } from "../session/actions";
import { totalSpent } from "../session/clock";
import { LEVEL_NAMES, MINUTE, MODE_NAMES, planOf, totalBudgetMs } from "../session/sections";
import type { Level, Mode, Session, Variant } from "../session/types";
import { getFinished, getSession, getUnfinished, lockName, putSession, usedQuestionIds } from "../storage/db";
import { Digits } from "./Clock";
import { page, setSound, soundOn } from "./sound";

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

/** The longest section of any mode, so that the schedule's bars keep one scale. */
const LONGEST_MS = 15 * MINUTE;

const goTo = (id: string) => {
  location.hash = `#/session/${id}`;
};

/** The choices in a link such as #/new/url-shortener?mode=blank&version=classic&board=names. Unknown ones become the defaults. */
function choicesIn(hash: string) {
  const [, id = "", query] = /^#\/new\/([^?]*)(.*)$/.exec(hash) ?? [];
  const params = new URLSearchParams(query);
  const pick = <T extends string>(name: string, options: Record<T, unknown>, usual: T) => {
    const value = params.get(name) ?? "";
    return Object.hasOwn(options, value) ? (value as T) : usual;
  };
  return {
    problemId: (findProblem(id) ?? problems[0]!).id,
    mode: pick<Mode>("mode", MODE_NAMES, "full"),
    variant: pick<Variant>("version", VARIANTS, "classic"),
    level: pick<Level>("board", LEVEL_NAMES, "labelled"),
  };
}

export function Lobby({ hash }: { hash: string }) {
  const [linked] = useState(() => choicesIn(hash));
  const [problemId, setProblemId] = useState(linked.problemId);
  const [mode, setMode] = useState(linked.mode);
  const [variant, setVariant] = useState(linked.variant);
  const [level, setLevel] = useState(linked.level);
  const [sound, setSoundState] = useState(soundOn);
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
      <section className="console">
        <h1><img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width="56" height="56" /> SPOF</h1>
        <p className="tagline">A system design exam room where the only thing that can fail is you.</p>
        {error && <p role="alert" className="warning">{error}</p>}

        {unfinished ? (
          <section aria-label="Unfinished session">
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
        ) : (
          <>
            <p className="readout" aria-label={`${totalBudgetMs(mode) / MINUTE} minutes`}><Digits ms={totalBudgetMs(mode)} /></p>
            <table className="schedule" aria-label="Schedule">
              <tbody>
                {planOf(mode).map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.name}</th>
                    <td><i style={{ width: `${(s.ms / LONGEST_MS) * 100}%` }} /></td>
                    <td>{s.ms / MINUTE} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {unfinished === null && <button className="primary start" form="setup">Start the clock</button>}
            <p className="quiet">There's no pause button. Your work stays in this browser.</p>
          </>
        )}
      </section>

      <div>
        {unfinished === null && (
          <form
            id="setup"
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <fieldset className="problems">
              <legend>Problem</legend>
              {problems.map((p) => (
                <label key={p.id}>
                  <input type="radio" name="problem" checked={p.id === problemId} onChange={() => setProblemId(p.id)} />
                  <span>{p.title}</span>
                  <small>{p.difficulty}</small>
                </label>
              ))}
            </fieldset>
            <Switch
              legend="Version"
              value={variant}
              onChange={setVariant}
              options={{ classic: VARIANTS.classic[0], twisted: VARIANTS.twisted[0], surprise: VARIANTS.surprise[0] }}
              note={VARIANTS[variant][1]}
            />
            <Switch legend="Mode" value={mode} onChange={setMode} options={MODE_NAMES} note={MODE_NOTES[mode]} />
            {mode !== "redraw" && (
              <Switch
                legend="What the board shows"
                value={level}
                onChange={setLevel}
                options={LEVEL_NAMES}
                note={LEVEL_NOTES[level]}
              />
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={sound}
                onChange={(e) => {
                  setSoundState(e.target.checked);
                  setSound(e.target.checked);
                  if (e.target.checked) page();
                }}
              />
              Sound a tone when the incident arrives
            </label>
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
      </div>
    </main>
  );
}

type SwitchProps<T extends string> = {
  legend: string;
  value: T;
  onChange: (value: T) => void;
  options: Record<T, string>;
  note: string;
};

/** A row of positions, one of them on, with a line about the one that's on. */
function Switch<T extends string>({ legend, value, onChange, options, note }: SwitchProps<T>) {
  return (
    <fieldset className="switch-row">
      <legend>{legend}</legend>
      <div>
        {(Object.entries(options) as [T, string][]).map(([option, name]) => (
          <label key={option}>
            <input type="radio" name={legend} checked={option === value} onChange={() => onChange(option)} />
            {name}
          </label>
        ))}
      </div>
      <p className="quiet">{note}</p>
    </fieldset>
  );
}
