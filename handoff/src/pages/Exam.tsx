import { useState } from "react";
import { Modal, Failure } from "../partials/UI";
import type { parse } from "../files";
import type { Entry } from "../search";
import type { StudyProps } from "./Study";
import Answer from "../partials/Answer";
export function Exam({
  entry,
  book,
  save,
  run,
  close,
  open,
  parseFile,
}: StudyProps & { entry?: Entry; parseFile: typeof parse }) {
  const [question, pick] = useState("");
  const [answer, write] = useState("");
  const [error, fail] = useState("");
  const [loading, wait] = useState(false);
  const reviews = book.entries.filter(
    (e) => e.mode === "grade" && e.points.length,
  );
  const byTopic = new Map(reviews.map((e) => [e.question, e.points[0]]));
  const weak = [...byTopic].filter(([, p]) => p.verdict !== "верно");
  const generated =
    entry?.mode === "exam"
      ? entry
      : book.entries.findLast((e) => e.mode === "exam");
  const questions = [
    ...new Set([
      ...(book.questions || []),
      ...(generated?.points.map((p) => p.title) || []),
    ]),
  ];
  async function load(file: File) {
    wait(true);
    fail("");
    try {
      const doc = await parseFile(file);
      const lines = (doc.content || "")
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (lines.length > 100 || lines.some((s) => s.length > 1500))
        throw Error(
          "До 100 вопросов по одному на строку, каждый до 1500 символов.",
        );
      if (!(await save({ ...book, questions: lines })))
        fail("Не удалось сохранить вопросы.");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Экзаменатор" close={close} wide>
      <p>
        Тренировочный разбор по выбранным источникам. Итоговую оценку ставит
        преподаватель.
      </p>
      {question ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (answer.trim()) void run({ mode: "grade", question, answer });
          }}
        >
          <h3 className="feedback">{question}</h3>
          <textarea
            rows={5}
            aria-label="Ваш ответ"
            placeholder="Ответьте своими словами…"
            value={answer}
            maxLength={2800}
            onChange={(e) => write(e.target.value)}
          />
          <div className="row actions">
            <button type="button" onClick={() => pick("")}>
              К списку
            </button>
            <button className="primary" disabled={!answer.trim()}>
              Проверить ответ
            </button>
          </div>
        </form>
      ) : (
        <>
          {entry?.mode === "grade" && (
            <section className="feedback">
              <h3>{entry.question}</h3>
              <p>Ваш ответ — {entry.answer}</p>
              {!entry.points.length && (
                <p>Для проверки не хватило данных в материалах.</p>
              )}
              {entry.points.map((p, i) => (
                <div key={i}>
                  <strong>Разбор · {p.verdict}</strong>
                  <Answer point={p} book={book} open={open} />
                  <button className="option" onClick={() => pick(p.followup!)}>
                    Уточнение · {p.followup}
                  </button>
                </div>
              ))}
            </section>
          )}
          {weak.length > 0 && (
            <>
              <h3>Темы для повторения</h3>
              {weak.map(([q, p]) => (
                <button className="option" key={q} onClick={() => pick(q)}>
                  {p.title} · повторить
                </button>
              ))}
            </>
          )}
          <div className="feedback">
            <label>
              Список вопросов · по одному на строку
              <input
                aria-label="Список вопросов"
                type="file"
                accept=".pdf,.md,.txt,.docx"
                disabled={loading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void load(f);
                }}
              />
            </label>
            <small>
              Новый список заменит предыдущий. Для проверки используем материалы
              блокнота.
            </small>
            {!!book.questions?.length && (
              <button onClick={() => save({ ...book, questions: [] })}>
                Убрать список
              </button>
            )}
          </div>
          {error && <Failure message={error} />}
          <button
            className="primary"
            disabled={loading}
            onClick={() => run({ mode: "exam", question: "" })}
          >
            Составить вопросы
          </button>
          {generated && !generated.points.length && (
            <p>Недостаточно данных. Выберите другой материал.</p>
          )}
          {questions.map((q) => (
            <button
              className="option"
              key={q}
              onClick={() => {
                write("");
                pick(q);
              }}
            >
              {q}
              {byTopic.has(q) ? " · " + byTopic.get(q)?.verdict : ""}
            </button>
          ))}
        </>
      )}
    </Modal>
  );
}
