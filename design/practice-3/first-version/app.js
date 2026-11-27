const exampleQuestion = 'Какие разделы нужно включить в отчёт по первой практике?';
const form = document.querySelector('#question-form');
const question = document.querySelector('#question');
const material = document.querySelector('#material');
const fileName = document.querySelector('#file-name');
const fileDetail = document.querySelector('#file-detail');
const message = document.querySelector('#form-error');
const views = [...document.querySelectorAll('main > section')];
let useExample = false;

function showView(id) {
  for (const view of views) view.hidden = view.id !== id;
  document.querySelector('#' + id + ' h1').focus();
  window.scrollTo(0, 0);
}

function showMessage(text = '') {
  message.hidden = !text;
  message.textContent = text;
}

document.querySelector('#browse-file').addEventListener('click', () => material.click());

material.addEventListener('change', () => {
  const file = material.files[0];
  if (!file) return;

  useExample = false;
  fileName.textContent = file.name;
  fileDetail.textContent = 'Файл выбран. В прототипе ответы доступны по примеру.';
  showMessage(/\.(pdf|txt)$/i.test(file.name) ? '' : 'Выберите PDF с текстом или TXT.');
});

document.querySelector('#use-example').addEventListener('click', () => {
  useExample = true;
  material.value = '';
  fileName.textContent = 'lec01.pdf';
  fileDetail.textContent = 'Разработка интерфейсов · учебный пример';
  showMessage();
});

document.querySelector('#fill-question').addEventListener('click', () => {
  question.value = exampleQuestion;
  question.focus();
  showMessage();
});

question.addEventListener('input', () => showMessage());

form.addEventListener('submit', event => {
  event.preventDefault();
  const text = question.value.trim();

  if (!useExample) {
    showMessage(material.files.length
      ? 'Для демонстрационного ответа нажмите «Использовать пример».'
      : 'Добавьте учебный пример, чтобы задать вопрос.');
    document.querySelector('#use-example').focus();
    return;
  }
  if (!text) {
    showMessage('Введите вопрос по материалу.');
    question.focus();
    return;
  }

  const normalized = text.toLowerCase().replaceAll('ё', 'е');
  const hasAnswer = /раздел|структур|состав/.test(normalized) && normalized.includes('отчет');
  document.querySelector('#asked-question').textContent = text;
  document.querySelector('#answer-content').hidden = !hasAnswer;
  document.querySelector('#no-answer').hidden = hasAnswer;
  showMessage();
  showView('result-view');
});

document.querySelector('#back-to-form').addEventListener('click', () => showView('input-view'));
document.querySelector('#refine-question').addEventListener('click', () => {
  showView('input-view');
  question.focus();
});
document.querySelector('#verify-source').addEventListener('click', () => showView('source-view'));
document.querySelector('#back-to-answer').addEventListener('click', () => showView('result-view'));
