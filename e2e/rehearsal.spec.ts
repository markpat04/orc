import { test, expect } from "./test";

test("study mode explains sourced scope and follows 2/3/4 meter selection", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await page.getByLabel("Interaction mode").selectOption("study");
  await expect(
    page.getByRole("heading", { name: "ฝึกจากหลักการอำนวยเพลง" }),
  ).toBeVisible();
  await page.getByLabel("PRACTICE SCORE").selectOption("waltz-study");
  await expect(page.locator(".piece-subtitle")).toContainText("3/4");
  await expect(page.locator(".beat-dots i")).toHaveCount(3);
  await expect(
    page.getByRole("img", { name: "3 beat pattern, conductor perspective" }),
  ).toBeVisible();
  await page.getByLabel("Study topic").selectOption("cue");
  await expect(page.locator(".lesson-content")).toContainText("ยังไม่ตรวจสายตา");
  await expect(
    page.getByRole("button", { name: "เตรียมรับจังหวะเข้า", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("PRACTICE SCORE").selectOption("duple-study");
  await expect(page.locator(".beat-dots i")).toHaveCount(2);
  await page.getByRole("button", { name: "Show score", exact: true }).click();
  await page.getByLabel("Practice range").selectOption("second");
  await expect(page.locator(".position-display")).toContainText("05");
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await page
    .locator(".mixer-panel")
    .getByRole("button", { name: "Violins", exact: true })
    .click();
  await page.getByLabel("Selected section level").fill("0.4");
  await expect(page.locator(".section-detail")).toContainText("40%");
  await page.getByLabel("Selected articulation").selectOption("staccato");
  await expect(page.getByLabel("Selected articulation")).toHaveValue(
    "staccato",
  );
});

test("manual fermata sustains real audio after the normal note end and resumes", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const nodes: AnalyserNode[] = [];
    (window as unknown as { orcAnalysers: AnalyserNode[] }).orcAnalysers =
      nodes;
    const create = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const node = create.call(this);
      nodes.push(node);
      return node;
    };
  });
  await page.goto("./");
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Play orchestra", exact: true })
    .click();
  await page.waitForTimeout(180);
  await page.getByRole("button", { name: "Hold sound", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Resume sound", exact: true }),
  ).toBeEnabled();
  const position = await page.locator(".position-display").textContent();
  await page.waitForTimeout(3400);
  expect(await page.locator(".position-display").textContent()).toBe(position);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const node = (
          window as unknown as { orcAnalysers: AnalyserNode[] }
        ).orcAnalysers.at(-1)!;
        const data = new Float32Array(node.fftSize);
        node.getFloatTimeDomainData(data);
        return Math.max(...data.map(Math.abs));
      }),
    )
    .toBeGreaterThan(0.001);
  await page.getByRole("button", { name: "Resume sound", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause orchestra", exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(page.locator(".position-display")).not.toHaveText(position!);
  await page
    .getByRole("button", { name: "Pause orchestra", exact: true })
    .click();
});

test("upstream remix starts from visible moving wrists without manual calibration", async ({
  page,
}) => {
  await page.addInitScript(() => {
    type Wrist = { x: number; y: number };
    const state = {
      left: { x: 0.8, y: 0.5 },
      right: { x: 0.2, y: 0.5 },
      moving: false,
      bodyOnly: false,
      timer: 0,
    };
    (window as unknown as { remixFixture: typeof state }).remixFixture = state;
    class WristWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror: unknown;
      onmessageerror: unknown;
      postMessage(message: {
        type: string;
        bitmap?: ImageBitmap;
        time?: number;
      }) {
        if (message.type === "init")
          queueMicrotask(() =>
            this.onmessage?.({
              data: { type: "ready", delegate: "SYNTHETIC TEST" },
            }),
          );
        if (message.type === "frame") {
          message.bitmap?.close();
          const hand = (wrist: Wrist) =>
            Array.from({ length: 21 }, (_, i) => ({
              x: wrist.x,
              y: wrist.y - (i === 0 ? 0 : 0.05),
              z: 0,
            }));
          queueMicrotask(() =>
            this.onmessage?.({
              data: {
                type: "result",
                time: message.time,
                landmarks: state.bodyOnly
                  ? []
                  : [hand(state.left), hand(state.right)],
                bodyWrists: state.bodyOnly
                  ? { left: state.left, right: state.right }
                  : undefined,
                handedness: [
                  [{ categoryName: "Left" }],
                  [{ categoryName: "Right" }],
                ],
                bodyLandmarks: Array.from({ length: 33 }, (_, i) => ({
                  x: i === 15 ? state.left.x : i === 16 ? state.right.x : 0.5,
                  y:
                    i === 15
                      ? state.left.y
                      : i === 16
                        ? state.right.y
                        : 0.3 + i * 0.015,
                  visibility: 1,
                  presence: 1,
                })),
                bodyLandmarksTime: message.time,
                inferenceMs: 1,
              },
            }),
          );
        }
      }
      terminate() {}
    }
    const OriginalWorker = window.Worker;
    window.Worker = class {
      constructor(url: string | URL, options?: WorkerOptions) {
        return String(url).includes("vision.worker")
          ? new WristWorker()
          : new OriginalWorker(url, options);
      }
    } as unknown as typeof Worker;
  });
  await page.goto("./");
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await page.getByLabel("Interaction mode").selectOption("remix");
  await page.getByLabel("PRACTICE SCORE").selectOption("first-light");
  await page.getByRole("button", { name: "Close rehearsal tools" }).click();
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.locator(".camera-note")).toContainText("Camera ready");

  await expect(page.locator(".gesture-readout .eyebrow")).toContainText(
    "center",
    { timeout: 10000 },
  );
  await page.evaluate(() => {
    const fixture = (
      window as unknown as {
        remixFixture: {
          left: { x: number; y: number };
          right: { x: number; y: number };
          timer: number;
        };
      }
    ).remixFixture;
    fixture.timer = window.setInterval(() => {
      const y = 0.5 + Math.sin(performance.now() / 160) * 0.2;
      fixture.left.y = y;
      fixture.right.y = y;
    }, 33);
  });
  await expect(
    page.getByRole("button", { name: "Pause orchestra", exact: true }),
  ).toBeVisible({ timeout: 10000 });
  await page.evaluate(() => {
    const f = (
      window as unknown as {
        remixFixture: {
          left: { x: number; y: number };
          right: { x: number; y: number };
        };
      }
    ).remixFixture;
    (f as typeof f & { bodyOnly: boolean }).bodyOnly = true;
    f.left.x = 0.9;
    f.right.x = 0.5;
  });
  await expect(page.locator(".orc-stage")).toHaveAttribute(
    "data-body-tracked",
    "true",
  );
  await expect(page.locator(".gesture-readout .eyebrow")).toContainText("left");
  await expect(
    page.getByRole("button", { name: "Select Cellos, muted", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    const f = (
      window as unknown as {
        remixFixture: {
          left: { x: number; y: number };
          right: { x: number; y: number };
          timer: number;
        };
      }
    ).remixFixture;
    clearInterval(f.timer);
    f.left.y = 0.5;
    f.right.y = 0.5;
  });
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeVisible({ timeout: 5000 });
});
