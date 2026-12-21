import { unzipSync } from "fflate";
import type { Slide } from "./search";

export type PresentationOptions = { notes?: boolean; hidden?: boolean };
const main = "ppt/presentation.xml";
const parts =
  /^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/_rels\/[^/]+\.xml\.rels|(?:slides|charts|diagrams|notesSlides)\/[^/]+\.xml)$/i;
const elements = (node: Element, name: string) =>
  Array.from(node.getElementsByTagNameNS("*", name));

function readPackage(bytes: Uint8Array, notes: boolean) {
  let total = 0,
    entries = 0;
  const included = new Set<string>();
  if (bytes[0] !== 80 || bytes[1] !== 75) throw Error();
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (++entries > 10000) throw new RangeError();
      if (!parts.test(name) || (!notes && name.startsWith("ppt/notesSlides/")))
        return false;
      if (included.has(name)) throw Error();
      included.add(name);
      total += originalSize;
      if (originalSize > 4000000 || total > 24000000 || included.size > 1600)
        throw new RangeError();
      return true;
    },
  });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  // Bound work even if many relationships reference the same large part.
  let processed = 0;
  function xml(path: string, root: string) {
    const data = files[path];
    if (!data) throw Error();
    if ((processed += data.length) > 32000000) throw new RangeError();
    const text = decoder.decode(data);
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error();
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (
      doc.documentElement.localName !== root ||
      doc.querySelector("parsererror")
    )
      throw Error();
    return doc.documentElement;
  }
  function relations(path: string) {
    const base = path.slice(0, path.lastIndexOf("/") + 1);
    const relPath = base + "_rels/" + path.slice(base.length) + ".rels";
    const refs = new Map<string, { kind: string; path: string }>();
    if (!files[relPath]) return refs;
    for (const r of elements(xml(relPath, "Relationships"), "Relationship")) {
      const id = r.getAttribute("Id"),
        target = r.getAttribute("Target");
      const kind = r.getAttribute("Type")?.split("/").pop();
      if (
        !id ||
        !target ||
        !kind ||
        r.getAttribute("TargetMode") === "External"
      )
        continue;
      if (!["slide", "notesSlide", "chart", "diagramData"].includes(kind))
        continue;
      if (/[:\\?#]|^\/\//.test(target) || refs.has(id)) throw Error();
      // Package-relative names only. Never fetch linked files or open embedded objects.
      const stack = target.startsWith("/") ? [] : base.slice(0, -1).split("/");
      for (const part of target.split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") {
          if (!stack.pop()) throw Error();
        } else stack.push(part);
      }
      const resolved = stack.join("/");
      if (!parts.test(resolved)) throw Error();
      refs.set(id, { kind, path: resolved });
    }
    return refs;
  }
  return { xml, relations };
}

function paragraphs(root: Element) {
  return elements(root, "p")
    .map((p) =>
      Array.from(p.getElementsByTagNameNS("*", "*"))
        .map((el) => {
          if (el.localName === "t") return el.textContent;
          if (el.localName === "br") return "\n";
          if (el.localName === "tab") return "\t";
          return "";
        })
        .join("")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
}

function slideText(root: Element, notes = false) {
  const blocks: string[] = [];
  const tree = elements(root, "spTree")[0];
  if (!tree) throw Error();
  for (const shape of Array.from(tree.getElementsByTagNameNS("*", "*"))) {
    if (shape.localName === "sp" || shape.localName === "cxnSp") {
      const type = elements(shape, "ph")[0]?.getAttribute("type");
      if (type && ["sldNum", "dt", "hdr", "ftr", "sldImg"].includes(type))
        continue;
      if (notes && type && type !== "body") continue;
      const body = Array.from(shape.children).find(
        (c) => c.localName === "txBody",
      );
      if (body) blocks.push(paragraphs(body));
    } else if (shape.localName === "tr") {
      const row = Array.from(shape.children)
        .filter((c) => c.localName === "tc")
        .map((c) => paragraphs(c).replaceAll("\n", " "));
      if (row.some(Boolean)) blocks.push(row.join(" | "));
    }
  }
  return blocks.filter(Boolean).join("\n");
}

// Extract cached series values with their category, never an embedded workbook.
function chartText(root: Element) {
  const lines = elements(root, "title").map((t) => paragraphs(t));
  for (const series of elements(root, "ser")) {
    const points = (name: string) => {
      const node = elements(series, name)[0];
      const values = new Map<string, string>();
      if (node)
        for (const p of elements(node, "pt")) {
          const value = elements(p, "v")[0]?.textContent?.trim();
          if (value)
            values.set(p.getAttribute("idx") ?? String(values.size), value);
        }
      return values;
    };
    const title = elements(series, "tx")[0];
    if (title)
      lines.push(elements(title, "v")[0]?.textContent || paragraphs(title));
    const cats = points("cat"),
      vals = points("val");
    for (const [key, val] of vals)
      lines.push(cats.has(key) ? cats.get(key) + " — " + val : val);
  }
  return lines.filter(Boolean).join("\n");
}

export async function presentation(
  file: File,
  options: PresentationOptions,
  status?: (s: string) => void,
) {
  const { xml, relations } = readPackage(
    new Uint8Array(await file.arrayBuffer()),
    !!options.notes,
  );
  const list = elements(xml(main, "presentation"), "sldIdLst")[0];
  if (!list) throw Error();
  const order = Array.from(list.children).filter(
    (el) => el.localName === "sldId",
  );
  if (!order.length) throw Error();
  if (order.length > 250) throw new RangeError();
  const refs = relations(main);
  const slides: Slide[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const item of order) {
    // r:id is a relationship, while the unqualified id is a numeric editing ID.
    const rid = Array.from(item.attributes).find(
      (a) => a.localName === "id" && a.namespaceURI,
    )?.value;
    const rel = refs.get(rid ?? "");
    if (!rel || rel.kind !== "slide" || seen.has(rel.path)) throw Error();
    seen.add(rel.path);
    status?.("Читаем слайд " + (slides.length + 1) + " из " + order.length);
    if (slides.length && slides.length % 12 === 0)
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
    const slide = xml(rel.path, "sld");
    const hidden = /^(0|false|off)$/i.test(slide.getAttribute("show") ?? "");
    if (hidden && !options.hidden) {
      slides.push({ text: "", hidden: true });
      continue;
    }
    const blocks = [slideText(slide)];
    let notes = "";
    const linked = relations(rel.path);
    for (const part of linked.values()) {
      if (part.kind === "notesSlide" && options.notes)
        notes = slideText(xml(part.path, "notes"), true);
      if (part.kind === "chart" || part.kind === "diagramData") {
        const tag = part.kind === "chart" ? "chart" : "relIds";
        const attr = part.kind === "chart" ? "id" : "dm";
        const used = elements(slide, tag).some((el) =>
          Array.from(el.attributes).some(
            (a) => a.localName === attr && linked.get(a.value) === part,
          ),
        );
        if (used)
          blocks.push(
            part.kind === "chart"
              ? chartText(xml(part.path, "chartSpace"))
              : paragraphs(xml(part.path, "dataModel")),
          );
      }
    }
    const text = blocks.filter(Boolean).join("\n");
    total += text.length + notes.length;
    if (total > 600000) throw new RangeError();
    slides.push({ text, notes: notes || undefined, hidden });
  }
  return slides;
}
