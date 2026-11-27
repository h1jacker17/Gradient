# Работа с пакетом «Опора»

- Стек интерфейса — HTML, CSS, небольшие JS-модули для демо. Для HTML-шаблонов используется Jinja2. Локальный запуск — `python demo.py`. HTMX подключается вместе с серверными маршрутами, описанными в [README](README.md).
- Базовый шаблон — `partials/layout.html`. Один экран — один файл в `pages/`. Разметку компонентов и состояний меняйте в `partials/`, затем проверяйте обычные экраны и `states.html`. Оставляйте `#result-slot` постоянной целью подмены.
- Цвета, отступы, типографика и радиусы берите из `static/css/tokens.css` через `var(--…)`. Добавление токена обоснуйте ролью. У текстовых полей сохраняйте связи с `label`, у ссылок и кнопок — видимый фокус. Данные модели выводите как текст с экранированием Jinja2.
- Демопример хранится в `data/example.json`. Проверяйте полный путь до цитаты и PDF, четыре состояния и повтор после сбоя. Собственные файлы остаются локально.

## Команды проверки

Из `handoff/`:

```sh
python demo.py --check
node --check static/js/input.js
node --check static/js/result.js
node --check static/js/session.js
python demo.py
```

В Chrome проверьте ширины 390 и 1440 px, зум 200% и проход клавишами Tab, Shift+Tab, Enter, Space. Для Lighthouse Accessibility используйте DevTools или CLI:

```sh
npx lighthouse@13.6.0 http://127.0.0.1:8000/pages/input.html --only-categories=accessibility
npx lighthouse@13.6.0 http://127.0.0.1:8000/pages/input.html --only-categories=accessibility --preset=desktop
```

Повторите для `/pages/result.html?preview=success`, `/pages/source.html` и `/states.html`. Результаты и скриншоты фиксируйте в [qa.md](qa.md).
