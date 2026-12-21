// Selected Work: order, links, carousel, poem reader, focus, accessibility and category tabs.
// Usage: node selected-work.js [desktop|mobile|narrow]
const{OUT,launch,serve,counter}=require('./helpers');
const axeSrc=require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const{ok,done,crash}=counter('selected-work '+(process.argv[2]||'all'));
(async()=>{
const b=await launch(),NEW=await serve();
const sizes={desktop:{viewport:{width:1440,height:900}},mobile:{viewport:{width:390,height:844},hasTouch:true,isMobile:true},narrow:{viewport:{width:320,height:700},hasTouch:true,isMobile:true}};
const only=Object.entries(sizes).filter(e=>!process.argv[2]||e[0]===process.argv[2]);
for(const [size,opt] of only)for(const theme of ['light','dark']){
 const tag=size+'-'+theme;
 const ctx=await b.newContext(opt);await ctx.addInitScript(t=>localStorage.setItem('ac-theme',t),theme);
 await ctx.route(u=>!u.href.startsWith('http://127.0.0.1'),r=>r.fulfill({body:'stub',contentType:'text/html'}));
 const p=await ctx.newPage();p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('response',r=>r.status()>=400&&errs.push(r.status()+' '+r.url()));
 await p.goto(NEW,{waitUntil:'networkidle'});
 const info=await p.$$eval('#rail .card',cs=>cs.map(c=>({tag:c.tagName,href:c.getAttribute('href'),target:c.target,rel:c.rel,label:c.getAttribute('aria-label'),text:[...c.querySelectorAll('.card-foot span')].map(s=>s.textContent),art:c.querySelector('.art').style.getPropertyValue('--art')})));

 ok(info.map(i=>i.text.join('|')).join()===['Chai Ki Tapri|Short Film','The Man Who Believed|Short Film','Unlike Charges…|Original Story','Tu Hai|Poetry','When OTT found the lost Authenticity in Indian Cinema!|Article'].join(),tag+' order');
 ok(await p.$$eval('#rail .card',c=>c.length)===5&&await p.evaluate(()=>archiveWorks.length)===33,tag+' rail 5, archive 33');
 for(const i of info){const u=i.art.slice(5,-2);ok((await p.request.get(NEW+u)).ok(),tag+' cover '+u)}
 await p.$eval('#rail',e=>e.closest('body').querySelector('.section.reveal').scrollIntoView());await p.waitForTimeout(900);
 await p.screenshot({path:OUT+'/'+tag+'-rail.png'});
 const over=()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 ok(await over()<=0,tag+' page overflow '+await over());
 const feet=await p.$$eval('#rail .card',cs=>cs.map(c=>{const f=c.querySelector('.card-foot'),r=c.getBoundingClientRect(),[n,t]=f.children;return{clip:f.scrollWidth>f.clientWidth+1,overlap:n.getBoundingClientRect().right>t.getBoundingClientRect().left+.5,w:r.width,nw:n.getBoundingClientRect().width}}));
 ok(feet.every(f=>!f.clip&&!f.overlap),tag+' foot '+JSON.stringify(feet));
 // carousel buttons
 ok(await p.isDisabled('#prev'),tag+' prev disabled at start');
 let n=0;while(!(await p.isDisabled('#next'))&&n<8){await p.click('#next');await p.waitForTimeout(600);n++}
 const last=await p.$eval('#rail .card:last-child',c=>{const r=c.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1});
 ok(last,tag+' last card reachable clicks='+n);
 await p.screenshot({path:OUT+'/'+tag+'-end.png'});
 await p.click('#prev');await p.waitForTimeout(600);ok(!(await p.isDisabled('#next')),tag+' prev works');
 await p.$eval('#rail',r=>r.scrollTo({left:0,behavior:'instant'}));await p.focus('#rail');await p.keyboard.press('ArrowRight');await p.waitForTimeout(600);ok(await p.$eval('#rail',r=>r.scrollLeft>50),tag+' arrow key');
 // external links open new tab
 // The gallery grid is now the complete Creative Archive; tests/browser/archive.js covers it. The curated rail is checked here.
for(const [scope] of [['#rail']]){
  if(scope==='#grid'){await p.click('.controls .gallery-trigger');await p.waitForTimeout(350);await p.screenshot({path:OUT+'/'+tag+'-all.png'});
   ok(await p.$eval('#gallery',d=>d.scrollWidth<=d.clientWidth+1),tag+' gallery overflow');
   ok(await p.$$eval('#grid .card-foot',fs=>fs.every(f=>f.scrollWidth<=f.clientWidth+1)),tag+' grid foot overflow')}
  if(scope==='#grid'){ok(await p.$$eval('#grid .card',cs=>{const r=cs.map(c=>c.getBoundingClientRect());return r.every((x,i)=>i%2===0||Math.abs(x.top-r[i-1].top)<1||x.left===r[i-1].left)}),tag+' grid row alignment');
   const v=p.viewportSize();await p.setViewportSize({width:412,height:844});await p.waitForTimeout(300);await p.screenshot({path:OUT+'/'+tag+'-all412.png'});await p.setViewportSize(v);await p.waitForTimeout(300)}
  // Films play in the shared viewer (see video-viewer.js); writing still opens its platform in a new tab.
  for(const k of [0,1]){await p.locator(scope+' .card').nth(k).click();await p.waitForTimeout(250);ok(await p.$eval('#video-viewer',d=>d.open)&&await p.$eval('#video-external',a=>a.href)===info[k].href,tag+scope+' video '+k);await p.locator('#video-viewer .close').click();await p.waitForTimeout(250)}
  for(const k of [2,4]){const [pop]=await Promise.all([ctx.waitForEvent('page'),p.locator(scope+' .card').nth(k).click()]);await pop.waitForLoadState().catch(()=>{});ok(pop.url()===info[k].href,tag+scope+' link '+k+' '+pop.url());ok(await pop.evaluate(()=>window.opener===null),'opener');await pop.close()}
  // poem reader and focus restoration
  const poem=p.locator(scope+' .card').nth(3);
  for(const how of ['enter-escape','space-close','next-escape']){
   await poem.focus();await p.keyboard.press(how==='space-close'?'Space':'Enter');await p.waitForTimeout(350);
   ok(await p.$eval('#poem-reader',d=>d.open)&&await p.textContent('#poem-title')==='Tu Hai',tag+scope+' reader '+how);
   if(how==='enter-escape'&&scope==='#rail')await p.screenshot({path:OUT+'/'+tag+'-poem.png'});
   if(how==='next-escape'){await p.click('#poem-next');ok(await p.textContent('#poem-title')!=='Tu Hai','next poem')}
   if(how==='space-close')await p.click('#poem-reader .close');else await p.keyboard.press('Escape');
   await p.waitForTimeout(450);
   ok(!(await p.$eval('#poem-reader',d=>d.open)),tag+scope+' closed '+how);
   ok(await poem.evaluate(e=>e===document.activeElement),tag+scope+' focus restored '+how);
   if(scope==='#grid')ok(await p.$eval('#gallery',d=>d.open)&&await p.evaluate(()=>document.body.style.overflow==='hidden'),tag+' gallery stays '+how);
  }
 }
 await p.addScriptTag({content:axeSrc});
 const ax=async(sel)=>(await p.evaluate(s=>axe.run(s,{resultTypes:['violations']}).then(r=>r.violations.map(v=>v.id+':'+v.nodes.map(n=>n.target.join(' ')).slice(0,4))),sel));
 await p.click('.controls .gallery-trigger');await p.waitForTimeout(500);await p.evaluate(()=>document.activeElement.blur());await p.mouse.move(2,2);await p.waitForTimeout(700);const g=await ax('#gallery');await p.keyboard.press('Escape');await p.waitForTimeout(300);
 ok(await p.$eval('.controls .gallery-trigger',e=>e===document.activeElement),tag+' view-all focus restored');
 const r=await ax({include:[['#rail'],['.faq'],['.section-head']]});ok(!g.length&&!r.length,tag+' axe '+g+r);
 ok(!errs.length,tag+' errors '+errs);
 // other covers, tabs
 await p.click('#tab-film');ok(await p.$$eval('#panel-film .media-card',c=>c.length)===6,'films');await p.click('#tab-music');ok(await p.$$eval('#panel-music .playlist button',b=>b.length)===4,'music: four tracks');await p.click('#tab-writing');
 ok(await p.$$eval('.writing-panel',ps=>ps.map(x=>x.querySelectorAll('.media-card').length).join())==='7,7,'+await p.evaluate(()=>poems.length),'writing counts');
 await ctx.close();
}
await b.close();done()})().catch(crash);
