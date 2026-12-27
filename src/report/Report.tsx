import { useEffect, useState, type ReactNode } from "react";
import { findQuestion } from "../problems";
import { followUpOpen, has, spent, totalSpent } from "../session/clock";
import {
  budgetMs, deepDiveFields, drawnSections, fieldsOf, followUpKey, formatCheck, formatSections, hasDeepDives, LEVEL_NAMES, MINUTE,
  MODE_NAMES, sectionName, totalBudgetMs, type Field,
} from "../session/sections";
import type { DrawnSection, Problem, SectionId, Session } from "../session/types";
import { boardSvg } from "./boardSvg";
import { boardText } from "./boardText";
import { reviewPrompt, TARGET_LEVELS, type TargetLevel } from "./reviewPrompt";
import "./report.css";

const minutes = (ms: number) => `${(ms / MINUTE).toFixed(1)} min`;

/** Local date as 2027-01-04. */
const isoDate = (ms: number) => new Date(ms).toLocaleDateString("sv-SE");

export function Report({ session, problem }: { session: Session; problem: Problem }) {
  const [boards, setBoards] = useState<{ main: string; deepDive: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const full = hasDeepDives(session.mode);
  const wasLocked = has(session, "lock");

  // The page title is the file name the browser suggests.
  useEffect(() => {
    document.title = `spof-${problem.id}-${isoDate(session.startedAt)}`;
    return () => {
      document.title = "SPOF";
    };
  }, [problem.id, session.startedAt]);

  useEffect(() => {
    Promise.all([boardSvg(session.mainBoard, "main-"), wasLocked ? boardSvg(session.deepDiveBoard, "dive-") : ""])
      .then(([main, deepDive]) => setBoards({ main, deepDive }))
      .catch(() => setFailed(true));
  }, [session.mainBoard, session.deepDiveBoard, wasLocked]);

  const answers = (fields: Field[]) => <Answers fields={fields} text={session.text} />;
  const question = (id: string) => <p className="asked">{findQuestion(problem, id)?.text}</p>;

  return (
    <div className="report">
      <div className="toolbar">
        <a href="#/">Lobby</a>
        <button className="primary" disabled={!boards} onClick={() => window.print()}>Save as PDF</button>
        <span>
          {failed ? "A board couldn't be drawn, so the PDF would be incomplete. Reload to try again." : "In the print window, choose “Save as PDF”."}
        </span>
        <CopyPrompt session={session} problem={problem} />
      </div>

      <section className="page">
        <p className="kicker">SPOF incident report</p>
        <h1>{problem.title}</h1>
        <dl>
          <Fact name="Problem">{problem.prompt}</Fact>
          <Fact name="Scale">{problem.scale.join(". ")}.</Fact>
          <Fact name="Twist">{session.twistId ? findQuestion(problem, session.twistId)?.text : "None (classic)"}</Fact>
          <Fact name="Mode">{MODE_NAMES[session.mode]}</Fact>
          <Fact name="Label level">{session.mode === "redraw" ? "Doesn't apply" : LEVEL_NAMES[session.level]}</Fact>
          <Fact name="Date">{isoDate(session.startedAt)}</Fact>
          <Fact name="Planned">{minutes(totalBudgetMs(session.mode))}</Fact>
          <Fact name="Actual">{minutes(totalSpent(session, 0))}</Fact>
        </dl>
        <Timeline session={session} />
        {session.level === "blank" && <FormatCheck session={session} />}
      </section>

      {session.mode !== "redraw" && (
        <section className="page">
          <h2>Written sections</h2>
          {inOrderDone(session).map((s) => (
            <div key={s}>
              <h3>{sectionName(session, s)}</h3>
              {answers(fieldsOf(session, s))}
            </div>
          ))}
          {drawnSections(session).length === 0 && <p className="empty">No sections were added</p>}
        </section>
      )}

      <BoardPage title="Main board" svg={boards?.main} />

      {full && (
        <>
          <section className="page">
            <h2>Deep dives</h2>
            {wasLocked
              ? session.deepDives.map((d, i) => (
                  <div key={d.id}>
                    <h3>Deep dive {i + 1}</h3>
                    {question(d.id)}
                    {answers(deepDiveFields(d.id))}
                    <h4>Follow-up</h4>
                    {followUpOpen(session, d.id) ? (
                      <>
                        {question(d.followUpId)}
                        {answers([{ key: followUpKey(d.id), label: "Short answer" }])}
                      </>
                    ) : (
                      <p className="empty">Not opened</p>
                    )}
                  </div>
                ))
              : <p className="empty">Not reached. The design was never locked.</p>}
          </section>
          <section className="page">
            <h2>Incident</h2>
            {has(session, "incidentStart") ? (
              <>
                <p>Arrived at minute {minuteOf(session, "incidentStart")}.</p>
                {question(session.incidentId!)}
                {answers(fieldsOf(session, "incident"))}
              </>
            ) : (
              <p className="empty">Not reached</p>
            )}
          </section>
          {wasLocked && <BoardPage title="Deep dive board" svg={boards?.deepDive} />}
          <section className="page">
            <h2>Final check</h2>
            {answers(fieldsOf(session, "final"))}
          </section>
        </>
      )}

      <section className="page">
        <h2>Boards as text</h2>
        <p>The same boards in words, for a reader that can't follow the arrows.</p>
        <BoardText title="Main board" elements={session.mainBoard} />
        {wasLocked && <BoardText title="Deep dive board" elements={session.deepDiveBoard} />}
      </section>

      <section className="reference">
        <h2>Reference points</h2>
        <p>For your own review. These aren't in the PDF.</p>
        <Points title="A working answer covers" items={problem.reference.mustCover} />
        <Points title="A strong answer may add" items={problem.reference.strongSignals} />
        <Points title="Common mistakes" items={problem.reference.commonMistakes} />
      </section>
    </div>
  );
}

/** Copies the prompt for an AI reviewer. If the browser refuses, shows it to copy by hand. */
function CopyPrompt({ session, problem }: { session: Session; problem: Problem }) {
  const [level, setLevel] = useState<TargetLevel>("Mid-level");
  const [result, setResult] = useState<"copied" | "refused" | null>(null);
  const prompt = reviewPrompt(session, problem, level);
  return (
    <div className="copy-prompt">
      <label>
        Target level{" "}
        <select
          value={level}
          onChange={(e) => {
            setLevel(e.target.value as TargetLevel);
            setResult(null);
          }}
        >
          {TARGET_LEVELS.map((l) => <option key={l}>{l}</option>)}
        </select>
      </label>
      <button onClick={() => navigator.clipboard.writeText(prompt).then(() => setResult("copied"), () => setResult("refused"))}>
        Copy review prompt
      </button>
      <span role="status">{result === "copied" && "Copied. Paste it with the PDF."}</span>
      {result === "refused" && (
        <label>
          The browser didn't allow copying. Copy it from here:
          <textarea readOnly value={prompt} rows={6} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </div>
  );
}

const BoardText = ({ title, elements }: { title: string; elements: readonly unknown[] }) => (
  <>
    <h3>{title}</h3>
    <ul className="board-text">{boardText(elements).map((line, i) => <li key={i}>{line}</li>)}</ul>
  </>
);

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

const Points = ({ title, items }: { title: string; items: string[] }) => (
  <>
    <h3>{title}</h3>
    <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
  </>
);

const Answers = ({ fields, text }: { fields: Field[]; text: Record<string, string> }) =>
  fields.map(({ key, label }) => (
    <div key={key} className="answer">
      <h5>{label}</h5>
      {text[key]?.trim() ? <p>{text[key]}</p> : <p className="empty">Left empty</p>}
    </div>
  ));

const BoardPage = ({ title, svg }: { title: string; svg: string | undefined }) => (
  <section className="page landscape">
    <h2>{title}</h2>
    {svg ? <div className="drawing" dangerouslySetInnerHTML={{ __html: svg }} /> : <p>Drawing…</p>}
  </section>
);

/** At the blank level: which parts of the format were missed or done late. */
function FormatCheck({ session }: { session: Session }) {
  const { missed, late, extra } = formatCheck(session);
  return (
    <>
      <h2>The format, from memory</h2>
      <ul>
        <li>Missed: {missed.join(", ") || "nothing"}</li>
        <li>Out of order: {late.join(", ") || "nothing"}</li>
        {extra.length > 0 && <li>Not part of the format: {extra.join(", ")}</li>}
      </ul>
    </>
  );
}

/** Written sections by when they were first opened, then the ones that never were. */
function inOrderDone(s: Session): SectionId[] {
  const drawn = drawnSections(s);
  const opened = s.events.flatMap((e) => (e.type === "open" && drawn.includes(e.section as DrawnSection) ? [e.section] : []));
  return [...new Set([...opened, ...drawn])];
}

const eventAt = (s: Session, type: "lock" | "incidentStart" | "submit") => s.events.find((e) => e.type === type)?.at;

const minuteOf = (s: Session, type: "lock" | "incidentStart") =>
  Math.floor((eventAt(s, type)! - s.startedAt) / MINUTE);

function Timeline({ session }: { session: Session }) {
  const used = spent(session, 0);
  const total = totalSpent(session, 0);
  const plan = totalBudgetMs(session.mode);
  const drawn = formatSections(session.mode, session.usesDataFlow).filter((s) => s !== "dataFlow");
  const rows: SectionId[] = [
    ...(used.unnamed ? (["unnamed"] as const) : []),
    ...drawn,
    ...drawnSections(session).filter((s) => s.startsWith("extra")),
    ...(hasDeepDives(session.mode) ? (["deepDives", "incident", "final"] as const) : []),
  ];
  const widest = 2 * Math.max(...rows.map((s) => budgetMs(session.mode, s)));
  const away = session.events.filter((e) => e.type === "away");
  const awayTotal = away.reduce((sum, e) => sum + e.until - e.at, 0);
  const place = (at: number) => `${Math.min(100, ((at - session.startedAt) / Math.max(total, plan)) * 100)}%`;
  const marks = [
    { name: "Lock", at: eventAt(session, "lock") },
    { name: "Incident", at: eventAt(session, "incidentStart") },
    { name: "Planned end", at: total > plan ? session.startedAt + plan : undefined },
  ].flatMap(({ name, at }) => (at === undefined ? [] : [{ name, at }]));

  return (
    <div className="timeline">
      <h2>Timeline</h2>
      <table>
        <thead>
          <tr><th>Section</th><th>Planned</th><th>Actual</th><th>Outline is planned, solid is actual</th></tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const planned = budgetMs(session.mode, s);
            const actual = (used[s] ?? 0) + (s === "design" ? used.dataFlow : 0);
            // Stops at twice the plan, so a session left open overnight stays readable.
            const bar = Math.min(actual, planned * 2 || widest);
            return (
              <tr key={s}>
                <th>{s === "design" && session.usesDataFlow ? "4–5 Data flow and high-level design" : sectionName(session, s)}</th>
                <td>{planned ? minutes(planned) : "–"}</td>
                <td>{minutes(actual)}{planned > 0 && actual > planned && ` (${minutes(actual - planned)} over)`}</td>
                <td className="bars">
                  <i className="planned" style={{ width: `${(planned / widest) * 100}%` }} />
                  <i className="actual" style={{ width: `${(bar / widest) * 100}%` }} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="strip" aria-hidden="true">
        {away.map((e) => (
          <i key={e.at} className="away" style={{ left: place(e.at), right: `calc(100% - ${place(e.until)})` }} />
        ))}
        {marks.map((m) => <i key={m.name} className={m.at - session.startedAt > Math.max(total, plan) * 0.8 ? "mark late" : "mark"} style={{ left: place(m.at) }}><b>{m.name}</b></i>)}
      </div>
      <ul>
        {has(session, "lock") && <li>Locked at minute {minuteOf(session, "lock")}</li>}
        {has(session, "incidentStart") && <li>Incident arrived at minute {minuteOf(session, "incidentStart")}</li>}
        <li>{total > plan ? `Overtime: ${minutes(total - plan)}` : "No overtime"}</li>
        <li>{away.length ? `Time away from the tab: ${minutes(awayTotal)}, ${away.length}× (hatched)` : "Never left the tab"}</li>
      </ul>
    </div>
  );
}
