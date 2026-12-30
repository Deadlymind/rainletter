// Run against a fresh 320px writer. No live requests or clipboard access.
export async function repairs() {
  const result = {};
  const $ = s => document.querySelector(s);
  function fill(input, text) {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const original = window.fetch;
  const { checkSky } = await import('/src/sky.js');
  window.fetch = async () => new Response(JSON.stringify({current:{time:'2001-02-01T00:00',weather_code:61}}));
  try { await checkSky([15, 80]); result.stale = false; }
  catch { result.stale = true; }
  finally { window.fetch = original; }

  const field = $('#message');
  fill(field, 'Early draft');
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = () => { throw new DOMException('', 'QuotaExceededError'); };
  try { fill(field, 'Revised draft'); }
  finally { Storage.prototype.setItem = set; }
  result.quota = JSON.parse(sessionStorage.getItem('rainletter.draft'))?.text === 'Early draft';
  const ask = window.confirm;
  window.confirm = () => true;
  $('input[value=place]').click();
  fill($('#lat'), '4');
  fill($('#lon'), '-12');
  $('#reset').click();
  $('#reset').click();
  $('#undo')?.click();
  window.confirm = ask;
  result.undo = field.value === 'Revised draft' && $('#lat').value === '4' && $('#lon').value === '-12' && $('input[value=place]').checked;
  result.clock = /clock/i.test($('#writer').innerText);
  result.targets = [...document.querySelectorAll('.brand,#privacy,nav a')].every(el=>el.offsetWidth >= 44 && el.offsetHeight >= 44);
  document.documentElement.style.fontSize = '32px';
  const caption = $('#caption').getBoundingClientRect();
  result.reflow = document.documentElement.scrollWidth <= innerWidth && caption.bottom <= $('#envelope').getBoundingClientRect().top;
  document.documentElement.style.fontSize = '';
  return result;
}
