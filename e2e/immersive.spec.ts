import { expect, test } from "@playwright/test";

test("opens on the orchestra with score and tools behind explicit controls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");

  await expect(page.locator(".app-shell.immersive")).toBeVisible();
  await expect(page.locator(".orc-stage")).toHaveAttribute(
    "data-ready",
    "true",
  );
  await expect(page.locator("video")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Show score", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("button", { name: "Rehearsal tools", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Interaction mode")).toBeHidden();
  await expect(page.locator(".notation-panel")).toBeHidden();

  const stage = await page.locator(".ensemble-panel").boundingBox();
  const viewport = page.viewportSize()!;
  expect(stage).not.toBeNull();
  expect(stage!.width).toBeGreaterThan(viewport.width * 0.9);
  expect(stage!.height).toBeGreaterThan(viewport.height * 0.6);
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enable camera", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Show score", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Show score", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".score-panel")).toBeVisible();
  await expect(page.locator(".notation-panel svg").first()).toBeVisible();
  await page.getByRole("button", { name: "Close score", exact: true }).click();
  await expect(page.locator(".score-panel")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Show score", exact: true }),
  ).toBeFocused();

  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Rehearsal tools", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("Interaction mode")).toBeVisible();
  await expect(page.locator(".tools-drawer")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Mute Violins", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await expect(page.getByLabel("Interaction mode")).toBeHidden();
  await page.screenshot({
    path: "output/playwright/immersive-desktop.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("keeps the running camera preview hidden while stage controls remain available", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const video = document.querySelector("video");
        return (video?.srcObject as MediaStream | null)?.active ?? false;
      }),
    )
    .toBe(true);
  await expect(page.locator("video")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Turn camera off", exact: true }),
  ).toBeVisible({ timeout: 45000 });
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await expect(page.locator("video")).toBeHidden();
  await page
    .getByRole("button", { name: "Rehearsal tools", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Turn camera off", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Enable camera", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.querySelector("video")?.srcObject ?? null),
    )
    .toBeNull();
});

test("score and tools remain reachable on a narrow immersive viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.locator(".app-shell.immersive")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  for (const name of ["Show score", "Rehearsal tools"] as const) {
    const toggle = page.getByRole("button", { name, exact: true });
    await expect(toggle).toBeInViewport();
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  }
  await expect(
    page.getByRole("button", { name: "Play orchestra", exact: true }),
  ).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Select Violins", exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: "output/playwright/immersive-mobile.png",
    fullPage: true,
  });
});
