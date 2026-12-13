import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.ORC_URL || "http://127.0.0.1:5173";
await mkdir("output/playwright", { recursive: true });
const browser = await chromium.launch({
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__analysers = [];
  const original = AudioContext.prototype.createAnalyser;
  AudioContext.prototype.createAnalyser = function () {
    const node = original.call(this);
    window.__analysers.push(node);
    return node;
  };
});
await page.goto(base);
await page.locator(".notation-panel svg").first().waitFor();
const widths = [];
for (const width of [1440, 1024, 768, 390, 320]) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  await page.waitForTimeout(200);
  widths.push(
    await page.evaluate(() => ({
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflow: document.documentElement.scrollWidth > innerWidth,
    })),
  );
  await page.screenshot({
    path: `output/playwright/studio-${width}.png`,
    fullPage: true,
  });
}
await page.setViewportSize({ width: 1440, height: 1000 });
await page.getByRole("button", { name: "Play orchestra", exact: true }).click();
const started = Date.now();
const readings = [];
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(5000);
  readings.push(
    await page.evaluate(() => {
      const node = window.__analysers.at(-1);
      const data = new Float32Array(node.fftSize);
      node.getFloatTimeDomainData(data);
      return {
        peak: Math.max(...data.map(Math.abs)),
        svgCount: document.querySelectorAll("svg").length,
        heapBytes: performance.memory?.usedJSHeapSize ?? null,
        playing: !!document.querySelector('[aria-label="Pause orchestra"]'),
      };
    }),
  );
}
await page
  .getByRole("button", { name: "Pause orchestra", exact: true })
  .click();
await page.waitForTimeout(2200);
const afterPausePeak = await page.evaluate(() => {
  const node = window.__analysers.at(-1);
  const data = new Float32Array(node.fftSize);
  node.getFloatTimeDomainData(data);
  return Math.max(...data.map(Math.abs));
});
const result = {
  base,
  browser: browser.version(),
  durationMs: Date.now() - started,
  widths,
  readings,
  afterPausePeak,
  errors,
  caveat:
    "Headless Chromium manual audio playback; no physical hands, microphone, end-to-end motion latency, or listening validation.",
};
await writeFile(
  "output/playwright/verification.json",
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
await browser.close();
if (
  errors.length ||
  widths.some((item) => item.overflow) ||
  readings.some((item) => !item.playing) ||
  afterPausePeak > 0.001
)
  process.exitCode = 1;
