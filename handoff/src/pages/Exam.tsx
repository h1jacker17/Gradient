import { useEffect, useRef, useState } from "react";
import { Modal, Failure, Loading } from "../partials/UI";
import { Choice } from "../partials/Controls";
import { Voice } from "../partials/Voice";
import { acceptedFiles, type parse } from "../files";
import { requestStudy, type Job, type Difficulty, type Entry } from "../search";
import { attempt, history, titles } from "../learning";
import type { StudyProps } from "./Study";
import Answer from "../partials/Answer";

export function Exam({
  id,
  entry,
  book,
  save,
  close,
  open,
  parseFile,
  show,
}: StudyProps & { entry?: Entry; parseFile: typeof parse }) {
  const [format, setFormat] = useState<"exam" | "defense">(
    id === "defense" || entry?.mode === "defense" ? "defense" : "exam",
  );
  const [difficulty, level] = useState<Difficulty>("Базовый"),
    [count, number] = useState("3");
  const task = id.startsWith("ticket:")
    ? book.plan?.tasks.find((t) => t.id === id.slice(7))
    : undefined;
  const [ids, choose] = useState(
    entry?.sources ??
      (task ? book.plan?.sources : undefined) ??
      book.sources.filter((s) => s.active).map((s) => s.id),
  );
  const session =
    entry?.mode === "exam" || entry?.mode === "defense" ? entry : undefined;
  const reviews = book.entries.filter(
    (e) => e.mode === "grade" && e.points.length && e.session === session?.id,
  );
  const [step, go] = useState(() =>
    session ? Math.max(0, ...reviews.map((e) => e.step ?? 0)) : 0,
  );
  const [question, pick] = useState(
      task?.title.slice("Ответить · ".length) ?? "",
    ),
    [answer, write] = useState(""),
    [follow, extra] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [recording, record] = useState(false);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const point = session?.points[step];
  const review =
    entry?.mode === "grade"
      ? entry
      : session
        ? reviews.findLast((e) => e.step === step)
        : undefined;
  const current = question || point?.title;
  const responding = current && (!review || question);
  const weak = reviews.filter((e) => e.points[0]?.verdict !== "верно");
  function respond(q: string, more = false) {
    write("");
    pick(q);
    extra(more);
    fail("");
  }
  async function load(file: File) {
    wait(true);
    fail("");
    try {
      const doc = await parseFile(file);
      const lines = (
        doc.slides?.map((s) => s.text).join("\n") ??
        doc.content ??
        ""
      )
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
  async function send(job: Job) {
    if (busy || recording || !ids.length || control.current) return;
    const action = new AbortController();
    control.current = action;
    wait(true);
    fail("");
    try {
      const next = await requestStudy(
        book.sources,
        job.mode,
        job.question,
        job.answer,
        undefined,
        { ...job, ids },
        action.signal,
      );
      if (action.signal.aborted) return;
      if (!next.points.length)
        throw Error(
          "В источниках недостаточно сведений. Уточните вопрос или выберите другой материал.",
        );
      const grade = job.mode === "grade",
        verdict = next.points[0].verdict;
      const attempts = grade
        ? [
            ...history(book),
            attempt(
              next,
              0,
              verdict === "верно" ? 1 : verdict === "частично" ? 0.5 : 0,
              next.created,
            ),
          ]
        : book.attempts;
      if (
        !(await save({ ...book, entries: [...book.entries, next], attempts }))
      )
        throw Error("Не удалось сохранить разбор.");
      respond("");
      if (!session) show(next.id);
    } catch (e) {
      if (!action.signal.aborted) fail((e as Error).message);
    } finally {
      control.current = null;
      wait(false);
    }
  }
  async function finish() {
    if (!session) return;
    if (
      !(await save({
        ...book,
        entries: book.entries.map((e) =>
          e.id === session.id ? { ...e, complete: true } : e,
        ),
      }))
    )
      fail("Не удалось сохранить отчёт.");
  }
  function feedback(e: Entry) {
    const p = e.points[0];
    if (!p) return <p>Недостаточно данных.</p>;
    return (
      <section className="feedback" key={e.id}>
        <h3>
          {e.extra ? "Уточнение · " : ""}
          {e.question}
        </h3>
        <p>Ваш ответ — {e.answer}</p>
        <strong>Разбор · {p.verdict}</strong>
        <Answer point={p} book={book} open={open} />
        {p.strengths && (
          <p>
            <b>Что удалось. </b>
            {p.strengths}
          </p>
        )}
        {p.gaps && (
          <p>
            <b>Ошибки и пропуски. </b>
            {p.gaps}
          </p>
        )}
        {p.advice && (
          <p>
            <b>Как подготовиться. </b>
            {p.advice}
          </p>
        )}
      </section>
    );
  }
  return (
    <Modal title={session?.name || titles[format]} close={close} wide>
      <small>
        Тренировка по материалам блокнота. Итоговую оценку ставит преподаватель.
      </small>
      {session?.complete ? (
        <>
          <h3>Итоговый отчёт</h3>
          <p>
            {titles[format]} · {session.difficulty || "Базовый"} · Основных
            вопросов — {session.points.length}. С учётом уточнений верно{" "}
            {reviews.length - weak.length} из {reviews.length}.
          </p>
          <h3>Темы для повторения</h3>
          <p>
            {[...new Set(weak.map((e) => e.points[0].title))].join(" · ") ||
              "Ошибок в проверенных ответах нет."}
          </p>
          {reviews.map(feedback)}
          <button className="primary" onClick={() => show(format)}>
            Новая попытка
          </button>
        </>
      ) : (
        <>
          {session && (
            <>
              <h3>
                Вопрос {step + 1} из {session.points.length} ·{" "}
                {session.difficulty || "Базовый"}
              </h3>
              <progress
                max={session.points.length}
                value={reviews.filter((e) => !e.extra).length}
                aria-label="Проверено вопросов"
              />
            </>
          )}
          {responding ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (answer.trim())
                  void send({
                    mode: "grade",
                    question: current,
                    answer,
                    session: session?.id,
                    step,
                    extra: follow,
                    focus: point
                      ? [point.ref]
                      : review?.points.map((p) => p.ref),
                    topic: session?.topic,
                    difficulty: session?.difficulty,
                  });
              }}
            >
              <h3 className="feedback">{current}</h3>
              {!busy && (
                <Voice
                  key={current}
                  question={current}
                  answer={answer}
                  write={write}
                  busy={recording}
                  record={record}
                />
              )}
              <textarea
                rows={4}
                aria-label="Ваш ответ"
                placeholder="Ответьте своими словами…"
                value={answer}
                maxLength={2800}
                readOnly={busy || recording}
                onChange={(e) => write(e.target.value)}
              />
              <div className="row actions">
                {question && (
                  <button
                    type="button"
                    disabled={busy || recording}
                    onClick={() => (task ? show("plan") : respond(""))}
                  >
                    Назад
                  </button>
                )}
                <button
                  className="primary"
                  disabled={!answer.trim() || busy || recording || !ids.length}
                >
                  Проверить ответ
                </button>
              </div>
            </form>
          ) : review ? (
            <>
              {feedback(review)}
              {review.points[0]?.verdict !== "верно" && (
                <p>
                  <strong>Темы для повторения</strong> ·{" "}
                  {review.points[0]?.title}
                </p>
              )}
              {review.points[0]?.followup && !review.extra && (
                <button
                  className="option"
                  onClick={() => respond(review.points[0].followup!, true)}
                >
                  Уточнение · {review.points[0].followup}
                </button>
              )}
              {session ? (
                <div className="row actions">
                  {step + 1 < session.points.length ? (
                    <button
                      className="primary"
                      onClick={() => {
                        go(step + 1);
                        respond("");
                      }}
                    >
                      Следующий вопрос
                    </button>
                  ) : (
                    <button className="primary" onClick={finish}>
                      Завершить и открыть отчёт
                    </button>
                  )}
                </div>
              ) : (
                <button onClick={() => show("exam")}>К списку вопросов</button>
              )}
            </>
          ) : (
            <>
              <div className="row wrap settings">
                <Choice
                  label="Формат"
                  value={format}
                  change={setFormat}
                  options={[
                    ["exam", "Экзамен"],
                    ["defense", "Защита проекта"],
                  ]}
                />
                <Choice
                  label="Сложность"
                  value={difficulty}
                  change={level}
                  options={[
                    ["Базовый", "Базовый"],
                    ["Углублённый", "Углублённый"],
                  ]}
                />
                <Choice
                  label="Количество вопросов"
                  value={count}
                  change={number}
                  options={["1", "2", "3", "4", "5"].map(
                    (n) => [n, "До " + n + " в сессии"] as const,
                  )}
                />
              </div>
              <fieldset>
                <legend>Материалы для вопросов</legend>
                {book.sources.map((s) => (
                  <label className="checkRow" key={s.id}>
                    <input
                      type="checkbox"
                      checked={ids.includes(s.id)}
                      onChange={() =>
                        choose(
                          ids.includes(s.id)
                            ? ids.filter((i) => i !== s.id)
                            : [...ids, s.id],
                        )
                      }
                    />
                    {s.name}
                  </label>
                ))}
              </fieldset>
              <button
                className="primary"
                disabled={busy || !ids.length}
                onClick={() =>
                  send({
                    mode: format,
                    question: "",
                    count: Number(count),
                    difficulty,
                  })
                }
              >
                Составить вопросы
              </button>
              <div className="feedback">
                <label>
                  Свой список для одиночной тренировки · по одному вопросу на
                  строку
                  <input
                    aria-label="Список вопросов"
                    type="file"
                    accept={acceptedFiles}
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void load(f);
                    }}
                  />
                </label>
                <small>
                  Новый список заменит предыдущий. Для проверки используем
                  материалы блокнота.
                </small>
                {!!book.questions?.length && (
                  <button onClick={() => save({ ...book, questions: [] })}>
                    Убрать список
                  </button>
                )}
                {book.questions?.map((q, i) => (
                  <button
                    key={i}
                    className="option"
                    disabled={!ids.length || busy}
                    onClick={() => respond(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
              {weak.length > 0 && <h3>Темы для повторения</h3>}
              {weak.map((e) => (
                <button
                  key={e.id}
                  className="option"
                  disabled={!ids.length || busy}
                  onClick={() => respond(e.question)}
                >
                  {e.points[0].title} · повторить
                </button>
              ))}
            </>
          )}
        </>
      )}
      {busy && (
        <Loading>
          Готовим материалы…
          {control.current && (
            <button onClick={() => control.current?.abort()}>Отменить</button>
          )}
        </Loading>
      )}
      {error && <Failure message={error} />}
    </Modal>
  );
}
