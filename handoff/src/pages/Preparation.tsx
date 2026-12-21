import { useEffect, useRef, useState } from "react";
import { Minus, Plus, ArrowsOutSimple } from "@phosphor-icons/react";
import {
  currentMap,
  dateKey,
  history,
  makePlan,
  plus,
  readiness,
  titles,
  topicKey,
} from "../learning";
import type { Entry, Plan, Point } from "../search";
import { requestStudy } from "../search";
import { Modal, Failure, Loading } from "../partials/UI";
import Answer from "../partials/Answer";
import type { StudyProps } from "./Study";

type Props = StudyProps & { entry?: Entry };
export function Preparation(props: Props) {
  const { id, book, entry, close, run } = props;
  const map = entry ?? currentMap(book);
  const title =
    id === "ready"
      ? "Готовность к экзамену"
      : id === "plan"
        ? "До экзамена"
        : entry?.name || "Карта знаний";
  return (
    <Modal title={title} close={close} wide>
      {id === "plan" ? (
        <Schedule {...props} />
      ) : id === "ready" ? (
        <Readiness {...props} entry={map} />
      ) : map ? (
        <Knowledge {...props} entry={map} />
      ) : null}
      {id === "ready" && !map && (
        <button
          className="primary"
          disabled={!book.sources.some((s) => s.active)}
          onClick={() => run({ mode: "map", question: "" })}
        >
          Построить карту по выбранным источникам
        </button>
      )}
    </Modal>
  );
}
function Knowledge({ book, entry, run, open }: Props & { entry: Entry }) {
  const [list, switchView] = useState(innerWidth < 700),
    [zoom, scale] = useState(1),
    [index, pick] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const data = readiness(entry.points, history(book));
  const groups = [...new Set(entry.points.map((p) => p.group))];
  const point = entry.points[index];
  function study(mode: "quiz" | "teach") {
    run({
      mode,
      question: point.title,
      topic: topicKey(point),
      focus: [point.ref],
      ids: entry.sources,
    });
  }
  return (
    <>
      <div className="row pager wrap">
        <button onClick={() => switchView(!list)}>
          {list ? "Показать карту" : "Список тем"}
        </button>
        {!list && (
          <div className="row">
            <button
              aria-label="Уменьшить"
              disabled={zoom <= 0.6}
              onClick={() => scale(Math.max(0.6, zoom - 0.2))}
            >
              <Minus />
            </button>
            {Math.round(zoom * 100)}%
            <button
              aria-label="Увеличить"
              disabled={zoom >= 2}
              onClick={() => scale(Math.min(2, zoom + 0.2))}
            >
              <Plus />
            </button>
            <button
              aria-label="Исходный масштаб"
              onClick={() => {
                scale(1);
                box.current?.scrollTo(0, 0);
              }}
            >
              <ArrowsOutSimple />
            </button>
          </div>
        )}
      </div>
      <div
        ref={box}
        className={list ? "topicList" : "map"}
        tabIndex={0}
        role="region"
        aria-label="Связи тем и подтем"
        onPointerDown={(e) => {
          if (
            list ||
            (e.target as Element).closest("button") ||
            e.pointerType !== "mouse"
          )
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            x: e.clientX + e.currentTarget.scrollLeft,
            y: e.clientY + e.currentTarget.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          if (drag.current)
            e.currentTarget.scrollTo(
              drag.current.x - e.clientX,
              drag.current.y - e.clientY,
            );
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <div style={{ zoom: list ? 1 : zoom }}>
          {groups.map((group) => (
            <div key={group} className="branch">
              <h3>{group}</h3>
              <div>
                {data.topics.map(
                  ({ p, status }, i) =>
                    p.group === group && (
                      <button
                        key={i}
                        aria-pressed={i === index}
                        onClick={() => pick(i)}
                      >
                        <span>{p.title}</span>
                        <small>{status}</small>
                      </button>
                    ),
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      <Answer book={book} point={point} index={index} open={open} />
      <div className="row wrap">
        <button className="primary" onClick={() => study("quiz")}>
          Проверить знания
        </button>
        <button onClick={() => study("teach")}>Разобрать тему</button>
      </div>
      <small>
        Линия объединяет тему и её подтемы. Объяснение и ссылка меняются при
        выборе узла. Для перемещения тяните фон карты.
      </small>
    </>
  );
}

function Readiness({ book, entry, show }: Props) {
  const events = history(book).filter((a) =>
    book.sources.some((s) => s.active && s.id === a.source),
  );
  const checks = events.filter((a) => a.kind !== "cards");
  const points = entry?.points ?? [];
  const report = readiness(points, events);
  const weak = report.topics.filter((t) => t.status === "Повторить");
  const previous = readiness(
    points,
    events.slice(0, events.lastIndexOf(checks.at(-1)!)),
  ).score;
  const plan = book.plan;
  return (
    <>
      <div className="feedback">
        <h3>
          {report.score === null
            ? "Недостаточно данных"
            : report.score + "% готовности по карте"}
        </h3>
        {report.score !== null ? (
          <>
            <progress max="100" value={report.score} aria-label="Готовность" />
            {previous !== null && (
              <p>
                До последней проверки — {previous}%. Сейчас — {report.score}%.
              </p>
            )}
          </>
        ) : (
          <p>
            {entry
              ? "Пройдите тест из карты или ответьте на вопрос по теме."
              : "Выберите источники и создайте карту для расчёта охвата."}
          </p>
        )}
        {entry && (
          <p>
            В работе — {report.studied} · Проверено — {report.tested} из{" "}
            {points.length} · Повторить — {weak.length} · Без занятий —{" "}
            {points.length - report.studied}
          </p>
        )}
        {plan && (
          <p>
            План «{plan.title}» · {plan.tasks.filter((t) => t.done).length} из{" "}
            {plan.tasks.length} задач
          </p>
        )}
      </div>
      <p>
        По каждой теме берём последний тест и последний открытый ответ. Верно
        даёт 1, частично — ½, ошибка — 0. Усредняем доступные оценки, суммируем
        и делим на все подтемы карты. Непроверенные дают 0. Карточка отмечает
        работу без баллов.
      </p>
      {entry && (
        <>
          <h3>Темы выбранных источников</h3>
          {report.topics.map(({ p, status }, i) => (
            <div className="resultLine" key={i}>
              <span>{p.title}</span>
              <strong>{status}</strong>
            </div>
          ))}
          <button className="primary" onClick={() => show(entry.id)}>
            {weak.length ? "Вернуться к слабым темам" : "Открыть карту"}
          </button>
        </>
      )}
      <h3>История проверок</h3>
      <small>
        В расчёт попадают проверки из узла карты или с однозначным совпадением
        цитаты. Другие попытки видны только в истории. Оценка тренировочная.
      </small>
      {!checks.length && <p>Пока нет проверенных ответов.</p>}
      {checks
        .slice()
        .reverse()
        .map((a, i) => (
          <div className="resultLine" key={i}>
            <span>
              {a.label}
              <small>
                {titles[a.kind]}
                {a.time ? " · " + new Date(a.time).toLocaleString("ru-RU") : ""}
              </small>
            </span>
            <strong>
              {a.score === 1 ? "Верно" : a.score ? "Частично" : "Повторить"}
            </strong>
          </div>
        ))}
    </>
  );
}
function Schedule({ book, save, open, run, show }: Props) {
  const plan = book.plan,
    today = dateKey();
  const [editing, edit] = useState(!plan),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [ids, choose] = useState(
    plan?.sources ?? book.sources.filter((s) => s.active).map((s) => s.id),
  );
  const [title, name] = useState(plan?.title ?? book.title),
    [day, date] = useState(plan?.date ?? plus(today, 7)),
    [minutes, time] = useState(plan?.minutes ?? 40),
    [questions, ask] = useState(
      plan?.questions ?? book.questions?.join("\n") ?? "",
    );
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const map = book.entries.find((e) => e.id === plan?.mapId);
  async function store(next: Plan) {
    if (!(await save({ ...book, plan: next })))
      fail("Не удалось сохранить план. Обновите страницу.");
  }
  async function build() {
    if (!title.trim() || !ids.length || busy) return;
    if (questions.split("\n").some((q) => q.trim().length > 1500))
      return fail("Один вопрос может содержать до 1500 символов.");
    fail("");
    wait(true);
    const action = new AbortController();
    control.current = action;
    try {
      const existing = book.entries.findLast(
        (e) =>
          e.mode === "map" &&
          e.points.length &&
          e.sources.length === ids.length &&
          ids.every((id) => e.sources.includes(id)),
      );
      const topics =
        existing ??
        (await requestStudy(
          book.sources,
          "map",
          "",
          undefined,
          undefined,
          { mode: "map", question: "", ids },
          action.signal,
        ));
      if (!topics.points.length)
        throw Error("Недостаточно материала для выделения тем.");
      const next = makePlan(
        topics,
        { title: title.trim(), date: day, minutes, questions },
        history(book),
        plan,
      );
      if (
        !(await save({
          ...book,
          entries: existing ? book.entries : [...book.entries, topics],
          plan: next,
        }))
      )
        throw Error("Не удалось сохранить план.");
      edit(false);
    } catch (e) {
      if (!action.signal.aborted) fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (editing || !plan)
    return (
      <form
        className="schedule"
        onSubmit={(e) => {
          e.preventDefault();
          void build();
        }}
      >
        <label>
          Название экзамена
          <input
            required
            value={title}
            onChange={(e) => name(e.target.value)}
            maxLength={100}
          />
        </label>
        <div className="row wrap">
          <label>
            Дата экзамена
            <input
              type="date"
              required
              min={today}
              value={day}
              onChange={(e) => date(e.target.value)}
            />
          </label>
          <label>
            Минут в день
            <input
              type="number"
              min={10}
              max={720}
              step={5}
              value={minutes || ""}
              required
              onChange={(e) => time(Number(e.target.value))}
            />
          </label>
        </div>
        <fieldset>
          <legend>Источники для плана</legend>
          {!book.sources.length && <p>Добавьте учебные материалы в блокнот.</p>}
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
        <label>
          Вопросы к экзамену, по одному на строку (необязательно)
          <textarea
            rows={3}
            maxLength={5000}
            value={questions}
            onChange={(e) => ask(e.target.value)}
          />
        </label>
        <small>
          План строится по карте из выбранных материалов. На одно задание
          закладываем 10 минут. При перерасчёте сохраняются выполненные задания
          по тем же темам.
        </small>
        {busy && <Loading>Выделяем темы…</Loading>}
        {error && <Failure message={error} />}
        <div className="row actions">
          {plan && (
            <button type="button" disabled={busy} onClick={() => edit(false)}>
              Назад
            </button>
          )}
          <button
            disabled={busy || !ids.length || !title.trim()}
            className="primary"
          >
            Составить план
          </button>
        </div>
      </form>
    );
  const done = plan.tasks.filter((t) => t.done).length;
  const tasks = plan.tasks;
  function launch(task: Plan["tasks"][number], p?: Point) {
    const action = task.id.split("#").at(-1);
    if (task.title.startsWith("Ответить · ")) {
      show("ticket:" + task.id);
      return;
    }
    if (!p) return;
    if (action === "read") {
      open({ ...p.ref, text: p.quote });
      return;
    }
    const mode =
      action === "cards"
        ? "cards"
        : action === "quiz" || action === "retry"
          ? "quiz"
          : "exam";
    const last = book.entries.findLast(
      (e) => e.topic === topicKey(p) && e.mode === mode,
    );
    if (last && action !== "retry") show(last.id);
    else
      run({
        mode,
        question: p.title,
        ids: plan!.sources,
        focus: [p.ref],
        topic: topicKey(p),
      });
  }
  const days = [...new Set(tasks.map((t) => t.day))].sort();
  const overload = days.some(
    (d) =>
      tasks.filter((t) => t.day === d && !t.done).length * 10 > plan.minutes,
  );
  return (
    <>
      <h3>{plan.title}</h3>
      <p>
        {plan.date.split("-").reverse().join(".")} · {plan.minutes} мин в день ·
        Выполнено {done} из {tasks.length}
      </p>
      <progress aria-label="Выполнение плана" value={done} max={tasks.length} />
      {plan.date < today && (
        <p>Дата экзамена прошла. Измените её для новой подготовки.</p>
      )}
      {overload && (
        <p>
          На все задания не хватает времени. Увеличьте дневной лимит или
          сократите список вопросов.
        </p>
      )}
      {!map && <p>Карта удалена. Пересоберите план для перехода к темам.</p>}
      <div className="row wrap">
        <button onClick={() => edit(true)}>Изменить план</button>
        <button
          disabled={!map || plan.date < today || done === tasks.length}
          onClick={() =>
            map && store(makePlan(map, plan, history(book), plan, today))
          }
        >
          Перенести остаток и учесть ошибки
        </button>
      </div>
      {error && <Failure message={error} />}
      {days.map((d) => (
        <section key={d} className="daily">
          <h3>{d === today ? "Сегодня" : d.split("-").reverse().join(".")}</h3>
          {tasks.map(
            (t, i) =>
              t.day === d && (
                <div key={t.id} className="resultLine">
                  <label className="checkRow">
                    <input
                      type="checkbox"
                      checked={t.done}
                      onChange={() =>
                        store({
                          ...plan,
                          tasks: tasks.map((v) =>
                            v === t ? { ...v, done: !v.done } : v,
                          ),
                        })
                      }
                    />
                    {t.title}
                  </label>
                  <div className="row">
                    <input
                      aria-label={"Перенести задание " + (i + 1)}
                      type="date"
                      min={today}
                      max={plan.date}
                      value={t.day}
                      onChange={(e) => {
                        if (e.target.value && e.target.validity.valid)
                          void store({
                            ...plan,
                            tasks: tasks.map((v) =>
                              v === t ? { ...v, day: e.target.value } : v,
                            ),
                          });
                      }}
                    />
                    {map && (
                      <button onClick={() => launch(t, map.points[t.index])}>
                        {t.title.startsWith("Ответить · ")
                          ? "Ответить"
                          : "Открыть"}
                      </button>
                    )}
                  </div>
                </div>
              ),
          )}
        </section>
      ))}
    </>
  );
}
