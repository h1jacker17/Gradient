import { useEffect, useRef, useState, lazy, Suspense } from "react";
import {
  ArrowUp,
  Copy,
  FileText,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  NotebookPen,
  GraduationCap,
  Layers,
  ClipboardCheck,
  List,
  BookOpen,
  Check,
} from "lucide-react";
import { parse } from "../files";
import {
  requestStudy,
  type Book,
  type Source,
  type Mode,
  type Entry,
  type Ref,
} from "../search";
import { Empty, Failure, Loading, Modal } from "../partials/UI";
import Reader from "./Reader";
const Answer = lazy(() => import("../partials/Answer"));
const Study = lazy(() => import("./Study"));
type Props = {
  book: Book;
  save: (
    next: Book,
    added?: [string, File],
    removed?: string[],
  ) => Promise<Book>;
};
const tools = [
  ["summary", "Конспект", List],
  ["cards", "Карточки", Layers],
  ["quiz", "Тест", ClipboardCheck],
  ["exam", "Экзаменатор", GraduationCap],
  ["teach", "Объяснение", BookOpen],
  ["notes", "Заметки", NotebookPen],
] as const;
const tabs = ["Источники", "Чат", "Студия"];
type Job = { mode: Mode; question: string; answer?: string };
export default function Workspace({ book, save }: Props) {
  const [left, hideLeft] = useState(false),
    [right, hideRight] = useState(false);
  const [tab, select] = useState(1),
    [draft, write] = useState("");
  const [mode, setMode] = useState<"ask" | "teach">("ask");
  const [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [last, retry] = useState<Job>();
  const [drag, over] = useState(false),
    [remove, confirm] = useState<Source>(),
    [ref, open] = useState<Ref>();
  const [toast, say] = useState(""),
    [study, show] = useState("");
  const file = useRef<HTMLInputElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    bottom = useRef<HTMLDivElement>(null);
  const active = book.sources.filter((s) => s.active);
  const source = book.sources.find((s) => s.id === ref?.id);
  const history = book.entries.filter(
    (e) => e.mode === "ask" || e.mode === "teach",
  );
  const materials = book.entries.filter((e) => !history.includes(e));
  const disabled = !!busy;
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [book.entries.length, busy, error, tab]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => say(""), 2800);
      return () => clearTimeout(t);
    }
  }, [toast]);
  async function change(
    next: Book,
    added?: [string, File],
    removed?: string[],
  ) {
    try {
      const fresh = await save(next, added, removed);
      return fresh;
    } catch (e) {
      fail(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Изменения не сохранены. Проверьте свободное место в браузере.",
      );
      return false;
    }
  }
  async function upload(files: File[]) {
    if (disabled || !files.length) return;
    retry(undefined);
    fail("");
    over(false);
    let updated = book;
    const errors = [];
    for (const f of files) {
      if (updated.sources.length >= 8) {
        errors.push("В блокноте может быть до восьми файлов.");
        break;
      }
      wait("Индексируем " + f.name);
      try {
        const s = await parse(f);
        updated = { ...updated, sources: [...updated.sources, s] };
        const saved = await change(updated, [s.id, f]);
        if (!saved) break;
        updated = saved;
      } catch (e) {
        errors.push(f.name + " — " + (e as Error).message);
      }
    }
    wait("");
    if (errors.length) fail(errors.join(" "));
    select(1);
  }
  async function run(job: Job) {
    if (disabled) return;
    wait("Ищем подтверждение в материалах…");
    fail("");
    retry(job);
    select(1);
    show("");
    try {
      const entry = await requestStudy(
        book.sources,
        job.mode,
        job.question,
        job.answer,
      );
      const ok = await change({ ...book, entries: [...book.entries, entry] });
      if (ok) {
        if (job.mode === "ask" || job.mode === "teach") {
          if (draft === job.question) write("");
        } else show(entry.id);
        retry(undefined);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait("");
    }
  }
  function suggestion(q: string) {
    write(q);
    input.current?.focus();
  }
  function studyTool(key: (typeof tools)[number][0]) {
    if (key === "teach") {
      select(1);
      setMode("teach");
      requestAnimationFrame(() => input.current?.focus());
    } else if (key === "notes" || key === "exam") show(key);
    else void run({ mode: key, question: "" });
  }
  async function copy(entry: Entry) {
    try {
      await navigator.clipboard.writeText(
        entry.points
          .map((p) => [p.title, p.text].filter(Boolean).join("\n"))
          .join("\n\n"),
      );
      say("Ответ скопирован");
    } catch {
      say("Выделите текст и скопируйте вручную.");
    }
  }
  return (
    <>
      <nav aria-label="Разделы блокнота">
        {tabs.map((t, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => select(i)}>
            {t}
          </button>
        ))}
      </nav>
      <div
        className={
          "workspace tab" +
          tab +
          (left ? " noLeft" : "") +
          (right ? " noRight" : "")
        }
      >
        <aside
          className="sources"
          aria-label="Источники"
          onDragOver={(e) => {
            e.preventDefault();
            over(true);
          }}
          onDragLeave={() => over(false)}
          onDrop={(e) => {
            e.preventDefault();
            void upload([...e.dataTransfer.files]);
          }}
        >
          <div className="row heading">
            <h2>Источники</h2>
            <span className="count">
              {active.length} из {book.sources.length}
            </span>
          </div>
          <input
            type="file"
            multiple
            hidden
            ref={file}
            aria-label="Файлы"
            accept=".pdf,.txt,.docx,.md"
            onChange={(e) => {
              void upload(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
          <button
            className={"upload" + (drag ? " over" : "")}
            disabled={disabled}
            onClick={() => file.current?.click()}
          >
            <Upload />
            Добавить файлы
          </button>
          <small>PDF, TXT, DOCX, MD · до 16 МБ</small>
          {book.sources.length === 0 && (
            <p className="drop">Перетащите файлы сюда</p>
          )}
          {book.sources.map((s) => (
            <div className="source" key={s.id}>
              <input
                type="checkbox"
                checked={s.active}
                disabled={disabled}
                aria-label={"Использовать " + s.name}
                onChange={() =>
                  change({
                    ...book,
                    sources: book.sources.map((v) =>
                      s === v ? { ...v, active: !s.active } : v,
                    ),
                  })
                }
              />
              <button
                className="file"
                onClick={() =>
                  open({ id: s.id, page: s.pages ? 1 : 0, text: "" })
                }
              >
                <FileText />
                <span>
                  {s.name}
                  <small>
                    {s.pages ? s.pages + " стр. · " : ""}
                    {s.active ? "В поиске" : "Исключён"}
                  </small>
                </span>
              </button>
              <button
                className="icon"
                aria-label={"Удалить " + s.name}
                disabled={disabled}
                onClick={() => confirm(s)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <div className="footnote">
            Файлы остаются в браузере. В Gemini отправляются запрос и фрагменты
            выбранных материалов. Используйте данные, которыми можно делиться.
          </div>
        </aside>
        <main className="chat">
          <div className="row bar">
            <button
              className="icon collapse"
              aria-label="Панель источников"
              aria-expanded={!left}
              onClick={() => hideLeft(!left)}
            >
              <PanelLeft />
            </button>
            <h2>{mode === "teach" ? "Преподаватель" : "Чат по материалам"}</h2>
            <button
              className="icon collapse"
              aria-label="Панель студии"
              aria-expanded={!right}
              onClick={() => hideRight(!right)}
            >
              <PanelRight />
            </button>
          </div>
          <section className="thread" aria-label="История сообщений">
            {!history.length && !busy && (
              <>
                <Empty
                  loaded={active.length > 0}
                  add={() => file.current?.click()}
                />
                {active.length > 0 && (
                  <div className="suggest">
                    {[
                      "Какие понятия здесь главные?",
                      "Что стоит запомнить к экзамену?",
                    ].map((q) => (
                      <button key={q} onClick={() => suggestion(q)}>
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {history.map((e) => (
              <article key={e.id}>
                <p className="question">{e.question}</p>
                <strong className="author">
                  <BookOpen />
                  {e.mode === "teach" ? "Преподаватель" : "Опора"}
                </strong>
                {!e.points.length && (
                  <p>
                    В выбранных материалах не нашлось подтверждения. Уточните
                    вопрос или добавьте источник.
                  </p>
                )}
                <Suspense fallback={<Loading>Открываем ответ…</Loading>}>
                  {e.points.map((p, i) => (
                    <Answer point={p} key={i} book={book} open={open} />
                  ))}
                </Suspense>
                <div className="row tools">
                  {!!e.points.length && (
                    <button onClick={() => copy(e)}>
                      <Copy />
                      Копировать
                    </button>
                  )}
                  <button
                    disabled={!active.length || disabled}
                    onClick={() => run({ mode: e.mode, question: e.question })}
                  >
                    <RefreshCw />
                    Ответить заново
                  </button>
                </div>
              </article>
            ))}
            {busy && <Loading>{busy}</Loading>}
            {error && (
              <Failure
                message={error}
                retry={last ? () => run(last) : undefined}
              />
            )}
            <div ref={bottom} />
          </section>
          <div className="compose">
            <div className="mobileNotice">
              В Gemini уйдут вопрос и отрывки текста. Файлы хранятся в браузере.
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (active.length && draft.trim() && !disabled)
                  void run({ mode, question: draft });
              }}
            >
              <textarea
                ref={input}
                rows={2}
                placeholder={
                  active.length
                    ? mode === "teach"
                      ? "Какую тему объяснить?"
                      : "Спросите по материалам…"
                    : "Сначала выберите источник"
                }
                aria-label="Вопрос"
                value={draft}
                maxLength={1500}
                disabled={disabled}
                onChange={(e) => write(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <div className="row">
                <button
                  className="icon"
                  type="button"
                  disabled={disabled}
                  aria-label="Добавить источник"
                  onClick={() => file.current?.click()}
                >
                  <Plus />
                </button>
                <select
                  aria-label="Режим ответа"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "ask" | "teach")}
                >
                  <option value="ask">По источникам</option>
                  <option value="teach">Объяснить по шагам</option>
                </select>
                <button
                  className="primary icon send"
                  disabled={!active.length || !draft.trim() || disabled}
                  aria-label="Отправить"
                >
                  <ArrowUp />
                </button>
              </div>
            </form>
            <small>Проверяйте ответы по цитатам. Модель может ошибаться.</small>
          </div>
        </main>
        <aside className="studio" aria-label="Студия">
          <h2>Студия</h2>
          <small>По выбранным источникам</small>
          <div className="toolList">
            {tools.map(([key, label, Icon]) => (
              <button
                key={key}
                disabled={disabled || (!active.length && key !== "notes")}
                className={"tool-" + key}
                onClick={() => studyTool(key)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </div>
          <h3>Мои материалы</h3>
          {!materials.length && (
            <p>Здесь появятся конспекты, задания и результаты занятий.</p>
          )}
          {materials
            .slice()
            .reverse()
            .map((e) => (
              <button
                key={e.id}
                className="material"
                disabled={disabled}
                onClick={() => show(e.id)}
              >
                <Check />
                <span>
                  {e.mode === "grade"
                    ? "Разбор"
                    : tools.find((t) => t[0] === e.mode)?.[1]}{" "}
                  · {e.points[0]?.title || "Нет данных"}
                </span>
              </button>
            ))}
        </aside>
      </div>
      {remove && (
        <Modal title="Удалить источник?" close={() => confirm(undefined)}>
          <p>
            «{remove.name}» и связанные с ним ответы и упражнения будут удалены.
          </p>
          <div className="row actions">
            <button onClick={() => confirm(undefined)}>Отмена</button>
            <button
              className="primary"
              onClick={async () => {
                await change(
                  {
                    ...book,
                    sources: book.sources.filter((s) => s !== remove),
                    entries: book.entries.filter(
                      (e) => !e.sources.includes(remove.id),
                    ),
                  },
                  undefined,
                  [remove.id],
                );
                confirm(undefined);
              }}
            >
              Удалить
            </button>
          </div>
        </Modal>
      )}
      {study && (
        <Suspense fallback={<Loading>Открываем…</Loading>}>
          <Study
            key={study}
            id={study}
            book={book}
            close={() => show("")}
            open={open}
            run={run}
            save={async (b) => !!(await change(b))}
          />
        </Suspense>
      )}
      {source && ref && (
        <Reader source={source} start={ref} close={() => open(undefined)} />
      )}
      <div role="status" className={toast ? "toast" : ""}>
        {toast}
      </div>
    </>
  );
}
