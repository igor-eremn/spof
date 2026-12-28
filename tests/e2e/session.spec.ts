import { expect, test, type Page } from "@playwright/test";
import general from "../../src/problems/general-incidents.json" with { type: "json" };
import url from "../../src/problems/url-shortener.json" with { type: "json" };
import type { Session } from "../../src/session/types";

// Uses only the URL shortener, so the other problems stay unseen.

const sealed = [
  ...url.twists, ...url.deepDives, ...url.deepDives.flatMap((d) => d.followUps), ...url.incidents, ...general,
];
const MIN = 60_000;

/** The session as saved in IndexedDB. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Session>((resolve, reject) => {
        const open = indexedDB.open("spof");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction("sessions").objectStore("sessions").getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result.at(-1));
          };
        };
      }),
  );

const drawings = async (page: Page, board: "mainBoard" | "deepDiveBoard" = "mainBoard") =>
  ((await stored(page))[board] as { id: string; type: string }[]).filter((e) => !e.id.startsWith("zone-"));

const saved = (page: Page) => page.clock.runFor(1500);

async function start(page: Page, mode: "Full round" | "Blank page" | "Standard" | "Redraw", choices: (string | RegExp)[] = ["Names only"]) {
  await page.clock.install({ time: new Date("2027-01-04T10:00:00") });
  await page.goto("");
  for (const name of [mode, ...choices]) await page.getByRole("radio", { name }).check();
  await page.getByRole("button", { name: "Start the clock" }).click();
  await boardReady(page);
}

const boardReady = async (page: Page) => {
  await expect(page.locator(".board canvas.interactive")).toBeVisible();
  await page.clock.runFor(1000);
};

/** Draws a rectangle, from and to fractions of the canvas. */
async function draw(page: Page, from: [number, number], to: [number, number]) {
  await page.getByTestId("toolbar-rectangle").click({ force: true });
  const box = (await page.locator(".board canvas.interactive").boundingBox())!;
  const at = ([x, y]: [number, number]) => [box.x + box.width * x, box.y + box.height * y] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 4 });
  await page.mouse.up();
}

const nav = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name }).click();
const incident = (page: Page) => page.getByRole("dialog", { name: "Incident" });

async function expectOnlyShown(page: Page, due: string[]) {
  const text = await page.locator("body").innerText();
  expect(sealed.filter((q) => text.includes(q.text)).map((q) => q.id).sort()).toEqual([...due].sort());
}

async function toIncident(page: Page) {
  for (let i = 0; i < 40 && !(await incident(page).isVisible()); i++) await page.clock.fastForward(15_000);
  await expect(incident(page)).toBeVisible();
}

test("a full round survives reloads at every stage and ends in a PDF", async ({ page }) => {
  const foreign: string[] = [];
  page.on("request", (r) => {
    if (!/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) foreign.push(r.url());
  });
  await start(page, "Full round");
  const picked = await stored(page);
  expect(picked.deepDives).toHaveLength(3);
  await expectOnlyShown(page, []);

  await page.getByLabel("Functional (top 3)").fill("Shorten a link\nRedirect");
  await page.clock.fastForward(4 * MIN);
  await nav(page, "5 High-level design");
  await page.getByLabel("How one request moves").fill("Client asks the gateway");
  await page.clock.runFor(1000);
  await draw(page, [0.4, 0.3], [0.6, 0.45]);
  await saved(page);
  expect(await drawings(page)).toHaveLength(1);

  // Reload before the lock.
  const before = await stored(page);
  await page.reload();
  await boardReady(page);
  await expect(page.getByLabel("How one request moves")).toHaveValue("Client asks the gateway");
  await saved(page);
  const after = await stored(page);
  expect(after.events).toEqual(before.events);
  expect(after.text).toEqual(before.text);
  expect(await drawings(page)).toHaveLength(1);

  await page.clock.fastForward(23 * MIN);
  await page.getByRole("button", { name: "Lock the design" }).click();
  await expectOnlyShown(page, []);
  await page.getByRole("button", { name: "Lock it" }).click();
  const dives = picked.deepDives.map((d) => d.id);
  await expectOnlyShown(page, dives);
  await boardReady(page);
  // The whole design is in view.
  expect(parseInt(await page.locator(".reset-zoom-button").innerText())).toBeLessThan(100);
  await draw(page, [0.4, 0.6], [0.6, 0.75]);
  await saved(page);
  expect(await drawings(page)).toHaveLength(1);
  expect(await drawings(page, "deepDiveBoard")).toHaveLength(2);

  // Follow-ups freeze the answer above.
  await page.getByLabel("Choice").first().fill("A counter in base 62");
  await page.getByRole("button", { name: "Freeze this answer" }).first().click();
  await expectOnlyShown(page, [...dives, picked.deepDives[0]!.followUpId]);
  await expect(page.getByLabel("Choice").first()).not.toBeEditable();
  await expect(page.getByLabel("Short answer")).toBeFocused();
  await page.getByLabel("Short answer").fill("Ranges");

  // Reload after the lock.
  await saved(page);
  await page.reload();
  await boardReady(page);
  await expect(page.getByLabel("Short answer")).toHaveValue("Ranges");
  await expectOnlyShown(page, [...dives, picked.deepDives[0]!.followUpId]);

  // The incident, with a reload in the middle.

  await toIncident(page);
  const seen = [...dives, picked.deepDives[0]!.followUpId, picked.incidentId!];
  await expectOnlyShown(page, seen);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(incident(page)).toBeVisible();
  await page.getByLabel("First action").fill("Stop the release");
  await saved(page);
  await page.reload();
  await expect(incident(page)).toBeVisible();
  await expect(page.getByLabel("First action")).toHaveValue("Stop the release");
  const during = await stored(page);
  expect([during.deepDives, during.incidentId, during.incidentAfterMs]).toEqual([picked.deepDives, picked.incidentId, picked.incidentAfterMs]);
  await page.getByRole("button", { name: "Done, back to work" }).click();
  await expect(incident(page)).toBeHidden();

  await page.clock.fastForward(16 * MIN);
  await expect(page.getByRole("status")).toContainText("Time is up");
  await page.getByRole("button", { name: "Go to the final check" }).click();
  await page.getByLabel("Weakest point").fill("The counter");
  await page.getByRole("button", { name: "Submit" }).click();
  await page.getByRole("button", { name: "Submit it" }).click();

  // Report.
  await expect(page.getByRole("button", { name: "Save as PDF" })).toBeEnabled();
  expect(await page.title()).toBe("spof-url-shortener-2027-01-04");
  await expect(page.locator(".drawing svg text", { hasText: "Client asks the gateway" }).first()).toBeAttached();
  await expect(page.locator(".drawing svg")).toHaveCount(2);
  await expect(page.getByText("Left empty").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reference points" })).toBeVisible();
  const ids = await page.locator(".drawing [id]").evaluateAll((nodes) => nodes.map((n) => n.id));
  expect(new Set(ids).size).toBe(ids.length);

  await expect(page.locator(".board-text").first()).toContainText("Components: unnamed rectangle");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByLabel("Target level").selectOption("Senior");
  await page.getByRole("button", { name: "Copy review prompt" }).click();
  await expect(page.getByText("Copied.")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Target level: Senior.");
  expect(copied).toContain(url.reference.mustCover[0]);

  const pdf = await page.pdf({ preferCSSPageSize: true, path: process.env.PDF_OUT });
  const pages = [...pdf.toString("latin1").matchAll(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => Number(m[1]) > Number(m[2]));
  expect(pages.filter(Boolean)).toHaveLength(2);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "Reference points" })).toBeHidden();

  await saved(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Final check" })).toBeVisible();
  await page.goto("#/");
  await page.getByRole("region", { name: "Past sessions" }).getByRole("link", { name: "URL shortener" }).click();
  await expect(page.getByRole("heading", { name: "Final check" })).toBeVisible();
  expect(foreign).toEqual([]);
});

test("the locked board and text can't be changed", async ({ page }) => {
  await start(page, "Full round");
  await nav(page, "5 High-level design");
  await page.clock.runFor(1000);
  await draw(page, [0.4, 0.3], [0.6, 0.45]);
  await page.getByRole("button", { name: "Lock the design" }).click();
  await page.getByRole("button", { name: "Lock it" }).click();
  await nav(page, "1 Requirements");
  await boardReady(page);
  await expect(page.getByLabel("Functional (top 3)")).not.toBeEditable();
  await expect(page.getByTestId("toolbar-rectangle")).toHaveCount(0);
  await page.locator(".board canvas.interactive").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await saved(page);
  expect(await drawings(page)).toHaveLength(1);
  // Rereading doesn't stop the deep dive clock.
  await expect(page.getByRole("timer", { name: "6 Deep dives" })).toBeVisible();
});

test("drawing in another zone makes it the open section", async ({ page }) => {
  await start(page, "Full round");
  await page.clock.fastForward(1 * MIN);
  await page.getByRole("button", { name: "Zoom out" }).click({ clickCount: 8 });
  await page.clock.runFor(500);
  const zoom = parseInt(await page.locator(".reset-zoom-button").innerText()) / 100;
  // Zooming keeps the middle of the requirements zone in place. The next zone starts one gap below it.
  await page.getByTestId("toolbar-rectangle").click({ force: true });
  const box = (await page.locator(".board canvas.interactive").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2 + 400 * zoom;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60 * zoom, y + 40 * zoom, { steps: 3 });
  await page.mouse.up();
  await expect(page.getByRole("timer", { name: "2 Core entities" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2 Core entities" })).toBeVisible();
  await page.clock.fastForward(1 * MIN);
  await nav(page, "3 API");
  await saved(page);
  const s = await stored(page);
  expect(s.events.flatMap((e) => (e.type === "open" ? [e.section] : []))).toEqual(["requirements", "entities", "api"]);
  expect((await drawings(page))[0]).toMatchObject({ type: "rectangle", frameId: "zone-entities" });
});

test("finishing the deep dives early brings the incident", async ({ page }) => {
  await start(page, "Full round");
  await nav(page, "5 High-level design");
  await page.getByRole("button", { name: "Lock the design" }).click();
  await page.getByRole("button", { name: "Lock it" }).click();
  await page.getByRole("button", { name: "Go to the final check" }).click();
  await expect(incident(page)).toBeVisible();

  // The next session on this problem asks different questions.
  await saved(page);
  const first = await stored(page);
  await page.goto("#/");
  await page.getByRole("button", { name: "Submit as it is" }).click();
  await page.getByRole("link", { name: "Lobby" }).click();
  await page.getByRole("button", { name: "Start the clock" }).click();
  await boardReady(page);
  const both = await page.evaluate(
    () =>
      new Promise<Session[]>((resolve) => {
        const open = indexedDB.open("spof");
        open.onsuccess = () => {
          const all = open.result.transaction("sessions").objectStore("sessions").getAll();
          all.onsuccess = () => resolve(all.result);
        };
      }),
  );
  const second = both.find((s) => s.id !== first.id)!;
  expect(second.incidentId).not.toBe(first.incidentId);
  const asked = new Set(first.deepDives.map((d) => d.id));
  expect(second.deepDives.filter((d) => asked.has(d.id))).toEqual([]);
});

test("a failed save warns until one succeeds", async ({ page }) => {
  await start(page, "Full round");
  await page.evaluate(() => {
    const store = IDBObjectStore.prototype as unknown as { put: unknown; realPut: unknown };
    store.realPut = store.put;
    store.put = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await page.getByLabel("Functional (top 3)").fill("Shorten a link");
  await saved(page);
  await expect(page.getByRole("alert")).toContainText("isn't saved");
  await page.evaluate(() => {
    const store = IDBObjectStore.prototype as unknown as { put: unknown; realPut: unknown };
    store.put = store.realPut;
  });
  await saved(page);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect((await stored(page)).text["requirements.functional"]).toBe("Shorten a link");
});

test("a blank page runs from start to report", async ({ page }) => {
  await start(page, "Blank page");
  await expect(page.getByRole("navigation").getByRole("button")).toHaveCount(4);
  for (const name of ["2 Core entities", "3 API", "5 High-level design"]) {
    await page.getByRole("button", { name: `Next: ${name}` }).click();
  }
  await page.getByRole("button", { name: "Submit" }).click();
  await page.getByRole("button", { name: "Submit it" }).click();
  await expect(page.getByRole("button", { name: "Save as PDF" })).toBeEnabled();
  await expect(page.locator(".drawing svg")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Deep dives" })).toHaveCount(0);
  await expectOnlyShown(page, []);
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect([...pdf.matchAll(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].filter((m) => Number(m[1]) > Number(m[2]))).toHaveLength(1);
});

test("select all, delete, undo and dropped files leave the zones alone", async ({ page }) => {
  await start(page, "Full round");
  for (const name of ["main-menu-trigger", "default-sidebar-trigger", "App-toolbar__extra-tools-trigger"]) {
    await expect(page.locator(`.board .${name}`)).toBeHidden();
  }
  await page.getByLabel("Functional (top 3)").fill("Shorten a link");
  await nav(page, "5 High-level design");
  await page.clock.runFor(1000);
  await draw(page, [0.4, 0.3], [0.6, 0.45]);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await saved(page);
  const zones = async () => (await stored(page)).mainBoard.map((e) => (e as { id: string }).id).sort();
  const all = ["zone-api", "zone-design", "zone-entities", "zone-requirements", "zone-text-requirements"];
  expect(await zones()).toEqual(all);
  for (let i = 0; i < 6; i++) await page.keyboard.press("ControlOrMeta+z");
  await saved(page);
  expect(await zones()).toEqual(all);

  await page.locator(".board canvas.interactive").evaluate((canvas) => {
    const data = new DataTransfer();
    const scene = JSON.stringify({ type: "excalidraw", version: 2, elements: [], appState: {}, files: {} });
    data.items.add(new File([scene], "other.excalidraw", { type: "application/json" }));
    canvas.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await saved(page);
  expect(await zones()).toEqual(all);
});

test("a second tab waits instead of overwriting the first", async ({ page, context }) => {
  await start(page, "Full round");
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.getByText("open in another tab")).toBeVisible();
  const lobby = await context.newPage();
  await lobby.goto("");
  await lobby.getByRole("button", { name: "Submit as it is" }).click();
  await expect(lobby.getByRole("alert")).toContainText("open in another tab");
  await page.close();
  await expect(second.getByLabel("Functional (top 3)")).toBeVisible();
});

test("an unfinished session can be submitted from the lobby without revealing anything", async ({ page }) => {
  await start(page, "Full round");
  await saved(page);
  await page.goto("#/");
  await expect(page.getByRole("button", { name: "Start the clock" })).toHaveCount(0);
  await page.getByRole("button", { name: "Submit as it is" }).click();
  await expect(page.getByText("The design was never locked")).toBeVisible();
  await expectOnlyShown(page, []);
  await page.getByRole("link", { name: "Lobby" }).click();
  await expect(page.getByRole("button", { name: "Start the clock" })).toBeVisible();
});

test("a session for a problem that no longer exists doesn't break the lobby", async ({ page }) => {
  await start(page, "Full round");
  const address = page.url();
  await page.goto("#/");
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open("spof");
        open.onsuccess = () => {
          const store = open.result.transaction("sessions", "readwrite").objectStore("sessions");
          const all = store.getAll();
          all.onsuccess = () => {
            store.put({ ...all.result[0], problemId: "gone" }).onsuccess = () => {
              open.result.close();
              resolve();
            };
          };
        };
      }),
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Start the clock" })).toBeVisible();
  await page.goto(address);
  await expect(page.getByText("no such session")).toBeVisible();
});

// Checks only the layout, so a failure shows none of this problem's questions.
test("a problem with data flow gets a fourth zone that shares the design's time", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-04T10:00:00") });
  await page.goto("");
  await page.getByRole("radio", { name: "Notification system" }).check();
  await page.getByRole("radio", { name: "Names only" }).check();
  await page.getByRole("button", { name: "Start the clock" }).click();
  await boardReady(page);
  await nav(page, "4 Data flow");
  await page.getByLabel("Ordered steps").fill("1. Accept\n2. Queue");
  await page.clock.fastForward(4 * MIN);
  await saved(page);
  expect((await stored(page)).mainBoard).toHaveLength(6);
  await nav(page, "5 High-level design");
  await expect(page.getByRole("timer", { name: "5 High-level design" })).toContainText("10:5");
});

test("a twisted standard round at the blank level, with sections named by hand", async ({ page }) => {
  await start(page, "Standard", ["Twisted", /^Blank$/]);
  const { twistId } = await stored(page);
  await expectOnlyShown(page, [twistId!]);
  const names = page.getByRole("navigation").getByRole("button");
  await expect(names).toHaveCount(0);
  await expect(page.getByText("Requirements")).toHaveCount(0);

  for (const name of ["Goals", "Architecture", "Risks"]) {
    await page.getByLabel("Add a section").fill(name);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await page.getByLabel("Notes").fill(`Notes on ${name}`);
    await page.clock.fastForward(1 * MIN);
  }
  await expect(names).toHaveText(["Goals", "Architecture", "Risks"]);
  await saved(page);
  await page.reload();
  await boardReady(page);
  await expect(names).toHaveText(["Goals", "Architecture", "Risks"]);

  await page.getByRole("button", { name: "Lock the design" }).click();
  await page.getByRole("button", { name: "Lock it" }).click();
  await expect(page.getByRole("heading", { name: /^Deep dive \d/ })).toHaveCount(2);
  await saved(page);
  await page.goto("#/");
  await page.getByRole("button", { name: "Submit as it is" }).click();
  await expect(page.getByText("Missed: 2 Core entities, 3 API")).toBeVisible();
  await expect(page.getByText("Not part of the format: Risks")).toBeVisible();
  await expect(page.getByText("Notes on Risks").first()).toBeVisible();
});

test("a redraw is the board only", async ({ page }) => {
  await start(page, "Redraw", []);
  await expect(page.locator("textarea:not(.excalidraw *)")).toHaveCount(0);
  await expect(page.getByRole("timer", { name: "5 High-level design" })).toContainText(/09:5\d|10:00/);
  await draw(page, [0.4, 0.3], [0.6, 0.45]);
  await page.getByRole("button", { name: "Submit" }).click();
  await page.getByRole("button", { name: "Submit it" }).click();
  await expect(page.locator(".drawing svg")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Written sections" })).toHaveCount(0);
});

test("the labelled level says what belongs in each section", async ({ page }) => {
  await start(page, "Blank page", ["Labelled"]);
  await expect(page.getByText("Top three features, targets with numbers")).toBeVisible();
  await saved(page);
  expect((await stored(page)).mainBoard.map((e) => (e as { id: string }).id)).toContain("zone-hint-requirements");
});

test("a session saved by 0.1 still opens", async ({ page }) => {
  await start(page, "Full round");
  await saved(page);
  const address = page.url();
  await page.goto("#/");
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open("spof");
        open.onsuccess = () => {
          const store = open.result.transaction("sessions", "readwrite").objectStore("sessions");
          const all = store.getAll();
          all.onsuccess = () => {
            const { level, twistId, ownSections, ...old } = all.result[0];
            store.put(old).onsuccess = () => {
              open.result.close();
              resolve();
            };
          };
        };
      }),
  );
  await page.goto(address);
  await expect(page.getByRole("heading", { name: "1 Requirements" })).toBeVisible();
});

test("going to the lobby right after submitting shows the session as finished", async ({ page }) => {
  await start(page, "Redraw", []);
  await page.getByRole("button", { name: "Submit" }).click();
  await page.getByRole("button", { name: "Submit it" }).click();
  await page.getByRole("link", { name: "Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Past sessions" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start the clock" })).toBeVisible();
});

for (const on of [false, true]) {
  test(`the incident is ${on ? "heard when the tone is on" : "silent unless asked"}`, async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { tones: number };
      w.tones = 0;
      window.AudioContext = class extends AudioContext {
        constructor() {
          super();
          w.tones++;
        }
      };
    });
    const tones = () => page.evaluate(() => (window as unknown as { tones: number }).tones);
    await start(page, "Full round", ["Names only"]);
    if (on) await page.evaluate(() => localStorage.setItem("spof-sound", "on"));
    await nav(page, "5 High-level design");
    await page.getByRole("button", { name: "Lock the design" }).click();
    await page.getByRole("button", { name: "Lock it" }).click();
    await page.getByRole("button", { name: "Go to the final check" }).click();
    await expect(incident(page)).toBeVisible();
    expect(await tones()).toBe(on ? 1 : 0);
    await saved(page);
    await page.clock.runFor(3000);
    await page.reload();
    await expect(incident(page)).toBeVisible();
    expect(await tones()).toBe(0);
  });
}

test("text typed key by key reaches the saved board, the deep dive board and the report", async ({ page }) => {
  await start(page, "Full round");
  await nav(page, "5 High-level design");
  await page.getByLabel("How one request moves").pressSequentially("Visitor asks the gateway");
  await page.getByRole("button", { name: "Lock the design" }).click();
  await page.getByRole("button", { name: "Lock it" }).click();
  await boardReady(page);
  await saved(page);
  const { mainBoard, deepDiveBoard } = await stored(page);
  const typed = (board: readonly unknown[]) => (board as { id: string; text?: string }[]).find((e) => e.id === "zone-text-design")?.text;
  expect([typed(mainBoard), typed(deepDiveBoard)]).toEqual(["Visitor asks the gateway", "Visitor asks the gateway"]);
});

test("a laptop window keeps the next step in view and the board readable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 780 });
  await start(page, "Full round");
  await expect(page.getByRole("button", { name: "Next: 2 Core entities" })).toBeInViewport({ ratio: 1 });
  await nav(page, "5 High-level design");
  await page.clock.runFor(1000);
  await expect(page.getByRole("button", { name: "Lock the design" })).toBeInViewport({ ratio: 1 });
  expect(parseInt(await page.locator(".board .reset-zoom-button").innerText())).toBeGreaterThanOrEqual(60);
});

const picked = (page: Page, names: string[]) =>
  Promise.all(names.map((name) => expect(page.getByRole("radio", { name, exact: true })).toBeChecked()));

test("a link fills in the lobby without starting the clock", async ({ page }) => {
  await page.goto("#/new/rate-limiter?mode=blank&version=twisted&board=names");
  await picked(page, ["Rate limiter medium", "Twisted", "Blank page", "Names only"]);
  await expect(page.getByRole("button", { name: "Start the clock" })).toBeVisible();

  // With the app already open, only the hash changes. What the new link leaves out goes back to the default.
  await page.evaluate(() => (location.hash = "#/new/url-shortener?board=blank"));
  await picked(page, ["URL shortener easy", "Classic", "Full round", "Blank"]);
  expect(await stored(page)).toBeUndefined();

  await page.getByRole("button", { name: "Start the clock" }).click();
  await expect(page).toHaveURL(/#\/session\//);
  expect(await stored(page)).toMatchObject({ problemId: "url-shortener", mode: "full", level: "blank", twistId: null });
});

test("a link's unknown values are ignored one by one", async ({ page }) => {
  await page.goto("#/new/no-such-problem?mode=toString&version=%E0%A4%A&board=names&extra=1");
  await picked(page, ["URL shortener easy", "Classic", "Full round", "Names only"]);
  await page.goto("#/new/");
  await picked(page, ["URL shortener easy", "Classic", "Full round", "Labelled"]);
});

test("a link leaves an unfinished session alone", async ({ page }) => {
  await start(page, "Full round");
  await saved(page);
  const before = await stored(page);
  await page.goto("#/new/rate-limiter?mode=blank");
  await expect(page.getByRole("heading", { name: "URL shortener is still running" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start the clock" })).toHaveCount(0);
  await page.getByRole("button", { name: "Resume" }).click();
  await boardReady(page);
  expect((await stored(page)).id).toBe(before.id);
});
