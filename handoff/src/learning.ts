import type { Attempt, Book, Entry, Plan, Point } from "./search";
export const titles = {
  cards: "Карточки",
  quiz: "Тест",
  summary: "Конспект",
  exam: "Экзаменатор",
  defense: "Симуляция защиты",
  grade: "Разбор ответа",
  ask: "Чат",
  teach: "Объяснение",
  map: "Карта знаний",
};
export function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function plus(day: string, n: number) {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export function dayCount(start: string, end: string) {
  return Math.max(
    1,
    Math.round((Date.parse(end) - Date.parse(start)) / 86400000),
  );
}
export function currentMap(b: Book) {
  const active = b.sources.filter((s) => s.active);
  return b.entries.findLast(
    (e) =>
      e.mode === "map" &&
      e.points.length &&
      e.sources.length === active.length &&
      active.every((s) => e.sources.includes(s.id)),
  );
}
export function topicKey(p: Point) {
  return [p.ref.id, p.ref.page, p.quote, p.title].join("|");
}
export function attempt(
  e: Entry,
  i: number,
  value: number,
  time?: number,
): Attempt {
  const p = e.points[i];
  return {
    kind: e.mode === "grade" ? "grade" : e.mode === "quiz" ? "quiz" : "cards",
    label: e.mode === "grade" ? e.question : p.title,
    source: p.ref.id,
    page: p.ref.page,
    quote: p.quote,
    score: e.mode === "quiz" ? Number(p.correct === value) : value,
    time,
    topic: e.topic,
    entry: e.id,
  };
}
export function history(b: Book) {
  if (b.attempts) return b.attempts;
  return b.entries.flatMap((e) => {
    if (e.mode === "grade" && e.points[0]?.verdict)
      return [
        attempt(
          e,
          0,
          e.points[0].verdict === "верно"
            ? 1
            : e.points[0].verdict === "частично"
              ? 0.5
              : 0,
          e.created,
        ),
      ];
    if (e.mode === "quiz" || e.mode === "cards")
      return Object.entries(e.marks)
        .filter(([i]) => e.points[+i])
        .map(([i, v]) => attempt(e, +i, v));
    return [];
  });
}
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
export function readiness(points: Point[], events: Attempt[]) {
  const topics = points.map((p) => ({
    p,
    key: topicKey(p),
    events: [] as Attempt[],
  }));
  for (const event of events) {
    const exact = topics.find((t) => t.key === event.topic);
    if (exact) {
      exact.events.push(event);
      continue;
    }
    const linked = topics.filter(
      ({ p }) =>
        p.ref.id === event.source &&
        p.ref.page === event.page &&
        (norm(p.quote).includes(norm(event.quote)) ||
          norm(event.quote).includes(norm(p.quote))),
    );
    if (linked.length === 1) linked[0].events.push(event);
  }
  const results = topics.map((t) => {
    const checked = t.events.filter((e) => e.kind !== "cards");
    const latest = ["quiz", "grade"]
      .map((k) => checked.findLast((e) => e.kind === k))
      .filter((e): e is Attempt => !!e);
    const score = latest.length
      ? latest.reduce((sum, e) => sum + e.score, 0) / latest.length
      : undefined;
    const recovered = score === 1 && checked.some((e) => e.score < 1);
    return {
      ...t,
      score,
      recovered,
      status:
        score === undefined
          ? "Не проверено"
          : score === 1
            ? recovered
              ? "Исправлено"
              : "Освоено"
            : "Повторить",
    };
  });
  const tested = results.filter((t) => t.score !== undefined);
  return {
    topics: results,
    tested: tested.length,
    studied: results.filter((t) => t.events.length).length,
    score: tested.length
      ? Math.round(
          (100 * tested.reduce((n, t) => n + t.score!, 0)) / points.length,
        )
      : null,
  };
}
export function makePlan(
  map: Entry,
  exam: Pick<Plan, "title" | "date" | "questions" | "minutes">,
  events: Attempt[],
  previous?: Plan,
  today = dateKey(),
): Plan {
  const days = dayCount(today, exam.date),
    slots = Math.max(1, Math.floor(exam.minutes / 10));
  const topics = readiness(map.points, events).topics;
  const tasks: Plan["tasks"] = [];
  function add(title: string, index: number, id: string) {
    const key = id.startsWith("question:")
      ? id
      : topicKey(map.points[index]) + "#" + id;
    const old = previous?.tasks.find((t) => t.id === key && t.done);
    tasks.push({ title, index, id: key, day: old?.day || today, done: !!old });
  }
  const order = topics
    .map((t, i) => ({ i, topic: t.p.title, weak: t.status === "Повторить" }))
    .sort((a, b) => Number(b.weak) - Number(a.weak));
  for (const { i, topic, weak } of order)
    add(
      (weak ? "Разобрать ошибки и перечитать" : "Изучить") + " · " + topic,
      i,
      "read",
    );
  for (const { i, topic } of order)
    add("Повторить карточки · " + topic, i, "cards");
  for (const { i, topic } of order) add("Пройти тест · " + topic, i, "quiz");
  for (const q of new Set(
    exam.questions
      .split("\n")
      .map((q) => q.trim())
      .filter(Boolean),
  ))
    add("Ответить · " + q, 0, "question:" + q);
  for (const { i, topic } of order) add("Ответить устно · " + topic, i, "exam");
  for (const { i, topic, weak } of order)
    if (weak) add("Повторная проверка · " + topic, i, "retry");
  const open = tasks.filter((t) => !t.done);
  open.forEach((t, i) => {
    const offset = Math.max(
      Math.floor(i / slots),
      Math.round((i * (days - 1)) / Math.max(1, open.length - 1)),
    );
    t.day = plus(today, Math.min(days - 1, offset));
  });
  return { ...exam, tasks, sources: map.sources, mapId: map.id };
}
