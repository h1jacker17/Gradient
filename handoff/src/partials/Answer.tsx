import Markdown from "react-markdown";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Citation, type Open } from "./UI";
import type { Book, Point } from "../search";

export default function Answer({
  point,
  book,
  open,
}: {
  point: Point;
  book: Book;
  open: Open;
}) {
  return (
    <div className="answer">
      {point.title && <h3>{point.title}</h3>}
      <Markdown
        skipHtml
        disallowedElements={["img", "a"]}
        unwrapDisallowed
        remarkPlugins={[math]}
        rehypePlugins={[[katex, { trust: false, maxExpand: 150, maxSize: 8 }]]}
      >
        {point.text}
      </Markdown>
      <Citation point={point} book={book} open={open} />
    </div>
  );
}
