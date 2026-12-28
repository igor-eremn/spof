import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Board } from "../board/Board";
import { deepDiveCopy, zonesOf, type BoardElement } from "../board/zones";
import { findProblem, findQuestion } from "../problems";
import { Report } from "../report/Report";
import { addSection, canEdit, endIncident, lock, openFollowUp, openSection, setBoard, setText, submit } from "../session/actions";
import { currentSection, followUpOpen, has, remaining, spent, totalRemaining } from "../session/clock";
import {
  budgetMs, deepDiveFields, drawnSections, fieldsOf, followUpKey, hasDeepDives, HINTS, planOf, sectionName, totalBudgetMs,
} from "../session/sections";
import type { DrawnSection, FormatSection, Problem, SectionId, Session } from "../session/types";
import { Clock, TimeSpent } from "./Clock";
import { Fields } from "./Fields";
import { Modal } from "./Modal";
import { page, soundOn } from "./sound";
import { useSession, type Update } from "./useSession";

export function SessionScreen({ id }: { id: string }) {
  const { state, session, now, saveFailed, update } = useSession(id);
  const problem = session && findProblem(session.problemId);

  if (state === "waiting") {
    return <p className="notice">Opening the session. If it's open in another tab, close it there and it will open here.</p>;
  }
  if (state !== "ready" || !session || !problem) {
    return (
      <p className="notice">
        {state === "failed" ? "This browser couldn't open the session." : "There's no such session in this browser."}{" "}
        <a href="#/">Back to the lobby</a>
      </p>
    );
  }
  const warning = saveFailed && (
    <p role="alert" className="warning">Your latest work isn't saved. Keep this tab open; SPOF tries again every second.</p>
  );
  return (
    <>
      {warning}
      {has(session, "submit") ? <Report session={session} problem={problem} /> : <Room {...{ session, problem, now, update }} />}
    </>
  );
}

function Room({ session, problem, now, update }: { session: Session; problem: Problem; now: number; update: Update }) {
  const isLocked = has(session, "lock");
  const incident = currentSection(session) === "incident";
  const current = session.events.findLast((e) => e.type === "open")!.section;
  const drawn = drawnSections(session);
  const nameOf = (id: SectionId) => sectionName(session, id);
  const isDrawn = (id: SectionId) => drawn.includes(id as DrawnSection);
  const ownNames = session.level === "blank";
  /** A locked section being reread. It doesn't stop the deep dive clock. */
  const [reread, setReread] = useState<SectionId | null>(null);
  const [showLocked, setShowLocked] = useState(false);
  const [confirming, setConfirming] = useState<"lock" | "submit" | null>(null);
  const [split, setSplit] = useState(36);
  const panel = useRef<HTMLDivElement>(null);
  /** Set while a section opens because of a drawing in its zone, which must keep the focus. */
  const openedByDrawing = useRef(false);
  const viewed = reread ?? current;
  const mainShown = !isLocked || showLocked;

  const go = (section: SectionId) => {
    if (isLocked && isDrawn(section)) {
      setReread(section);
      setShowLocked(true);
      return;
    }
    setReread(null);
    setShowLocked(false);
    update((s, now) => openSection(s, section, now));
  };

  useEffect(() => {
    panel.current?.scrollTo(0, 0);
    if (!openedByDrawing.current) (panel.current?.querySelector<HTMLElement>("textarea") ?? panel.current?.querySelector<HTMLElement>(".add-section input"))?.focus();
    openedByDrawing.current = false;
  }, [viewed]);

  const incidentAt = session.events.find((e) => e.type === "incidentStart")?.at;
  useEffect(() => {
    // Not again after a reload.
    if (incident && incidentAt && Date.now() - incidentAt < 2000 && soundOn()) page();
  }, [incident, incidentAt]);

  const onText = useCallback((key: string, value: string) => update((s) => setText(s, key, value)), [update]);
  const onMain = useCallback((els: readonly unknown[]) => update((s) => setBoard(s, "main", els)), [update]);
  const onDeepDive = useCallback((els: readonly unknown[]) => update((s) => setBoard(s, "deepDive", els)), [update]);
  const onSection = useCallback(
    (section: SectionId) => {
      openedByDrawing.current = true;
      update((s, now) => openSection(s, section, now));
    },
    [update],
  );
  const editable = (key: string) => canEdit(session, key);
  const fieldProps = { text: session.text, editable, onText };

  // Only these two change what the zones show.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const zones = useMemo(() => zonesOf(session), [session.text, session.ownSections]);

  // At the blank level, the later sections stay out of sight until the lock.
  const later: SectionId[] = hasDeepDives(session.mode) && (isLocked || !ownNames) ? ["deepDives", "final"] : [];
  const sections: SectionId[] = [...drawn, ...later];
  const next = ownNames ? undefined : drawn[drawn.indexOf(current as DrawnSection) + 1];
  const lastDrawn = !isLocked && !next && drawn.length > 0;
  const totalLeft = totalRemaining(session, now);

  return (
    <div className="room">
      <header>
        <nav aria-label="Sections">
          {sections.map((s) => {
            const sealed = !isLocked && !isDrawn(s);
            return (
              <button key={s} aria-current={s === viewed ? "step" : undefined} disabled={sealed} onClick={() => go(s)}>
                {nameOf(s)}
                {sealed && <small> sealed</small>}
                {isLocked && isDrawn(s) && <small> locked</small>}
              </button>
            );
          })}
        </nav>
        {budgetMs(session.mode, current === "dataFlow" ? "design" : current) ? (
          <Clock large label={nameOf(current)} ms={remaining(session, current, now)} />
        ) : (
          <TimeSpent label={nameOf(current)} ms={spent(session, now)[current] ?? 0} />
        )}
        <Clock label="Whole session" ms={totalLeft} />
      </header>
      <Tape session={session} now={now} />
      {totalLeft < 0 && (
        <p role="status" className="banner">Time is up. You can keep working; the report will show the overtime.</p>
      )}

      <div className="split" style={{ "--split": `${split}%` } as React.CSSProperties}>
        <div className="panel-left" ref={panel}>
          <details open>
            <summary>{problem.title}</summary>
            <p>{problem.prompt}</p>
            <ul>{problem.scale.map((fact) => <li key={fact}>{fact}</li>)}</ul>
            {session.twistId && <p className="twist"><b>Twist:</b> {findQuestion(problem, session.twistId)?.text}</p>}
          </details>
          {ownNames && !isLocked && (
            <form
              className="add-section"
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(new FormData(e.currentTarget).get("name"));
                e.currentTarget.reset();
                update((s, now) => addSection(s, name, now));
              }}
            >
              <label className="field">
                Add a section
                <input name="name" autoComplete="off" maxLength={40} required placeholder="Its name" />
              </label>
              <button>Add</button>
            </form>
          )}
          {viewed !== "unnamed" && <h2>{nameOf(viewed)}</h2>}
          {session.level === "labelled" && isDrawn(viewed) && <p className="quiet">{HINTS[viewed as FormatSection]}</p>}
          {session.mode === "redraw" && <p>Draw the design from memory. There's nothing to type this time.</p>}

          {viewed === "deepDives"
            ? session.deepDives.map((d, i) => (
                <article key={d.id}>
                  <h3>Deep dive {i + 1}</h3>
                  <p className="question">{findQuestion(problem, d.id)?.text}</p>
                  <Fields fields={deepDiveFields(d.id)} {...fieldProps} />
                  {followUpOpen(session, d.id) ? (
                    <>
                      <h4>Follow-up</h4>
                      <p className="question">{findQuestion(problem, d.followUpId)?.text}</p>
                      <Fields fields={[{ key: followUpKey(d.id), label: "Short answer" }]} {...fieldProps} />
                    </>
                  ) : (
                    <button
                      onClick={(e) => {
                        const article = e.currentTarget.closest("article");
                        flushSync(() => update((s, now) => openFollowUp(s, d.id, now)));
                        article?.querySelector<HTMLElement>("textarea:not(:read-only)")?.focus();
                      }}
                    >
                      Freeze this answer and open the follow-up
                    </button>
                  )}
                </article>
              ))
            : <Fields fields={fieldsOf(session, viewed)} {...fieldProps} />}

          <div className="actions">
            {reread && <button className="primary" onClick={() => go(current)}>Back to {nameOf(current)}</button>}
            {!isLocked && next && <button className="primary" onClick={() => go(next)}>Next: {nameOf(next)}</button>}
            {lastDrawn && hasDeepDives(session.mode) && (
              <button className="primary" onClick={() => setConfirming("lock")}>Lock the design</button>
            )}
            {viewed === "deepDives" && <button className="primary" onClick={() => go("final")}>Go to the final check</button>}
            {(viewed === "final" || (lastDrawn && !hasDeepDives(session.mode))) && (
              <button className="primary" onClick={() => setConfirming("submit")}>Submit</button>
            )}
          </div>
        </div>

        <Divider value={split} onChange={setSplit} />

        <div className="panel-right">
          {isLocked && (
            <div className="switch" role="group" aria-label="Board">
              <button aria-pressed={!showLocked} onClick={() => setShowLocked(false)}>Deep dive board</button>
              <button aria-pressed={showLocked} onClick={() => setShowLocked(true)}>Main board (locked)</button>
            </div>
          )}
          {mainShown ? (
            <Board key={`main-${isLocked}`} elements={session.mainBoard} zones={zones} section={isDrawn(viewed) ? viewed : "design"} readOnly={isLocked} onChange={onMain} onSection={onSection} />
          ) : (
            <Board key="deepDive" elements={session.deepDiveBoard} readOnly={false} onChange={onDeepDive} />
          )}
        </div>
      </div>

      {confirming === "lock" && (
        <Modal label="Lock the design" onCancel={() => setConfirming(null)}>
          <h2>Lock the design?</h2>
          <p>Your sections and the main board become read-only. The deep dives open, with a copy of your design to draw on. The clock keeps running.</p>
          <div className="actions">
            <button
              className="primary"
              onClick={() => {
                setConfirming(null);
                update((s, now) => lock(s, now, deepDiveCopy(s.mainBoard as readonly BoardElement[])));
              }}
            >
              Lock it
            </button>
            <button onClick={() => setConfirming(null)}>Go back</button>
          </div>
        </Modal>
      )}
      {confirming === "submit" && (
        <Modal label="Submit" onCancel={() => setConfirming(null)}>
          <h2>Submit?</h2>
          <p>The clock stops, nothing can be changed after this, and the report opens.</p>
          <div className="actions">
            <button className="primary" onClick={() => update((s, now) => submit(s, now))}>Submit it</button>
            <button onClick={() => setConfirming(null)}>Go back</button>
          </div>
        </Modal>
      )}
      {incident && (
        <Modal label="Incident" className="incident">
          <h2>Incident</h2>
          <Clock large label="Incident" ms={remaining(session, "incident", now)} />
          <p className="question">{findQuestion(problem, session.incidentId!)?.text}</p>
          <Fields fields={fieldsOf(session, "incident")} {...fieldProps} />
          <div className="actions">
            <button className="primary" onClick={() => update((s, now) => endIncident(s, now))}>Done, back to work</button>
            <p className="quiet">You can't reopen this.</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** The plan as a strip: each section as wide as its minutes, filled as they're spent. */
function Tape({ session, now }: { session: Session; now: number }) {
  const used = spent(session, now);
  const total = totalBudgetMs(session.mode);
  // At the blank level the strip would give the format away, so it shows only the whole session.
  const parts =
    session.level === "blank"
      ? [{ id: "all", ms: total, used: total - totalRemaining(session, now) }]
      : planOf(session.mode).map((p) => ({ ...p, used: used[p.id] + (p.id === "design" ? used.dataFlow : 0) }));
  return (
    <div className="tape" aria-hidden="true">
      {parts.map((p) => (
        <i key={p.id} className={p.used > p.ms ? "over" : ""} style={{ flexGrow: p.ms }}>
          <b style={{ width: `${Math.min(1, p.used / p.ms) * 100}%` }} />
        </i>
      ))}
    </div>
  );
}

function Divider({ value, onChange }: { value: number; onChange: (percent: number) => void }) {
  const set = (percent: number) => onChange(Math.min(70, Math.max(20, percent)));
  return (
    <div
      role="separator"
      aria-label="Resize the text and board"
      aria-orientation="vertical"
      aria-valuenow={Math.round(value)}
      aria-valuemin={20}
      aria-valuemax={70}
      tabIndex={0}
      className="divider"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") set(value - 2);
        if (e.key === "ArrowRight") set(value + 2);
      }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) set((e.clientX / window.innerWidth) * 100);
      }}
    />
  );
}
