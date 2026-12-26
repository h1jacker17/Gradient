export type Mode =
  | "ask"
  | "teach"
  | "summary"
  | "cards"
  | "quiz"
  | "exam"
  | "grade"
  | "map"
  | "defense";
export type Slide = { text: string; notes?: string; hidden?: boolean };
export type Chunk = {
  notes?: boolean;
  page: number;
  text: string;
  terms: string[];
};
export type Source = {
  id: string;
  name: string;
  pages: number;
  content?: string;
  slides?: Slide[];
  chunks: Chunk[];
  active: boolean;
};
export type Ref = { id: string; page: number; text: string; notes?: boolean };
export function citationLabel(source: Source, ref: Ref) {
  if (!ref.page) return source.name;
  return (
    source.name +
    (source.slides ? " · слайд " : " · с. ") +
    ref.page +
    (ref.notes ? " · заметки докладчика" : "")
  );
}
export type Point = {
  title: string;
  text: string;
  quote: string;
  ref: Ref;
  options?: string[];
  correct?: number;
  verdict?: string;
  followup?: string;
  group?: string;
  strengths?: string;
  gaps?: string;
  advice?: string;
};
export type Entry = {
  id: string;
  mode: Mode;
  question: string;
  answer: string;
  points: Point[];
  sources: string[];
  marks: Record<number, number>;
  created?: number;
  name?: string;
  focus?: Ref[];
  session?: string;
  step?: number;
  extra?: boolean;
  difficulty?: Difficulty;
  complete?: boolean;
  topic?: string;
};
export type Difficulty = "Базовый" | "Углублённый";
export type Attempt = {
  kind: "quiz" | "grade" | "cards";
  label: string;
  source: string;
  page: number;
  quote: string;
  score: number;
  time?: number;
  topic?: string;
  entry: string;
};
export type Plan = {
  title: string;
  date: string;
  minutes: number;
  questions: string;
  sources: string[];
  mapId: string;
  tasks: {
    id: string;
    day: string;
    title: string;
    index: number;
    done: boolean;
  }[];
};
export type Job = {
  mode: Mode;
  question: string;
  answer?: string;
  focus?: Ref[];
  count?: number;
  difficulty?: Difficulty;
  session?: string;
  step?: number;
  extra?: boolean;
  topic?: string;
  ids?: string[];
};
export type Book = {
  id: string;
  title: string;
  updated: number;
  sources: Source[];
  entries: Entry[];
  notes: string;
  questions?: string[];
  plan?: Plan;
  attempts?: Attempt[];
  sort?: "new" | "old" | "type";
};
const stop = new Set(
  "а и с в у из на о по не для что кто какая как какие какой чем чего это где или сколько когда почему нужно надо при его каковы такой такое об объясни расскажи мне документ материалах файле".split(
    " ",
  ),
);
export function tokens(text: string) {
  return (
    text
      .toLowerCase()
      .replaceAll("ё", "е")
      .match(/[\p{L}\d]+/gu) ?? []
  )
    .filter((w) => !stop.has(w))
    .map((w) =>
      w.length < 5
        ? w
        : w.replace(
            /(иями|ами|ого|ему|ыми|ая|ою|ов|ый|ые|ый|ой|ом|ам|ях|ах|ия|ий|ие|ию|ии|ую|ть|а|и|ы|у|е|о|я|ю|ь)$/u,
            "",
          ),
    );
}

export function split(text: string, page: number) {
  const chunks: Chunk[] = [];
  let remaining = text.trim();
  while (remaining) {
    let limit = Math.min(1050, remaining.length);
    if (remaining.length > limit) {
      const head = remaining.slice(0, limit);
      const boundary = Math.max(head.lastIndexOf(". "), head.lastIndexOf("\n"));
      if (boundary > 530) limit = boundary + 1;
      else if (head.lastIndexOf(" ") > 530) limit = head.lastIndexOf(" ");
    }
    const value = remaining.slice(0, limit).trim();
    chunks.push({ text: value, page, terms: tokens(value) });
    if (limit === remaining.length) break;
    remaining = remaining.slice(limit - 95).trim();
  }
  return chunks;
}

// An explicit slide request must not fall back to a different page or document.
function requestedSlides(question: string) {
  const numbers = new Set<number>();
  const pattern =
    /(?:^|[^\p{L}\d])(?:слайд(?:е|а|у|ом|ы|ах|ов)?|slides?)\s*(?:№|#|номер)?\s*(\d{1,4}(?:\s*(?:[-–—,]|по|и|and)\s*\d{1,4})*)(?!\d)/giu;
  for (const match of question.matchAll(pattern)) {
    for (const segment of match[1].split(/,|и|and/i)) {
      const range = segment.split(/[-–—]|по/i).map(Number);
      const start = range[0],
        end = range[1] ?? start;
      if (range.length > 2 || start < 1 || end > 250 || end < start)
        throw Error("Проверьте номер слайда или границы диапазона.");
      for (let i = start; i <= end; i++) numbers.add(i);
    }
  }
  for (const m of question.matchAll(
    /(?:^|[^\p{L}\d])(\d{1,3})(?:-?(?:м|й|го|му|ом|ый))?\s+слайд(?:е|а|у|ом)?(?!\p{L})/giu,
  ))
    numbers.add(Number(m[1]));
  return numbers;
}

export function search(
  sources: Source[],
  question: string,
  overview = false,
): Ref[] {
  const active = sources.filter((s) => s.active);
  const numbers =
    !overview && active.some((s) => s.slides)
      ? requestedSlides(question)
      : new Set<number>();
  const groups = active
    .map((s) =>
      s.chunks
        .filter((c) => !numbers.size || (s.slides && numbers.has(c.page)))
        .map((c) => ({ ...c, id: s.id })),
    )
    .filter((group) => group.length);
  if (numbers.size && !groups.length)
    throw Error(
      "На указанном слайде нет доступного текста. Проверьте номер и параметры загрузки PPTX.",
    );
  const all = groups.flat();
  if (!all.length) return [];
  const ref = ({ id, page, text, notes }: Ref) => ({
    id,
    page,
    text,
    ...(notes ? { notes: true } : {}),
  });
  function sample() {
    const count = Math.floor(10 / groups.length);
    return groups.flatMap((group) =>
      Array.from({ length: Math.min(count, group.length) }, (_, i) =>
        ref(
          group[
            Math.round(
              (i * (group.length - 1)) /
                Math.max(1, Math.min(count, group.length) - 1),
            )
          ],
        ),
      ),
    );
  }
  if (overview) return sample();
  const keys = [...new Set(tokens(question))].slice(0, 45);
  const average = all.reduce((n, c) => n + c.terms.length, 0) / all.length || 1;
  const counts = all.map((c) => {
    const freq = new Map<string, number>();
    for (const term of c.terms) freq.set(term, (freq.get(term) ?? 0) + 1);
    return freq;
  });
  const weights = keys.map((key) => {
    const docs = counts.filter((f) => f.has(key)).length;
    return Math.log(1 + (all.length - docs + 0.5) / (docs + 0.5));
  });
  const ranked = all
    .map((c, index) => {
      let score = 0;
      keys.forEach((key, i) => {
        const tf = counts[index].get(key) ?? 0;
        score +=
          (weights[i] * tf * 2.5) /
          (tf + 1.5 * (0.25 + (0.75 * c.terms.length) / average));
      });
      return { c, score };
    })
    .sort((a, b) => b.score - a.score);
  // Include neighbours for boundaries and short synonyms. The model can abstain.
  if (!ranked[0].score) return sample();
  if (numbers.size && all.length <= 10) return all.map(ref);
  const top = ranked
    .filter((x) => x.score > 0)
    .slice(0, 7)
    .map((x) => x.c);
  const nearby = top.flatMap((c) =>
    [all[all.indexOf(c) - 1], all[all.indexOf(c) + 1]].filter(
      (n) => n?.id === c.id,
    ),
  );
  return [...new Set([...top, ...nearby])].slice(0, 10).map(ref);
}

export async function requestStudy(
  sources: Source[],
  mode: Mode,
  question: string,
  answer = "",
  endpoint = "/api/study",
  job?: Job,
  signal?: AbortSignal,
): Promise<Entry> {
  const chosen = job?.ids
    ? sources
        .filter((s) => job.ids!.includes(s.id))
        .map((s) => ({ ...s, active: true }))
    : sources.filter((s) => s.active);
  const pinned =
    job?.focus?.filter((p) =>
      chosen.some(
        (s) =>
          s.id === p.id &&
          s.chunks.some((c) => c.text === p.text && c.page === p.page),
      ),
    ) ?? [];
  if (job?.focus?.length && !pinned.length)
    throw Error("Выберите исходный документ, чтобы продолжить.");
  const found = search(
    chosen,
    question,
    !question && !["ask", "teach", "grade"].includes(mode),
  );
  const passages = [
    ...pinned,
    ...found.filter((f) => !pinned.some((p) => p.text === f.text)),
  ].slice(0, 10);
  if (!passages.length) throw Error("Выберите источник.");
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        question,
        answer,
        count: job?.count,
        difficulty: job?.difficulty,
        passages: passages.map((p) => p.text),
      }),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(90000)])
        : AbortSignal.timeout(90000),
    });
  } catch {
    if (signal?.aborted) throw signal.reason;
    throw Error(
      "Сервер не отвечает. Проверьте подключение и повторите запрос.",
    );
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data.items))
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Не удалось получить ответ. Попробуйте позже.",
    );
  const points: Point[] = data.items.map(
    (item: Omit<Point, "ref"> & { source: number }) => {
      const ref = passages[item.source - 1];
      if (!ref || !ref.text.replace(/\s+/g, " ").includes(item.quote))
        throw Error("Цитату не удалось проверить.");
      return { ...item, ref };
    },
  );
  return {
    id: crypto.randomUUID(),
    mode,
    question,
    answer,
    points,
    sources: chosen.map((s) => s.id),
    created: Date.now(),
    focus: job?.focus,
    session: job?.session,
    step: job?.step,
    extra: job?.extra,
    difficulty: job?.difficulty,
    topic: job?.topic,
    marks: {},
  };
}
