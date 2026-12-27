import { MINUTE } from "../session/sections";

export function formatTime(ms: number): string {
  const seconds = Math.abs(Math.ceil(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The time with its colon centred: B612 Mono draws it at the left of its cell. */
export function Digits({ ms }: { ms: number }) {
  const [minutes, seconds] = formatTime(ms).split(":");
  return <>{minutes}<span className="colon">:</span>{seconds}</>;
}

/** For sections with no planned time: how long they've been open. */
export const TimeSpent = ({ label, ms }: { label: string; ms: number }) => (
  <div role="timer" aria-label={label} className="clock large">
    <span className="digits"><Digits ms={ms} /></span> <span>spent</span>
    <small>{label}</small>
  </div>
);

/** Time left, or time over. Red for the last two minutes and overtime, always with a word beside it. */
export function Clock({ label, ms, large = false }: { label: string; ms: number; large?: boolean }) {
  const over = ms < 0;
  return (
    <div role="timer" aria-label={label} className={`clock${large ? " large" : ""}${ms <= 2 * MINUTE ? " urgent" : ""}`}>
      <span className="digits">{over && "+"}<Digits ms={ms} /></span> <span>{over ? "over" : "left"}</span>
      <small>{label}</small>
    </div>
  );
}
