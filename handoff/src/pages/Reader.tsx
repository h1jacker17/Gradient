import { useState, useRef, useEffect } from "react";
import { ArrowLeft, ArrowRight, Download } from "@phosphor-icons/react";
import { Modal, Failure } from "../partials/UI";
import type { Source, Ref } from "../search";
import { original } from "../files";

function excerpt(text: string, quote?: string) {
  if (!quote) return text;
  const normalized = text.replace(/\s+/g, " ");
  const position = normalized.indexOf(quote);
  if (position < 0) return text;
  let from = position,
    to = position + quote.length;
  for (const match of text.matchAll(/\s+/g)) {
    if (match.index >= to) break;
    const extra = match[0].length - 1;
    if (match.index < from) from += extra;
    to += extra;
  }
  return (
    <>
      {text.slice(0, from)}
      <mark>{text.slice(from, to)}</mark>
      {text.slice(to)}
    </>
  );
}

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
  const [unavailable, setUnavailable] = useState(false);
  const slide = source.slides?.[page - 1];
  async function download() {
    try {
      const file = await original(source.id);
      if (!file) throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = source.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setUnavailable(true);
    }
  }
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!page || slide) return;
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
  }, [page, source.id, slide]);
  const quote = page === start.page ? start.text : undefined;
  const text =
    slide?.text ??
    (!page && source.content
      ? source.content
      : source.chunks
          .filter((c) => c.page === page)
          .map((c) => c.text)
          .join("\n\n"));
  return (
    <Modal title={source.name} close={close} wide>
      {start.text && page === start.page && (
        <blockquote>{start.text}</blockquote>
      )}
      {page > 0 && (
        <div className="row pager">
          <button
            disabled={page <= 1}
            aria-label={slide ? "Предыдущий слайд" : "Предыдущая страница"}
            onClick={() => set(page - 1)}
          >
            <ArrowLeft />
          </button>
          <span aria-live="polite">
            {slide ? "Слайд" : "Страница"} {page} из {source.pages}
          </span>
          <button
            disabled={page >= source.pages}
            aria-label={slide ? "Следующий слайд" : "Следующая страница"}
            onClick={() => set(page + 1)}
          >
            <ArrowRight />
          </button>
        </div>
      )}
      {error && (
        <Failure message="Страница недоступна. Ниже извлечённый текст." />
      )}
      {slide ? (
        <>
          <section className="slideText">
            <h3>Текст слайда{slide.hidden ? " · скрытый" : ""}</h3>
            <div className="paper">
              {slide.text
                ? excerpt(slide.text, start.notes ? undefined : quote)
                : slide.hidden && !slide.notes
                  ? "Скрытый слайд без доступного текста."
                  : "На этом слайде нет извлекаемого текста."}
            </div>
            {slide.notes && (
              <>
                <h3 className="slideNotes">Заметки докладчика</h3>
                <div className="paper">
                  {excerpt(slide.notes, start.notes ? quote : undefined)}
                </div>
              </>
            )}
          </section>
          <button onClick={download}>
            <Download />
            Скачать оригинал PPTX
          </button>
          {unavailable && <Failure message="Оригинал не найден в браузере." />}
        </>
      ) : page > 0 && !error ? (
        <canvas key={page} ref={canvas} aria-label={text || "Страница PDF"} />
      ) : (
        <div className="paper">{text}</div>
      )}
    </Modal>
  );
}
