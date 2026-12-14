import { test, expect } from "./test";

test("audible score, mixing, transport, notation, and local review", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const contexts: AudioContext[] = [];
    (window as unknown as { audioContexts: AudioContext[] }).audioContexts =
      contexts;
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        contexts.push(this);
      }
    };
    const analysers: AnalyserNode[] = [];
    (window as unknown as { analysers: AnalyserNode[] }).analysers = analysers;
    const create = Original.prototype.createAnalyser;
    Original.prototype.createAnalyser = function () {
      const node = create.call(this);
      analysers.push(node);
      return node;
    };
  });
  await page.goto("./");
  await page.getByLabel("PRACTICE SCORE").selectOption("first-light");
  await expect(
    page.getByRole("heading", { name: "Take the podium.", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Show score", exact: true }).click();
  await expect(page.locator(".notation-panel svg").first()).toBeVisible();
  await page
    .getByRole("button", { name: "Play orchestra", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Pause orchestra", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const nodes = (window as unknown as { analysers: AnalyserNode[] })
          .analysers;
        return Math.max(
          0,
          ...nodes.map((node) => {
            const data = new Float32Array(node.fftSize);
            node.getFloatTimeDomainData(data);
            return Math.max(...data.map(Math.abs));
          }),
        );
      }),
    )
    .toBeGreaterThan(0.001);
  await page.getByLabel("Tempo BPM").fill("120");
  await expect(page.getByLabel("Tempo BPM")).toHaveValue("120");
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await expect(page.locator(".mixer-panel .section-heading")).toContainText(
    "4 PARTS",
  );
  await page.getByRole("button", { name: "Mute Violins", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Mute Violins", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Solo Cellos", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Solo Cellos", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Pause orchestra", exact: true })
    .click();
  await page.getByRole("button", { name: "Show score", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download MusicXML" }).click();
  expect((await download).suggestedFilename()).toBe("first-light.musicxml");
  await page.getByLabel("PRACTICE SCORE").selectOption("velvet-steps");
  await expect(page.getByLabel("Tempo BPM")).toHaveValue("72");
  await page.getByLabel("Practice range").selectOption("second");
  await expect(page.locator(".position-display")).toContainText("05");
  await page.getByRole("button", { name: /Session review/ }).click();
  await expect(
    page.getByRole("heading", { name: "Session notebook" }),
  ).toBeVisible();
  const report = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await report).suggestedFilename()).toBe("orc-session.json");
  expect(errors).toEqual([]);
});

test("real MediaPipe worker runs on fake camera, and leaving studio releases it", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.locator(".camera-note")).toContainText("Camera ready", {
    timeout: 45000,
  });
  await expect(page.locator("video")).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (document.querySelector("video")?.srcObject as MediaStream)?.active,
      ),
    )
    .toBe(true);
  await page.getByRole("button", { name: /Session review/ }).click();
  await page
    .getByRole("button", { name: "Rehearsal room", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Enable camera", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.querySelector("video")?.srcObject),
  ).toBe(null);
});

test("denied camera, modal keyboard access, and small screen recovery", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await page.goto("./");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("permission was denied");
  await page.getByRole("button", { name: "Open gesture guide" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page
    .getByRole("button", { name: "Select Violins", exact: true })
    .focus();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close rehearsal tools" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "Take the podium.", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/playwright/mobile.png",
    fullPage: true,
  });
});

test("desktop visual and settings", async ({ page }) => {
  await page.goto("./");
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await page.getByLabel("Interaction mode").selectOption("study");
  await page.getByRole("button", { name: "Arrange ensemble" }).click();
  await page.getByLabel("Conducting hand").selectOption("left");
  await page.getByLabel("Stage rendering").selectOption("2d");
  await page.getByLabel("2D stage arrangement").selectOption("german");
  await page.getByRole("button", { name: "Back to the podium" }).click();
  await expect(page.getByLabel("Interaction mode")).toHaveValue("study");
  await page.getByRole("button", { name: "Close rehearsal tools" }).click();
  await page.screenshot({
    path: "output/playwright/desktop.png",
    fullPage: true,
  });
});

test("canceling during audio initialization cannot start a late camera session", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = async function () {
      await new Promise((resolve) => setTimeout(resolve, 800));
      return resume.call(this);
    };
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    (window as unknown as { cameraRequests: number }).cameraRequests = 0;
    navigator.mediaDevices.getUserMedia = (constraints) => {
      (window as unknown as { cameraRequests: number }).cameraRequests++;
      return getUserMedia(constraints);
    };
  });
  await page.goto("./");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Cancel loading", exact: true })
    .click();
  await page.waitForTimeout(1200);
  await expect(
    page.getByRole("button", { name: "Enable camera", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { cameraRequests: number }).cameraRequests,
    ),
  ).toBe(0);
});

test("a missing model runtime fails visibly and releases camera", async ({
  page,
}) => {
  await page.route("**/vision/wasm/vision_wasm_module_internal.js", (route) =>
    route.abort(),
  );
  await page.goto("./");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Tracking error", {
    timeout: 20000,
  });
  await expect(
    page.getByRole("button", { name: "Enable camera", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.querySelector("video")?.srcObject),
  ).toBe(null);
});

test("Heavy pose runs locally and waits for a conductor on an empty synthetic camera", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await page.getByRole("button", { name: "Arrange ensemble" }).click();
  await page.getByLabel(/Pose model/).selectOption("heavy");
  await page.getByRole("button", { name: "Back to the podium" }).click();
  await page.getByRole("button", { name: "Close rehearsal tools" }).click();
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.locator(".camera-note")).toContainText(
    "Heavy · ยืนกลางภาพ",
    { timeout: 45000 },
  );
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeVisible();
});
