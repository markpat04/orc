import { expect, test } from "./test";
import { readFile } from "node:fs/promises";

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  const diagnostics = await Promise.race([
    page
      .evaluate(() => ({
        trace:
          (window as unknown as { testInitTrace?: unknown[] }).testInitTrace ??
          [],
        camera: document.querySelector(".camera-note")?.textContent,
        scene: {
          ...(document.querySelector(".orc-stage-three") as HTMLElement | null)
            ?.dataset,
        },
        audioStates: (
          window as unknown as { testAnalysers?: AnalyserNode[] }
        ).testAnalysers?.map((node) => node.context.state),
        score: document.querySelector(".notation-panel")?.textContent,
      }))
      .catch((error) => ({ captureError: String(error) })),
    new Promise((resolve) =>
      setTimeout(
        () => resolve({ captureTimeout: "Page evaluation exceeded 3 seconds" }),
        3000,
      ),
    ),
  ]);
  await testInfo.attach("camera-init-trace", {
    body: JSON.stringify(diagnostics, null, 2),
    contentType: "application/json",
  });
});

test("single wrist starts the written full orchestra and interval timing controls tempo", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const trace: {
      phase: string;
      time: number;
      state?: string;
      error?: string;
    }[] = [];
    (window as unknown as { testInitTrace: typeof trace }).testInitTrace =
      trace;
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      trace.push({
        phase: "audio.resume.start",
        time: performance.now(),
        state: this.state,
      });
      return resume
        .call(this)
        .then(() => {
          trace.push({
            phase: "audio.resume.resolved",
            time: performance.now(),
            state: this.state,
          });
        })
        .catch((error) => {
          trace.push({
            phase: "audio.resume.rejected",
            time: performance.now(),
            state: this.state,
            error: String(error),
          });
          throw error;
        });
    };
    const request = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = function (constraints) {
      trace.push({ phase: "media.request.start", time: performance.now() });
      return request
        .call(this, constraints)
        .then((stream) => {
          trace.push({
            phase: "media.request.resolved",
            time: performance.now(),
          });
          return stream;
        })
        .catch((error) => {
          trace.push({
            phase: "media.request.rejected",
            time: performance.now(),
            error: String(error),
          });
          throw error;
        });
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      trace.push({ phase: "video.play.start", time: performance.now() });
      return play
        .call(this)
        .then(() => {
          trace.push({ phase: "video.play.resolved", time: performance.now() });
        })
        .catch((error) => {
          trace.push({
            phase: "video.play.rejected",
            time: performance.now(),
            error: String(error),
          });
          throw error;
        });
    };
    const analysers: AnalyserNode[] = [];
    (window as unknown as { testAnalysers: AnalyserNode[] }).testAnalysers =
      analysers;
    const create = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const node = create.call(this);
      analysers.push(node);
      return node;
    };
    const fixture = {
      running: false,
      startedAt: 0,
      lost: false,
      period: 600,
      amplitude: 0.28,
    };
    (window as unknown as { wristFixture: typeof fixture }).wristFixture =
      fixture;
    class PoseWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror = null;
      onmessageerror = null;
      postMessage(message: {
        type: string;
        bitmap?: ImageBitmap;
        time?: number;
      }) {
        if (message.type === "init")
          queueMicrotask(() =>
            this.onmessage?.({ data: { type: "ready", delegate: "TEST" } }),
          );
        if (message.type !== "frame") return;
        message.bitmap?.close();
        const time = message.time!;
        const elapsed = fixture.running ? time - fixture.startedAt : 0;
        // An upward preparation, then ten repeated down→rebound pulses per six seconds.
        const phase = (elapsed % fixture.period) / fixture.period;
        const y = fixture.running
          ? 0.65 -
            fixture.amplitude * (phase < 0.5 ? phase * 2 : (1 - phase) * 2)
          : 0.65;
        const right = Array.from({ length: 21 }, (_, i) => ({
          x: 0.32 + (i === 0 ? 0 : 0.005),
          y: y - (i === 0 ? 0 : 0.025),
          z: 0,
        }));
        const body = Array.from({ length: 33 }, () => ({
          x: 0.5,
          y: 0.75,
          visibility: 0.95,
          presence: 0.95,
        }));
        body[0] = { x: 0.5, y: 0.15, visibility: 0.95, presence: 0.95 };
        body[11] = { x: 0.65, y: 0.3, visibility: 0.95, presence: 0.95 };
        body[12] = { x: 0.35, y: 0.3, visibility: 0.95, presence: 0.95 };
        body[13] = { x: 0.7, y: 0.5, visibility: 0.95, presence: 0.95 };
        body[14] = { x: 0.32, y: 0.5, visibility: 0.95, presence: 0.95 };
        body[16] = { x: 0.32, y, visibility: 0.95, presence: 0.95 };
        queueMicrotask(() =>
          this.onmessage?.({
            data: {
              type: "result",
              time,
              landmarks: fixture.lost ? [] : [right],
              handedness: fixture.lost ? [] : [[{ categoryName: "Right" }]],
              bodyLandmarks: fixture.lost ? undefined : body,
              bodyLandmarksTime: fixture.lost ? undefined : time,
              inferenceMs: 3,
            },
          }),
        );
      }
      terminate() {}
    }
    const OriginalWorker = window.Worker;
    window.Worker = class {
      constructor(url: string | URL, options?: WorkerOptions) {
        return String(url).includes("vision.worker")
          ? new PoseWorker()
          : new OriginalWorker(url, options);
      }
    } as unknown as typeof Worker;
  });
  await page.goto("./");
  await page.getByLabel("PRACTICE SCORE").selectOption("festival-overture");
  await expect(page.locator(".orc-stage-three")).toHaveAttribute(
    "data-loaded",
    "true",
    { timeout: 20000 },
  );
  await expect(page.locator(".orc-stage-three")).toHaveAttribute(
    "data-players",
    "34",
  );
  await expect(page.getByLabel("PRACTICE SCORE")).toHaveValue(
    "festival-overture",
  );
  await expect(
    page.getByRole("group", { name: "Orchestra sections" }).getByRole("button"),
  ).toHaveCount(16);
  // A 140 BPM reference cannot satisfy the expected 100 BPM interval result.
  // This prevents the default score's 104 BPM from making the test pass without tracking.
  await page.getByLabel("Tempo BPM").fill("140");
  await expect(page.getByLabel("Tempo BPM")).toHaveValue("140");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.locator(".camera-note")).toContainText("Camera ready");
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Tempo BPM")).toHaveValue("140");
  await page.evaluate(() => {
    const fixture = (
      window as unknown as {
        wristFixture: { running: boolean; startedAt: number };
      }
    ).wristFixture;
    fixture.running = true;
    fixture.startedAt = performance.now();
  });
  await expect(
    page.getByRole("button", { name: "Pause orchestra", exact: true }),
  ).toBeVisible({ timeout: 10000 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const node = (
          window as unknown as { testAnalysers: AnalyserNode[] }
        ).testAnalysers.at(-1)!;
        const samples = new Float32Array(node.fftSize);
        node.getFloatTimeDomainData(samples);
        return Math.max(...samples.map(Math.abs));
      }),
    )
    .toBeGreaterThan(0.001);
  await expect
    .poll(
      async () => {
        const bpm = Number(await page.getByLabel("Tempo BPM").inputValue());
        return bpm >= 94 && bpm <= 106;
      },
      { timeout: 10000 },
    )
    .toBe(true);
  await expect(page.locator(".live-feedback")).toContainText("ข้อมือ + แนวไหล่");
  const avatar = page.locator(".orc-stage-three");
  await expect(avatar).toHaveAttribute("data-tracking", "true");
  await expect(avatar).toHaveAttribute(
    "data-right-wrist-y",
    /^-?\d+(?:\.\d+)?$/,
  );
  const wristY = Number(await avatar.getAttribute("data-right-wrist-y"));
  expect(Number.isFinite(wristY)).toBe(true);
  await expect
    .poll(
      async () => {
        const current = Number(await avatar.getAttribute("data-right-wrist-y"));
        return Number.isFinite(current) ? Math.abs(current - wristY) : 0;
      },
      { timeout: 5000 },
    )
    .toBeGreaterThan(0.04);
  await expect(page.locator("video")).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath("wrist-conducting.png") });
  await page.evaluate(() => {
    (
      window as unknown as { wristFixture: { lost: boolean; running: boolean } }
    ).wristFixture.lost = true;
    (
      window as unknown as { wristFixture: { running: boolean } }
    ).wristFixture.running = false;
  });
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeVisible({ timeout: 5000 });
  await page.evaluate(() => {
    (
      window as unknown as { wristFixture: { lost: boolean } }
    ).wristFixture.lost = false;
  });
  await expect(page.locator(".live-feedback")).not.toContainText("unavailable");
  await page.waitForTimeout(800);
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    const fixture = (
      window as unknown as {
        wristFixture: { running: boolean; startedAt: number };
      }
    ).wristFixture;
    fixture.running = true;
    fixture.startedAt = performance.now();
  });
  await expect(
    page.getByRole("button", { name: "Pause orchestra", exact: true }),
  ).toBeVisible({ timeout: 5000 });
  expect(errors).toEqual([]);
});

test("full-orchestra score exposes every written part and strings preserve their own instrumentation", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByLabel("PRACTICE SCORE").selectOption("festival-overture");
  await expect(page.locator(".orc-stage-three")).toHaveAttribute(
    "data-loaded",
    "true",
    { timeout: 20000 },
  );
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  for (const name of [
    "Second violins",
    "Flutes",
    "French horns",
    "Timpani",
    "Percussion",
    "Harp",
  ]) {
    await expect(
      page.getByRole("button", { name: `Solo ${name}`, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Show score", exact: true }).click();
  await expect(page.locator(".notation-panel svg").first()).toBeVisible({
    timeout: 20000,
  });
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download MusicXML" }).click();
  const score = await downloaded;
  expect(score.suggestedFilename()).toBe("festival-overture.musicxml");
  const xml = await readFile((await score.path())!, "utf8");
  expect(xml.match(/<score-part id=/g)).toHaveLength(16);
  expect(xml.match(/<part id=/g)).toHaveLength(16);
  expect(xml).toContain("<part-name>Harp</part-name>");
  await page.getByRole("button", { name: "Close score" }).click();
  await page.getByLabel("PRACTICE SCORE").selectOption("first-light");
  await expect(
    page.getByRole("group", { name: "Orchestra sections" }).getByRole("button"),
  ).toHaveCount(4);
});
