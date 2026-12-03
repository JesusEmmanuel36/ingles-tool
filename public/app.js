const $ = id => document.getElementById(id);
let photos = [], history = [], busy = false, preparing = 0;
const HISTORY_KEY = 'english-lens-history-v1';
try { const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); if (Array.isArray(stored)) history = stored.slice(0,100); } catch {}
let password = '';
try { password = sessionStorage.getItem('english-lens-password') || ''; } catch {}
$('password').value = password;
const GUIDE_KEY = 'english-lens-guide-v1';
try { $('guide').value = localStorage.getItem(GUIDE_KEY) || ''; } catch {}
function updateGuide() {
  const content = $('guide').value;
  $('guide-status').textContent = content.trim() ? `Activa · ${content.length.toLocaleString('es-MX')} caracteres` : 'Activa · guía de Public Speaking incluida';
  try { if(content) localStorage.setItem(GUIDE_KEY,content); else localStorage.removeItem(GUIDE_KEY); }
  catch { feedback('La guía se usará en esta pestaña, pero no se pudo guardar en el dispositivo.',true); }
}
$('guide').oninput = updateGuide;
$('clear-guide').onclick = () => { if(confirm('¿Quitar la guía personalizada y volver a usar la guía de Public Speaking incluida?')) { $('guide').value = ''; updateGuide(); } };
$('guide-file').onchange = async event => {
  const file = event.target.files[0]; event.target.value = ''; if(!file) return;
  try {
    if(file.size > 240000) throw new Error('La guía es demasiado grande. Máximo 60,000 caracteres.');
    const text = await file.text();
    if(text.length > 60000) throw new Error('La guía supera 60,000 caracteres. Divídela o pega las secciones relevantes.');
    if(text.includes('\0') || text.startsWith('%PDF')) throw new Error('Carga un archivo de texto TXT o Markdown, o pega el contenido de tu guía.');
    $('guide').value = text; updateGuide();
  } catch(e) { feedback(e.message,true); }
};
updateGuide();
const headers = () => ({'Content-Type':'application/json','X-App-Password':password});
function feedback(message, error = false) { $('feedback').replaceChildren(); if(message) { const p = document.createElement('p'); p.className = `feedback${error ? ' error' : ''}`; p.textContent = message; $('feedback').append(p); } }
function node(tag, text, className) { const n = document.createElement(tag); if(text) n.textContent = text; if(className) n.className = className; return n; }
async function status(showFeedback = false) {
  const display = (message, error = false) => {
    $('connection').textContent = message;
    if(showFeedback) { $('auth-feedback').textContent = message; $('auth-feedback').className = `feedback${error ? ' error' : ''}`; }
  };
  if (!navigator.onLine) { display('Sin conexión · historial disponible',true); return; }
  try {
    const r = await fetch('/api/status',{headers:headers(),cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!r.headers.get('content-type')?.includes('application/json')) throw new Error('El servidor no respondió correctamente. Revisa el despliegue en Vercel.');
    const d = await r.json();
    if(!r.ok) {
      if(r.status === 401) { $('settings').hidden = false; $('settings-toggle').setAttribute('aria-expanded','true'); }
      throw new Error(r.status === 401 ? 'Contraseña incorrecta. Escribe el mismo valor que APP_PASSWORD en Vercel.' : d.error || 'No se pudo conectar.');
    }
    if(!d.configured) { display('Contraseña aceptada. Falta configurar OPENAI_API_KEY en el servidor y volver a desplegar.',true); return; }
    display(showFeedback ? 'Conexión lista. Ya puedes tomar una foto y resolver.' : d.limit === null ? 'Conectado · listo' : `${d.used}/${d.limit} consultas · listo`);
    return true;
  } catch(e) { display(e.name === 'TimeoutError' ? 'El servidor tardó demasiado. Intenta conectar otra vez.' : e.message || 'Servidor no disponible',true); }
}
$('settings-toggle').onclick = () => { $('settings').hidden = !$('settings').hidden; $('settings-toggle').setAttribute('aria-expanded',String(!$('settings').hidden)); };
$('save-password').onclick = async () => {
  const button = $('save-password'); if(button.disabled) return;
  password = $('password').value;
  button.disabled = true; button.textContent = 'Conectando…';
  $('auth-feedback').textContent = 'Comprobando acceso…'; $('auth-feedback').className = 'feedback';
  try {
    const connected = await status(true);
    if(connected) { try { sessionStorage.setItem('english-lens-password',password); } catch {} }
  } finally { button.disabled = false; button.textContent = 'Conectar'; }
};
$('password').addEventListener('keydown',event => { if(event.key === 'Enter') $('save-password').click(); });
function tab(which) {
  $('composer').hidden = which !== 'new'; $('history').hidden = which !== 'history';
  for (const name of ['new','history']) { $(`${name}-tab`).classList.toggle('active',name === which); $(`${name}-tab`).setAttribute('aria-selected',String(name === which)); }
  if(which === 'history') renderHistory();
}
$('new-tab').onclick = () => tab('new'); $('history-tab').onclick = () => tab('history');
function updateButtons() { $('solve').disabled = busy || preparing > 0; for (const id of ['camera','gallery']) $(id).disabled = busy || preparing > 0; }
async function compress(file) {
  if(file.size > 25 * 1024 * 1024) throw new Error('La foto supera 25 MB. Recórtala o elige una más pequeña.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const scale = Math.min(1,2200 / Math.max(img.width,img.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.round(img.width*scale); canvas.height = Math.round(img.height*scale);
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',.9);
  } catch { throw new Error('No se pudo leer la foto. Intenta tomarla con la cámara o conviértela a JPG.'); }
  finally { URL.revokeObjectURL(url); }
}
async function addPhotos(event) {
  const files = [...event.target.files]; event.target.value = ''; preparing++; updateButtons();
  try {
    for(const file of files) {
      if(photos.length >= 6) { feedback('Puedes adjuntar hasta 6 fotos. Elimina alguna para agregar otra.',true); break; }
      photos.push(await compress(file)); renderPhotos();
    }
  } catch(e) { feedback(e.message,true); }
  finally { preparing--; updateButtons(); }
}
$('camera').onchange = addPhotos; $('gallery').onchange = addPhotos;
function renderPhotos() {
  $('empty-capture').hidden = photos.length > 0; $('previews').replaceChildren();
  photos.forEach((src,index) => { const div = node('div',null,'preview'); const img = node('img'); img.src = src; img.alt = `Foto ${index+1}`; const remove = node('button','×'); remove.setAttribute('aria-label',`Eliminar foto ${index+1}`); remove.disabled = busy; remove.onclick = () => { photos.splice(index,1); renderPhotos(); }; div.append(img,remove,node('small',`Foto ${index+1}`)); $('previews').append(div); });
}
function renderResult(result) {
  $('results').replaceChildren();
  $('results').append(node('h2','Respuesta'));
  for(const q of result.questions) {
    const card = node('article',null,'result-card'); card.append(node('span',q.number ? `PREGUNTA ${q.number}` : 'PREGUNTA','badge'),node('h3',q.question));
    if(q.source) card.append(node('p',q.source === 'guide' ? 'Basada en tu guía' : q.source === 'model' ? 'Respuesta del modelo · Sin respaldo suficiente en la guía' : 'Falta contexto','source-label'));
    if(q.source === 'guide' && q.guide_quote) card.append(node('blockquote',q.guide_quote,'guide-quote'));
    if(q.needs_more_info) { card.append(node('p','Falta información','answer'),node('p',q.missing_info,'explanation')); }
    else { card.append(node('p',q.answer,'answer'),node('p',q.explanation,'explanation')); }
    $('results').append(card);
  }
  if(result.note) $('results').append(node('p',result.note,'explanation'));
  const tokens = result.usage?.total_tokens;
  $('results').append(node('p',`${result.model || ''}${tokens ? ` · ${tokens.toLocaleString('es-MX')} tokens (incluye razonamiento)` : ''} · Verifica la respuesta con tu material.`,'result-meta'));
}
function saveHistory(result) {
  history.unshift({date:new Date().toISOString(),...result}); history = history.slice(0,100);
  try { localStorage.setItem(HISTORY_KEY,JSON.stringify(history)); } catch { feedback('Respuesta lista. No se pudo guardar el historial: almacenamiento lleno o desactivado.',true); }
  $('history-count').textContent = history.length;
}
function renderHistory() {
  $('history-list').replaceChildren(); $('history-count').textContent = history.length;
  if(!history.length) $('history-list').append(node('p','Aún no hay consultas. Tu primera respuesta aparecerá aquí.','muted'));
  for(const item of history) {
    const b = node('button',null,'history-item'); b.append(node('small',new Date(item.date).toLocaleString('es-MX')),node('strong',item.questions?.[0]?.question || 'Consulta de inglés'),node('p',`${item.questions?.length || 0} preguntas · Ver respuesta`));
    b.onclick = () => { tab('new'); renderResult(item); $('results').scrollIntoView({behavior:'smooth'}); }; $('history-list').append(b);
  }
}
$('clear-history').onclick = () => { if(confirm('¿Borrar todas las respuestas guardadas en este dispositivo?')) { history=[]; try {localStorage.removeItem(HISTORY_KEY);} catch {} renderHistory(); } };
$('solve').onclick = async () => {
  if(busy || preparing) return;
  const text = $('question').value.trim(); if(!text && !photos.length) return feedback('Agrega una foto o escribe tu pregunta.',true);
  if(!navigator.onLine) return feedback('Necesitas conexión a internet para resolver. Puedes consultar el historial sin conexión.',true);
  const payload = JSON.stringify({text,images:photos,guide:$('guide').value.trim()});
  if(new Blob([payload]).size > 4_000_000) return feedback('Las fotos superan 4 MB en conjunto. Envía menos fotos o recórtalas para conservar el texto legible.',true);
  busy=true; updateButtons(); renderPhotos(); $('question').disabled=true; $('guide').disabled=true; $('guide-file').disabled=true; $('clear-guide').disabled=true;
  $('solve').textContent='Analizando tu pregunta…'; feedback('Leyendo y revisando las opciones. El razonamiento puede tardar unos minutos.');
  try {
    const r = await fetch('/api/solve',{method:'POST',headers:headers(),body:payload});
    if(r.status === 413) throw new Error('Las fotos son demasiado grandes para el servidor. Envía menos fotos o recórtalas.');
    if(r.status === 504) throw new Error('El servidor agotó el tiempo disponible. Puede haberse generado consumo; revisa tu cuenta antes de repetir.');
    if(!r.headers.get('content-type')?.includes('application/json')) throw new Error('El servidor no devolvió una respuesta válida. Revisa el despliegue antes de repetir la consulta.');
    const result = await r.json(); if(!r.ok) throw new Error(result.error || 'No se pudo resolver.');
    feedback('Respuesta lista.'); renderResult(result); saveHistory(result); $('results').scrollIntoView({behavior:'smooth',block:'start'});
  } catch(e) { feedback(e.message || 'No se pudo conectar con el servidor.',true); }
  finally { busy=false; updateButtons(); renderPhotos(); $('question').disabled=false; $('guide').disabled=false; $('guide-file').disabled=false; $('clear-guide').disabled=false; $('solve').textContent='Resolver pregunta ✦'; status(); }
};
window.addEventListener('online',status); window.addEventListener('offline',status);
renderHistory(); status();
if('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
