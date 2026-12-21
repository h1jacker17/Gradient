<picture>
  <source media="(prefers-color-scheme: dark)" srcset="handoff/public/logo-dark.png">
  <img src="handoff/public/logo.png" width="216" alt="Опора">
</picture>

# От материалов до уверенного ответа

«Опора» помогает студенту разобраться в лекции, открыть подтверждение в оригинале и отрепетировать ответ. Соберите документы в блокнот, отметьте нужные источники и задайте вопрос. На основе тех же материалов можно подготовить карточки, пройти тест и составить план занятий.

**Опора 2.0** · [Публичный сайт](https://opora-gradient.onrender.com/). Сервис Render использует ветку `opora-v2`. Публикация обновлений запускается вручную после локальной проверки. [Резервная копия исходного кода](https://github.com/h1jacker17/Gradient/tree/backup-before-redesign).

[Запуск](#локальный-запуск) · [Руководство](docs/GUIDE.md) · [Архитектура](docs/ARCHITECTURE.md) · [Проверки](handoff/qa.md) · [Практики](#практические-работы)

![Вопрос о фотосинтезе и две проверяемые цитаты в рабочем пространстве](design/practice-3/result.png)

## Работа с материалами

- Блокноты с поиском, выбор нескольких PDF, PPTX, TXT, MD и DOCX. Документы и история хранятся в этом профиле браузера.
- [Презентации PowerPoint](docs/GUIDE.md#презентации-powerpoint) с поиском по слайдам и [подсветкой цитаты](screenshots/pptx.png). Заметки докладчика и скрытые слайды можно подключить отдельно.
- Вопросы по источникам и пошаговое объяснение. Ссылки открывают выдержки и исходные страницы. Markdown, таблицы, формулы и копирование кода.
- Выделите текст, чтобы запросить пример, получить простое объяснение, создать карточку, тест или сохранить выдержку.
- Меняйте ширину боковых панелей или скрывайте их. На узком экране доступны вкладки. Светлая и тёмная темы запоминаются.

[До и после](design/practice-3/iterations.md) · [Тёмная тема](design/practice-3/dark.png) · [Чат на телефоне](design/practice-3/mobile.png) · [Цитата на странице](design/practice-3/reader.png)

## Подготовка к экзамену

| Инструмент | Что можно сделать |
| --- | --- |
| [Карта знаний](screenshots/map.png) | Выбрать подтему, проверить связь с источником и перейти к практике. |
| [До экзамена](screenshots/plan.png) | Указать дату и время, распределить занятия, перенести невыполненное и повторить ошибки. |
| [Готовность](screenshots/ready.png) | Посмотреть охват тем, результаты и объяснение показателя. |
| [Экзамен](screenshots/exam.png) и [защита](screenshots/speech.png) | Настроить вопросы, прослушать их, проверить текст ответа и получить [отчёт](screenshots/report.png). |
| Студия | Сохранить [конспект](screenshots/summary.png), [карточки](screenshots/cards.png), [тест](screenshots/quiz.png), [объяснение](screenshots/teach.png) и заметки. |

## Архитектура и RAG

```mermaid
flowchart LR
  A[Файл в браузере] --> B[Текст и страницы]
  B --> C[(IndexedDB)]
  C --> D[BM25 или обзор]
  Q[Вопрос] --> D
  D -->|До 10 фрагментов| E[FastAPI]
  E --> F[Gemini]
  F --> G[Проверка полей и цитат]
  G --> H[Ответ в React]
  H -->|Номер фрагмента| C
```

Браузер связывает каждый фрагмент с файлом и страницей. Для вопроса он ранжирует отрывки, для обзорных заданий берёт равномерную выборку. Сервер отправляет текст в Gemini и сверяет возвращённые цитаты. Клиент проверяет их ещё раз и открывает оригинал. Дословное совпадение не доказывает правильность вывода.

Клиент использует React, TypeScript, Vite, PDF.js, fflate, IndexedDB, Onest и Phosphor. Сервер использует Python, FastAPI, Pydantic, HTTPX и Gemini 3.1 Flash Lite. Контейнер собирается из [Dockerfile](Dockerfile).

## Локальный запуск

Нужны Node.js 24 и Python 3.13. Команды для PowerShell из корня Gradient.

```powershell
git switch opora-v2
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

Для отдельной установки скопируйте [.env.example](.env.example) в локальный `.env` и заполните `GEMINI_API_KEY`. В существующей рабочей папке команды скрипт также поддерживает соседние `../Project/.env` и `../.venv`.

```powershell
.\preview.ps1
```

Откройте [локальную Опору](http://127.0.0.1:8092/) и [проверку сервера](http://127.0.0.1:8092/health). Команда собирает `handoff/dist-v2` и слушает только loopback. Для остановки запущенного из консоли сервера нажмите Ctrl+C. При ручном запуске установите пакеты через `npm ci` в handoff, выполните `npm run build` и из корня запустите `python -m uvicorn app.main:app --host 127.0.0.1 --port 8092` с локальным `.env`.

**Данные.** В новой версии при первом открытии на том же адресе браузер один раз копирует старые данные в другую базу. Новые изменения не переходят в прежнюю. Другой порт или домен откроет отдельную библиотеку. Очистка данных сайта удаляет локальные копии. [Как вернуться к прежней сборке](docs/ARCHITECTURE.md#возврат-к-предыдущей-версии).

## Проверки

```powershell
.\.venv\Scripts\python.exe -m pytest -q
Set-Location handoff
npm test
npm run lint
npm run build -- --outDir dist-v2
$env:OPORA_URL = 'http://127.0.0.1:8092'
npm run e2e
```

Playwright использует установленный Chrome. Для реальных запросов задайте `$env:LIVE='1'` при запуске app.spec.ts и pdf.spec.ts. Для проверки на [презентации первой практики](design/practice-1/slides.pptx) задайте `$env:LIVE_PPTX='1'` и выполните `npm run e2e -- tests/pptx.spec.ts`. Для studio.spec.ts задайте `$env:LIVE_STUDIO='1'`. Учитывайте квоту, не запускайте все генерации подряд. [Протокол и ограничения](handoff/qa.md).

## Практические работы

[Сверка с заданиями преподавателя](docs/IMPLEMENTATION_PLAN.md) · [Сценарий показа](docs/GUIDE.md#пробное-занятие) · [Учебный PDF](design/practice-3/botany.pdf)

| Работа | Материалы | Отчёт |
| --- | --- | --- |
| 1. UX конкурентов | [Сравнение](design/practice-1/README.md) · [PPTX](design/practice-1/slides.pptx) · [Слайды PDF](design/practice-1/slides.pdf) | [DOCX](design/practice-1/report.docx) · [PDF](design/practice-1/report.pdf) |
| 2. Бриф | [Аудитория и сценарий](design/practice-2/README.md) | [DOCX](design/practice-2/report.docx) · [PDF](design/practice-2/report.pdf) |
| 3. Концепция | [Журнал правок](design/practice-3/iterations.md) | [DOCX](design/practice-3/report.docx) · [PDF](design/practice-3/report.pdf) |
| 4. Дизайн-система | [Токены и состояния](design/practice-4/DESIGN.md) | [DOCX](design/practice-4/report.docx) · [PDF](design/practice-4/report.pdf) |
| 5. Хэндофф | [Пакет передачи](handoff/README.md) · [QA](handoff/qa.md) | [DOCX](handoff/report.docx) · [PDF](handoff/report.pdf) |

## Итоговая защита

[Материалы защиты](presentation/) · [Презентация PPTX](presentation/Gradient_Опора_Защита.pptx) · [Презентация PDF](presentation/Gradient_Опора_Защита.pdf) · [Речь Романа и Ивана](presentation/Речь_Роман_Иван.docx) · [Сценарий демонстрации](presentation/Сценарий_демонстрации.md)

Десять слайдов, выступление на 6 минут 20 секунд и живой показ на 2 минуты 35 секунд. В последнем слайде QR-коды репозитория и публичного приложения.

## Команда Gradient

Донской государственный технический университет · Т.МО31 · «Разработка интерфейсов»

Михайлов Роман и Самсоненко Иван.
