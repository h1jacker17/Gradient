import test from "node:test";
import assert from "node:assert/strict";
import { search, split } from "../src/search";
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
