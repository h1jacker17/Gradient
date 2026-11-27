const exampleQuestion = 'Какие разделы нужно включить в отчёт по первой практике?';
const sections = [
  'Пользователь и задача',
  'Основной сценарий',
  'Результат модели',
  'Ошибки и пустые состояния',
  'Бренд',
  'Выводы',
];
const demo = new URLSearchParams(location.search).get('demo');
const exampleFile = demo === 'long'
  ? 'МатериалыПервойПрактикиРазработкаИнтерфейсов'.repeat(3) + '.pdf'
  : 'lec01.pdf';

const byId = id => document.getElementById(id);
const views = document.querySelectorAll('main > section');
const panels = document.querySelectorAll('[data-result-state]');
const form = byId('question-form');
const question = byId('question');
const material = byId('material');
const upload = byId('upload');
const ask = byId('ask');
const answerItems = byId('answer-items');
const moreAnswers = byId('more-answers');
const batchSize = 40;

let activeView = 'input';
let resultState = 'empty';
let isExample = false;
let busy = false;
let failNext = demo === 'unavailable';
let request;
let answerRows = [];

function focusResult() {
  byId(resultState === 'success' ? 'answer-title' : resultState + '-title').focus();
}

function showView(name, focusTarget) {
  activeView = name;
  for (const view of views) view.hidden = view.id !== name + '-view';
  if (name === 'result') byId('open-results').setAttribute('aria-current', 'page');
  else byId('open-results').removeAttribute('aria-current');
  window.scrollTo(0, 0);
  if (focusTarget) focusTarget.focus();
  else if (name === 'result') focusResult();
  else byId(name === 'input' ? 'input-title' : 'document-title').focus();
}

function showResult(state) {
  const previousPanelHadFocus = document.activeElement.closest('[data-result-state]');
  resultState = state;
  for (const panel of panels) panel.hidden = panel.dataset.resultState !== state;
  if (activeView === 'result' && (previousPanelHadFocus || document.activeElement === document.body)) {
    focusResult();
  }
}

function showNotice(text = '', kind = 'error') {
  const notice = byId('form-error');
  notice.dataset.kind = kind;
  notice.textContent = text;
}

function setBusy(value) {
  busy = value;
  ask.disabled = value;
  ask.setAttribute('aria-busy', String(value));
  ask.querySelector('.spinner').hidden = !value;
  byId('ask-arrow').hidden = value;
  byId('ask-label').textContent = value ? 'Готовим ответ…' : 'Найти ответ';
}

function normalizeQuestion(text) {
  return text.trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ').replace(/[?!.]+$/, '');
}

async function demoResponse(text) {
  await new Promise(resolve => setTimeout(resolve, 1050));
  if (failNext) {
    failNext = false;
    return { state: 'error' };
  }

  if (demo === 'large') {
    return {
      state: 'success',
      title: 'Большой список',
      summary: 'Тысяча демонстрационных строк для проверки списка.',
      rows: Array.from({ length: 1000 }, (_, i) => 'Фрагмент ' + (i + 1) + ' · ' + sections[i % sections.length]),
      stress: true,
    };
  }

  if (demo === 'long') {
    return {
      state: 'success',
      title: 'Длинный ответ',
      summary: ('Этот учебный абзац показывает, как переносится длинный демонстрационный ответ. ' +
        'Полный текст остаётся доступным при чтении. ').repeat(4).trim(),
      rows: ['Демонстрационная строка с непрерывным текстом:', 'ДлинноеСловоДляПроверкиПереноса'.repeat(8)],
      stress: true,
    };
  }

  if (normalizeQuestion(text) !== normalizeQuestion(exampleQuestion)) return { state: 'empty' };

  return { state: 'success', title: 'В отчёт входят шесть разделов', rows: sections };
}

function appendAnswerRows() {
  const start = answerItems.childElementCount;
  const rows = document.createDocumentFragment();
  for (const text of answerRows.slice(start, start + batchSize)) {
    const row = document.createElement('li');
    row.textContent = text;
    rows.append(row);
  }
  const firstNewRow = rows.firstElementChild;
  answerItems.append(rows);
  const visibleCount = answerItems.childElementCount;
  byId('answer-count').textContent = 'Показано ' + visibleCount + ' из ' + answerRows.length;
  moreAnswers.hidden = visibleCount === answerRows.length;
  return firstNewRow;
}

function renderAnswer(response) {
  byId('answer-title').textContent = response.title;
  byId('answer-caption').textContent = response.stress ? 'Демонстрационные данные · стресс-тест' : 'Демонстрационный ответ';
  byId('answer-summary').textContent = response.summary ?? '';
  byId('answer-summary').hidden = !response.summary;
  byId('answer-source').hidden = Boolean(response.stress);
  answerRows = response.rows;
  const paginated = answerRows.length > batchSize;
  byId('answer-count').hidden = !paginated;
  byId('answer-more').hidden = !paginated;
  appendAnswerRows();
}

moreAnswers.addEventListener('click', () => {
  const row = appendAnswerRows();
  if (!row) return;
  row.tabIndex = -1;
  row.focus();
});

async function submit(savedRequest) {
  if (busy) return;
  request = savedRequest;
  byId('asked-question').textContent = request.question;
  byId('asked-file').textContent = request.fileName;
  byId('result-request').hidden = false;
  answerItems.replaceChildren();
  setBusy(true);
  showResult('loading');
  if (activeView !== 'result') showView('result');

  try {
    const response = await demoResponse(request.question);
    if (response.state === 'success') renderAnswer(response);
    if (response.state === 'empty') {
      byId('empty-title').textContent = 'Ответ не найден';
      byId('empty-description').textContent = 'Для демо подготовлен ответ о составе отчёта. Уточните вопрос по материалу.';
      byId('empty-action').textContent = 'Уточнить вопрос';
    }
    showResult(response.state);
  } finally {
    setBusy(false);
  }
}

function showMaterial(name, detail, state) {
  upload.dataset.state = state;
  byId('file-name').textContent = name;
  byId('file-detail').textContent = detail;
  if (!question.hasAttribute('aria-invalid')) showNotice();
}

byId('browse-file').addEventListener('click', () => material.click());
material.addEventListener('change', () => {
  const file = material.files[0];
  if (!file) return;

  isExample = false;
  const valid = /\.(pdf|txt)$/i.test(file.name) && file.size > 0;
  let detail = 'Демонстрационный ответ доступен по учебному примеру.';
  if (file.size === 0) detail = 'Файл пуст. Добавьте PDF с текстом или TXT.';
  else if (!valid) detail = 'Этот формат не поддерживается. Выберите PDF с текстом или TXT.';
  showMaterial(file.name, detail, valid ? 'selected' : 'invalid');
});

byId('use-example').addEventListener('click', () => {
  isExample = true;
  material.value = '';
  showMaterial(exampleFile, 'Разработка интерфейсов · учебный пример', 'selected');
  question.focus();
});

function clearQuestionError() {
  question.removeAttribute('aria-invalid');
  showNotice();
}

byId('fill-question').addEventListener('click', () => {
  question.value = exampleQuestion;
  clearQuestionError();
  question.focus();
});
question.addEventListener('input', clearQuestionError);

form.addEventListener('submit', event => {
  event.preventDefault();
  if (busy) return;
  if (!isExample) {
    showNotice(material.files.length ? 'Используйте учебный пример для демонстрационного ответа.' : 'Добавьте учебный пример, чтобы задать вопрос.');
    byId('use-example').focus();
    return;
  }
  const text = question.value.trim();
  if (!text) {
    question.setAttribute('aria-invalid', 'true');
    showNotice('Введите вопрос по материалу.');
    question.focus();
    return;
  }
  clearQuestionError();
  submit({ question: text, fileName: exampleFile });
});

byId('open-results').addEventListener('click', () => showView('result'));
byId('back-to-form').addEventListener('click', () => showView('input', question));
byId('empty-action').addEventListener('click', () => showView('input', request ? question : byId('use-example')));
byId('retry').addEventListener('click', () => submit(request));
byId('verify-source').addEventListener('click', () => showView('source'));
byId('back-to-answer').addEventListener('click', () => showView('result', byId('verify-source')));
