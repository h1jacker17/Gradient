import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function create(page: Page) {
  await page.goto("/");
  await page.getByText("Создать блокнот").click();
  const field = page.getByPlaceholder("Например, Ботаника");
  await field.fill("Физиология растений");
  await field.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Физиология растений" }),
  ).toBeVisible();
}
const input = (page: Page) => page.locator(".sources input[type=file]");
const txt = {
  name: "Заметки.txt",
  mimeType: "text/plain",
  buffer: Buffer.from(
    "Ксилема проводит воду. Флоэма переносит сахара из листьев. Вакуоль содержит клеточный сок.",
  ),
};
async function ask(page: Page, q: string) {
  await page.getByLabel("Вопрос", { exact: true }).fill(q);
  await page.locator(".send").click();
}
test("библиотека, клавиатура и изоляция профилей", async ({
  page,
  browser,
}) => {
  await create(page);
  await input(page).setInputFiles(txt);
  await expect(page.locator(".source")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".source")).toHaveCount(1);
  const other = await browser.newPage();
  await other.goto(page.url());
  await expect(other.getByText("Создать блокнот")).toBeVisible();
  await other.close();
  await page.locator(".logo").click();
  await page.locator("summary").click();
  await page.getByText("Переименовать").click();
  await page.getByPlaceholder("Например, Ботаника").fill("Курс");
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.locator(".search input").fill("zzz");
  await expect(page.locator("article")).toHaveCount(0);
  await page.locator(".search input").fill("курс");
  await page.locator("summary").click();
  await page.getByText("Удалить", { exact: true }).click();
  await page.locator("dialog .primary").click();
  await expect(page.getByText("Создать блокнот")).toBeVisible();
});
test("файлы, повтор ошибки и удаление", async ({ page }) => {
  await create(page);
  await input(page).setInputFiles({ ...txt, name: "ошибка.pdf" });
  await expect(page.getByRole("alert")).toContainText("повреждён");
  await input(page).setInputFiles([
    txt,
    { ...txt, name: "Глава.md", buffer: Buffer.from("Ель растёт в лесу.") },
  ]);
  await expect(page.locator(".source")).toHaveCount(2);
  await page.locator(".source input").last().click();
  await expect(page.locator(".source input").last()).not.toBeChecked();
  let count = 0;
  await page.route("**/api/study", async (route) => {
    const passages = route.request().postDataJSON().passages;
    expect(passages).toHaveLength(1);
    expect(passages[0]).toContain("Ксилема");
    count++;
    await route.fulfill(
      count === 1
        ? { status: 429, json: { detail: "Лимит Gemini исчерпан." } }
        : { json: { items: [] } },
    );
  });
  await ask(page, "Какие функции у ксилемы?");
  await page.getByText("Повторить запрос").click();
  await expect(page.locator(".thread")).toContainText("не нашлось");
  await page.locator(".source .icon").first().click();
  await page.locator("dialog .primary").click();
  await expect(page.locator(".thread article")).toHaveCount(0);
  await expect(page.locator(".source")).toHaveCount(1);
});
test("экраны, темы, контраст и семантика", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await create(page);
  await input(page).setInputFiles({
    ...txt,
    name: "очень".repeat(30) + ".txt",
  });
  await expect(page.locator(".source")).toHaveCount(1);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    if (width < 1000)
      for (const button of await page.locator("nav button").all()) {
        await button.click();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
    if (width < 1000) await page.locator("nav button").nth(1).click();
    for (let n = 0; n < 2; n++) {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect
        .soft(results.violations.map((v) => [v.id, v.nodes[0].target]))
        .toEqual([]);
      await page.locator(".theme").click();
    }
  }
  expect(errors).toEqual([]);
});
test("реальные ответы по тексту и отказ вне материала", async ({ page }) => {
  test.skip(!process.env.LIVE);
  await create(page);
  await input(page).setInputFiles(txt);
  await expect(page.locator(".source")).toHaveCount(1);
  await ask(page, "Что переносит флоэма?");
  await expect(page.locator(".answer").first()).toContainText(/сахар/i, {
    timeout: 85000,
  });
  await page.locator(".cite").first().click();
  await expect(page.locator("blockquote")).toContainText(/сахар/i);
  await page.keyboard.press("Escape");
  await ask(page, "Кто открыл Антарктиду?");
  await expect(page.locator(".thread")).toContainText("не нашлось", {
    timeout: 85000,
  });
});
