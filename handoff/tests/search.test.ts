import test from "node:test";
import assert from "node:assert/strict";
import { search, split, citationLabel } from "../src/search";
import { cases, corpus } from "./corpus";
test("ограничение выборки", () => {
  const off = { ...corpus[0], id: "off", active: false };
  assert.deepEqual(search([off], "свет"), []);
  assert.ok(search([...corpus, off], "свет").every((r) => r.id === "bio"));
});
test("длинный текст, страницы и пересечение", () => {
  const c = split("пример ".repeat(400), 9);
  assert.ok(
    c.length > 2 && c.every((x) => x.text.length <= 1050 && x.page === 9),
  );
  assert.ok(c[1].text.includes(c[0].text.slice(-50)));
});
test("ранжирование", () => {
  for (const [q, n] of cases)
    if (n)
      assert.ok(
        search(corpus, q)
          .slice(0, 5)
          .some((c) => c.page === n),
        q,
      );
});
test("адреса PPTX сохраняют номера при смешанном поиске и пустых слайдах", () => {
  const slides = ["Начало", "", "Ирис", "Ирис цветёт", "Финал"].map((text) => ({
    text,
  }));
  const deck = {
    id: "deck",
    name: "Курс.pptx",
    slides,
    active: true,
    pages: 5,
    chunks: slides.flatMap((s, i) => split(s.text, i + 1)),
  };
  const source = [...corpus, deck];
  for (const q of [
    "Поясни слайд 3",
    "Что на 3-м слайде?",
    "Что сказано на слайде №3?",
  ]) {
    const hits = search(source, q);
    assert.deepEqual(
      hits.map((r) => [r.id, r.page]),
      [["deck", 3]],
    );
    assert.equal(citationLabel(deck, hits[0]), "Курс.pptx · слайд 3");
  }
  assert.deepEqual(
    search(source, "Сравни слайды 3–4").map((r) => r.page),
    [3, 4],
  );
  assert.deepEqual(
    search(source, "Сравни слайды 1, 3 и 5").map((r) => r.page),
    [1, 3, 5],
  );
  assert.throws(() => search(source, "Слайд 2"), /нет доступного текста/);
  assert.throws(() => search(source, "Слайд 6"), /нет доступного текста/);
  assert.equal(search(source, "Ирис")[0].id, "deck");
  assert.ok(
    search([...corpus, { ...deck, active: false }], "Ирис").every(
      (r) => r.id !== "deck",
    ),
  );
});
