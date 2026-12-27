import { useCallback, useEffect, useRef, useState } from "react";
import { findProblem } from "../problems";
import { tick } from "../session/actions";
import { has } from "../session/clock";
import type { Session } from "../session/types";
import { getSession, lockName, putSession } from "../storage/db";

const TICK_MS = 250;
const SAVE_MS = 1000;

export type Update = (change: (s: Session, now: number) => Session) => void;

/** Opens a session in this tab, keeps its clock running and saves every change within a second. */
export function useSession(id: string) {
  const [state, setState] = useState<"waiting" | "missing" | "ready" | "failed">("waiting");
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(Date.now);
  const [saveFailed, setSaveFailed] = useState(false);
  const current = useRef<Session | null>(null);
  const unsaved = useRef(false);

  const save = useCallback(async () => {
    if (!current.current || !unsaved.current) return;
    unsaved.current = false;
    try {
      await putSession(current.current);
      setSaveFailed(false);
    } catch {
      unsaved.current = true;
      setSaveFailed(true);
    }
  }, []);

  const update = useCallback<Update>((change) => {
    if (!current.current) return;
    const next = change(current.current, Date.now());
    if (next === current.current) return;
    current.current = next;
    unsaved.current = true;
    setSession(next);
    // The lobby may be opened before the next regular save, and must find the session finished.
    if (has(next, "submit")) void save();
  }, [save]);

  useEffect(() => {
    const abort = new AbortController();
    const closed = new Promise<void>((resolve) => abort.signal.addEventListener("abort", () => resolve()));

    const run = async () => {
      const stored = await getSession(id);
      if (abort.signal.aborted) return;
      if (!stored || !findProblem(stored.problemId)) return setState("missing");
      current.current = stored;
      update((s, now) => tick(s, now));
      setSession(current.current);
      setNow(Date.now());
      setState("ready");

      const ticking = setInterval(() => {
        if (document.hidden) return;
        update((s, now) => tick(s, now));
        if (!has(current.current!, "submit")) setNow(Date.now());
      }, TICK_MS);
      const saving = setInterval(save, SAVE_MS);
      const onVisibility = () => {
        // Any time hidden counts as away, however short.
        update((s, now) => tick(s, now, document.hidden ? undefined : 0));
        void save();
      };
      const onLeave = () => void save();
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("pagehide", onLeave);
      await closed;
      clearInterval(ticking);
      clearInterval(saving);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
      await save();
    };

    navigator.locks.request(lockName(id), { signal: abort.signal }, run).catch(() => {
      if (!abort.signal.aborted) setState("failed");
    });
    return () => abort.abort();
  }, [id, save, update]);

  return { state, session, now, saveFailed, update };
}
