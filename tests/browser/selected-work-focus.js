// Selected Work: hover and focus blur with mouse, keyboard, touch and reduced motion.
const{OUT,launch,serve,settled,counter}=require('./helpers');
const T='When OTT found the lost Authenticity in Indian Cinema!';
const{ok,done,crash}=counter('selected-work-focus');
(async()=>{const b=await launch(),BASE=await serve();
const open=async(o,theme='light')=>{const c=await b.newContext(o);await c.addInitScript(t=>localStorage.setItem('ac-theme',t),theme);await c.route(u=>!u.href.startsWith('http://127.0.0.1'),r=>r.fulfill({body:'stub',contentType:'text/html'}));const p=await c.newPage();p.setDefaultTimeout(6000);await p.goto(BASE,{waitUntil:'networkidle'});return[c,p]};
const state=async(p,s)=>(await settled(p),p.$$eval(s+' > .card',cs=>cs.map(c=>{const x=getComputedStyle(c);return x.filter==='blur(2px)'&&x.opacity==='0.46'?'B':x.filter==='none'&&x.opacity==='1'?'.':'?'}).join('')));
const wait=p=>p.waitForTimeout(450);
for(const theme of ['light','dark']){const [c,p]=await open({viewport:{width:1440,height:900}},theme);
 ok(await p.evaluate(T=>writingCollections.articles.items.filter(i=>i.title===T).length===1&&!document.body.innerHTML.includes('Found the Lost')&&[...document.querySelectorAll('.card,.media-card')].filter(e=>e.textContent.includes(T)||e.title===T).length===2,T),theme+' title in rail and articles (the archive builds its cards when opened)');
 await p.click('#panel-writing .writing-panel:not([hidden]) .media-view-all');ok(await p.$$eval('#media-archive-grid .media-card',(cs,T)=>cs.some(c=>c.title===T),T),'title in all articles');await p.keyboard.press('Escape');await wait(p);
 for(const scope of ['#rail']){
  if(scope==='#grid'){await p.click('.controls .gallery-trigger');await wait(p)}else await p.locator('#rail').scrollIntoViewIfNeeded();
  const t=theme+scope;
  const away=async()=>{if(scope==='#grid')return p.mouse.move(2,2);const r=await p.locator('#rail').boundingBox();await p.mouse.move(700,r.y>40?r.y-30:r.y+r.height+30)};
  await away();await wait(p);ok(await state(p,scope)==='.....',t+' idle '+await state(p,scope));
  await p.locator(scope+' > .card').nth(1).hover();await wait(p);ok(await state(p,scope)==='B.BBB',t+' hover '+await state(p,scope));
  if(theme==='light'&&scope==='#rail'||theme==='dark'&&scope==='#grid')await p.screenshot({path:OUT+'/blur-'+theme+'.png'});
  await away();await wait(p);ok(await state(p,scope)==='.....',t+' leave');
  await p.locator(scope+' > .card').nth(1).hover();await p.locator(scope+' > .card').nth(0).focus();await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');await wait(p);const mix=await state(p,scope);ok(mix[0]==='.'&&mix.includes('.B'),t+' focus stays sharp with pointer resting '+mix);await p.evaluate(()=>document.activeElement.blur());await away();await wait(p);
  // keyboard: Tab between cards
  await p.locator(scope+' > .card').nth(0).focus();await p.keyboard.press('Tab');await wait(p);ok(await state(p,scope)==='B.BBB',t+' tab '+await state(p,scope));
  await p.keyboard.press('Tab');await p.keyboard.press('Tab');await wait(p);ok(await state(p,scope)==='BBB.B',t+' tab to poem '+await state(p,scope));
  await p.keyboard.press('Enter');await wait(p);await p.keyboard.press('Escape');await p.waitForTimeout(900);
  ok(await p.locator(scope+' > .card').nth(3).evaluate(e=>e===document.activeElement)&&await state(p,scope)==='BBB.B',t+' keyboard reader return '+await state(p,scope));
  await p.evaluate(()=>document.activeElement.blur());await wait(p);ok(await state(p,scope)==='.....',t+' blur cleared');
  // mouse: open and close the reader, then move away
  await p.locator(scope+' > .card').nth(3).click();await wait(p);await p.click('#poem-reader .close');await p.waitForTimeout(600);await away();await p.waitForTimeout(600);
  ok(await state(p,scope)==='.....',t+' mouse reader leaves no blur '+await state(p,scope));
  if(scope==='#grid'){await p.keyboard.press('Escape');await wait(p)}
 }
 await c.close()}
for(const w of [390,320,412]){const [c,p]=await open({viewport:{width:w,height:844},hasTouch:true,isMobile:true});
 for(const scope of ['#rail']){
  if(scope==='#grid'){await p.locator('.controls .gallery-trigger').tap();await wait(p)}
  const [pop]=await Promise.all([c.waitForEvent('page'),p.locator(scope+' > .card').nth(0).tap()]);await pop.close();await p.bringToFront();await wait(p);ok(await state(p,scope)==='.....',w+scope+' tap link '+await state(p,scope));
  await p.locator(scope+' > .card').nth(3).tap();await wait(p);ok(await p.$eval('#poem-reader',d=>d.open),w+scope+' tap reader');await p.locator('#poem-reader .close').tap();await wait(p);ok(await state(p,scope)==='.....',w+scope+' tap reader return '+await state(p,scope));
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),w+' overflow');
 }
 await c.close()}
const [c,p]=await open({viewport:{width:1440,height:900},reducedMotion:'reduce'});await p.locator('#rail > .card').nth(1).hover();await wait(p);ok(await state(p,'#rail')==='.....','reduced motion: no blur, same as other covers');
await b.close();done()})().catch(crash);
