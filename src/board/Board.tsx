import {
  CaptureUpdateAction, Excalidraw, getSceneVersion, restoreElements,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SectionId } from "../session/types";
import { withZones, type BoardElement } from "./zones";

/** On the main board: the typed text to show in its zones, and the section to bring into view. */
export type Zones = { text: Record<string, string>; usesDataFlow: boolean; section: SectionId };

type Props = {
  elements: readonly unknown[];
  zones?: Zones;
  readOnly: boolean;
  onChange: (elements: readonly unknown[]) => void;
};

// Everything that could replace the board, bypass its zones or fetch from another site.
const UI_OPTIONS = {
  canvasActions: {
    changeViewBackgroundColor: false,
    clearCanvas: false,
    export: false as const,
    loadScene: false,
    saveAsImage: false,
    saveToActiveFile: false,
    toggleTheme: false,
  },
  tools: { image: false },
};

const blockDrop = (e: React.DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

/** Fills in the properties that new zone elements leave out. */
const complete = (elements: readonly BoardElement[]) => restoreElements(elements, null);

export const Board = memo(function Board({ elements, zones, readOnly, onChange }: Props) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  /** Excalidraw hands over its API before it has loaded the drawing. */
  const [loaded, setLoaded] = useState(false);
  const latest = useRef({ zones, readOnly, onChange });
  latest.current = { zones, readOnly, onChange };
  const lastVersion = useRef(-1);

  const initialData = useMemo(() => {
    const start = elements as readonly BoardElement[];
    return {
      elements: complete(zones ? withZones(start, zones.text, zones.usesDataFlow) : start),
      scrollToContent: true,
    };
    // Excalidraw reads this once. Later changes go through its API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Puts zones back in place if needed. Returns what the board should hold. */
  const repair = useCallback((api: ExcalidrawImperativeAPI) => {
    const live = api.getSceneElements() as readonly BoardElement[];
    const { zones } = latest.current;
    if (!zones) return live;
    const fixed = withZones(live, zones.text, zones.usesDataFlow);
    if (fixed === live) return live;
    api.updateScene({ elements: complete(fixed), captureUpdate: CaptureUpdateAction.NEVER });
    return api.getSceneElements() as readonly BoardElement[];
  }, []);

  // Excalidraw calls this only once the drawing has loaded.
  const handleChange = useCallback(() => {
    setLoaded(true);
    if (!api || latest.current.readOnly) return;
    const version = getSceneVersion(api.getSceneElementsIncludingDeleted());
    if (version === lastVersion.current) return;
    lastVersion.current = version;
    latest.current.onChange(repair(api));
  }, [api, repair]);

  const text = zones?.text;
  useEffect(() => {
    if (api && loaded && !latest.current.readOnly) repair(api);
  }, [api, loaded, text, repair]);

  const section = zones?.section;
  useEffect(() => {
    if (!api || !loaded) return;
    const zone = api.getSceneElements().find((e) => e.id === `zone-${section}`);
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The deep dive board has no sections, so it shows everything.
    api.scrollToContent(zone, { fitToViewport: true, viewportZoomFactor: 0.85, animate, duration: 250 });
  }, [api, loaded, section]);

  return (
    <div className="board" onDropCapture={blockDrop} onDragOverCapture={blockDrop}>
      <Excalidraw
        excalidrawAPI={setApi}
        initialData={initialData}
        onChange={handleChange}
        viewModeEnabled={readOnly}
        theme="dark"
        UIOptions={UI_OPTIONS}
        aiEnabled={false}
        validateEmbeddable={false}
      />
    </div>
  );
});
