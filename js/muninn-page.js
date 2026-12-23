const $ = id => document.getElementById(id);
const say = t => { $('status').textContent = t; };
let image = null;

// Сжимаем до размера, который принимает сервер.
async function attach(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const bitmap = await createImageBitmap(file);
  let side = 1600, url;
  do {
    const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    url = canvas.toDataURL('image/webp', 0.82);
    side *= 0.8;
  } while (url.length > 500000 && side > 200);
  image = { type: 'image/webp', data: url.split(',')[1] };
  $('preview').src = url;
  $('preview').hidden = false;
}

async function send() {
  const text = $('text').value.trim();
  if (!text && !image) return say('Напишите текст или добавьте картинку.');
  if ($('task').checked && image) return say('Картинку можно отправить только заметкой.');
  if (!(await Muninn.config())) return say('Сначала подключите Muninn.');
  const command = $('task').checked ? { kind: 'task', text } : { kind: 'note', text: text.slice(0, 10000), ...(image && { image }) };
  const clear = () => { $('text').value = ''; $('file').value = ''; image = null; $('preview').hidden = true; };
  try {
    await Muninn.send(command);
    clear();
    say('Отправлено. Появится, когда Muninn открыт.');
  } catch (e) {
    clear();
    say('Сохранено в очереди, отправлю позже: ' + e.message);
  }
}

async function showTasks() {
  if (!(await Muninn.config())) { $('setup').open = true; return; }
  try {
    const tasks = await Muninn.tasks();
    const queued = (await chrome.storage.local.get('muninnDone')).muninnDone || [];
    $('list').replaceChildren(...tasks.filter(t => !queued.includes(t.id)).slice(0, 50).map(t => {
      const li = document.createElement('li'), label = document.createElement('label'), box = document.createElement('input');
      box.type = 'checkbox';
      box.onchange = async () => {
        li.remove();
        await chrome.storage.local.set({ muninnDone: [...queued, t.id].slice(-200) });
        queued.push(t.id);
        Muninn.send({ kind: 'command', op: 'setDone', noteId: t.noteId, taskId: t.id, done: true }).catch(e => say('В очереди: ' + e.message));
      };
      label.append(box, ' ' + t.title + (t.due ? ' · ' + t.due : ''));
      li.append(label);
      return li;
    }));
  } catch (e) { say(e.message); }
}

$('connect').onclick = async () => {
  try {
    const cfg = JSON.parse($('cfg').value);
    const url = new URL(cfg.url);
    if (url.protocol !== 'https:' || !/^mwt_/.test(cfg.token) || !cfg.key) throw new Error();
    if (!(await chrome.permissions.request({ origins: [url.origin + '/*'] }))) return say('Нужен доступ к сайту.');
    await chrome.storage.local.set({ muninnCfg: { url: url.origin, token: cfg.token, key: cfg.key } });
    $('cfg').value = ''; $('setup').open = false; say('Подключено.');
    showTasks();
  } catch { say('Строка подключения не распознана.'); }
};
$('send').onclick = send;
$('file').onchange = e => attach(e.target.files[0]);
addEventListener('paste', e => attach(e.clipboardData.files[0]));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); attach(e.dataTransfer.files[0]); });
addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); });
Muninn.flush().catch(() => {});
showTasks();
