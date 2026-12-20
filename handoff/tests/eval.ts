import { requestStudy, search } from "../src/search";
import { cases, corpus } from "./corpus";
for (const [q, n, stem] of cases) {
  const rank = search(corpus, q).findIndex((p) => p.page === n) + 1;
  const report = { q, expected: n, rank };
  if (!process.env.STUDY_URL) {
    console.log(report);
    continue;
  }
  try {
    const { points } = await requestStudy(
      corpus,
      "ask",
      q,
      "",
      process.env.STUDY_URL,
    );
    const matched = n
      ? points.some(
          (p) => p.ref.page === n && p.text.toLowerCase().includes(stem),
        )
      : points.length === 0;
    console.log(
      JSON.stringify({
        ...report,
        matched,
        answers: points.map((p) => [p.ref.page, p.text]),
      }),
    );
  } catch (e) {
    console.log(JSON.stringify({ ...report, error: String(e) }));
  }
  await new Promise((resolve) => setTimeout(resolve, 11000));
}
