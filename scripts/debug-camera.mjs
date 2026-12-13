import { chromium } from "@playwright/test";
const browser = await chromium.launch({
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const page = await browser.newPage();
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning")
    console.log(msg.type(), msg.text());
});
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
page.on("response", (response) => {
  if (response.status() >= 400)
    console.log("HTTP", response.status(), response.url());
});
await page.goto("http://127.0.0.1:5173");
await page.getByRole("button", { name: "Enable camera", exact: true }).click();
for (let i = 0; i < 20; i++) {
  await page.waitForTimeout(1000);
  console.log(
    await page.locator(".camera-note").textContent(),
    await page.locator("[role=alert]").allTextContents(),
  );
  if (await page.locator("[role=alert]").count()) break;
}
await browser.close();
