// Only carry view state over an explicit language or design switch. The
// actual working draft and the previous draft are stored by the editor.
const key = 'rainletter.switch';
const $ = selector => document.querySelector(selector);
export function takeView() {
  try {
    const view = JSON.parse(sessionStorage.getItem(key));
    if (!view) return;
    sessionStorage.removeItem(key);
    if (view.reader === !!location.hash && Date.now()-view.at < 60000) return view;
  } catch { /* Site storage can be unavailable. */ }
}

export function keepView(view, pending) {
  const language = $('header [data-language]');
  const save = () => {
    if (pending()) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({
        at:Date.now(), reader:!!location.hash, city:$('#city').value,
        preview:!$('#preview').hidden, personal:$('#personal').open,
        link:$('#send').open ? $('#url').value : null,
        topic:$('#info').open ? $('#info').dataset.topic : null,
        dialogY:$('dialog[open]')?.scrollTop,
        y:scrollY, messageY:$('#message').scrollTop,
        previewY:$('#preview .scroll').scrollTop
      }));
    } catch { /* A failure must leave the last saved draft intact. */ }
  };
  language.addEventListener('change',save,true);
  $('[data-switch]').addEventListener('click',event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) save();
  });
  // The header is inert while a modal is open. Give each modal the same
  // language menu and delegate changes to the shared frame.
  for (const dialog of document.querySelectorAll('dialog')) {
    const button = $('header .language').cloneNode(true);
    const menu = button.querySelector('select');
    menu.removeAttribute('data-language');
    menu.value = language.value;
    menu.onchange = () => {
      language.value = menu.value;
      language.dispatchEvent(new Event('change'));
    };
    dialog.prepend(button);
  }
  if (!view) return;
  if (['about','privacy'].includes(view.topic)) {
    const opener = $('#'+view.topic);
    opener.focus({preventScroll:true});
    opener.click();
  }
  requestAnimationFrame(() => {
    scrollTo(0,view.y || 0);
    $('#message').scrollTop = view.messageY || 0;
    $('#preview .scroll').scrollTop = view.previewY || 0;
    const dialog = $('dialog[open]');
    if (dialog) dialog.scrollTop = view.dialogY || 0;
  });
}
