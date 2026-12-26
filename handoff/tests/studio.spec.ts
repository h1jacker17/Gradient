import { test, expect } from "@playwright/test";
test("студия, список вопросов и проверка экзамена с Gemini", async ({
  page,
}) => {
  test.skip(!process.env.LIVE_STUDIO);
  test.setTimeout(360000);
  const shot = async (name: string) => {
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
  };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 100));
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = page.locator("dialog");
  async function result(selector: string) {
    await page
      .locator(selector + ",.error")
      .first()
      .waitFor({ timeout: 85000 });
    expect(await page.locator(".error").allTextContents()).toEqual([]);
  }
  await page.goto("/");
  await button("Создать блокнот").click();
  await page.getByPlaceholder("Например, Ботаника").fill("Ботаника");
  await page.keyboard.press("Enter");
  await page.locator(".sources input[type=file]").setInputFiles({
    name: "Лист.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Ксилема проводит воду от корней к листьям. Флоэма переносит сахара из листьев к другим органам. При фотосинтезе в световой фазе вода расщепляется и выделяется кислород. Хлорофилл поглощает свет. Устьица регулируют газообмен.",
    ),
  });
  await expect(page.locator(".source")).toHaveCount(1);
  await button("Заметки").click();
  await dialog.locator("textarea").fill("Повторить роль хлорофилла");
  await button("Сохранить").click();
  await expect(dialog).toHaveCount(0);
  await button("Конспект").click();
  await result("dialog .cite");
  await shot("summary");
  await page.keyboard.press("Escape");
  await button("Карточки").click();
  await result(".flash");
  await page.locator(".flash").click();
  await shot("cards");
  await button("Знаю").click();
  await expect(dialog.locator("progress")).toHaveAttribute("value", "1");
  await page.keyboard.press("Escape");
  await button("Тест").click();
  await result("dialog .option");
  for (let n = 0; n < 4; n++) {
    await dialog.locator(".option").first().click();
    await expect(dialog.locator(".cite")).toBeVisible();
    if (!n) await shot("quiz");
    if (await button("Дальше").isDisabled()) break;
    await button("Дальше").click();
  }
  await expect(dialog).toContainText("Результат");
  await page.keyboard.press("Escape");
  await button("Экзаменатор").click();
  await dialog.locator("input[type=file]").setInputFiles({
    name: "questions.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Какую функцию выполняет ксилема?"),
  });
  await expect(dialog).toContainText("функцию");
  await button("Составить вопросы").click();
  await result("dialog textarea");
  await expect(dialog).toContainText("Вопрос 1 из");
  await page.keyboard.press("Escape");
  await button("Экзаменатор").click();
  await button("Какую функцию выполняет ксилема?").click();
  await dialog.locator("textarea").fill("Она переносит сахара из листьев.");
  await button("Проверить ответ").click();
  await result("dialog .cite");
  await expect(dialog).toContainText("Темы для повторения");
  await shot("exam");
  await dialog.getByText(/Уточнение ·/).click();
  await expect(dialog.locator("textarea")).toBeVisible();
  await page.keyboard.press("Escape");
  await button("Объяснение").click();
  await page
    .locator(".compose textarea")
    .fill("Какую функцию выполняет флоэма?");
  await page.locator(".send").click();
  await result(".thread .cite");
  await shot("teach");
  await page.reload();
  await button("Заметки").click();
  await expect(dialog.locator("textarea")).toHaveValue(
    "Повторить роль хлорофилла",
  );
  expect(errors).toEqual([]);
});
