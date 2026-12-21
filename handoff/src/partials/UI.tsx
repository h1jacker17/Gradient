import { useEffect, useRef, type ReactNode } from "react";
import {
  X,
  FileText,
  BookOpen,
  WarningCircle as AlertCircle,
} from "@phosphor-icons/react";
import type { Book, Point, Ref } from "../search";
export function Brand({ full = false }: { full?: boolean }) {
  return (
    <span className="brand" aria-hidden="true">
      <img className="day" src={full ? "/logo.svg" : "/mark.svg"} alt="" />
      <img
        className="night"
        src={full ? "/logo-dark.svg" : "/mark-dark.svg"}
        alt=""
      />
    </span>
  );
}
export type Open = (ref: Ref) => void;
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("input[name=name],textarea")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={close}
    >
      <div className="row heading">
        <h2>{title}</h2>
        <button className="icon" aria-label="Закрыть" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({ loaded, add }: { loaded: boolean; add: () => void }) {
  return (
    <div className="intro">
      <BookOpen size={36} />
      <h2>{loaded ? "С чего начнём?" : "Добавьте первый источник"}</h2>
      <p>
        {loaded
          ? "Задайте вопрос по выбранным материалам. В ответе можно открыть цитату и проверить её в тексте."
          : "Подойдут лекция, статья или ваши записи. Вы сможете задавать вопросы и готовиться к экзамену."}
      </p>
      {!loaded && (
        <button className="primary" onClick={add}>
          <FileText />
          Выбрать файл
        </button>
      )}
    </div>
  );
}
export function Loading({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="loading">
      <Brand />
      {children}
    </div>
  );
}
export function Failure({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="error">
      <AlertCircle />
      {message}
      {retry && <button onClick={retry}>Повторить запрос</button>}
    </div>
  );
}
export function Citation({
  point,
  book,
  open,
  index = 0,
}: {
  point: Point;
  book: Book;
  open: Open;
  index?: number;
}) {
  function position(el: HTMLSpanElement) {
    const rect = el.getBoundingClientRect();
    const preview = el.querySelector<HTMLElement>(".preview")!;
    preview.style.left =
      Math.max(12, Math.min(innerWidth - 322, rect.left)) + "px";
    preview.style.top =
      (rect.top > 210 ? rect.top - preview.offsetHeight - 2 : rect.bottom + 2) +
      "px";
  }
  const s = book.sources.find((s) => s.id === point.ref.id);
  if (!s) return <small>Источник недоступен</small>;
  const label = s.name + (point.ref.page ? " · с. " + point.ref.page : "");
  return (
    <span
      className="reference"
      onFocus={(e) => position(e.currentTarget)}
      onMouseEnter={(e) => position(e.currentTarget)}
    >
      <button
        className="cite"
        aria-label={"Открыть цитату " + (index + 1) + " · " + label}
        onClick={() => open({ ...point.ref, text: point.quote })}
      >
        [{index + 1}]
      </button>
      <span className="preview" role="tooltip">
        <strong>{label}</strong>«{point.quote}»
      </span>
    </span>
  );
}
