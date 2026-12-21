import { citationLabel, type Book, type Job } from "../search";
import { Modal, type Open } from "../partials/UI";
import Answer from "../partials/Answer";
export type StudyProps = {
  id: string;
  book: Book;
  close: () => void;
  open: Open;
  run: (job: Job) => Promise<void>;
  show: (id: string) => void;
  save: (b: Book) => Promise<boolean>;
};
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  ArrowCounterClockwise as RotateCcw,
} from "@phosphor-icons/react";
import { parse } from "../files";
import { Exam } from "./Exam";
import { titles, history, attempt } from "../learning";
import { Preparation } from "./Preparation";
export default function Study(props: StudyProps) {
  const { id, book, close, open, save } = props;
  const entry = book.entries.find((e) => e.id === id);
  const [notes, set] = useState(book.notes);
  const [index, go] = useState(() =>
    Math.max(
      0,
      entry?.points.findIndex((_, i) => entry.marks[i] === undefined) ?? 0,
    ),
  );
  const [flip, turn] = useState(false);
  const [message, warn] = useState("");
  if (id === "notes")
    return (
      <Modal title="Мои заметки" close={close}>
        <textarea
          rows={9}
          value={notes}
          onChange={(e) => set(e.target.value)}
          aria-label="Заметки"
          maxLength={50000}
        />
        <button
          className="primary"
          onClick={async () => {
            if (await save({ ...book, notes })) close();
            else warn("Не удалось сохранить заметку.");
          }}
        >
          Сохранить
        </button>
        {message}
      </Modal>
    );
  if (id === "plan" || id === "ready" || entry?.mode === "map")
    return <Preparation {...props} entry={entry} />;
  if (
    !entry ||
    entry.mode === "grade" ||
    entry.mode === "exam" ||
    entry.mode === "defense"
  )
    return <Exam {...props} entry={entry} parseFile={parse} />;
  const { points, marks } = entry;
  const point = points[index];
  const quiz = entry.mode === "quiz";
  const reached = Object.keys(marks).length;
  const known = points.filter(
    (p, i) => marks[i] === (quiz ? p.correct : 1),
  ).length;
  const marked = marks[index] !== undefined;
  function next(n: number) {
    go(n);
    turn(false);
  }
  async function mark(value?: number) {
    const updated = value === undefined ? {} : { ...marks, [index]: value };
    const saved = await save({
      ...book,
      attempts:
        value === undefined
          ? history(book)
          : [...history(book), attempt(entry!, index, value, Date.now())],
      entries: book.entries.map((e) =>
        e === entry ? { ...e, marks: updated } : e,
      ),
    });
    if (!saved) {
      warn("Не удалось сохранить результат.");
      return;
    }
    if (value === undefined) next(0);
    else if (!quiz && index < points.length - 1) next(index + 1);
  }
  function download() {
    const data = points
      .map((p) => {
        const source = book.sources.find((s) => s.id === p.ref.id);
        return [
          "## " + p.title,
          p.text,
          "> " + p.quote,
          source ? citationLabel(source, p.ref) : "Источник недоступен",
        ].join("\n\n");
      })
      .join("\n\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([data], { type: "text/markdown" }),
    );
    link.download = "Конспект.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <Modal title={entry.name || titles[entry.mode]} close={close} wide>
      {!point ? (
        <p>Не хватило материала. Выберите другие источники.</p>
      ) : entry.mode === "summary" ? (
        <>
          {points.map((p, i) => (
            <Answer index={i} key={i} point={p} book={book} open={open} />
          ))}
          <button className="primary" onClick={download}>
            <Download />
            Скачать в Markdown
          </button>
        </>
      ) : (
        <>
          <div className="row pager">
            <span>
              {index + 1} из {points.length}
            </span>
            <span>
              {quiz ? "Правильно" : "Знаю"} · {known} из {points.length}
            </span>
          </div>
          <progress aria-label="Пройдено" value={reached} max={points.length} />
          {quiz ? (
            <>
              <h3>{point.title}</h3>
              {point.options?.map((option, i) => (
                <button
                  className="option"
                  key={i}
                  aria-pressed={marks[index] === i}
                  disabled={marked}
                  onClick={() => mark(i)}
                >
                  {option}
                </button>
              ))}
              {marked && (
                <>
                  <strong role="status">
                    {marks[index] === point.correct
                      ? "Верно"
                      : "Правильный ответ — " + point.options![point.correct!]}
                  </strong>
                  <Answer
                    point={{ ...point, title: "" }}
                    book={book}
                    open={open}
                  />
                </>
              )}
            </>
          ) : (
            <>
              <button
                className="flash"
                aria-label="Перевернуть карточку"
                onClick={() => turn(!flip)}
              >
                {flip ? point.text : point.title}
                <small>
                  <RotateCcw /> Перевернуть
                </small>
              </button>
              {flip && (
                <button
                  className="cite"
                  onClick={() => open({ ...point.ref, text: point.quote })}
                >
                  Проверить цитату
                </button>
              )}
              <div className="row actions">
                <button
                  aria-pressed={marks[index] === 0}
                  onClick={() => mark(0)}
                >
                  Повторить
                </button>
                <button className="primary" onClick={() => mark(1)}>
                  Знаю
                </button>
              </div>
            </>
          )}
          <div className="row pager">
            <button disabled={index === 0} onClick={() => next(index - 1)}>
              <ArrowLeft />
              Назад
            </button>
            <button
              disabled={index === points.length - 1}
              onClick={() => next(index + 1)}
            >
              Дальше
              <ArrowRight />
            </button>
          </div>
          {reached === points.length && (
            <div className="feedback">
              <b>
                {quiz
                  ? "Результат — " + known + " из " + points.length
                  : "Осталось повторить — " + (points.length - known)}
              </b>
              {points.map(
                (p, i) =>
                  marks[i] !== (quiz ? p.correct : 1) && (
                    <button key={i} onClick={() => next(i)}>
                      {p.title}
                    </button>
                  ),
              )}
              <button onClick={() => mark()}>Начать заново</button>
            </div>
          )}
          {message}
        </>
      )}
    </Modal>
  );
}
