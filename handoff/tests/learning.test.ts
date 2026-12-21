import test from "node:test";
import assert from "node:assert/strict";
import {
  readiness,
  history,
  makePlan,
  attempt,
  topicKey,
  plus,
} from "../src/learning";
import type { Book, Entry } from "../src/search";
const points = ["Ксилема проводит воду", "Лист поглощает свет"].map(
  (quote, i) => ({
    title: "Тема " + i,
    ref: { id: "a", page: 1, text: quote },
    quote,
    text: quote,
    correct: 1,
  }),
);
const map: Entry = {
  id: "m",
  mode: "map",
  points,
  answer: "",
  question: "",
  marks: {},
  sources: ["a"],
};
const quiz: Entry = { ...map, mode: "quiz", marks: { 0: 1 } };
const wrong = attempt(quiz, 0, 2),
  right = attempt(quiz, 0, 1);
test("открытие карты и самооценка по карточкам не дают баллов", () => {
  assert.equal(readiness(points, []).score, null);
  assert.equal(readiness(points, [{ ...right, kind: "cards" }]).score, null);
  assert.equal(readiness(points, [{ ...right, source: "b" }]).tested, 0);
});
test("повторная попытка заменяет ошибку, охват и открытый вопрос влияют на результат", () => {
  const data = readiness(points, [wrong, right]);
  assert.equal(data.score, 50);
  assert.equal(data.topics[0].recovered, true);
  assert.equal(
    readiness(points, [right, { ...wrong, kind: "grade", score: 0.5 }]).score,
    38,
  );
  assert.equal(
    readiness(points, [
      { ...right, quote: "иная фраза", topic: topicKey(points[1]) },
    ]).score,
    50,
  );
});
test("старые оценки считываются один раз", () => {
  const b = { entries: [quiz] } as Book;
  assert.equal(history(b).length, 1);
  assert.equal(history({ ...b, attempts: [] }).length, 0);
});
test("расписание учитывает дни, слабую тему и выполненные задачи", () => {
  const start = "2028-02-28",
    exam = {
      title: "Курс",
      minutes: 30,
      date: "2028-03-03",
      questions: "Что такое лист?",
    };
  assert.equal(plus(start, 1), "2028-02-29");
  const plan = makePlan(map, exam, [attempt(quiz, 1, 3)], undefined, start);
  assert.equal(plan.tasks.length, 10);
  assert.equal(plan.tasks[0].index, 1);
  plan.tasks[0].done = true;
  const moved = makePlan(map, exam, [], plan, "2028-03-01");
  assert.equal(moved.tasks.filter((t) => t.done).length, 1);
  assert.ok(
    moved.tasks.every(
      (t) => t.done || (t.day >= "2028-03-01" && t.day < exam.date),
    ),
  );
});
