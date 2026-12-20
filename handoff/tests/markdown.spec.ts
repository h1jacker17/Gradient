import { test, expect } from "@playwright/test";
test("Markdown, формулы, код и блокировка внешнего содержимого", async ({
  page,
}) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("external.invalid")) requests.push(req.url());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await page.getByText("Создать блокнот").click();
  await page.getByPlaceholder("Например, Ботаника").fill("Формулы");
  await page.keyboard.press("Enter");
  const quote = "Площадь квадрата равна квадрату стороны.";
  await page
    .locator(".sources input")
    .first()
    .setInputFiles({
      name: "задача.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(quote),
    });
  await expect(page.locator(".source")).toHaveCount(1);
  const text = [
    "**Площадь** $S=a^2$",
    "```js",
    "const s = a*a",
    "```",
    "",
    '<script>throw Error("bad")</script>',
    "",
    "![test](https://external.invalid/img)",
  ].join("\n");
  await page.route("**/api/study", (route) =>
    route.fulfill({ json: { items: [{ source: 1, title: "", text, quote }] } }),
  );
  await page.locator(".compose textarea").fill("Площадь квадрата");
  await page.locator(".send").click();
  await expect(page.locator(".answer .katex")).toBeVisible();
  await expect(page.locator(".answer code")).toContainText("const s");
  await expect(page.locator(".answer img,.answer script")).toHaveCount(0);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
