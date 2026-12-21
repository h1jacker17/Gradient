import { useEffect, useRef, useState } from "react";
import { Microphone, SpeakerHigh, Stop } from "@phosphor-icons/react";
type Recognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult:
    | ((e: {
        results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognizer;
  webkitSpeechRecognition?: new () => Recognizer;
};
const speechWindow = window as SpeechWindow;
const Recognition =
  speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
const synthesis = window.speechSynthesis;
export function Voice({
  question,
  answer,
  write,
  busy,
  record,
}: {
  question: string;
  answer: string;
  write: (t: string) => void;
  busy: boolean;
  record: (state: boolean) => void;
}) {
  const active = useRef<Recognizer | null>(null);
  const [spoken, speak] = useState(false),
    [rate, speed] = useState(1),
    [error, fail] = useState(""),
    [live, status] = useState("");
  useEffect(
    () => () => {
      const r = active.current;
      if (r) {
        r.onend = r.onresult = r.onerror = null;
        r.abort();
      }
      synthesis?.cancel();
    },
    [],
  );
  function listen() {
    if (!Recognition) return;
    if (active.current) {
      active.current.stop();
      return;
    }
    synthesis?.cancel();
    speak(false);
    fail("");
    const r = new Recognition();
    r.lang = "ru-RU";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      const results = Array.from(e.results);
      const recognized = [
        answer,
        ...results.filter((x) => x.isFinal).map((x) => x[0].transcript),
      ]
        .join(" ")
        .trim();
      if (recognized.length > 2800) {
        fail("Достигнут лимит в 2800 символов. Сократите ответ.");
        r.stop();
      }
      write(recognized.slice(0, 2800));
      status(
        results
          .filter((x) => !x.isFinal)
          .map((x) => x[0].transcript)
          .join(" "),
      );
    };
    r.onerror = (e) =>
      fail(
        (
          {
            "not-allowed":
              "Доступ к микрофону запрещён. Разрешите его в браузере или введите текст.",
            "service-not-allowed":
              "Браузер запретил распознавание. Введите ответ вручную.",
            "no-speech": "Речь не обнаружена. Попробуйте ещё раз.",
            "audio-capture": "Микрофон недоступен.",
            network: "Служба распознавания недоступна. Проверьте подключение.",
          } as Record<string, string>
        )[e.error] ?? "Не удалось распознать речь. Ответьте текстом.",
      );
    r.onend = () => {
      active.current = null;
      record(false);
      status("");
    };
    try {
      r.start();
      active.current = r;
      record(true);
    } catch {
      fail("Не удалось запустить микрофон. Проверьте разрешения.");
    }
  }
  function read() {
    if (!synthesis) return;
    synthesis.cancel();
    if (spoken) {
      speak(false);
      return;
    }
    const sentence = new SpeechSynthesisUtterance(question);
    sentence.lang = "ru-RU";
    sentence.rate = rate;
    sentence.voice =
      synthesis
        .getVoices()
        .find((v) => v.lang.toLowerCase().startsWith("ru")) ?? null;
    sentence.onend = () => speak(false);
    sentence.onerror = (e) => {
      speak(false);
      if (!["canceled", "interrupted"].includes(e.error))
        fail("Озвучивание недоступно. Проверьте русскую озвучку браузера.");
    };
    fail("");
    speak(true);
    synthesis.speak(sentence);
  }
  return (
    <div className="voice">
      <small>
        Голос включается вручную. Браузер может передавать речь внешнему сервису
        распознавания. Опора не сохраняет аудио. После остановки проверьте текст
        перед отправкой.
      </small>
      <div className="row wrap">
        {synthesis ? (
          <>
            <button type="button" disabled={busy} onClick={read}>
              {spoken ? <Stop /> : <SpeakerHigh />}
              {spoken ? "Остановить озвучивание" : "Прослушать вопрос"}
            </button>
            <label>
              Темп {rate}×{" "}
              <input
                aria-label="Темп речи"
                type="range"
                min=".6"
                max="1.6"
                step=".1"
                value={rate}
                onChange={(e) => speed(Number(e.target.value))}
              />
            </label>
          </>
        ) : (
          <small>Озвучивание недоступно.</small>
        )}
        {Recognition ? (
          <button type="button" onClick={listen} aria-pressed={busy}>
            {busy ? <Stop /> : <Microphone />}
            {busy ? "Остановить запись" : "Ответить голосом"}
          </button>
        ) : (
          <small>
            Этот браузер не поддерживает распознавание. Ответьте текстом.
          </small>
        )}
      </div>
      {busy && <p role="status">Идёт запись… {live}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
