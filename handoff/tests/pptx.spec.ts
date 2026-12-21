import { test, expect, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

async function setup(p: Page) {
  await p.goto("/");
  await p.getByText("Создать блокнот").click();
  await p.locator("dialog input").fill("Презентации");
  await p.keyboard.press("Enter");
  const input = p.locator(".sources input[type=file]");
  await expect(input).toHaveAttribute("accept", /\.pptx/);
  return input;
}
async function ask(p: Page, question: string) {
  await p.locator(".compose textarea").fill(question);
  await p.locator(".send").click();
}
test("PPTX и Gemini: цитата из реальной презентации первой практики", async ({
  page: p,
}) => {
  test.skip(!process.env.LIVE_PPTX);
  const input = await setup(p);
  await input.setInputFiles("../design/practice-1/slides.pptx");
  await expect(p.locator(".source")).toContainText("7 сл.");
  await ask(
    p,
    "Согласно слайду 5, что просит проверить ChatPDF при отсутствии сети?",
  );
  await p.locator(".cite,.error").first().waitFor({ timeout: 85000 });
  expect(await p.locator(".error").allTextContents()).toEqual([]);
  const cite = p.locator(".cite").first();
  await expect(cite).toHaveAttribute("aria-label", /слайд 5/);
  await cite.click();
  await expect(p.locator("dialog")).toContainText("Слайд 5 из 7");
  await expect(p.locator(".slideText mark")).toContainText(/подключени/i);
  if (process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + "/pptx.png" });
});
const mimeType =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const namespaces =
  'xmlns:p="urn:p" xmlns:a="urn:a" xmlns:r="urn:r" xmlns:c="urn:c" xmlns:dgm="urn:dgm"';
function shape(text: string) {
  return (
    "<p:sp><p:txBody><a:p><a:r><a:t>" +
    text +
    "</a:t></a:r></a:p></p:txBody></p:sp>"
  );
}
function slide(body: string, hidden = false) {
  return (
    "<p:sld " +
    namespaces +
    (hidden ? ' show="0"' : "") +
    "><p:cSld><p:spTree>" +
    body +
    "</p:spTree></p:cSld></p:sld>"
  );
}
function deck(overrides: Record<string, string> = {}) {
  const order = [9, 2, 1, 6];
  const path = "ppt/slides/slide1.xml";
  const parts = {
    "ppt/presentation.xml":
      "<p:presentation " +
      namespaces +
      "><p:sldIdLst>" +
      order
        .map((i) => '<p:sldId id="' + (256 + i) + '" r:id="r' + i + '"/>')
        .join("") +
      "</p:sldIdLst></p:presentation>",
    "ppt/_rels/presentation.xml.rels":
      "<Relationships>" +
      order
        .map(
          (i) =>
            '<Relationship Id="r' +
            i +
            '" Type="r/slide" Target="slides/slide' +
            i +
            '.xml"/>',
        )
        .join("") +
      "</Relationships>",
    "ppt/slides/slide9.xml": slide(shape("Заголовок")),
    "ppt/slides/slide2.xml": slide(""),
    "ppt/slides/slide6.xml": slide(shape("Закрытая тема"), true),
    [path]: slide(
      "<p:grpSp>" +
        shape("Фотосин</a:t></a:r><a:r><a:t>тез") +
        '</p:grpSp><a:tbl><a:tr><a:tc><a:p><a:r><a:t>Газ</a:t></a:r></a:p></a:tc><a:tc><a:p><a:r><a:t>Кислород</a:t></a:r></a:p></a:tc></a:tr></a:tbl><c:chart r:id="chart"/><dgm:relIds r:dm="diagram"/>',
    ),
    "ppt/slides/slide99.xml": slide(shape("Лишний текст")),
    "ppt/slides/_rels/slide1.xml.rels":
      '<Relationships><Relationship Id="notes" Type="r/notesSlide" Target="../notesSlides/notesSlide8.xml"/><Relationship Id="chart" Type="r/chart" Target="/ppt/charts/chart2.xml"/><Relationship Id="diagram" Type="r/diagramData" Target="../diagrams/data1.xml"/><Relationship Id="link" TargetMode="External" Type="r/hyperlink" Target="https://example.invalid/"/></Relationships>',
    "ppt/notesSlides/notesSlide8.xml":
      "<p:notes " +
      namespaces +
      "><p:cSld><p:spTree>" +
      shape("Личный комментарий") +
      "</p:spTree></p:cSld></p:notes>",
    "ppt/charts/chart2.xml":
      "<c:chartSpace " +
      namespaces +
      '><c:ser><c:cat><c:pt idx="0"><c:v>Декабрь</c:v></c:pt></c:cat><c:val><c:pt idx="0"><c:v>42</c:v></c:pt></c:val></c:ser></c:chartSpace>',
    "ppt/diagrams/data1.xml":
      "<dgm:dataModel " +
      namespaces +
      "><a:p><a:r><a:t>Хлорофилл</a:t></a:r></a:p></dgm:dataModel>",
    ...overrides,
  };
  return {
    name: "Лекция.PPTX",
    mimeType,
    buffer: Buffer.from(
      zipSync(
        Object.fromEntries(
          Object.entries(parts).map(([k, v]) => [k, strToU8(v)]),
        ),
      ),
    ),
  };
}

test("PPTX: порядок слайдов, таблицы, диаграммы, приватность, переход из чата и оригинал", async ({
  page: p,
}) => {
  const input = await setup(p);
  const file = deck();
  await input.setInputFiles(file);
  await expect(p.locator(".source")).toContainText("4 сл.");
  await p.reload();
  await p.locator(".file").click();
  const dialog = p.locator("dialog");
  await expect(dialog).toContainText("Заголовок");
  await p.getByLabel("Следующий слайд").click();
  await expect(dialog).toContainText("нет извлекаемого текста");
  await p.keyboard.press("Escape");
  let selected: string[] = [];
  await p.route("**/api/study", async (r) => {
    selected = r.request().postDataJSON().passages;
    await r.fulfill({
      json: {
        items: [
          { title: "", text: "Кислород", quote: "Газ | Кислород", source: 1 },
        ],
      },
    });
  });
  await ask(p, "Что указано на слайде № 3?");
  await p.locator(".cite").click();
  expect(selected).toEqual([
    "Фотосинтез\nГаз | Кислород\nДекабрь — 42\nХлорофилл",
  ]);
  await expect(dialog).toContainText("Слайд 3 из 4");
  await expect(dialog.locator("mark")).toHaveText("Газ | Кислород");
  await p.getByLabel("Следующий слайд").click();
  await expect(dialog).not.toContainText("Закрытая тема");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.getByText("Скачать оригинал PPTX").click(),
  ]);
  expect(download.suggestedFilename()).toBe(file.name);
  const chunks: Buffer[] = [];
  for await (const data of await download.createReadStream()) chunks.push(data);
  expect(Buffer.concat(chunks).equals(file.buffer)).toBe(true);
  await p.keyboard.press("Escape");
  await ask(p, "Что на слайде 2?");
  await expect(p.getByRole("alert")).toContainText("нет доступного текста");
  await p.reload();
  await p.locator(".cite").click();
  await expect(dialog.locator("mark")).toHaveText("Газ | Кислород");
});

test("PPTX: подключение заметок и скрытых слайдов для одной загрузки, мобильный экран", async ({
  page: p,
}) => {
  const input = await setup(p);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator("nav button").first().click();
  await p.locator(".pptOptions summary").click();
  await p.getByLabel("Заметки докладчика").check();
  await p.getByLabel("Скрытые слайды").check();
  const position = await p
    .locator(".pptOptions")
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(position).toBeGreaterThan(100);
  await input.setInputFiles(deck());
  await expect(p.locator(".source")).toHaveCount(1);
  await expect(p.getByLabel("Заметки докладчика")).not.toBeChecked();
  const quote = "Личный комментарий";
  let selected: string[] = [];
  await p.route("**/api/study", async (r) => {
    selected = r.request().postDataJSON().passages;
    await r.fulfill({
      json: {
        items: [
          {
            title: "",
            text: quote,
            quote,
            source: selected.indexOf(quote) + 1,
          },
        ],
      },
    });
  });
  await ask(p, "Где личный комментарий?");
  await expect(p.locator(".cite")).toHaveAttribute(
    "aria-label",
    /слайд 3 · заметки докладчика/,
  );
  expect(selected).toContain("Закрытая тема");
  await p.locator(".cite").click();
  await expect(p.locator("mark")).toHaveText(quote);
  expect(
    await p
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBeTruthy();
});
test("PPTX: отказы без частичной записи и без запросов к модели", async ({
  page: p,
}) => {
  const input = await setup(p);
  let requests = 0;
  await p.route("**/api/study", (r) => {
    requests++;
    return r.abort();
  });
  for (const [file, message] of [
    [
      { name: "broken.pptx", mimeType, buffer: Buffer.from("not a zip") },
      /повреждён/,
    ],
    [
      deck({ "ppt/slides/slide1.xml": "<!DOCTYPE sld>" + slide("") }),
      /повреждён/,
    ],
    [
      deck({
        "ppt/slides/slide1.xml": slide(""),
        "ppt/slides/slide9.xml": slide(""),
      }),
      /нет доступного текста/,
    ],
    [
      deck({ "ppt/slides/slide1.xml": slide(shape("я".repeat(600001))) }),
      /Слишком большая/,
    ],
    [
      deck({
        "ppt/presentation.xml":
          "<presentation><sldIdLst>" +
          "<sldId/>".repeat(251) +
          "</sldIdLst></presentation>",
      }),
      /250 слайдов/,
    ],
    [
      deck({ "ppt/_rels/presentation.xml.rels": "<Relationships/>" }),
      /повреждён/,
    ],
    [
      { name: "старый.ppt", mimeType, buffer: Buffer.from("ppt") },
      /формате PPTX/,
    ],
  ] as const) {
    await input.setInputFiles(file);
    await expect(p.getByRole("alert")).toContainText(message);
  }
  await p.reload();
  await expect(p.getByText("Добавьте первый источник")).toBeVisible();
  expect(requests).toBe(0);
});
test("PPTX в студии: конспект с номером слайда, Markdown и билеты", async ({
  page: p,
}) => {
  const input = await setup(p);
  await input.setInputFiles("../design/practice-1/slides.pptx");
  await expect(p.locator(".source")).toContainText("7 сл.");
  let passages: string[] = [];
  const quote = "Сервер проверяет цитату.";
  await p.route("**/api/study", async (r) => {
    passages = r.request().postDataJSON().passages;
    await r.fulfill({
      json: {
        items: [
          {
            title: "Проверка",
            text: quote,
            quote,
            source: passages.findIndex((t) => t.includes(quote)) + 1,
          },
        ],
      },
    });
  });
  await p.getByRole("button", { name: "Конспект", exact: true }).click();
  await expect(p.locator("dialog .cite")).toHaveAttribute(
    "aria-label",
    /слайд 7/,
  );
  expect(passages).toHaveLength(7);
  expect(passages.join(" ")).not.toContain("секунд.");
  const [md] = await Promise.all([
    p.waitForEvent("download"),
    p.getByText("Скачать в Markdown").click(),
  ]);
  const chunks: Buffer[] = [];
  for await (const data of await md.createReadStream()) chunks.push(data);
  expect(Buffer.concat(chunks).toString()).toContain("slides.pptx · слайд 7");
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Экзаменатор", exact: true }).click();
  await p
    .locator("dialog input[type=file]")
    .setInputFiles(
      deck({ "ppt/slides/slide9.xml": slide(shape("Какой газ выделяется?")) }),
    );
  await expect(p.locator("dialog")).toContainText("Какой газ выделяется?");
  await expect(p.locator("dialog")).not.toContainText("Закрытая тема");
});
