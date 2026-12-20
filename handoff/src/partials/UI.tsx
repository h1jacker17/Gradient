import { useEffect, useRef, type ReactNode } from "react";
import { X, FileText, BookOpen, AlertCircle, LoaderCircle } from "lucide-react";
import type { Book, Point, Ref } from "../search";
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
      <LoaderCircle className="spin" />
      {children}
      <div className="skeleton" />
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
}: {
  point: Point;
  book: Book;
  open: Open;
}) {
  const s = book.sources.find((s) => s.id === point.ref.id);
  return (
    <button
      className="cite"
      onClick={() => open({ ...point.ref, text: point.quote })}
    >
      <FileText />
      <span>
        Открыть цитату · {s?.name}
        {point.ref.page ? " · с. " + point.ref.page : ""}
      </span>
    </button>
  );
}
