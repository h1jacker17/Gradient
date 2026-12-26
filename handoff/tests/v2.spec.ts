import { test, expect, type Page } from "@playwright/test";
import { zipSync, strToU8 } from "fflate";
const quote = "Ксилема проводит воду.";
const file = {
  name: "Материал.txt",
  mimeType: "text/plain",
  buffer: Buffer.from(quote),
};
async function create(p: Page) {
  await p.goto("/");
  await p.getByText("Создать блокнот").click();
  await p.locator("dialog input").fill("Курс");
  await p.keyboard.press("Enter");
  await p.locator(".sources input[type=file]").setInputFiles(file);
  await expect(p.locator(".source")).toHaveCount(1);
}
function button(p: Page, name: string) {
  return p.getByRole("button", { name, exact: true });
}
const item = { title: "Ксилема", text: quote, quote, source: 1 };
test("панели, выбор режима, фокус, автогроу и отмена", async ({ page: p }) => {
  await create(p);
  const left = p.locator(".split.left"),
    right = p.locator(".split.right");
  await right.press("ArrowLeft");
  await expect(right).toHaveAttribute("aria-valuenow", "324");
  const rect = (await left.boundingBox())!;
  await p.mouse.move(rect.x + 5, 200);
  await p.mouse.down();
  await p.mouse.move(rect.x + 55, 200, { steps: 10 });
  await p.mouse.up();
  await expect(left).toHaveAttribute("aria-valuenow", "350");
  await button(p, "Панель студии").click();
  await p.reload();
  await expect(left).toHaveAttribute("aria-valuenow", "350");
  await expect(right).toBeHidden();
  await button(p, "Панель студии").click();
  await expect(right).toHaveAttribute("aria-valuenow", "324");
  await left.dblclick();
  await expect(left).toHaveAttribute("aria-valuenow", "300");
  const mode = p.getByRole("combobox", { name: "Режим ответа" });
  await mode.click();
  await mode.press("ArrowDown");
  await mode.press("Enter");
  await expect(mode).toHaveText("Объяснить по шагам");
  await mode.click();
  await mode.press("Escape");
  await expect(p.getByRole("listbox")).toHaveCount(0);
  await mode.click();
  await p.locator(".bar h2").click();
  await expect(p.getByRole("listbox")).toHaveCount(0);
  const q = p.locator(".compose textarea");
  await q.fill("Что изучить?");
  await q.press("Shift+Enter");
  await expect(q).toHaveValue("Что изучить?\n");
  await q.fill("Текст ".repeat(200));
  expect((await q.boundingBox())!.height).toBeGreaterThan(100);
  let resume!: () => void;
  const aborted = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await p.route("**/api/study", async (r) => {
    await aborted;
    await r.abort();
  });
  await q.press("Enter");
  await button(p, "Отменить").click();
  resume();
  await expect(p.locator(".thread .loading")).toHaveCount(0);
  await expect(q).not.toHaveValue("");
  await p.locator(".logo").click();
  const field = p.locator(".search input");
  await field.focus();
  expect(await field.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe(
    "none",
  );
  expect(
    await field.evaluate((e) => getComputedStyle(e.parentElement!).borderColor),
  ).toBe("rgb(17, 100, 80)");
});
test("DOCX, выделение, повторное открытие, сортировка, имя и удаление", async ({
  page: p,
}) => {
  await create(p);
  const bytes = zipSync({
    "word/document.xml": strToU8(
      '<w:document xmlns:w="urn:test"><w:p><w:t>' +
        quote +
        "</w:t></w:p></w:document>",
    ),
  });
  await p.locator(".sources input[type=file]").setInputFiles({
    name: "Лекция.docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: Buffer.from(bytes),
  });
  await expect(p.locator(".source")).toHaveCount(2);
  await p.route("**/api/study", (r) => r.fulfill({ json: { items: [item] } }));
  await p.locator(".compose textarea").fill("Что проводит воду?");
  await p.locator(".send").click();
  await p
    .locator(".answer p")
    .first()
    .evaluate((e) => {
      const s = window.getSelection()!;
      s.selectAllChildren(e);
    });
  await expect(p.locator(".selection button")).toHaveCount(6);
  await button(p, "Добавить в конспект").click();
  await expect(p.locator(".material")).toHaveCount(1);
  await p.locator(".material .icon").first().click();
  await p.locator("dialog input").fill("Лекция 3");
  await p.keyboard.press("Enter");
  await p.getByRole("combobox", { name: "Сортировка" }).click();
  await p.getByRole("option", { name: "По типу" }).click();
  await p.waitForFunction(() => document.querySelector(".saved h4"));
  await p.reload();
  await expect(p.locator(".saved h4")).toHaveText("Конспект");
  await p.locator(".material button").first().click();
  await expect(p.locator("dialog")).toContainText(quote);
  await p.keyboard.press("Escape");
  await p.locator(".material .icon").last().click();
  await p.locator("dialog .primary").click();
  await expect(p.locator(".material")).toHaveCount(0);
});
test("карта, сохранение плана, повтор без запроса и прогресс теста", async ({
  page: p,
}) => {
  await create(p);
  let calls = 0;
  await p.route("**/api/study", (r) => {
    calls++;
    return r.fulfill({
      json: {
        items: [
          r.request().postDataJSON().mode === "map"
            ? { ...item, group: "Транспорт" }
            : { ...item, correct: 1, options: ["А", "Б", "В", "Г"] },
        ],
      },
    });
  });
  await button(p, "Карта знаний").click();
  await button(p, "Увеличить").click();
  await expect(p.locator("dialog")).toContainText("120%");
  await button(p, "Список тем").click();
  await button(p, "Проверить знания").click();
  await button(p, "Б").click();
  await expect(p.locator("dialog")).toContainText("Верно");
  await p.keyboard.press("Escape");
  await button(p, "До экзамена").click();
  await button(p, "Составить план").click();
  await p.locator(".daily input[type=checkbox]").first().click();
  await expect(p.locator(".daily input[type=checkbox]").first()).toBeChecked();
  await expect(p.locator("dialog")).toContainText("Выполнено 1");
  await p.reload();
  await button(p, "Готовность к экзамену").click();
  await expect(p.locator("dialog")).toContainText("100%");
  await expect(p.locator("dialog")).toContainText("1 из 4 задач");
  expect(calls).toBe(2);
});
test("защита, дополнение ответа, отчёт и отсутствие микрофона", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, "webkitSpeechRecognition", {
      value: undefined,
    });
    Object.defineProperty(window, "SpeechRecognition", { value: undefined });
  });
  await create(p);
  await p.route("**/api/study", (r) =>
    r.fulfill({
      json: {
        items: [
          r.request().postDataJSON().mode === "defense"
            ? { ...item, title: "Что проводит ксилема?" }
            : {
                ...item,
                verdict: "верно",
                strengths: "Указана вода",
                advice: "Повторить транспорт",
                gaps: "Нет",
                followup: "Что проводит воду?",
              },
        ],
      },
    }),
  );
  await button(p, "Симуляция защиты").click();
  await button(p, "Составить вопросы").click();
  await expect(p.locator("dialog")).toContainText(
    "не поддерживает распознавание",
  );
  for (const answer of ["Воду", "Ксилема"]) {
    await p.locator("dialog textarea").fill(answer);
    await button(p, "Проверить ответ").click();
    await expect(p.locator("dialog .cite")).toBeVisible();
    if (answer === "Воду") await p.locator("dialog .option").click();
  }
  await button(p, "Завершить и открыть отчёт").click();
  await expect(p.locator("dialog .feedback")).toHaveCount(2);
  await p.reload();
  await p.locator(".material button").first().click();
  await expect(p.locator("dialog")).toContainText("Итоговый отчёт");
});
test("перенос v1 сохраняет материалы, файл и отметки, повторное открытие не перезаписывает правки", async ({
  page: p,
}) => {
  await p.goto("/health");
  await p.evaluate(async () => {
    const point = {
      title: "Вопрос",
      text: "Вода",
      quote: "Вода",
      ref: { id: "s", page: 0, text: "Вода" },
    };
    const book = {
      id: "old",
      title: "Старый",
      updated: 12,
      notes: "Записи",
      questions: ["Вопрос"],
      sources: [
        {
          id: "s",
          name: "file.txt",
          active: true,
          pages: 0,
          content: "Вода",
          chunks: [{ page: 0, text: "Вода", terms: ["вод"] }],
        },
      ],
      entries: ["ask", "cards", "summary", "quiz"].map((mode) => ({
        mode,
        id: mode,
        question: "Вопрос",
        answer: "",
        points: [point],
        marks: { 0: 1 },
        sources: ["s"],
      })),
    };
    await new Promise<void>((resolve, reject) => {
      const r = indexedDB.open("opora-v1", 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("books", { keyPath: "id" }).put(book);
        r.result
          .createObjectStore("files")
          .put(new File(["Вода"], "file.txt"), "s");
      };
      r.onsuccess = () => {
        r.result.close();
        resolve();
      };
      r.onerror = () => reject(r.error);
    });
  });
  await p.goto("/#old");
  await expect(p.locator(".material")).toHaveCount(3);
  await expect(p.locator(".thread .cite")).toHaveCount(1);
  await button(p, "Заметки").click();
  await expect(p.locator("dialog textarea")).toHaveValue("Записи");
  await p.locator("dialog textarea").fill("Новые записи");
  await button(p, "Сохранить").click();
  await expect(p.locator("dialog")).toHaveCount(0);
  await p.reload();
  const snapshots = await p.evaluate(async () =>
    Promise.all(
      ["opora-v1", "opora-v2"].map(
        (name) =>
          new Promise((resolve) => {
            const r = indexedDB.open(name);
            r.onsuccess = () => {
              const t = r.result.transaction(["books", "files"]),
                book = t.objectStore("books").get("old"),
                file = t.objectStore("files").get("s");
              t.oncomplete = () => {
                resolve([
                  book.result.notes,
                  book.result.entries[1].marks[0],
                  file.result.name,
                ]);
                r.result.close();
              };
            };
          }),
      ),
    ),
  );
  expect(snapshots).toEqual([
    ["Записи", 1, "file.txt"],
    ["Новые записи", 1, "file.txt"],
  ]);
});

test("выбранный вопрос из плана, текстовая альтернатива и отказ в микрофоне", async ({
  page: p,
  context,
}) => {
  await context.grantPermissions([]);
  await create(p);
  await p.route("**/api/study", (r) =>
    r.fulfill({ json: { items: [{ ...item, group: "Транспорт" }] } }),
  );
  await button(p, "До экзамена").click();
  await p.locator("dialog textarea").fill("Какую функцию выполняет ксилема?");
  await button(p, "Составить план").click();
  await button(p, "Ответить").click();
  await expect(p.locator("dialog h3")).toContainText("Какую функцию");
  const mic = button(p, "Ответить голосом");
  if (await mic.count()) {
    await mic.click();
    await expect(p.locator(".voice [role=alert]")).toBeVisible({
      timeout: 8000,
    });
  }
  await p.locator("dialog textarea").fill("Воду");
  await expect(button(p, "Проверить ответ")).toBeEnabled();
});
