import { expect, test } from "./test";

test("loads the Blender scene, retains all16 sections and bounds drawing work", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  const stage = page.locator(".orc-stage-three");
  await expect(stage).toHaveAttribute("data-loaded", "true", {
    timeout: 30000,
  });
  await expect(stage).toHaveAttribute("data-players", "34");
  await expect
    .poll(async () => Number(await stage.getAttribute("data-draw-calls")))
    .toBeGreaterThan(0);
  expect(Number(await stage.getAttribute("data-draw-calls"))).toBeLessThan(250);
  await expect(
    page.getByRole("group", { name: "Orchestra sections" }).getByRole("button"),
  ).toHaveCount(16);
  await expect(stage).toHaveAttribute("data-tracking", "false");
  await page
    .getByRole("button", { name: "Play orchestra", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Pause orchestra", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Pause orchestra", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("button", { name: "Select Violins", exact: true }),
  ).toBeInViewport();
  expect(errors).toEqual([]);
});

test("an unavailable3D asset falls back to the lightweight stage without breaking playback", async ({
  page,
}) => {
  await page.route("**/models/orchestra.glb", (route) => route.abort());
  await page.goto("./");
  await expect(page.locator(".orc-stage")).toHaveAttribute(
    "data-renderer",
    "2d",
  );
  await expect(page.locator(".orc-stage")).toHaveAttribute(
    "data-ready",
    "true",
  );
  await page
    .getByRole("button", { name: "Play orchestra", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Pause orchestra", exact: true }),
  ).toBeVisible();
});
