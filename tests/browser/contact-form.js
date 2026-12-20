// Contact form and footer links. The endpoint is real; the call to Resend is replaced, so no email is sent.
const path=require('node:path');
const{root,OUT,launch,counter}=require('./helpers');
const axeSrc=require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const{createServer}=require(path.join(root,'scripts','dev-server.js'));
const{ok,done,crash}=counter('contact-form');
const realFetch=global.fetch;let mode='ok',sent=[];console.error=()=>{};
global.fetch=async(u,o)=>{if(!String(u).startsWith('https://api.resend.com/'))return realFetch(u,o);sent.push(JSON.parse(o.body));await new Promise(r=>setTimeout(r,700));return mode==='ok'?Response.json({id:'mock'}):Response.json({name:'application_error'},{status:500})};
process.env.RESEND_API_KEY='test-key-not-real';delete process.env.RESEND_FROM_EMAIL;
const LINKS=['mailto:ac.ajiteshchanna@gmail.com','https://www.instagram.com/ajitesh_channa/','https://medium.com/@ac.ajiteshchanna','https://x.com/ajitesh_channa'];
(async()=>{const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const URL_='http://127.0.0.1:'+server.address().port+'/';
const b=await launch();let n=0;
for(const w of [1440,390,320])for(const theme of ['light','dark']){
 const tag=w+' '+theme,touch=w<700;
 const c=await b.newContext({viewport:{width:w,height:touch?740:900},hasTouch:touch,isMobile:touch,extraHTTPHeaders:{'X-Real-IP':'10.1.0.'+(++n)}});
 await c.addInitScript(t=>{localStorage.setItem('ac-theme',t);window.tones=0;const C=window.AudioContext;window.AudioContext=class extends C{createOscillator(){window.tones++;return super.createOscillator()}}},theme);
 await c.route(u=>!u.href.startsWith('http://127.0.0.1'),r=>r.fulfill({body:'stub',contentType:'text/html'}));
 const p=await c.newPage();p.setDefaultTimeout(8000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(URL_,{waitUntil:'networkidle'});
 const over=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 // footer links
 await p.locator('.footer').scrollIntoViewIfNeeded();await p.waitForTimeout(700);
 ok(JSON.stringify(await p.$$eval('.social a',as=>as.map(a=>a.getAttribute('href'))))===JSON.stringify(LINKS),tag+' hrefs');
 ok(await p.$$eval('.social a',as=>as.slice(1).every(a=>a.target==='_blank'&&a.rel.includes('noopener')&&a.getAttribute('aria-label'))),tag+' external attrs');
 ok(await over(),tag+' overflow');
 await p.screenshot({path:OUT+'/footer-'+w+'-'+theme+'.png'});
 for(const i of [1,2,3]){await p.evaluate(()=>{if(!window.calls){window.calls=0;const f=window.clickSound;window.clickSound=(...a)=>{window.calls++;return f(...a)}}});const before=await p.evaluate(()=>window.calls);const [pop]=await Promise.all([c.waitForEvent('page'),p.locator('.social a').nth(i).click()]);ok(pop.url()===LINKS[i],tag+' opens '+pop.url());await pop.close();await p.bringToFront();ok(await p.evaluate(()=>window.calls)===before+1,tag+' click sound')}
 // form
 await p.locator('.actions .contact-trigger').scrollIntoViewIfNeeded();await p.click('.actions .contact-trigger');await p.waitForTimeout(350);
 const btn=p.locator('#contactform [type=submit]'),note=p.locator('#feedback');
 ok((await btn.textContent())==='Send message',tag+' button label');
 ok(await p.$eval('[name=contact_ref]',e=>e.tabIndex===-1&&e.closest('.sr').getAttribute('aria-hidden')==='true'),tag+' honeypot hidden');
 let before=sent.length;await btn.click();await p.waitForTimeout(200);ok(sent.length===before&&await p.$eval('[name=name]',e=>!e.validity.valid),tag+' empty blocked by browser');
 const fill=async(name='Asha Rao')=>{await p.fill('[name=name]',name);await p.fill('[name=email]','asha@example.com');await p.selectOption('[name=type]','Writing');await p.fill('[name=message]','A story about rain.')};
 // server validation
 await fill('   ');await btn.click();await p.waitForFunction(()=>/enter your name/.test(feedback.textContent));ok(await p.inputValue('[name=message]')==='A story about rain.',tag+' 422 keeps text');
 // failure
 mode='bad';await fill();ok((await note.textContent())==='',tag+' typing clears status');
 await btn.click();await p.waitForFunction(()=>/could not be sent/.test(feedback.textContent));
 ok(await p.inputValue('[name=name]')==='Asha Rao'&&await p.locator('#feedback a').getAttribute('href')===LINKS[0],tag+' failure keeps text, offers email');
 ok((await btn.textContent())==='Send message'&&await btn.getAttribute('aria-disabled')==='false',tag+' button restored');
 await p.screenshot({path:OUT+'/form-error-'+w+'-'+theme+'.png'});
 // loading, duplicate protection, success
 mode='ok';before=sent.length;await btn.focus();await p.keyboard.press('Enter');await p.keyboard.press('Enter');await btn.click({force:true});
 await p.evaluate(()=>contactform.requestSubmit());
 ok((await btn.textContent())==='Sending…'&&await btn.getAttribute('aria-disabled')==='true',tag+' loading state');
 ok(await p.$eval('[name=message]',e=>e.readOnly)&&await p.$eval('[name=type]',e=>e.disabled),tag+' fields locked');
 if(w===390)await p.screenshot({path:OUT+'/form-sending-'+theme+'.png'});
 await p.waitForFunction(()=>/has been sent/.test(feedback.textContent));
 ok(sent.length===before+1,tag+' sent exactly once: '+(sent.length-before));
 ok(await p.inputValue('[name=name]')===''&&!(await p.$eval('[name=type]',e=>e.disabled))&&!(await p.$eval('[name=name]',e=>e.readOnly)),tag+' reset and unlocked');
 ok(sent.at(-1).reply_to==='asha@example.com',tag+' reply-to');
 await note.scrollIntoViewIfNeeded();await p.screenshot({path:OUT+'/form-ok-'+w+'-'+theme+'.png'});
 // network failure
 await c.route('**/api/contact',r=>r.abort());await fill();await btn.click();await p.waitForFunction(()=>/Check your connection/.test(feedback.textContent));ok(true,tag+' offline');
 await c.unroute('**/api/contact');
 ok(await over()&&await p.$eval('#contact',d=>d.scrollWidth<=d.clientWidth+1),tag+' dialog overflow');
 await p.addScriptTag({content:axeSrc});
 const v=await p.evaluate(()=>axe.run({include:[['#contact'],['.footer']]},{resultTypes:['violations']}).then(r=>r.violations.map(x=>x.id+' '+x.nodes[0].target)));
 ok(!v.length,tag+' axe '+v);ok(!errors.length,tag+' page errors '+errors);
 await c.close()}
// preview of the email itself
const q=await b.newPage({viewport:{width:640,height:520}});await q.setContent(sent.at(-1).html);await q.screenshot({path:OUT+'/email.png'});
await b.close();server.close();done()})().catch(crash);
