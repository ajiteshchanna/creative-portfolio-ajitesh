// Compares the working dist/ with the one in an earlier commit: screenshots of every screen state, element
// positions, computed styles and network requests. Exits 1 if pixels, positions or requests are wrong;
// style differences are listed for review. Usage: node compare.js [ref=HEAD] [desktop,tablet,mobile,narrow]
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');
const { root, OUT, launch, serve } = require('./helpers');

const ref = process.argv[2] || 'HEAD';
const sizes = (process.argv[3] || 'desktop,tablet,mobile,narrow').split(',');
const NOISE_PIXELS = 500, NOISE_DELTA = 10;

function exportRef(name) {
  const dir = path.join(OUT, 'baseline-' + process.pid);
  fs.mkdirSync(dir, { recursive: true });
  const tar = execFileSync('git', ['archive', '--format=tar', name, 'dist'], { cwd: root, maxBuffer: 1 << 29 });
  execFileSync('tar', ['-xf', '-'], { cwd: dir, input: tar });
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'dist');
}

const opt={desktop:{viewport:{width:1440,height:900}},tablet:{viewport:{width:768,height:1024},hasTouch:true,isMobile:true,deviceScaleFactor:2},mobile:{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3},narrow:{viewport:{width:320,height:700},hasTouch:true,isMobile:true}};
const settle=p=>p.evaluate(async()=>{document.activeElement&&document.activeElement.blur();await document.fonts.ready;
 const vis=[...document.images].filter(i=>i.getClientRects().length);vis.forEach(i=>i.loading='eager');await Promise.all(vis.map(i=>i.decode().catch(()=>{})));await new Promise(r=>setTimeout(r,350))});
const close=id=>p=>p.evaluate(i=>document.querySelector(i).close(),id);
const click=s=>async p=>{await p.evaluate(x=>document.querySelector(x).click(),s)};
const STATES=[['page',null],['stories',click('#writing-tab-stories')],['poetry',click('#writing-tab-poetry')],['films',click('#tab-film')],['music',click('#tab-music')],
 ...[['articles','#writing-articles'],['stories-all','#writing-stories'],['poems-all','#writing-poetry'],['films-all','#panel-film']].map(([n,s])=>[n,async p=>{await click('#tab-writing')(p);await p.evaluate(x=>document.querySelector(x+' .media-view-all').click(),s)},close('#media-archive')]),
 ['gallery',click('.controls .gallery-trigger'),close('#gallery')],['contact',click('.contact-trigger'),close('#contact')],
 ...[0,4,8].map(i=>['poem'+i,p=>p.evaluate(n=>openPoem(n),i),p=>p.evaluate(()=>document.querySelector('#poem-reader').close())])];
async function open(b,url,size,theme){
 const c=await b.newContext({...opt[size],reducedMotion:'reduce'});await c.addInitScript(t=>{localStorage.setItem('ac-theme',t);localStorage.setItem('ac-sound','off')},theme);
 const p=await c.newPage(),bad=[],got=new Set();p.on('pageerror',e=>bad.push(e.message));p.on('console',m=>m.type()==='error'&&bad.push(m.text()));
 p.on('requestfailed',r=>bad.push('failed '+r.url()));p.on('response',r=>{got.add(new URL(r.url()).pathname);r.status()>=400&&bad.push(r.status()+' '+r.url())});
 await p.goto(url,{waitUntil:'networkidle'});return{c,p,bad,got}}
// Only elements that are rendered, and pseudo-elements only where they generate something.
const snap=p=>p.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return[e.tagName+'.'+(e.getAttribute('class')||''),[r.x,r.y,r.width,r.height].map(Math.round).join(),['',':before',':after'].map(s=>{const c=getComputedStyle(e,s||null);if(s&&c.content==='none')return'';let o='';for(const k of c)o+=k+s+'\t'+c.getPropertyValue(k).replaceAll(location.origin,'')+'\n';return o}).join('')]}));
(async()=>{const b=await launch(),OLD=await serve(exportRef(ref)),NEW=await serve();
 for(const size of sizes)for(const theme of ['light','dark']){
  const a=await open(b,OLD,size,theme),n=await open(b,NEW,size,theme);
  const differ=[],props={};let boxes=0,elements=0;
  for(const [name,enter,leave] of STATES){
   const shots=[];for(const r of [a,n]){await r.p.bringToFront();if(enter)await enter(r.p);await settle(r.p);shots.push(await r.p.screenshot({fullPage:!leave,animations:'disabled'}))}
   if(!shots[0].equals(shots[1])){const [x,y]=await Promise.all(shots.map(s=>sharp(s).raw().toBuffer({resolveWithObject:true})));
    let px=0,max=0;if(x.info.width===y.info.width&&x.info.height===y.info.height){const ch=x.info.channels;for(let i=0;i<x.data.length;i+=ch){let d=0;for(let k=0;k<3;k++)d=Math.max(d,Math.abs(x.data[i+k]-y.data[i+k]));if(d){px++;max=Math.max(max,d)}}}else px=max=-1;
    // A few faint pixels differ even between identical builds.
    if(px<0||px>NOISE_PIXELS||max>NOISE_DELTA){differ.push(name+(px<0?':different size':':'+px+'px,delta'+max));['old','new'].forEach((t,i)=>fs.writeFileSync(path.join(OUT,size+'-'+theme+'-'+name+'-'+t+'.png'),shots[i]))}}
   const s=await snap(a.p),t=await snap(n.p);
   if(s.length!==t.length)differ.push(name+': element count '+s.length+'/'+t.length);else{elements+=s.length;s.forEach((e,i)=>{if(e[1]!==t[i][1])boxes++;if(e[2]!==t[i][2]){const q=new Map(t[i][2].split('\n').map(l=>l.split('\t')));for(const l of e[2].split('\n')){const [k,v]=l.split('\t');if(q.get(k)!==v)(props[k]??=new Set()).add(t[i][0])}}})}
   if(leave){await leave(a.p);await leave(n.p)}}
  for(const r of [a,n]){await r.p.waitForLoadState('networkidle');await r.c.close()}
  console.log(size,theme,'| states',STATES.length,'| screenshots differing:',differ.join(' ')||'none','| moved boxes',boxes,'of',elements,'| failed requests/errors old',a.bad.length,'new',n.bad.length,n.bad.slice(0,3).join(' '),'| files requested',a.got.size,n.got.size,'same set:',[...a.got].sort().join()===[...n.got].sort().join());
  if(differ.length||boxes||n.bad.length)process.exitCode=1;
  console.log('  style differences:',Object.entries(props).map(([k,v])=>k+' ['+[...v].slice(0,4).join(' ')+(v.size>4?' +'+(v.size-4):'')+']').join('; ')||'none')}
 await b.close()})().catch(e=>{console.log('CRASH',e.message);process.exit(1)});
