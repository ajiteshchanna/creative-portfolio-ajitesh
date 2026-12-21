// Cover rails and archives: hover, focus, tap, blur and overflow. Usage: node covers.js mouse|touch
const{launch,serve,settled,counter}=require('./helpers');
const mode=process.argv[2]==='touch'?'touch':'mouse';const{ok,done,crash}=counter('covers '+mode);
const sets=[['articles','#tab-writing','#writing-tab-articles','#writing-articles'],['stories','#tab-writing','#writing-tab-stories','#writing-stories'],['poetry','#tab-writing','#writing-tab-poetry','#writing-poetry'],['films','#tab-film',null,'#panel-film']];
(async()=>{const b=await launch(),BASE=await serve();
const open=async(o,theme)=>{const c=await b.newContext(o);await c.addInitScript(t=>localStorage.setItem('ac-theme',t),theme);await c.route(u=>!u.href.startsWith('http://127.0.0.1'),r=>r.fulfill({body:'stub',contentType:'text/html'}));const p=await c.newPage();p.setDefaultTimeout(6000);await p.goto(BASE,{waitUntil:'networkidle'});return[c,p]};
const state=async(p,s)=>(await settled(p),p.$$eval(s+' > .media-card',cs=>cs.map(c=>{const x=getComputedStyle(c);return x.filter==='blur(2px)'&&x.opacity==='0.46'?'B':x.filter==='none'&&x.opacity==='1'?'.':'?'}).join('')));
const wait=(p,n=450)=>p.waitForTimeout(n),sharp=s=>/^\.+$/.test(s),only=(s,i)=>[...s].every((ch,k)=>ch===(k===i?'.':'B'));
const show=async(p,set,touch)=>{const go=s=>touch?p.locator(s).tap():p.click(s);await go(set[1]);if(set[2])await go(set[2]);await wait(p)};
const blurOff=p=>p.evaluate(()=>document.activeElement.blur());
for(const theme of ['light','dark']){
 if(mode==='mouse'){const [c,p]=await open({viewport:{width:1440,height:900}},theme);
  for(const set of sets)for(const view of ['rail','all']){
   await show(p,set);const scope=view==='rail'?set[3]+' .media-rail':'#media-archive-grid',t=theme+' '+set[0]+' '+view;
   if(view==='all'){await p.click(set[3]+' .media-view-all');await wait(p)}else await p.locator(scope).scrollIntoViewIfNeeded();
   const card=i=>p.locator(scope+' > .media-card').nth(i),away=async()=>{await p.mouse.move(2,2);await wait(p)};let s;
   await away();ok(sharp(s=await state(p,scope)),t+' idle '+s);
   await card(1).hover();await wait(p);ok(only(s=await state(p,scope),1),t+' hover '+s);
   await away();ok(sharp(s=await state(p,scope)),t+' leave '+s);
   await card(0).focus();await p.keyboard.press('Tab');await wait(p);ok(only(s=await state(p,scope),1),t+' keyboard focus '+s);
   await card(1).hover();await p.keyboard.press('Shift+Tab');await wait(p);s=await state(p,scope);ok(s[0]==='.'&&s[1]==='.'&&[...s.slice(2)].every(x=>x==='B'),t+' focused stays sharp with pointer resting '+s);
   await blurOff(p);await away();ok(sharp(s=await state(p,scope)),t+' cleared '+s);
   if(set[0]==='poetry'){await card(0).focus();await p.keyboard.press('Enter');await wait(p);await p.keyboard.press('Escape');await wait(p,900);ok(await card(0).evaluate(e=>e===document.activeElement)&&only(s=await state(p,scope),0),t+' keyboard reader return '+s);await blurOff(p);
    await card(1).click();await wait(p);await p.click('#poem-reader .close');await wait(p,600);await away();await wait(p);ok(sharp(s=await state(p,scope)),t+' mouse reader return '+s)}
   if(view==='all'){await p.keyboard.press('Escape');await wait(p)}
  }
  await c.close()}
 else{for(const w of [390,320]){const [c,p]=await open({viewport:{width:w,height:844},hasTouch:true,isMobile:true},theme);
  for(const set of sets)for(const view of ['rail','all']){
   await show(p,set,true);const scope=view==='rail'?set[3]+' .media-rail':'#media-archive-grid',t=theme+' '+w+' '+set[0]+' '+view;
   if(view==='all'){await p.locator(set[3]+' .media-view-all').tap();await wait(p)}
   const card=p.locator(scope+' > .media-card').nth(0);let s;
   if(set[0]==='poetry'){await card.tap();await wait(p);ok(await p.$eval('#poem-reader',d=>d.open),t+' reader');await p.locator('#poem-reader .close').tap();await wait(p,900)}
   else if(set[0]==='films'){await card.tap();await wait(p);ok(await p.$eval('#video-viewer',d=>d.open),t+' video viewer');await p.locator('#video-viewer .close').tap();await wait(p,900)}
   else{const [pop]=await Promise.all([c.waitForEvent('page'),card.tap()]);await pop.close();await p.bringToFront();await wait(p)}
   ok(sharp(s=await state(p,scope)),t+' after tap '+s);ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),t+' overflow');
   if(view==='all'){await p.locator('#media-archive .close').tap();await wait(p)}
  }
  await c.close()}}
}
if(mode==='mouse'){const [c,p]=await open({viewport:{width:1440,height:900},reducedMotion:'reduce'},'light');
 for(const set of sets){await show(p,set);const scope=set[3]+' .media-rail',card=i=>p.locator(scope+' > .media-card').nth(i);let s;
  await card(1).hover();await wait(p);ok(sharp(s=await state(p,scope)),set[0]+' reduced motion hover '+s);await card(0).focus();await p.keyboard.press('Tab');await wait(p);ok(sharp(s=await state(p,scope)),set[0]+' reduced motion focus '+s)}
 await c.close()}
await b.close();done()})().catch(crash);
