import {
  Article,
  ChalkboardTeacher,
  NotePencil,
  Graph,
  Cards,
  Exam,
  GraduationCap,
  PresentationChart,
  CalendarDots,
  ChartLine,
  Pencil,
  Trash,
  ClockCounterClockwise,
} from "@phosphor-icons/react";
import { useState } from "react";
import type { Book, Entry } from "../search";
import { titles } from "../learning";
import { Modal } from "./UI";
import { Choice } from "./Controls";
const groups = [
  [
    "Материалы",
    [
      ["summary", "Конспект", Article],
      ["teach", "Объяснение", ChalkboardTeacher],
      ["notes", "Заметки", NotePencil],
      ["map", "Карта знаний", Graph],
    ],
  ],
  [
    "Практика",
    [
      ["cards", "Карточки", Cards],
      ["quiz", "Тест", Exam],
      ["exam", "Экзаменатор", GraduationCap],
      ["defense", "Симуляция защиты", PresentationChart],
    ],
  ],
  [
    "Подготовка",
    [
      ["plan", "До экзамена", CalendarDots],
      ["ready", "Готовность к экзамену", ChartLine],
    ],
  ],
] as const;
export type Tool = (typeof groups)[number][1][number][0];
export function Studio({
  book,
  disabled,
  tool,
  show,
  save,
}: {
  book: Book;
  disabled: boolean;
  tool: (key: Tool) => void;
  show: (id: string) => void;
  save: (b: Book) => Promise<boolean>;
}) {
  const [edit, set] = useState<{ entry: Entry; drop: boolean }>();
  const sort = book.sort ?? "new";
  const list = book.entries.filter(
    (e) =>
      !["ask", "teach"].includes(e.mode) && !(e.mode === "grade" && e.session),
  );
  if (sort !== "old") list.reverse();
  if (sort === "type")
    list.sort((a, b) => titles[a.mode].localeCompare(titles[b.mode], "ru"));
  const active = book.sources.some((s) => s.active);
  function name(e: Entry) {
    if (e.name) return e.name;
    if (e.mode === "map")
      return (
        "Карта · " +
        book.sources
          .filter((s) => e.sources.includes(s.id))
          .map((s) => s.name)
          .join(", ")
      );
    if (e.mode === "exam" || e.mode === "defense")
      return (
        titles[e.mode] +
        (e.complete ? " · Итоговый отчёт" : " · " + (e.difficulty ?? "Базовый"))
      );
    return e.points[0]?.title || e.question || titles[e.mode];
  }
  return (
    <aside className="studio" aria-label="Студия">
      <h2>Студия</h2>
      {groups.map(([group, items]) => (
        <section key={group} className="toolList">
          <h3>{group}</h3>
          {items.map(([id, label, Icon]) => (
            <button
              key={id}
              disabled={
                disabled ||
                (!active && !["notes", "ready", "plan"].includes(id))
              }
              onClick={() => tool(id)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </section>
      ))}
      <div className="saved">
        <h3>
          <ClockCounterClockwise />
          Мои материалы · {list.length}
        </h3>
        {list.length > 0 ? (
          <Choice
            label="Сортировка"
            value={sort}
            change={(s) => void save({ ...book, sort: s })}
            options={[
              ["new", "Сначала новые"],
              ["old", "Сначала старые"],
              ["type", "По типу"],
            ]}
          />
        ) : (
          <p>Здесь сохранятся конспекты, задания и разборы.</p>
        )}
        {list.map((e, i) => (
          <div key={e.id}>
            {sort === "type" && list[i - 1]?.mode !== e.mode && (
              <h4>{titles[e.mode]}</h4>
            )}
            <div className="material">
              <button
                title={name(e)}
                disabled={disabled}
                onClick={() => show(e.id)}
              >
                <span>{name(e)}</span>
                <small>
                  {titles[e.mode]}
                  {e.created
                    ? " · " + new Date(e.created).toLocaleDateString("ru-RU")
                    : ""}
                </small>
              </button>
              <button
                className="icon"
                disabled={disabled}
                aria-label={"Переименовать " + name(e)}
                onClick={() => set({ entry: e, drop: false })}
              >
                <Pencil />
              </button>
              <button
                className="icon"
                disabled={disabled}
                aria-label={"Удалить " + name(e)}
                onClick={() => set({ entry: e, drop: true })}
              >
                <Trash />
              </button>
            </div>
          </div>
        ))}
      </div>
      {edit && (
        <Modal
          title={edit.drop ? "Удалить материал?" : "Переименовать материал"}
          close={() => set(undefined)}
        >
          <form
            onSubmit={async (ev) => {
              ev.preventDefault();
              const title = String(
                new FormData(ev.currentTarget).get("name") ?? "",
              ).trim();
              if (!edit.drop && !title) return;
              const target = edit.entry.id;
              const entries = edit.drop
                ? book.entries.filter(
                    (e) => e.id !== target && e.session !== target,
                  )
                : book.entries.map((e) =>
                    e.id === target ? { ...e, name: title } : e,
                  );
              const keep = new Set(entries.map((e) => e.id));
              if (
                await save({
                  ...book,
                  entries,
                  attempts: book.attempts?.filter((a) => keep.has(a.entry)),
                })
              )
                set(undefined);
            }}
          >
            {edit.drop ? (
              <p>«{name(edit.entry)}» и связанные результаты будут удалены.</p>
            ) : (
              <label>
                Название
                <input
                  name="name"
                  required
                  maxLength={120}
                  defaultValue={name(edit.entry).slice(0, 120)}
                />
              </label>
            )}
            <div className="row actions">
              <button type="button" onClick={() => set(undefined)}>
                Отмена
              </button>
              <button className="primary">
                {edit.drop ? "Удалить" : "Сохранить"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </aside>
  );
}
