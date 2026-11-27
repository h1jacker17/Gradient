import { byId, example, readSession, writeSession } from './session.js';

const slot = byId('result-slot');
let request = readSession('request');
const batchSize = 40;

function normalizeQuestion(text) {
  return text.trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ').replace(/[?!.]+$/, '');
}

function demoResponse() {
  if (request.mode === 'unavailable' && request.attempt === 1) return { state: 'error' };
  if (request.mode === 'large') return {
    state: 'success',
    title: 'Большой список',
    summary: 'Тысяча демонстрационных строк для проверки списка.',
    items: Array.from({ length: 1000 }, (_, index) =>
      'Фрагмент ' + (index + 1) + ' · ' + example.answer.items[index % example.answer.items.length]),
    stress: true,
  };
  if (request.mode === 'long') return {
    state: 'success',
    title: 'Длинный ответ',
    summary: ('Этот учебный абзац показывает, как переносится длинный демонстрационный ответ. ' +
      'Полный текст остаётся доступным при чтении. ').repeat(4).trim(),
    items: ['Демонстрационная строка с непрерывным текстом:', 'ДлинноеСловоДляПроверкиПереноса'.repeat(8)],
    stress: true,
  };
  return normalizeQuestion(request.question) === normalizeQuestion(example.question)
    ? { state: 'success', ...example.answer } : { state: 'empty' };
}

function renderStressResult(response) {
  byId('answer-title').textContent = response.title;
  byId('answer-caption').textContent = 'Демонстрационные данные · стресс-тест';
  byId('answer-summary').textContent = response.summary;
  byId('answer-summary').hidden = false;
  byId('answer-source').hidden = true;
  const list = byId('answer-items');
  list.replaceChildren();
  const count = byId('answer-count');
  const more = byId('more-answers');
  const paginated = response.items.length > batchSize;
  count.hidden = !paginated;
  byId('answer-more').hidden = !paginated;

  function appendRows(shouldFocus) {
    const rows = document.createDocumentFragment();
    const start = list.childElementCount;
    for (const text of response.items.slice(start, start + batchSize)) {
      const row = document.createElement('li');
      row.textContent = text;
      rows.append(row);
    }
    const firstNewRow = rows.firstElementChild;
    list.append(rows);
    count.textContent = 'Показано ' + list.childElementCount + ' из ' + response.items.length;
    more.hidden = list.childElementCount === response.items.length;
    if (shouldFocus && firstNewRow) {
      firstNewRow.tabIndex = -1;
      firstNewRow.focus();
    }
  }

  appendRows(false);
  more.addEventListener('click', () => appendRows(true));
}

function show(state, response, moveFocus = true) {
  slot.replaceChildren(byId('fragment-' + state).content.cloneNode(true));
  if (state === 'empty' && request) {
    byId('empty-title').textContent = 'Ответ не найден';
    byId('empty-description').textContent = 'Для демо подготовлен ответ о составе отчёта. Уточните вопрос по материалу.';
    byId('empty-action').querySelector('span').textContent = 'Уточнить вопрос';
  }
  if (state === 'success' && response?.stress) renderStressResult(response);
  if (moveFocus) {
    const focusTarget = location.hash === '#verify-source' && state === 'success' && !response?.stress
      ? byId('verify-source') : slot.querySelector('.state-heading');
    focusTarget.focus();
  }
}

function run() {
  show('loading');
  window.setTimeout(() => {
    const response = demoResponse();
    const keepsFocus = slot.contains(document.activeElement) || document.activeElement === document.body;
    request.state = response.state;
    writeSession('request', request);
    show(response.state, response, keepsFocus);
  }, 1050);
}

slot.addEventListener('submit', event => {
  if (!event.target.matches('[data-retry]') || !request) return;
  event.preventDefault();
  if (request.state === 'loading') return;
  request.attempt += 1;
  request.state = 'loading';
  writeSession('request', request);
  run();
});

if (request) {
  byId('asked-question').textContent = request.question;
  byId('asked-file').textContent = request.file_name;
  byId('result-request').hidden = false;
  if (request.state === 'loading') run();
  else show(request.state, demoResponse());
}
