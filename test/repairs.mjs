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

// Seed the previous version's record before loading the page. The new
// version may reuse a response briefly but must not persist the location.
export async function weatherRetention() {
  const { checkSky } = await import('/src/sky.js');
  const key = 'rainletter.weather';
  const original = window.fetch, clock = Date.now;
  const result = {legacyRemoved:localStorage.getItem(key)===null};
  const start = Date.UTC(2027,1,15,12);
  let now = start, calls = 0;
  Date.now = () => now;
  window.fetch = async () => {
    calls++;
    const time = new Date(start).toISOString().slice(0,16);
    return new Response(JSON.stringify({current:{time,weather_code:61}}));
  };
  try {
    const check = () => checkSky([28,45]);
    await check();
    result.noDiskCopy = localStorage.getItem(key)===null;
    now += 299999;
    await check();
    result.reused = calls===1;
    now++;
    await check();
    result.expired = calls===2;
    now += 864000000;
    try { await check(); result.stale = false; }
    catch (error) { result.stale = error.message==='Weather time'; }
    result.noRetainedLocation = localStorage.getItem(key)===null;
    return result;
  } finally {
    window.fetch = original;
    Date.now = clock;
  }
}
