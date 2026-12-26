import { useEffect, useRef, useState, lazy, Suspense } from "react";
import {
  ArrowUp,
  CaretDown,
  Copy,
  FileText,
  Plus,
  ArrowsClockwise as RefreshCw,
  Trash as Trash2,
  UploadSimple as Upload,
  Stop,
} from "@phosphor-icons/react";
import { useLayout, Choice } from "../partials/Controls";
import { Studio, type Tool } from "../partials/Studio";
import { Selection } from "../partials/Selection";
import { currentMap, history as attempts } from "../learning";
import { acceptedFiles, parse } from "../files";
import {
  requestStudy,
  type Book,
  type Source,
  type Job,
  type Entry,
  type Ref,
} from "../search";
import { Brand, Empty, Failure, Loading, Modal } from "../partials/UI";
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
const tabs = ["Источники", "Чат", "Студия"];
export default function Workspace({ book, save }: Props) {
  const layout = useLayout(),
    controller = useRef<AbortController | null>(null);
  const [notes, includeNotes] = useState(false),
    [hidden, includeHidden] = useState(false);
  const [processing, stage] = useState("");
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

  const disabled = !!busy || !!processing;
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    function fit() {
      if (el && el.clientWidth) {
        el.style.height = "auto";
        el.style.height = el.scrollHeight + "px";
      }
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el.parentElement!);
    return () => observer.disconnect();
  }, [draft, tab]);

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
    over(false);
    if (disabled || !files.length) return;
    retry(undefined);
    fail("");
    if (files.some((f) => /\.pptx$/i.test(f.name))) {
      includeHidden(false);
      includeNotes(false);
    }
    let updated = book;
    const errors = [];
    for (const f of files) {
      if (updated.sources.length >= 8) {
        errors.push("В блокноте может быть до восьми файлов.");
        break;
      }
      stage("Открываем " + f.name);
      try {
        const s = await parse(f, (step) => stage(step + " · " + f.name), {
          notes,
          hidden,
        });
        stage("Сохраняем " + s.name);
        updated = { ...updated, sources: [...updated.sources, s] };
        const saved = await change(updated, [s.id, f]);
        if (!saved) {
          stage("");
          select(1);
          return;
        }
        updated = saved;
      } catch (e) {
        errors.push(f.name + " — " + (e as Error).message);
      }
    }
    stage("");
    if (errors.length) {
      fail(errors.join(" "));
      select(1);
    } else {
      say("Файлы готовы к работе");
      select(1);
    }
  }
  async function run(job: Job) {
    if (disabled || controller.current) return;
    const action = new AbortController();
    controller.current = action;
    wait("Готовим ответ…");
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
        undefined,
        job,
        action.signal,
      );
      if (action.signal.aborted) return;
      const chat = ["ask", "teach"].includes(job.mode);
      if (!chat && !entry.points.length)
        throw Error(
          "Недостаточно данных. Проверьте выбор источников или уточните вопрос.",
        );
      const ok = await change({ ...book, entries: [...book.entries, entry] });
      if (ok) {
        if (chat) write((value) => (value === job.question ? "" : value));
        else show(entry.id);
        retry(undefined);
      }
    } catch (e) {
      if (!action.signal.aborted) fail((e as Error).message);
      else retry(undefined);
    } finally {
      controller.current = null;
      wait("");
    }
  }
  function suggestion(q: string) {
    write(q);
    input.current?.focus();
  }
  function studyTool(key: Tool) {
    if (key === "teach") {
      select(1);
      setMode("teach");
      requestAnimationFrame(() => input.current?.focus());
    } else if (key === "map" && currentMap(book)) show(currentMap(book)!.id);
    else if (
      key === "notes" ||
      key === "exam" ||
      key === "defense" ||
      key === "plan" ||
      key === "ready"
    )
      show(key);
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
        className={"workspace tab" + tab + layout.classes}
        style={layout.style}
      >
        <aside
          className="sources"
          aria-label="Источники"
          onDragOver={(e) => {
            e.preventDefault();
            over(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) over(false);
          }}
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
            accept={acceptedFiles}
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
          <small>PDF, DOCX, PPTX, TXT, MD · до 16 МБ</small>
          <details className="pptOptions">
            <summary>
              Параметры PPTX
              {notes || hidden ? " · " + (Number(notes) + Number(hidden)) : ""}
              <CaretDown aria-hidden="true" />
            </summary>
            <label>
              <input
                type="checkbox"
                checked={notes}
                disabled={disabled}
                onChange={(e) => includeNotes(e.target.checked)}
              />{" "}
              Заметки докладчика
            </label>
            <label>
              <input
                type="checkbox"
                checked={hidden}
                disabled={disabled}
                onChange={(e) => includeHidden(e.target.checked)}
              />{" "}
              Скрытые слайды
            </label>
            <p>
              Для следующей загрузки. Выбранный текст может попасть в запрос к
              Gemini.
            </p>
          </details>
          {processing && <Loading>{processing}</Loading>}
          {book.sources.length === 0 && !processing && (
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
                title={s.name}
                data-name={s.name}
                onClick={() =>
                  open({ id: s.id, page: s.pages ? 1 : 0, text: "" })
                }
              >
                <FileText />
                <span>
                  <span className="filename">{s.name}</span>
                  <small>
                    {s.name.split(".").pop()?.toUpperCase()} ·
                    {s.pages
                      ? " " + s.pages + (s.slides ? " сл. · " : " стр. · ")
                      : " "}
                    {s.active ? "Готов" : "Исключён"}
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
        </aside>
        {layout.divider("left")}
        <main className="chat">
          <div className="row bar">
            {layout.toggle(true)}
            <h2>{mode === "teach" ? "Преподаватель" : "Чат по материалам"}</h2>
            {layout.toggle(false)}
          </div>
          <section className="thread" aria-label="История сообщений">
            {!history.length && !busy && !error && !processing && (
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
              <article key={e.id} data-entry={e.id}>
                <p className="question">{e.question}</p>
                <strong className="author">
                  <Brand />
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
                    <Answer
                      index={i}
                      point={p}
                      key={i}
                      book={book}
                      open={open}
                    />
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
                    onClick={() =>
                      run({
                        mode: e.mode,
                        question: e.question,
                        focus: e.focus,
                      })
                    }
                  >
                    <RefreshCw />
                    Ответить заново
                  </button>
                </div>
              </article>
            ))}
            {busy && (
              <article>
                {last?.question && <p className="question">{last.question}</p>}
                <Loading>
                  {busy}
                  <button onClick={() => controller.current?.abort()}>
                    <Stop />
                    Отменить
                  </button>
                </Loading>
              </article>
            )}
            {processing && (
              <div className="mobileStatus">
                <Loading>{processing}</Loading>
              </div>
            )}
            {error && (
              <Failure
                message={error}
                retry={last ? () => run(last) : undefined}
              />
            )}
            <div ref={bottom} />
          </section>
          <div className="compose">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (active.length && draft.trim() && !disabled)
                  void run({ mode, question: draft });
              }}
            >
              <textarea
                ref={input}
                rows={1}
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
                <Choice
                  label="Режим ответа"
                  value={mode}
                  change={setMode}
                  options={[
                    ["ask", "По источникам"],
                    ["teach", "Объяснить по шагам"],
                  ]}
                />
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
        {layout.divider("right")}
        <Studio
          book={book}
          disabled={disabled}
          tool={studyTool}
          show={show}
          save={async (b) => !!(await change(b))}
        />
      </div>
      {!disabled && !study && (
        <Selection
          book={book}
          run={run}
          save={async (b) => !!(await change(b))}
          notify={say}
        />
      )}
      {remove && (
        <Modal title="Удалить источник?" close={() => confirm(undefined)}>
          <p>
            «{remove.name}» и связанные с ним ответы, план и упражнения будут
            удалены.
          </p>
          <div className="row actions">
            <button onClick={() => confirm(undefined)}>Отмена</button>
            <button
              className="primary"
              onClick={async () => {
                await change(
                  {
                    ...book,
                    attempts: attempts(book).filter(
                      (a) =>
                        !book.entries.some(
                          (e) =>
                            e.id === a.entry && e.sources.includes(remove.id),
                        ),
                    ),
                    plan: book.plan?.sources.includes(remove.id)
                      ? undefined
                      : book.plan,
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
            show={show}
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
