import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
import {
  Plus,
  MagnifyingGlass as Search,
  Sun,
  Moon,
  DotsThree as Ellipsis,
  Trash as Trash2,
  Pencil,
  Books as LibraryBig,
  CaretRight as ChevronRight,
  ArrowLeft,
  HardDrive,
} from "@phosphor-icons/react";
import { books, persist } from "./files";
import { Modal, Failure, Brand } from "./partials/UI";
import Workspace from "./pages/Workspace";
import type { Book } from "./search";
import "@fontsource-variable/onest";
import "./tokens.css";
import "./styles.css";
import "./study.css";

type Action = { type: "create" | "rename" | "delete"; book?: Book };
function App() {
  const [list, set] = useState<Book[]>([]);
  const [ready, loaded] = useState(false);
  const [current, go] = useState(location.hash.slice(1));
  const [filter, search] = useState("");
  const [action, edit] = useState<Action>();
  const [error, fail] = useState("");
  const [dark, toggle] = useState(localStorage.getItem("theme") === "dark");
  const [busy, lock] = useState(false);
  const book = list.find((b) => b.id === current);
  useEffect(() => {
    books()
      .then(set)
      .catch(() =>
        fail("Нет доступа к памяти браузера. Разрешите хранение данных."),
      )
      .finally(() => loaded(true));
    function route() {
      go(location.hash.slice(1));
    }
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    document.title = book
      ? book.title + " · Опора"
      : "Опора — учебное пространство";
  }, [book]);
  async function save(
    next: Book,
    added?: [string, File],
    removed: string[] = [],
    drop = false,
  ) {
    const fresh = { ...next, updated: Math.max(next.updated + 1, Date.now()) };
    await persist(fresh, next.updated, added, removed, drop);
    set((prev) => [
      ...(drop ? [] : [fresh]),
      ...prev.filter((b) => b.id !== next.id),
    ]);
    return fresh;
  }
  async function submit(name: string) {
    if (!action || busy) return;
    lock(true);
    try {
      const b = action.book;
      if (action.type === "delete" && b)
        await save(
          b,
          undefined,
          b.sources.map((s) => s.id),
          true,
        );
      else {
        if (!name.trim()) return;
        const item = {
          ...(b || {
            id: crypto.randomUUID(),
            notes: "",
            sources: [],
            entries: [],
            updated: 0,
          }),
          title: name.trim(),
        };
        await save(item);
        if (!b) {
          search("");
          location.hash = item.id;
        }
      }
      edit(undefined);
      fail("");
    } catch (e) {
      fail(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Не удалось сохранить изменения. Проверьте свободное место.",
      );
      edit(undefined);
    } finally {
      lock(false);
    }
  }
  const filtered = list
    .filter((b) => b.title.toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a, b) => b.updated - a.updated);
  return (
    <>
      <header>
        <a href="#" className="logo" aria-label="Опора, в библиотеку">
          <Brand full />
        </a>
        {book && (
          <>
            <ChevronRight />
            <a href="#" className="back">
              <ArrowLeft />
              Библиотека
            </a>
            <h1>{book.title}</h1>
          </>
        )}
        <button
          className="icon theme"
          aria-label={dark ? "Светлая тема" : "Тёмная тема"}
          title="Сменить тему"
          onClick={() => toggle(!dark)}
        >
          {dark ? <Sun /> : <Moon />}
        </button>
      </header>
      {error && <Failure message={error} />}
      {ready &&
        (book ? (
          <Workspace key={book.id} book={book} save={save} />
        ) : (
          <main className="library">
            <div className="row title">
              <h1>Библиотека</h1>
              {list.length > 0 && (
                <>
                  <label className="search">
                    <Search />
                    <input
                      aria-label="Поиск блокнотов"
                      placeholder="Поиск блокнотов"
                      value={filter}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <button
                    className="primary"
                    onClick={() => edit({ type: "create" })}
                  >
                    <Plus />
                    Новый блокнот
                  </button>
                </>
              )}
            </div>
            {list.length === 0 ? (
              <section className="welcome">
                <Brand />
                <h2>От материалов до уверенного ответа</h2>
                <p>
                  Соберите лекции в блокнот. Задайте вопрос, сверьтесь с цитатой
                  и проверьте себя на пробном экзамене.
                </p>
                <button
                  className="primary"
                  disabled={
                    !!error && !list.length && error.startsWith("Нет доступа")
                  }
                  onClick={() => edit({ type: "create" })}
                >
                  <Plus />
                  Создать блокнот
                </button>
              </section>
            ) : (
              <div className="grid">
                {filtered.length === 0 && (
                  <p>Таких блокнотов нет. Измените запрос.</p>
                )}
                {filtered.map((b) => (
                  <article key={b.id} className="book">
                    <a href={"#" + b.id}>
                      <span className="cover">
                        <LibraryBig />
                      </span>
                      <h2>{b.title}</h2>
                      <span className="muted">
                        Источников — {b.sources.length} ·{" "}
                        {new Date(b.updated).toLocaleDateString("ru-RU")}
                      </span>
                    </a>
                    <details
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.currentTarget.open = false;
                          e.currentTarget.querySelector("summary")?.focus();
                        }
                      }}
                      onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget))
                          e.currentTarget.open = false;
                      }}
                    >
                      <summary aria-label={"Действия с блокнотом " + b.title}>
                        <Ellipsis />
                      </summary>
                      <div className="menu">
                        <button
                          onClick={() => edit({ type: "rename", book: b })}
                        >
                          <Pencil />
                          Переименовать
                        </button>
                        <button
                          onClick={() => edit({ type: "delete", book: b })}
                        >
                          <Trash2 />
                          Удалить
                        </button>
                      </div>
                    </details>
                  </article>
                ))}
              </div>
            )}
            <footer>
              <HardDrive />
              Блокноты хранятся только в этом браузере. При очистке данных сайта
              они удалятся.
            </footer>
          </main>
        ))}
      {action && (
        <Modal
          title={
            action.type === "delete"
              ? "Удалить блокнот?"
              : action.type === "rename"
                ? "Переименовать блокнот"
                : "Новый блокнот"
          }
          close={() => edit(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(
                String(new FormData(e.currentTarget).get("name") || ""),
              );
            }}
          >
            {action.type === "delete" ? (
              <p>
                Все материалы и записи блокнота «{action.book?.title}» будут
                удалены.
              </p>
            ) : (
              <label>
                Название
                <input
                  name="name"
                  autoFocus
                  defaultValue={action.book?.title}
                  maxLength={70}
                  placeholder="Например, Ботаника"
                  required
                  pattern=".*\S.*"
                />
              </label>
            )}
            <div className="row actions">
              <button type="button" onClick={() => edit(undefined)}>
                Отмена
              </button>
              <button className="primary" disabled={busy}>
                {action.type === "create"
                  ? "Создать"
                  : action.type === "rename"
                    ? "Сохранить"
                    : "Удалить"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
