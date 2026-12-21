import { useState, useRef, useEffect } from "react";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import { Modal, Failure } from "../partials/UI";
import type { Source, Ref } from "../search";
import { original } from "../files";

export default function Reader({
  source,
  start,
  close,
}: {
  source: Source;
  start: Ref;
  close: () => void;
}) {
  const [page, set] = useState(start.page);
  const [error, fail] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!page) return;
    let alive = true;
    fail(false);
    const target = canvas.current!;
    Promise.all([original(source.id), import("../pdf")])
      .then(([file, pdf]) => {
        if (alive) return pdf.draw(file, page, target);
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [page, source.id]);
  const text =
    !page && source.content
      ? source.content
      : source.chunks
          .filter((c) => c.page === page)
          .map((c) => c.text)
          .join("\n\n");
  return (
    <Modal title={source.name} close={close} wide>
      {start.text && page === start.page && (
        <blockquote>{start.text}</blockquote>
      )}
      {page > 0 && (
        <div className="row pager">
          <button
            disabled={page <= 1}
            aria-label="Предыдущая страница"
            onClick={() => set(page - 1)}
          >
            <ArrowLeft />
          </button>
          Страница {page} из {source.pages}
          <button
            disabled={page >= source.pages}
            aria-label="Следующая страница"
            onClick={() => set(page + 1)}
          >
            <ArrowRight />
          </button>
        </div>
      )}
      {error && (
        <Failure message="Страница недоступна. Ниже извлечённый текст." />
      )}
      {page > 0 && !error ? (
        <canvas key={page} ref={canvas} aria-label={text || "Страница PDF"} />
      ) : (
        <div className="paper">{text}</div>
      )}
    </Modal>
  );
}
