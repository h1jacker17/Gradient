import { useEffect, useState } from "react";
import type { Book, Job, Entry } from "../search";
type Fragment = {
  text: string;
  entry: Entry;
  indices: number[];
  x: number;
  y: number;
};
export function Selection({
  book,
  run,
  save,
  notify,
}: {
  book: Book;
  run: (job: Job) => void;
  save: (b: Book) => Promise<boolean>;
  notify: (msg: string) => void;
}) {
  const [part, set] = useState<Fragment>();
  useEffect(() => {
    function read() {
      const selection = window.getSelection();
      if (
        !selection?.rangeCount ||
        selection.isCollapsed ||
        !selection.toString().trim()
      )
        return set(undefined);
      const range = selection.getRangeAt(0);
      const element = (n: Node) =>
        (n instanceof Element ? n : n.parentElement)?.closest(".answer");
      const parent = element(range.startContainer)?.closest<HTMLElement>(
        "[data-entry]",
      );
      if (
        !parent ||
        parent !== element(range.endContainer)?.closest("[data-entry]")
      )
        return set(undefined);
      const entry = book.entries.find((e) => e.id === parent.dataset.entry);
      if (!entry) return;
      const indices = Array.from(
        parent.querySelectorAll<HTMLElement>(".answer"),
      )
        .filter((a) => range.intersectsNode(a))
        .map((a) => Number(a.dataset.point));
      const rect = range.getBoundingClientRect();
      set({
        text: selection.toString().trim(),
        entry,
        indices,
        x: Math.max(8, Math.min(innerWidth - 300, rect.left)),
        y: Math.max(
          8,
          Math.min(
            innerHeight - 250,
            rect.top > 250 ? rect.top - 240 : rect.bottom + 8,
          ),
        ),
      });
    }
    const reset = () => set(undefined);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") reset();
    };
    document.addEventListener("selectionchange", read);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", reset, true);
    return () => {
      document.removeEventListener("selectionchange", read);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", reset, true);
    };
  }, [book]);
  if (!part) return null;
  const { text, entry, indices } = part;
  const points = indices.map((i) => entry.points[i]);
  async function take(label: string) {
    set(undefined);
    window.getSelection()?.removeAllRanges();
    if (label === "Скопировать") {
      try {
        await navigator.clipboard.writeText(text);
        notify("Текст скопирован");
      } catch {
        notify("Копирование запрещено браузером");
      }
      return;
    }
    if (label === "Добавить в конспект") {
      const id = crypto.randomUUID();
      const excerpt: Entry = {
        id,
        mode: "summary",
        name: "Выдержки из чата",
        created: Date.now(),
        sources: [...new Set(points.map((p) => p.ref.id))],
        answer: "",
        question: entry.question,
        points: points.map((p, i) => ({
          ...p,
          title: i ? "" : entry.question,
          text: i ? "" : text,
        })),
        marks: {},
      };
      const old = book.entries.findLast(
        (e) => e.mode === "summary" && e.name === "Выдержки из чата",
      );
      if (
        await save({
          ...book,
          entries: old
            ? book.entries.map((e) =>
                e === old
                  ? {
                      ...e,
                      points: [...e.points, ...excerpt.points],
                      sources: [...new Set([...e.sources, ...excerpt.sources])],
                    }
                  : e,
              )
            : [...book.entries, excerpt],
        })
      )
        notify("Сохранено в конспекте «Выдержки из чата»");
      return;
    }
    const mode =
      label === "Создать карточку"
        ? "cards"
        : label === "Проверить знания"
          ? "quiz"
          : "teach";
    if (text.length > 1250) {
      notify("Выделите фрагмент до 1250 символов");
      return;
    }
    run({
      mode,
      question:
        label +
        " по фрагменту «" +
        text +
        "». Исходный вопрос — " +
        entry.question.slice(0, 165),
      focus: points.map((p) => p.ref),
      count: mode === "cards" ? 1 : undefined,
    });
  }
  return (
    <div
      className="selection menu"
      role="group"
      aria-label="Выделенный текст"
      style={{ left: part.x, top: part.y }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {[
        "Объяснить проще",
        "Привести пример",
        "Создать карточку",
        "Добавить в конспект",
        "Проверить знания",
        "Скопировать",
      ].map((label) => (
        <button key={label} onClick={() => take(label)}>
          {label}
        </button>
      ))}
    </div>
  );
}
