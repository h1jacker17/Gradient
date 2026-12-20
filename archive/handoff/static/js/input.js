import { byId, example, readSession, writeSession } from './session.js';

const form = byId('question-form');
const question = byId('question');
const material = byId('material');
const ask = byId('ask');
const draft = readSession('draft') ?? {};
const mode = new URLSearchParams(location.search).get('demo') ?? draft.mode ?? 'normal';
const exampleFile = mode === 'long'
  ? 'МатериалыПервойПрактикиРазработкаИнтерфейсов'.repeat(3) + '.pdf'
  : example.file_name;
let isExample = Boolean(draft.document_id);

function notify(text = '') {
  byId('form-error').textContent = text;
}

function showMaterial(name, detail, state) {
  byId('upload').dataset.state = state;
  byId('file-name').textContent = name;
  byId('file-detail').textContent = detail;
  if (!question.hasAttribute('aria-invalid')) notify();
}

function saveDraft() {
  return writeSession('draft', { question: question.value, document_id: byId('document-id').value, mode });
}

function chooseExample() {
  isExample = true;
  material.value = '';
  byId('document-id').value = example.document_id;
  showMaterial(exampleFile, 'Разработка интерфейсов · учебный пример', 'selected');
}

function updateQuestion() {
  question.removeAttribute('aria-invalid');
  notify();
  saveDraft();
}

question.value = draft.question ?? '';
if (isExample) chooseExample();

material.addEventListener('change', () => {
  const file = material.files[0];
  if (!file) return;

  isExample = false;
  byId('document-id').value = '';
  const valid = /\.(pdf|txt)$/i.test(file.name) && file.size > 0;
  let detail = 'Демонстрационный ответ доступен по учебному примеру.';
  if (file.size === 0) detail = 'Файл пуст. Добавьте PDF с текстом или TXT.';
  else if (!valid) detail = 'Этот формат не поддерживается. Выберите PDF с текстом или TXT.';
  showMaterial(file.name, detail, valid ? 'selected' : 'invalid');
  saveDraft();
});

byId('use-example').addEventListener('click', () => {
  chooseExample();
  saveDraft();
  question.focus();
});

byId('fill-question').addEventListener('click', () => {
  question.value = example.question;
  updateQuestion();
  question.focus();
});

question.addEventListener('input', updateQuestion);

form.addEventListener('submit', event => {
  event.preventDefault();
  if (ask.disabled) return;
  if (!isExample) {
    notify(material.files.length ? 'Используйте учебный пример для демонстрационного ответа.' : 'Добавьте учебный пример, чтобы задать вопрос.');
    byId('use-example').focus();
    return;
  }
  const text = question.value.trim();
  if (!text) {
    question.setAttribute('aria-invalid', 'true');
    notify('Введите вопрос по материалу.');
    question.focus();
    return;
  }
  if (!saveDraft() || !writeSession('request', {
    question: text, document_id: example.document_id, file_name: exampleFile, mode, attempt: 1, state: 'loading',
  })) {
    notify('Браузер не разрешил сохранить вопрос в этой вкладке. Разрешите хранение данных для локального демо.');
    return;
  }

  ask.disabled = true;
  ask.setAttribute('aria-busy', 'true');
  ask.querySelector('.spinner').hidden = false;
  ask.querySelector('[data-button-icon]').hidden = true;
  ask.querySelector('[data-button-label]').textContent = ask.dataset.busyLabel;
  location.assign('/pages/result.html');
});
