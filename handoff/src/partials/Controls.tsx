import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  CaretDown,
  Check,
  Sidebar,
  SidebarSimple,
} from "@phosphor-icons/react";
const initial = { left: 300, right: 308, hideLeft: false, hideRight: false };
type Layout = typeof initial;
const key = "opora.panels.2";
function read(): Layout {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      value &&
      ["left", "right"].every((k) => Number.isFinite(value[k])) &&
      typeof value.hideLeft === "boolean" &&
      typeof value.hideRight === "boolean"
    )
      return value;
  } catch {
    /* invalid settings */
  }
  return initial;
}
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(n, max));
export function useLayout() {
  const [layout, set] = useState(read),
    [width, measure] = useState(innerWidth);
  const drag = useRef<{ start: number; size: number; id: number } | undefined>(
    undefined,
  );
  useEffect(() => {
    const resize = () => measure(innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    const save = () => localStorage.setItem(key, JSON.stringify(layout));
    const timer = setTimeout(save, 60);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      if (!drag.current) save();
      window.removeEventListener("pagehide", save);
    };
  }, [layout]);
  const space = Math.max(510, width - 464);
  const left = layout.hideLeft
    ? 0
    : clamp(
        layout.left,
        244,
        Math.min(460, space - (layout.hideRight ? 0 : 262)),
      );
  const right = layout.hideRight
    ? 0
    : clamp(layout.right, 262, Math.min(480, space - left));
  function divider(side: "left" | "right") {
    const first = side === "left",
      size = first ? left : right,
      dir = first ? 1 : -1;
    const min = first ? 244 : 262,
      max = Math.min(first ? 460 : 480, space - (first ? right : left));
    if (!size) return null;
    const adjust = (n: number) =>
      set((v) => ({ ...v, [side]: clamp(n, min, max) }));
    return (
      <div
        role="separator"
        aria-label={first ? "Ширина источников" : "Ширина студии"}
        aria-orientation="vertical"
        aria-valuenow={size}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        className={"split " + side}
        title="Перетащите или используйте стрелки. Двойной щелчок или Enter возвращает стандартную ширину"
        onDoubleClick={() => adjust(initial[side])}
        onKeyDown={(e) => {
          const target = (
            {
              ArrowLeft: size - dir * 16,
              ArrowRight: size + dir * 16,
              Home: min,
              End: max,
              Enter: initial[side],
            } as Record<string, number>
          )[e.key];
          if (target !== undefined) {
            e.preventDefault();
            adjust(target);
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { start: e.clientX, size, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d?.id === e.pointerId)
            adjust(Math.round(d.size + (e.clientX - d.start) * dir));
        }}
        onLostPointerCapture={() => (drag.current = undefined)}
      />
    );
  }
  function toggle(first: boolean) {
    const hide = first ? "hideLeft" : "hideRight",
      label = first ? "Панель источников" : "Панель студии";
    return (
      <button
        className="icon collapse"
        aria-label={label}
        title={
          (layout[hide] ? "Открыть" : "Свернуть") +
          (first ? " источники" : " студию")
        }
        aria-expanded={!layout[hide]}
        onClick={() => set({ ...layout, [hide]: !layout[hide] })}
      >
        {first ? <Sidebar /> : <SidebarSimple mirrored />}
      </button>
    );
  }
  return {
    divider,
    toggle,
    style: { "--left": left + "px", "--right": right + "px" } as CSSProperties,
    classes: (left ? "" : " noLeft") + (right ? "" : " noRight"),
  };
}

export function Choice<T extends string>({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  change: (v: T) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null),
    list = useRef<HTMLDivElement>(null);
  const [index, point] = useState(-1),
    selected = options.findIndex((o) => o[0] === value);
  const [pos, position] = useState<CSSProperties>({});
  const expanded = index >= 0;
  function close() {
    point(-1);
    ref.current?.focus();
  }
  useEffect(() => {
    if (!expanded) return;
    const outside = (e: Event) => {
      if (
        !ref.current?.contains(e.target as Node) &&
        !list.current?.contains(e.target as Node)
      )
        point(-1);
    };
    const place = () => {
      const r = ref.current!.getBoundingClientRect(),
        width = Math.min(innerWidth - 24, Math.max(230, r.width)),
        above = r.top > innerHeight - r.bottom;
      position({
        left: clamp(r.left, 12, innerWidth - width - 12),
        width,
        ...(above
          ? { bottom: innerHeight - r.top + 6 }
          : { top: r.bottom + 6 }),
        maxHeight: (above ? r.top : innerHeight - r.bottom) - 16,
      });
    };
    place();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [expanded]);
  useEffect(() => {
    if (index >= 0)
      list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index, pos]);
  return (
    <div className="choice">
      <button
        type="button"
        className="picker"
        ref={ref}
        aria-label={label}
        title={label}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={expanded ? label.replaceAll(" ", "-") : undefined}
        aria-activedescendant={
          expanded ? label.replaceAll(" ", "-") + index : undefined
        }
        onClick={() => point(expanded ? -1 : selected)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !expanded) return;
          if (e.key === "Tab") {
            point(-1);
            return;
          }
          if (
            ![
              "ArrowUp",
              "ArrowDown",
              "Enter",
              " ",
              "Home",
              "End",
              "Escape",
            ].includes(e.key)
          )
            return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") close();
          else if (!expanded) point(selected);
          else if (e.key === "Enter" || e.key === " ") {
            change(options[index][0]);
            close();
          } else
            point(
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? options.length - 1
                  : (index + (e.key === "ArrowUp" ? -1 : 1) + options.length) %
                    options.length,
            );
        }}
      >
        <span>{options[selected][1]}</span>
        <CaretDown />
      </button>
      {expanded && (
        <div
          className="menu"
          id={label.replaceAll(" ", "-")}
          role="listbox"
          aria-label={label}
          style={pos}
          ref={list}
        >
          {options.map(([v, title], i) => (
            <div
              id={label.replaceAll(" ", "-") + i}
              key={v}
              role="option"
              aria-selected={value === v}
              className={index === i ? "highlight" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                change(v);
                close();
              }}
            >
              {title}
              {v === value && <Check />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
