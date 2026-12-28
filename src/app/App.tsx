import { lazy, Suspense, useSyncExternalStore } from "react";
import { Lobby } from "./Lobby";

// Excalidraw is large, so the lobby doesn't wait for it.
const SessionScreen = lazy(() => import("./SessionScreen").then((m) => ({ default: m.SessionScreen })));

const onHashChange = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

export function App() {
  const hash = useSyncExternalStore(onHashChange, () => location.hash);
  const id = /^#\/session\/(.+)$/.exec(hash)?.[1];
  // The key makes a new link fill in the lobby again.
  if (!id) return <Lobby key={hash} hash={hash} />;
  return (
    <Suspense fallback={<p className="notice">Opening the room…</p>}>
      <SessionScreen key={id} id={id} />
    </Suspense>
  );
}
