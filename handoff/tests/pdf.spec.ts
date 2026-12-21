import { test, expect } from "@playwright/test";
test("PDF с двумя страницами и открытие проверенной цитаты", async ({
  page,
}) => {
  test.skip(!process.env.LIVE);
  await page.setContent(
    '<section style="break-after:page">Ксилема проводит воду.</section><section>При фотосинтезе в световой фазе при расщеплении воды выделяется кислород.</section>',
  );
  const buffer = await page.pdf();
  await page.goto("/");
  await page.getByText("Создать блокнот").click();
  await page.getByPlaceholder("Например, Ботаника").fill("Лекция");
  await page.keyboard.press("Enter");
  await page
    .locator(".sources input")
    .first()
    .setInputFiles({ name: "Лекция.pdf", mimeType: "application/pdf", buffer });
  await expect(page.locator(".source")).toContainText("2 стр.");
  await page
    .locator(".compose textarea")
    .fill("Какой газ выделяется при фотосинтезе?");
  await page.locator(".send").click();
  await expect(page.locator(".cite").first()).toHaveAttribute(
    "aria-label",
    /с\. 2/,
    {
      timeout: 85000,
    },
  );
  await page.locator(".cite").first().click();
  await expect(page.locator("blockquote")).toContainText(/кислород/i);
  await expect(page.locator("dialog")).toContainText("Страница 2 из 2");
  await expect
    .poll(() =>
      page.locator("canvas").evaluate((c: HTMLCanvasElement) => c.width),
    )
    .toBeGreaterThan(300);
  await page.keyboard.press("Escape");
  await expect(page.locator(".answer").first()).toBeVisible();
});
