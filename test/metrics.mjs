// Exercise the same browser layout checks on a phone or in the release job.
export async function measure() {
  await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(resolve));
  const page = document.documentElement;
  const issues = [];
  const mark = (node,cause) => issues.push({
    node:node.id || node.className || node.tagName,cause,
    left:node.getBoundingClientRect().left,right:node.getBoundingClientRect().right,
    available:node.clientWidth,used:node.scrollWidth,text:node.innerText?.trim().slice(0,50)
  });
  if(page.scrollWidth>innerWidth)mark(page,'page overflow');
  const selector='header,.brand,nav a,.heading,h1,h2,button:not(.skip),summary,.choices label,select:not(.language select),p,.days,.files,dialog[open],.share';
  for(const box of document.querySelectorAll(selector)){
    if (!box.offsetWidth || !box.clientWidth || box.closest('details:not([open])') && box.tagName !== 'SUMMARY') continue;
    const rect = box.getBoundingClientRect();
    if (rect.left < -2 || rect.right > innerWidth+2 || box.scrollWidth > box.clientWidth+3) mark(box,'clipped');
  }
  // UAX #14 allows CJK characters to break in a word. For alphabetic
  // scripts look for a single run of letters split across lines.
  for(const box of document.querySelectorAll('h1,h2,button,summary,.choices span,legend,nav a')){
    if(!box.offsetWidth) continue;
    for (const node of box.childNodes) {
      if(node.nodeType!==Node.TEXT_NODE)continue;
      for (const match of node.textContent.matchAll(/[\p{Letter}\p{Mark}]{4,}/gu)) {
        if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(match[0])) continue;
        const range=document.createRange();
        range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
        const rects=[...range.getClientRects()];
        if(rects.length>1&&Math.abs(rects[0].top-rects.at(-1).top)>9) mark(box,'split '+match[0]);
      }
    }
  }
  for (const [a,b] of [['#caption','.stamp'],['#caption','#envelope'],['.brand','#about'],['dialog[open] h2','dialog[open] .language']]){
    const one=document.querySelector(a),two=document.querySelector(b);
    if (!one?.offsetWidth || !two?.offsetWidth) continue;
    const range=document.createRange();range.selectNodeContents(one);
    const other=two.getBoundingClientRect();
    if([...range.getClientRects()].some(rect=>rect.right>other.left+3 && rect.left<other.right-3 && rect.top<other.bottom-3 && rect.bottom>other.top+3))mark(one,'overlap '+b);
  }
  return {width:innerWidth,lang:page.lang,dir:page.dir,issues};
}
