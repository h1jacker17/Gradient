import { openDB } from "idb";
import { split, type Book, type Source } from "./search";
import type { PresentationOptions } from "./presentation";
export const acceptedFiles = ".pdf,.txt,.docx,.md,.pptx";
// v1 remains readable by the previous client. Copy both stores and the
// completion flag in one transaction. A quota error must leave no partial copy.
async function connect() {
  const next = await openDB("opora-v2", 2, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("books"))
        db.createObjectStore("books", { keyPath: "id" });
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
      if (!db.objectStoreNames.contains("schema"))
        db.createObjectStore("schema");
    },
  });
  if (await next.get("schema", "copied")) return next;
  const previous = await openDB("opora-v1", undefined, {
    upgrade(db) {
      db.createObjectStore("books", { keyPath: "id" });
      db.createObjectStore("files");
    },
  });
  try {
    const source = previous.transaction(["books", "files"]);
    const [books, ids, files] = await Promise.all([
      source.objectStore("books").getAll(),
      source.objectStore("files").getAllKeys(),
      source.objectStore("files").getAll(),
    ]);
    const tx = next.transaction(["schema", "books", "files"], "readwrite");
    if (!(await tx.objectStore("schema").get("copied"))) {
      await Promise.all([
        ...books.map((b) => tx.objectStore("books").add(b)),
        ...files.map((f, i) => tx.objectStore("files").add(f, ids[i])),
        tx.objectStore("schema").add(true, "copied"),
        tx.done,
      ]);
    }
    return next;
  } finally {
    previous.close();
  }
}
const db = connect();
export async function books(): Promise<Book[]> {
  return (await db).getAll("books");
}
export async function original(id: string): Promise<File> {
  return (await db).get("files", id);
}
export async function persist(
  book: Book,
  previous: number,
  added?: [string, File],
  removed: string[] = [],
  drop = false,
) {
  const tx = (await db).transaction(["books", "files"], "readwrite");
  const store = tx.objectStore("books");
  const stored = await store.get(book.id);
  if ((stored?.updated ?? 0) !== previous)
    throw Error("Блокнот изменился в другой вкладке. Обновите страницу.");
  if (drop) await store.delete(book.id);
  else await store.put(book);
  if (added) await tx.objectStore("files").put(added[1], added[0]);
  for (const id of removed) await tx.objectStore("files").delete(id);
  await tx.done;
}

async function word(file: File) {
  const { unzipSync, strFromU8 } = await import("fflate");
  const data = new Uint8Array(await file.arrayBuffer());
  if (data[0] !== 80 || data[1] !== 75) throw Error();
  const xml = unzipSync(data, {
    filter: (f) => f.name === "word/document.xml" && f.originalSize < 4000000,
  })["word/document.xml"];
  if (!xml || xml.length > 4000000) throw Error();
  const raw = strFromU8(xml);
  if (raw.includes("<!DOCTYPE")) throw Error();
  const doc = new DOMParser().parseFromString(raw, "application/xml");
  if (doc.querySelector("parsererror")) throw Error();
  return Array.from(
    doc.getElementsByTagNameNS("*", "p"),
    (p) => p.textContent,
  ).join("\n");
}

export async function parse(
  file: File,
  status?: (stage: string) => void,
  options: PresentationOptions = {},
): Promise<Source> {
  const name = file.name
    .replace(/[\\/\u0000-\u001f\u202a-\u202e]/g, "")
    .slice(-155);
  const extension = name.split(".").pop()?.toLowerCase();
  if (!file.size || file.size > 16 * 1024 * 1024)
    throw Error("Нужен непустой файл до 16 МБ.");
  if (extension === "ppt")
    throw Error("Сохраните старую презентацию в формате PPTX.");
  if (
    !name.includes(".") ||
    !acceptedFiles.split(",").includes("." + extension)
  )
    throw Error("Поддерживаются PDF, TXT, MD, DOCX и PPTX.");
  status?.("Извлекаем текст");
  let pages: string[] = [];
  let slides: Source["slides"];
  try {
    if (extension === "pdf") {
      if (!(await file.slice(0, 5).text()).startsWith("%PDF-")) throw Error();
      const pdf = await (await import("./pdf")).openPDF(file);
      try {
        if (pdf.numPages > 250) throw new RangeError();
        let total = 0;
        for (let n = 1; n <= pdf.numPages; n++) {
          status?.("Извлекаем текст · " + n + " из " + pdf.numPages);
          const page = await pdf.getPage(n);
          const content = await page.getTextContent();
          let value = "";
          for (const item of content.items) {
            if ("str" in item) value += item.str + (item.hasEOL ? "\n" : "");
          }
          total += value.length;
          if (total > 600000) throw new RangeError();
          pages.push(value);
          page.cleanup();
        }
      } finally {
        await pdf.loadingTask.destroy();
      }
    } else if (extension === "pptx") {
      slides = await (
        await import("./presentation")
      ).presentation(file, options, status);
      pages = slides.map((s) => s.text);
    } else if (extension === "docx") pages = [await word(file)];
    else {
      const data = await file.arrayBuffer();
      if (data.byteLength > 1800000) throw new RangeError();
      let text: string;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(data);
      } catch {
        text = new TextDecoder("windows-1251").decode(data);
      }
      if (/[\x00-\x08\x0e-\x1f]|^%PDF-/.test(text)) throw Error();
      pages = [text];
    }
  } catch (e) {
    if (e instanceof RangeError)
      throw Error(
        extension === "pptx"
          ? "Слишком большая презентация. Лимит — 250 слайдов, 600 000 символов и 24 МБ распакованной разметки. Разделите файл."
          : "Лимит — 250 страниц и 600 000 символов. Разделите документ.",
        { cause: e },
      );
    throw Error("Файл повреждён, защищён паролем или имеет неверный формат.", {
      cause: e,
    });
  }
  if (pages.join("").length > 600000)
    throw Error("Разделите документ на части до 600 000 символов.");
  status?.("Индексируем текст");
  if (status)
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
  const numbered = extension === "pdf" || !!slides;
  const chunks = pages.flatMap((p, i) => {
    const text = split(p.replace(/\r\n?/g, "\n"), numbered ? i + 1 : 0);
    const notes = slides?.[i].notes;
    return notes
      ? [...text, ...split(notes, i + 1).map((c) => ({ ...c, notes: true }))]
      : text;
  });
  if (!chunks.length && slides)
    throw Error(
      "В презентации нет доступного текста. Изображения не распознаются. Проверьте параметры PPTX или добавьте текстовую версию.",
    );
  if (!chunks.length)
    throw Error("Текст не найден. Для скана понадобится распознавание.");
  return {
    id: crypto.randomUUID(),
    name,
    ...(slides ? { slides } : { content: pages.join("\n") }),
    pages: numbered ? pages.length : 0,
    chunks,
    active: true,
  };
}
