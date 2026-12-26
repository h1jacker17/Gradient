import { useRef, useState, type ReactNode } from "react";
import gfm from "remark-gfm";
import Markdown from "react-markdown";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Citation, type Open } from "./UI";
import type { Book, Point } from "../search";

function Code({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null),
    [status, set] = useState("Копировать код");
  return (
    <div className="code">
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(ref.current!.innerText);
            set("Скопировано");
          } catch {
            set("Выделите код вручную");
          }
        }}
      >
        {status}
      </button>
      <pre ref={ref}>{children}</pre>
    </div>
  );
}
export default function Answer({
  point,
  index = 0,
  book,
  open,
}: {
  point: Point;
  index?: number;
  book: Book;
  open: Open;
}) {
  return (
    <div className="answer" data-point={index}>
      {point.title && <h3>{point.title}</h3>}
      <Markdown
        skipHtml
        disallowedElements={["img", "a"]}
        unwrapDisallowed
        components={{
          pre: Code,
          table: ({ children }) => (
            <div className="tableWrap">
              <table>{children}</table>
            </div>
          ),
        }}
        remarkPlugins={[math, gfm]}
        rehypePlugins={[[katex, { trust: false, maxExpand: 150, maxSize: 8 }]]}
      >
        {point.text}
      </Markdown>
      <Citation index={index} point={point} book={book} open={open} />
    </div>
  );
}
