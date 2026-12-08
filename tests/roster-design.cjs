/* Roster design (clean and calm): plain rectangles everywhere inside the roster page except the event banner (and the Huddle frame),
   larger type, chip states, the phone's stacked cards, reduced motion, the saved flash, section bars only on a youth day, the
   exported image (2400px, one row per duty, only the title bar slanted) and AA contrast in both themes and both teams.
   Standalone: node tests/roster-design.cjs  (NODE_PATH=$(npm root -g)). Port: PORT env or a free one. */
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
const SEED=fs.readFileSync(path.join(__dirname,'verify.cjs'),'utf8').match(/const SEED=`([\s\S]*?)`;\n/)[1];
function serve(){return new Promise((res,rej)=>{
  const s=http.createServer((q,r)=>{
    const rel=decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/,'')||'index.html';
    const f=path.resolve(ROOT,rel);
    if(f!==ROOT&&!f.startsWith(ROOT+path.sep)){r.writeHead(403);return r.end();}
    fs.readFile(f,(e,b)=>{ if(e){r.writeHead(404);return r.end();}
      const T={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png'};
      r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'}); r.end(b); });
  });
  s.on('error',rej); s.listen(Number(process.env.PORT)||0,'127.0.0.1',()=>res(s)); });}
let bad=0; const chk=(c,l,x)=>{ if(!c)bad++; console.log((c?'PASS ':'FAIL ')+l+(!c&&x?'  ['+x+']':'')); };
(async()=>{
const srv=await serve(); const BASE='http://127.0.0.1:'+srv.address().port; const b=await chromium.launch({args:['--no-sandbox']});
const open=async(file,vp,o)=>{ o=o||{};
  const ctx=await b.newContext({viewport:vp,isMobile:!!o.touch,hasTouch:!!o.touch,reducedMotion:o.reduce?'reduce':'no-preference'});
  await ctx.addInitScript(t=>{ try{ localStorage.setItem('iv_theme',t); }catch(e){} },o.theme||'dark');
  const p=await ctx.newPage(); await ctx.route(u=>!String(u).startsWith(BASE),r=>r.abort());
  p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
  await p.goto(BASE+'/'+file,{waitUntil:'domcontentloaded'});
  await p.addStyleTag({content:'.noaccess{display:none!important}#loginScreen{display:none!important}#ivVeil{display:none!important}'});
  await p.waitForTimeout(2300);
  await p.evaluate(`(${SEED})(['tl_'+PAGE_TEAM.toLowerCase()])`);
  /* States worth styling: an away conflict, a cannot-do conflict, a hand-set duty and a long name; no database, so saves are stubbed. */
  await p.evaluate(()=>{
    const r=ROSTERS[1], keys=Object.keys(r.assign), dt=EVENTS[0].date;
    const first=(r.assign[keys[0]].m||[])[0]||(r.assign[keys[0]].f||[])[0]; MEMBERS.find(m=>m.id===first.id).away=[dt];
    const sec=(r.assign[keys[1]].f||[])[0]||(r.assign[keys[1]].m||[])[0]; MEMBERS.find(m=>m.id===sec.id).prefs={prefer:[],avoid:[],cannot:[keys[1]]};
    r.manual[keys[2]]=true; const l=(r.assign[keys[3]].m||[])[0]; if(l) l.name='Alexander Montgomery-Featherstone';
    saveRoster=async()=>true; setOnCalendar=async(ev,w)=>{ev.confirmed=w;return true;};
  });
  return p; };
const lum=c=>{ const f=v=>{ v/=255; return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4); }; return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]); };
const ratio=(a,b)=>{ const x=lum(a),y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
const PARSE=`(s)=>{ let m=s.match(/color\\(srgb ([\\d.]+) ([\\d.]+) ([\\d.]+)/); if(m) return [m[1]*255,m[2]*255,m[3]*255];
  m=s.match(/rgba?\\(([\\d.]+)[, ]+([\\d.]+)[, ]+([\\d.]+)/); return m?[+m[1],+m[2],+m[3]]:null; }`;

for(const file of ['teama.html','teamb.html']){ for(const theme of ['dark','light']){
  const tag=file.replace('.html','').replace('team','Team ').toUpperCase().replace('TEAM ','Team ')+' '+theme;
  const p=await open(file,{width:1440,height:1000},{theme});
  await p.evaluate(()=>{ nav('roster'); openFullRoster(1); });
  await p.waitForTimeout(1700);
  // 1. shapes: nothing inside the roster page is slanted (clip-path) except the event banner and the huddle frame; type is large
  const r=await p.evaluate(`(async()=>{ const P=${PARSE}, cs=e=>getComputedStyle(e), q=s=>document.querySelector('#body-roster '+s);
    const o={slanted:[],bigRadius:[]};
    for(const e of document.querySelectorAll('#body-roster *')){
      if(e.closest('.ev-banner,.vh-frame')) continue;
      if(cs(e).clipPath!=='none') o.slanted.push(e.tagName+'.'+String(e.className).slice(0,30));
      if(!/^(IMG|SVG|svg|path|circle)$/.test(e.tagName)&&/\d/.test(cs(e).borderTopLeftRadius)&&parseFloat(cs(e).borderTopLeftRadius)>6&&!/cal-legend|dot|av|cy-prog/.test(String(e.className))&&e.getBoundingClientRect().width>40) o.bigRadius.push(e.tagName+'.'+String(e.className).slice(0,30)+':'+cs(e).borderTopLeftRadius);
    }
    o.banner=cs(q('.ev-banner')).clipPath;
    o.n=document.querySelectorAll('#body-roster *').length;
    const size=s=>{ const e=q(s); return e?parseFloat(cs(e).fontSize):0; };
    o.chip=size('.cellwrap button.chip:not(.blank):not(.add)'); o.dn=size('table.duty td.dn2'); o.dnw=+cs(q('table.duty td.dn2')).fontWeight; o.th=size('table.duty thead th'); o.add=size('.chip.add');
    o.cellsPlain=[...document.querySelectorAll('#body-roster table.duty :is(th,td)')].every(e=>cs(e).clipPath==='none');
    o.rowH=Math.round(q('table.duty tr[data-duty]').getBoundingClientRect().height);
    o.hasSec=!!q('table.duty tr.sec');
    const pairs={};
    const pair=(k,sel,bgSel)=>{ const e=q(sel); if(!e) return; const bg=P(cs(bgSel?q(bgSel):e).backgroundColor), fg=P(cs(e).color); pairs[k]=[fg,bg]; };
    pair('header','table.duty thead th'); pair('duty','table.duty td.dn2'); pair('chip','.cellwrap button.chip:not(.blank):not(.add):not(.away):not(.cannot)');
    pair('away','.chip.away'); pair('cannot','.chip.cannot'); pair('banner','.ev-banner .t','.ev-banner'); pair('tag','.ev-banner .u');
    o.pairs=pairs; o.states={away:!!q('.chip.away'),cannot:!!q('.chip.cannot'),man:!!q('.chip.man'),blank:!!q('.chip.blank'),add:!!q('.chip.add'),note:/cannot do/.test(q('.chip.cannot')?q('.chip.cannot').textContent:'')};
    return o; })()`);
  chk(r.slanted.length===0&&/^polygon/.test(r.banner),tag+'  no shape inside the roster page is slanted; the event banner keeps its slant',JSON.stringify({s:r.slanted.slice(0,6),b:r.banner}));
  chk(r.bigRadius.length===0&&r.cellsPlain,tag+'  shapes are plain rectangles (corner rounding at most a few px)',JSON.stringify(r.bigRadius.slice(0,5)));
  const bn=await p.evaluate(()=>{ const b=document.querySelector('#body-roster .ev-banner'), cs=getComputedStyle(b), t=b.querySelector('.t'), d=b.querySelector('.d'), u=b.querySelector('.u'), lg=b.querySelector('.bn-logo');
    return {clip:cs.clipPath.slice(0,8),bg:cs.backgroundColor,blue:getComputedStyle(b.querySelector('.bn-blue')).backgroundColor,t:t.textContent,eye:b.querySelector('.bn-eye').textContent,
      dbg:getComputedStyle(d).backgroundColor,ubg:getComputedStyle(u).backgroundColor,ghost:b.querySelector('.bn-ghost').textContent,logo:!!lg&&lg.getBoundingClientRect().width>0&&lg.naturalWidth>0,
      ring:getComputedStyle(lg).boxShadow,noGrad:!/gradient/.test(cs.backgroundImage)}; });
  const wantA=file==='teama.html', ac=wantA?'rgb(44, 138, 83)':'rgb(217, 83, 61)';
  chk(bn.clip==='polygon('&&bn.bg==='rgb(22, 50, 127)'&&bn.blue==='rgb(29, 79, 154)'&&bn.noGrad&&bn.logo&&bn.ring.indexOf(ac)>=0&&bn.dbg===(wantA?'rgb(35, 117, 63)':'rgb(184, 67, 46)')&&bn.ubg==='rgb(255, 255, 255)'&&bn.ghost===(wantA?'A':'B')&&bn.eye==='IV - AUCKLAND CENTRE'&&/^Team [AB] · /.test(bn.t),tag+'  event bar: navy base, IV blue panel, team-colour accents, date and uniform tags, logo ring and ghost letter',JSON.stringify(bn));
  const ln=await p.evaluate(()=>[...document.querySelectorAll('#body-roster table.duty th,#body-roster table.duty td')].filter(c=>['Left','Right','Top','Bottom'].some(s=>parseFloat(getComputedStyle(c)['border'+s+'Width'])>0)).length);
  chk(ln===0,tag+'  no thin divider lines inside the roster table (fills only)',String(ln));
  chk(r.chip>=17&&r.add>=17&&r.dn>=17&&r.dnw>=700&&r.th>=15,tag+'  type: names and chips >= 17px, duty names 17px bold, header row >= 15px',JSON.stringify({chip:r.chip,add:r.add,dn:r.dn,w:r.dnw,th:r.th}));
  chk(r.states.away&&r.states.cannot&&r.states.man&&r.states.blank&&r.states.add&&r.states.note,tag+'  chip states render: away, cannot do (in words), hand-set, blank, add',JSON.stringify(r.states));
  const bad2=Object.entries(r.pairs).map(([k,[f,g]])=>[k,ratio(f,g)]).filter(([k,v])=>v<4.5);
  chk(Object.keys(r.pairs).length>=6&&!bad2.length,tag+'  text contrast >= 4.5:1 (header, duty name, chips, banner, tag)',JSON.stringify(Object.fromEntries(Object.entries(r.pairs).map(([k,[f,g]])=>[k,+ratio(f,g).toFixed(2)]))));
  // huddle frame still wraps the roster, with the same slanted header inside
  const h=await p.evaluate(async()=>{ ROSTERS[1].huddle=true; renderRoster(); await new Promise(r=>setTimeout(r,300));
    const f=document.querySelector('#body-roster .vh-frame'), th=document.querySelector('#body-roster .vh-frame table.duty thead th'), rec=document.querySelector('#body-roster .vh-rec');
    const de=document.documentElement, o={frame:!!f,th:th?getComputedStyle(th).clipPath:'',rec:rec?getComputedStyle(rec).clipPath.slice(0,8):'',over:de.scrollWidth-de.clientWidth};
    delete ROSTERS[1].huddle; renderRoster(); return o; });
  chk(h.frame&&h.th==='none'&&(h.rec==='polygon('||innerWidth<560)&&h.over<=0,tag+'  Volunteer Huddle frame (with its slanted REC chip) wraps the plain roster, no horizontal scroll',JSON.stringify(h));
  // cycle view: day card, side column and the Satada cards use the same language
  const c=await p.evaluate(async()=>{ const k=CYCLES.find(c=>c.status!=='historic').k;
    for(let i=0;i<7;i++) EVENTS.push({id:60+i,team:i%3===2?(PAGE_TEAM==='A'?'B':'A'):PAGE_TEAM,date:addDaysLocal(weekStart(nzTodayISO()),i+7),name:'Satada - Day '+i,type:'satada',uniform:'Casual',confirmed:false});
    ROSTER_VIEW='cycles'; renderRoster(); await new Promise(r=>setTimeout(r,300));
    const o={sat:document.querySelectorAll('#body-roster .cy-grid.sat .cy-card').length, satClip:getComputedStyle(document.querySelector('#body-roster .cy-card')).clipPath.slice(0,8)};
    EVENTS.push({id:31,team:PAGE_TEAM,date:addDaysLocal(cyStart(k),1),name:'Day',type:'friday',uniform:'Casual',youth:true,confirmed:true}); ROSTERS[31]=generateEventData(EVENTS[EVENTS.length-1]);
    openCycle(k); openDay(31,true); await new Promise(r=>setTimeout(r,500));
    const q=s=>document.querySelector('#body-roster '+s);
    o.hasSide=!!q('.cv-card'); o.hasDay=!!q('.cv-day');
    o.slanted=[...document.querySelectorAll('#body-roster *')].filter(e=>!e.closest('.ev-banner,.vh-frame')&&getComputedStyle(e).clipPath!=='none').map(e=>e.tagName+'.'+String(e.className).slice(0,24)).slice(0,6);
    o.dayName=parseFloat(getComputedStyle(q('.cv-day td.dn2')||q('.cv-day')).fontSize);
    ROSTER_VIEW='cycles'; renderRoster(); await new Promise(r=>setTimeout(r,300));
    o.slantedPicker=[...document.querySelectorAll('#body-roster *')].filter(e=>!e.closest('.ev-banner,.vh-frame')&&getComputedStyle(e).clipPath!=='none').length;
    return o; });
  chk(c.sat===7&&c.hasSide&&c.hasDay&&c.slanted.length===0&&c.slantedPicker===0&&c.dayName>=17,tag+'  cycle cards, Satada nights, side column and day cards are plain rectangles (day-card duty names >= 17px)',JSON.stringify(c));
  chk(p.errs.length===0,tag+'  no page errors',p.errs.slice(0,2).join(';')); await p.context().close(); } }

// phone: one duty per stacked card, no sideways scroll, 44px targets
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:390,height:844},{touch:true});
  await p.evaluate(()=>{ nav('roster'); openFullRoster(1); }); await p.waitForTimeout(1700);
  const r=await p.evaluate(()=>{ const de=document.documentElement, q=s=>[...document.querySelectorAll('#body-roster '+s)];
    const rows=q('table.duty tr[data-duty]'), cs=e=>getComputedStyle(e), o={};
    o.over=de.scrollWidth-de.clientWidth; o.head=cs(q('table.duty thead')[0]).display; o.rows=rows.length;
    o.stacked=rows.length>0&&rows.every(tr=>{ const d=tr.querySelector('td.dn2').getBoundingClientRect(), m=tr.querySelector('td[data-col="Male"]').getBoundingClientRect(),
      f=tr.querySelector('td[data-col="Female"]').getBoundingClientRect(), t=tr.getBoundingClientRect();
      return d.bottom<=m.top+1&&m.bottom<=f.top+1&&d.left>=t.left&&m.right<=t.right+1&&f.right<=t.right+1&&t.width<=innerWidth; });
    o.label=getComputedStyle(q('table.duty td[data-col="Male"]')[0],'::before').content+' '+getComputedStyle(q('table.duty td[data-col="Female"]')[0],'::before').content;
    o.cardClip=cs(rows[0]).clipPath; o.nameSize=parseFloat(cs(q('table.duty td.dn2')[0]).fontSize); o.chipSize=parseFloat(cs(q('.cellwrap button.chip:not(.add)')[0]).fontSize);
    const taps=[...document.querySelectorAll('#page-roster button,#page-roster .btn,#page-roster .chip')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;});
    o.small=taps.filter(e=>e.getBoundingClientRect().height<44).length; o.taps=taps.length; return o; });
  chk(r.over<=0&&r.head==='none'&&r.rows>10&&r.stacked,file+'  390px: stacked cards, one duty each, Male above Female, no horizontal scroll',JSON.stringify(r));
  chk(/Male/.test(r.label)&&/Female/.test(r.label),file+'  390px: each name row is labelled (Male, Female)',r.label);
  const rad=await p.evaluate(()=>[...document.querySelectorAll('#body-roster table.duty tr, #body-roster .chip, #body-roster .btn')].filter(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)>6).length);
  const pb=await p.evaluate(()=>{ const b=document.querySelector('#body-roster .ev-banner'), q=s=>getComputedStyle(b.querySelector(s)).display, r=b.getBoundingClientRect(); return {ghost:q('.bn-ghost'),logo:q('.bn-logo'),right:q('.bn-r'),over:r.right-innerWidth,wrap:b.querySelector('.bn-tags').getBoundingClientRect().right<=r.right+1,t:parseFloat(getComputedStyle(b.querySelector('.t')).fontSize)}; });
  chk(pb.ghost==='none'&&pb.logo==='none'&&pb.right==='none'&&pb.over<=0&&pb.wrap,file+'  390px: event bar drops the ghost letter, logo patch and extra stripes; tags wrap inside the bar',JSON.stringify(pb));
  chk(rad===0,file+'  390px: cards, section bars, chips and buttons are plain (corner rounding <= 6px)',String(rad));
  chk(r.cardClip==='none'&&r.nameSize>=17&&r.chipSize>=17,file+'  390px: cards are plain, duty names and chips keep the larger type (>= 17px)',JSON.stringify({c:r.cardClip,n:r.nameSize,ch:r.chipSize}));
  chk(r.small===0&&r.taps>20,file+'  390px: every roster tap target is at least 44px',JSON.stringify({small:r.small,taps:r.taps}));
  chk(p.errs.length===0,file+'  390px no page errors'); await p.context().close(); }

// section bars: none on a regular day; ADULTS and YOUTH CONGREGATION (REC) when the youth congregation is on (screen, WhatsApp text)
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1440,height:1000},{theme:'light'});
  const r=await p.evaluate(async()=>{
    const mk=(id,n,youth)=>{ const ev={id,team:PAGE_TEAM,date:addDaysLocal(nzTodayISO(),n),name:'Friday Majlis',type:'friday',uniform:'Casual',youth,confirmed:true}; EVENTS.push(ev); ROSTERS[id]=generateEventData(ev); return ev; };
    const reg=mk(81,3,false), yo=mk(82,4,true); const o={};
    { const t0=nzTodayISO(), k=CYCLES.find(c=>c.status!=='historic'&&addDaysLocal(cyStart(c.k),1)>t0).k; yo.date=addDaysLocal(cyStart(k),1); ROSTERS[82]=generateEventData(yo); window.__yk=k; }
    const secs=()=>[...document.querySelectorAll('#body-roster table.duty tr.sec td')].map(e=>e.textContent.trim());
    nav('roster'); openFullRoster(81); await new Promise(r=>setTimeout(r,500)); o.regSecs=secs(); o.regHtml=/ADULTS\s*(&amp;|&)\s*YOUTH/i.test(document.getElementById('body-roster').innerHTML);
    openFullRoster(82); await new Promise(r=>setTimeout(r,500)); o.youthSecs=secs();
    const rows=[...document.querySelectorAll('#body-roster table.duty tbody tr')].map(t=>t.classList.contains('sec')?'S':'R'); o.order=rows.join('');
    const secEls=[...document.querySelectorAll('#body-roster table.duty tr.sec td')]; o.secSize=parseFloat(getComputedStyle(secEls[0]).fontSize); o.secClip=getComputedStyle(secEls[0]).clipPath;
    // copy text
    let got=''; const old=navigator.clipboard&&navigator.clipboard.writeText; Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{got=t;}},configurable:true});
    selEventId=81; await copyRoster(); o.copyReg=got; selEventId=82; await copyRoster(); o.copyYouth=got;
    // cycle view day card of the youth night
    openCycle(window.__yk); openDay(82,true); await new Promise(r=>setTimeout(r,500)); o.daySecs=secs();
    return o; });
  chk(r.regSecs.length===0&&!r.regHtml,file+'  regular day: no section bar and no ADULTS & YOUTH label',JSON.stringify(r.regSecs));
  chk(JSON.stringify(r.youthSecs)==='["ADULTS","YOUTH CONGREGATION (REC)"]'&&/^SR/.test(r.order)&&r.secSize>=15&&r.secClip==='none',file+'  youth day: plain ADULTS and YOUTH CONGREGATION (REC) bars (>= 15px)',JSON.stringify({s:r.youthSecs,sz:r.secSize,c:r.secClip}));
  chk(JSON.stringify(r.daySecs)==='["ADULTS","YOUTH CONGREGATION (REC)"]',file+'  youth day card in the cycle view shows the same two sections',JSON.stringify(r.daySecs));
  chk(!/ADULTS|YOUTH|REC/.test(r.copyReg)&&/\*ADULTS\*/.test(r.copyYouth)&&/\*YOUTH CONGREGATION \(REC\)\*/.test(r.copyYouth)&&r.copyYouth.indexOf('ADULTS')<r.copyYouth.indexOf('YOUTH CONGREGATION'),file+'  Copy (WhatsApp): no section lines on a regular day; ADULTS and YOUTH CONGREGATION (REC) headings on a youth day',JSON.stringify({reg:r.copyReg.slice(0,120),y:r.copyYouth.slice(0,200)}));
  chk(p.errs.length===0,file+'  sections no page errors',p.errs.slice(0,2).join(';')); await p.context().close(); }

// motion: the reveal animates normally, is off under prefers-reduced-motion, and never blocks a click
for(const reduce of [false,true]){
  const p=await open('teama.html',{width:1440,height:1000},{reduce});
  const r=await p.evaluate(async()=>{ nav('roster'); openFullRoster(1); await new Promise(r=>setTimeout(r,120));
    const cs=e=>getComputedStyle(e), tr=document.querySelectorAll('#body-roster table.duty tbody tr')[3], el=document.getElementById('body-roster');
    const o={cls:el.classList.contains('rs-enter'),row:cs(tr).animationName,delay:cs(tr).animationDelay};
    /* a click lands on a chip while the reveal is still running */
    const chip=document.querySelector('#body-roster .cellwrap button.chip.add'); let hit=false; const old=window.addToSlot; window.addToSlot=function(){ hit=true; };
    const r2=chip.getBoundingClientRect(); const top=document.elementFromPoint(r2.left+r2.width/2,r2.top+r2.height/2); o.hit=!!top&&(top===chip||chip.contains(top)); window.addToSlot=old;
    await new Promise(r=>setTimeout(r,1700)); o.after=el.classList.contains('rs-enter');
    o.flashNone=true; const c=document.querySelector('#body-roster .cellwrap button.chip'); c.classList.add('flash'); o.flash=cs(c).animationName; c.classList.remove('flash');
    return o; });
  chk(reduce?(r.row==='none'&&r.flash==='none'):(r.cls&&/rsRise/.test(r.row)&&r.delay!=='0s'&&/rsChipSaved/.test(r.flash)),'motion  '+(reduce?'reduced motion: reveal and flash animations are off':'staggered reveal and the flash animation run'),JSON.stringify(r));
  chk(r.hit&&!r.after,'motion  '+(reduce?'reduced: ':'')+'a chip is clickable during the reveal, and the reveal class clears itself',JSON.stringify(r));
  chk(p.errs.length===0,'motion  no page errors'); await p.context().close(); }

// the saved flash: a hand assign marks the row that stored, a generate marks every row shown
{ const p=await open('teama.html',{width:1440,height:1000});
  const r=await p.evaluate(async()=>{ nav('roster'); openFullRoster(1); await new Promise(r=>setTimeout(r,1700));
    const ev=EVENTS[0], key=dutiesForEvent(ev)[4].key, o={before:document.querySelectorAll('#body-roster tr.saved').length};
    PICKER_CTX={dutyKey:key,arr:'m',idx:0,gender:'Male'}; await applyPick(MEMBERS.find(m=>m.gender==='Male'&&m.id>30).id);
    await new Promise(r=>setTimeout(r,150));
    const rows=[...document.querySelectorAll('#body-roster tr.saved')]; o.rows=rows.map(x=>x.getAttribute('data-duty')); o.key=key; o.chip=!!document.querySelector('#body-roster .chip.flash');
    o.anim=rows[0]?getComputedStyle(rows[0].querySelector('td.dn2')).animationName:'';
    await new Promise(r=>setTimeout(r,2300)); o.cleared=document.querySelectorAll('#body-roster tr.saved').length===0;
    await generateDay(ev.id); await new Promise(r=>setTimeout(r,200)); o.gen=document.querySelectorAll('#body-roster tr.saved').length;
    return o; });
  chk(r.before===0&&r.rows.length===1&&r.rows[0]===r.key&&r.chip&&/rsRowSaved/.test(r.anim),'flash   a hand assign flashes the saved duty row and its chip',JSON.stringify(r));
  chk(r.cleared&&r.gen>5,'flash   the flash clears itself, and a generate flashes the rows it stored',JSON.stringify(r));
  chk(p.errs.length===0,'flash   no page errors',p.errs.slice(0,2).join(';')); await p.context().close(); }

// export: one 2400px image, landscape table with ONE ROW PER DUTY (people joined with " / "), only the title bar slanted (SVG caps),
// nothing under 26px, 7:1 contrast, section bars only on a youth day, and the huddle band variant
for(const [file,bar] of [['teama.html','#2c8a53'],['teamb.html','#d9533d']]){ for(const [mode,theme] of [['regular','light'],['regular','dark'],['youth','light'],['youth','dark'],['huddle','light'],['huddle','dark'],['long','light']]){
  const p=await open(file,{width:1440,height:1000});
  const r=await p.evaluate(async([mode,theme])=>{ const o={}; ensureH2C=async()=>{}; const dls=[]; HTMLAnchorElement.prototype.click=function(){ dls.push(this.download); };
    const ev={id:90,team:PAGE_TEAM,date:addDaysLocal(nzTodayISO(),3),name:'Friday Majlis',type:'friday',uniform:'Casual',youth:mode==='youth',confirmed:true}; EVENTS.push(ev); ROSTERS[90]=generateEventData(ev);
    if(mode==='huddle') ROSTERS[90].huddle=true;
    if(mode==='long'){ const a=ROSTERS[90].assign; let k=0; for(const key of Object.keys(a)) for(const g of ['m','f']) (a[key][g]||[]).forEach(x=>{ x.name=['Alexander Montgomery-Featherstone','Mohammed Rafiq Hussain Jiwani','Rukhsana Begum Meghji-Lalani'][(k++)%3]; }); }
    const P=s=>{ const m=s.match(/rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+))?/); return m?[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]]:null; };
    const lum=c=>{ const f=v=>{ v/=255; return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4); }; return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]); };
    const ratio=(a,b)=>{ const x=lum(a),y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
    const bgOf=e=>{ for(let n=e;n;n=n.parentElement){ const c=P(getComputedStyle(n).backgroundColor); if(c&&c[3]>0.5) return c; } return [255,255,255]; };
    window.html2canvas=async (el,opt)=>{
      const cr=el.getBoundingClientRect(); o.w=Math.round(cr.width); o.h=Math.round(cr.height); o.scale=opt.scale; o.px=Math.round(cr.width*opt.scale)*Math.round(cr.height*opt.scale); o.cw=Math.round(cr.width*opt.scale);
      const rows=[...el.querySelectorAll('tbody tr[data-rx-row]')]; o.rows=rows.length; o.expected=rosterLines(ev).length;
      o.joined=rows.some(t=>t.cells[1].querySelectorAll('.rx-nm i').length>0&&t.cells[1].querySelectorAll('.rx-nms').length===1);
      { const cs=x=>getComputedStyle(x), tw=el.querySelector('.rx-tw'), th=el.querySelector('table.rx-th'), thc=th.querySelector('th'), r0=rows[0], d0=r0.cells[0], tb=el.querySelector('table.rx-tb');
        o.tbl={border:cs(tw).borderTopWidth+' '+cs(tw).borderTopColor, head:cs(th).backgroundColor, line:cs(th).borderBottomWidth, hw:cs(thc).fontWeight, hc:cs(thc).color, page:cs(el).backgroundColor, ftc:cs(el.querySelector('.rx-ft')).color,
          lines:[...el.querySelectorAll('.rx-tw td,.rx-tw th')].filter(c=>['Left','Right','Top','Bottom'].some(s=>parseFloat(cs(c)['border'+s+'Width'])>0)).length, dutyDiff:rows.every(tr=>cs(tr.cells[0]).backgroundColor!==cs(tr).backgroundColor), dutyBg:[...new Set(rows.map(tr=>cs(tr.cells[0]).backgroundColor))].sort().join('|'), dutyFg:cs(d0).color, nameFg:cs(r0.cells[1]).color, rowSeg:[...el.querySelectorAll('td.rx-secr')].map(x=>cs(x.parentElement).backgroundColor).join('|'),
          bar:(()=>{ const b=d0.querySelector('.rx-bar'), br=b.getBoundingClientRect(), dr=d0.getBoundingClientRect(); return cs(b).width+' '+cs(b).backgroundColor+' top'+Math.round(br.top-dr.top)+' bot'+Math.round(dr.bottom-br.bottom-0.01); })(), flush:Math.round(d0.getBoundingClientRect().left-tw.getBoundingClientRect().left-8), gap:Math.round(rows[1].getBoundingClientRect().top-r0.getBoundingClientRect().bottom),
          under:cs(d0).borderBottomWidth,pad:cs(d0).paddingTop+' '+cs(d0).paddingLeft, 
          fills:rows.every(tr=>[...tr.cells].slice(1).every(c=>cs(c).backgroundColor===cs(tr).backgroundColor)), alt:[...new Set(rows.map(tr=>cs(tr).backgroundColor))].sort().join('|'),
          ghost:!!el.querySelector('.rx-ghost'), topGap:Math.round(el.querySelector('.rx-title').getBoundingClientRect().top-cr.top), heads:[...th.querySelectorAll('th')].map(x=>x.textContent).join('|'), ids:/^\d{2}/.test(rows[0].cells[0].textContent)}; }
      o.shapes=el.querySelectorAll('.rx-sh').length; o.titleShapes=el.querySelectorAll('.rx-title .rx-sh').length; o.titleSvg=(()=>{ const v=el.querySelector('.rx-title>svg'), r=v.getBoundingClientRect(); return {w:Math.round(r.width),h:Math.round(r.height),fills:[...v.querySelectorAll('polygon')].map(x=>x.getAttribute('fill'))}; })(); o.logo=(()=>{ const i=el.querySelector('.rx-title .rx-blogo'); return !!i&&i.complete&&i.naturalWidth>0; })();
      o.clip=[...el.querySelectorAll('*')].filter(e=>getComputedStyle(e).clipPath!=='none').length;
      o.secs=[...el.querySelectorAll('td.rx-secr')].map(e=>e.textContent.trim());
      o.heads=[...el.querySelectorAll('thead th')].map(e=>e.textContent.trim()); 
      const wd=[...el.querySelectorAll('thead th')].map(e=>e.getBoundingClientRect().width/el.querySelector('table.rx-t').getBoundingClientRect().width); o.cols=wd.map(x=>Math.round(x*100));
      const tiny=[],low=[]; const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      while(w.nextNode()){ const t=w.currentNode, e=t.parentElement; if(!t.textContent.trim()||!e.getBoundingClientRect().width) continue; const cs=getComputedStyle(e); const inTitle=!!e.closest('.rx-title');
        if(parseFloat(cs.fontSize)<26) tiny.push(e.className+':'+t.textContent.trim().slice(0,12)+':'+cs.fontSize);
        const fg=P(cs.color), bg=(inTitle&&!e.closest('.rx-sh'))?(theme==='dark'?[29,79,154]:[212,227,248]):bgOf(e); if(fg&&!e.closest('.rx-ghost,.rx-none')&&ratio(fg,bg)<((inTitle||e.closest('.rx-secr,.rx-ft')||e.tagName==='I')?4.5:7)) low.push(e.tagName+'.'+e.className+':'+ratio(fg,bg).toFixed(2)); }
      o.tiny=tiny.slice(0,5); o.low=low.slice(0,5);
      const sz=s=>{ const e=el.querySelector(s); return e?parseFloat(getComputedStyle(e).fontSize):0; };
      o.sizes={t1:sz('.rx-t1'),t2:sz('.rx-tags .rx-sh-t'),eye:sz('.rx-eye'),th:sz('thead th'),d:sz('td.rx-d'),n:sz('td.rx-n'),sec:sz('td.rx-secr'),ft:sz('.rx-ft span'),org:sz('.rx-org')};
      o.overflow=[...el.querySelectorAll('td.rx-n,td.rx-d')].filter(td=>td.scrollWidth>td.clientWidth+1).length;
      o.caps=[...el.querySelectorAll('.rx-title .rx-sh')].every(sh=>[...sh.children].filter(c=>c.tagName.toLowerCase()==='svg').every(v=>v.querySelector('polygon')&&Math.abs(v.getBoundingClientRect().height-sh.getBoundingClientRect().height)<1.5&&v.getBoundingClientRect().width>=20));
      o.huddle=!!el.querySelector('.rx-vf'); o.rec=!!el.querySelector('.vh-recx polygon');
      o.stripe=rows.length>2&&getComputedStyle(rows[0]).backgroundColor!==getComputedStyle(rows[1]).backgroundColor;
      o.title=el.querySelector('.rx-t1').textContent; o.date=[...el.querySelectorAll('.rx-tags .rx-sh-t')].map(x=>x.textContent).join(' | '); o.eyebrow=el.querySelector('.rx-eye').textContent; o.noOldHead=!el.querySelector('.rx-head');
      o.ft=[...el.querySelectorAll('.rx-ft span')].map(x=>x.textContent); { const f=el.querySelector('.rx-ft'), sp=f.querySelector('span'); o.ftRight=Math.abs(sp.getBoundingClientRect().right-(f.getBoundingClientRect().right-4))<3&&getComputedStyle(f).borderTopWidth==='0px'&&getComputedStyle(f).borderBottomWidth==='0px'; }
      return {toDataURL:()=>'data:image/png;base64,AAAA'}; };
    selEventId=90; nav('roster'); openFullRoster(90); sb=null; setExportMode(theme); await exportPNG(); o.file=dls[0]; return o; },[mode,theme]);
  const t=file+' export '+mode+' '+theme+'  ';
  chk(r.w===2400&&r.scale>=1.25&&r.scale<=2&&r.cw>=3000&&(mode!=='regular'||r.cw>=3600)&&r.px<=16777216,t+'canvas is 2400px wide, drawn at up to 2x (a regular day at least 3600px wide, a tall one never under 3000px), under the 16.7M pixel limit of phones',JSON.stringify({w:r.w,h:r.h,s:r.scale,cw:r.cw,px:r.px}));
  chk(r.rows===r.expected&&r.rows>=15&&JSON.stringify(r.heads)==='["DUTY","MALE","FEMALE"]'&&r.cols.join()==='26,37,37'&&r.stripe,t+'one row per duty under DUTY | MALE | FEMALE (26/37/37), alternating tints',JSON.stringify({rows:r.rows,exp:r.expected,heads:r.heads,cols:r.cols}));
  if(mode==='regular'||mode==='youth') chk(r.joined,t+'people on one duty are joined on one line with " / "');
  const TK={light:{fills:['#a9c4ec','#d4e3f8','#1d4f9a','#16327f','#16327f','#1d4f9a','#1d4f9a'],border:'rgb(29, 79, 154)',head:'rgb(212, 227, 248)',hc:'rgb(22, 50, 127)',page:'rgb(241, 245, 252)',ftc:'rgb(74, 101, 145)',bar:'rgb(29, 79, 154)',dutyFg:{A:'rgb(20, 80, 43)',B:'rgb(107, 42, 33)'},rows:{A:'rgb(230, 242, 234)|rgb(255, 255, 255)',B:'rgb(251, 233, 228)|rgb(255, 255, 255)'},duty:{A:'rgb(214, 234, 220)|rgb(238, 243, 251)',B:'rgb(238, 243, 251)|rgb(247, 217, 209)'},nameFg:'rgb(12, 27, 51)'},
            dark:{fills:['#16327f','#1d4f9a','#16327f','#ffffff','#ffffff','#1d4f9a','#16327f'],border:'rgb(74, 134, 224)',head:'rgb(29, 79, 154)',hc:'rgb(255, 255, 255)',page:'rgb(8, 21, 51)',ftc:'rgb(188, 211, 245)',bar:'rgb(74, 134, 224)',dutyFg:{A:'rgb(143, 224, 174)',B:'rgb(255, 179, 163)'},rows:{A:'rgb(14, 33, 82)|rgb(22, 49, 107)',B:'rgb(14, 33, 82)|rgb(22, 49, 107)'},duty:{A:'rgb(10, 26, 66)|rgb(17, 42, 92)',B:'rgb(10, 26, 66)|rgb(17, 42, 92)'},nameFg:'rgb(255, 255, 255)'}}[theme];
  const tm=file==='teama.html'?'A':'B', srt=s=>s.split('|').sort().join('|');
  chk(r.titleShapes===2&&r.shapes===2&&r.caps&&r.clip===0&&r.titleSvg.w===2312&&r.titleSvg.h===300&&JSON.stringify(r.titleSvg.fills.slice().sort())===JSON.stringify(TK.fills.slice().sort()),t+'only the title bar is slanted: a 2312x300 inline SVG in the '+theme+' palette (team colour '+bar+' stays on the logo ring, date tag and event tint), tag shapes with measured caps; no clip-path anywhere',JSON.stringify({sh:r.shapes,caps:r.caps,clip:r.clip,svg:r.titleSvg}));
  chk(r.tbl.border==='8px '+TK.border&&r.tbl.head===TK.head&&r.tbl.line==='12px'&&r.tbl.hw==='800'&&r.tbl.hc===TK.hc&&r.tbl.heads==='DUTY|MALE|FEMALE'&&r.tbl.page===TK.page&&r.tbl.ftc===TK.ftc,t+'table: 8px border, header and text in the '+theme+' palette, 12px team-colour line, page '+TK.page,JSON.stringify(r.tbl));
  chk(r.tbl.lines===0,t+'no thin lines inside the table or header: no border on any cell, columns and rows are told apart by fill alone',String(r.tbl.lines));
  chk(r.tbl.bar==='12px '+TK.bar+' top12 bot12'&&r.tbl.flush===0&&r.tbl.gap===0&&r.tbl.pad==='24px 52px'&&r.tbl.fills&&srt(r.tbl.alt)===srt(TK.rows[tm])&&r.tbl.dutyDiff&&srt(r.tbl.dutyBg)===srt(TK.duty[tm])&&r.tbl.dutyFg===TK.dutyFg[tm]&&r.tbl.nameFg===TK.nameFg&&!r.tbl.ids,t+'rows: touch, alternate tint and plain, the duty cell a deeper tone of its row, bar '+TK.bar+' inset 12px, 24px padding, '+theme+' text colours',JSON.stringify(r.tbl));
  chk(r.tbl.topGap>=60&&r.tbl.ghost,t+'clear 60px gap above the title bar; ghost letter kept',String(r.tbl.topGap));
  chk(r.logo&&r.eyebrow==='IV - AUCKLAND CENTRE'&&r.noOldHead,t+'title bar carries the loaded logo.png and the eyebrow IV - AUCKLAND CENTRE',JSON.stringify({logo:r.logo,e:r.eyebrow}));
  chk(r.tiny.length===0&&r.low.length===0,t+'no text under 26px; body text at least 7:1 (separator slashes, section bars, footer line and title bar text at least 4.5:1)',JSON.stringify({tiny:r.tiny,low:r.low}));
  chk(r.sizes.t1>=52&&r.sizes.t2>=34&&r.sizes.eye>=26&&r.sizes.th>=36&&r.sizes.d>=40&&r.sizes.n>=42&&r.sizes.ft>=26&&r.h>=1700&&(mode!=='regular'||r.h<=2800)&&r.h<=4000,t+'sizes: title 52+ (80 unless the name is long), date and uniform tags 34+, eyebrow 26+, header 36+, duty 40+, names 42+, footer 26+; image height 1700+ (a regular day is about 2400 x 2600)',JSON.stringify({s:r.sizes,h:r.h}));
  chk(r.overflow===0,t+'no name or duty overflows its column',String(r.overflow));
  chk(r.file&&r.file.endsWith('-'+theme+'.png'),t+'downloaded file name ends with -'+theme,String(r.file));
  if(mode==='youth') chk(r.tbl.rowSeg===(theme==='dark'?'rgb(29, 79, 154)|rgb(29, 79, 154)':(tm==='A'?'rgb(35, 117, 63)|rgb(35, 117, 63)':'rgb(184, 67, 46)|rgb(184, 67, 46)')),t+'section bars: plain, '+(theme==='dark'?'IV blue':'the team dark shade')+', white text (>= 4.5:1)',r.tbl.rowSeg);
  chk(mode==='youth'?(JSON.stringify(r.secs)==='["ADULTS","YOUTH CONGREGATION (REC)"]'):r.secs.length===0,t+(mode==='youth'?'youth day: ADULTS and YOUTH CONGREGATION (REC) bars':'regular day: no section bars'),JSON.stringify(r.secs));
  chk(/^TEAM [AB] · FRIDAY MAJLIS$/.test(r.title)&&/^[A-Z]{3} \d+ [A-Z]+ 20\d\d \| CASUAL UNIFORM$/.test(r.date)&&r.ft.length===1&&/^Generated using IV Hub Roster Development System on (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) [1-9]\d? (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) 20\d\d$/.test(r.ft[0])&&r.ftRight,t+'title, short date and uniform tags, right-aligned footer line with no rule',JSON.stringify({t:r.title,d:r.date,f:r.ft}));
  chk(r.huddle===(mode==='huddle')&&(mode!=='huddle'||r.rec),t+'huddle band follows the switch'+(mode==='huddle'?' (its REC chip keeps SVG caps)':''));
  chk(p.errs.length===0,t+'no page errors',p.errs.slice(0,2).join(';')); await p.context().close(); } }

// Light | Dark choice: default Light, remembered on this device, plain segmented buttons with 44px targets on touch, works with storage blocked
for(const touch of [false,true]){
  const p=await open('teama.html',touch?{width:390,height:844}:{width:1440,height:1000},{touch});
  const r=await p.evaluate(async()=>{ const o={}; try{ localStorage.removeItem('iv_export_theme'); }catch(e){}
    nav('roster'); openFullRoster(1); await new Promise(r=>setTimeout(r,500));
    const seg=()=>document.querySelector('#body-roster .rx-seg'), btn=m=>seg().querySelector('[data-mode="'+m+'"]');
    o.has=!!seg()&&seg().getAttribute('role')==='group'&&!!seg().getAttribute('aria-label');
    o.def=[btn('light').getAttribute('aria-pressed'),btn('dark').getAttribute('aria-pressed'),exportMode()].join();
    o.near=seg().previousElementSibling&&/Export PNG/.test(seg().previousElementSibling.textContent);
    btn('dark').click(); o.afterClick=[btn('light').getAttribute('aria-pressed'),btn('dark').getAttribute('aria-pressed'),exportMode(),localStorage.getItem('iv_export_theme')].join();
    renderRoster(); await new Promise(r=>setTimeout(r,300)); o.afterRender=btn('dark').getAttribute('aria-pressed');
    o.h=Math.round(btn('dark').getBoundingClientRect().height); o.radius=getComputedStyle(btn('dark')).borderTopLeftRadius; o.clip=getComputedStyle(btn('dark')).clipPath;
    btn('light').click(); o.back=exportMode();
    // storage blocked: still works for the session
    const gi=Storage.prototype.getItem, si=Storage.prototype.setItem; Storage.prototype.getItem=function(){ throw new Error('blocked'); }; Storage.prototype.setItem=function(){ throw new Error('blocked'); };
    try{ _rxMode=null; o.blockedDefault=exportMode(); setExportMode('dark'); o.blockedSet=exportMode(); }catch(e){ o.blockedErr=String(e); }
    Storage.prototype.getItem=gi; Storage.prototype.setItem=si; _rxMode=null; setExportMode('dark');
    return o; });
  chk(r.has&&r.near,(touch?'390px ':'1440px ')+'Light | Dark choice sits beside Export PNG and is a labelled group',JSON.stringify(r));
  chk(r.def==='true,false,light'&&r.afterClick==='false,true,dark,dark'&&r.afterRender==='true'&&r.back==='light',(touch?'390px ':'1440px ')+'default is Light; choosing Dark updates aria-pressed, is stored and survives a redraw',JSON.stringify(r));
  chk(r.clip==='none'&&parseFloat(r.radius)<=6&&(!touch||r.h>=44),(touch?'390px ':'1440px ')+'segmented buttons are plain rectangles'+(touch?' with 44px touch targets':''),JSON.stringify({h:r.h,radius:r.radius,clip:r.clip}));
  chk(r.blockedDefault==='light'&&r.blockedSet==='dark'&&!r.blockedErr,(touch?'390px ':'1440px ')+'with storage blocked the choice still works for the session',JSON.stringify(r));
  if(!touch){ await p.reload({waitUntil:'domcontentloaded'}); await p.addStyleTag({content:'.noaccess{display:none!important}#loginScreen{display:none!important}#ivVeil{display:none!important}'}); await p.waitForTimeout(2300);
    const v=await p.evaluate(()=>{ try{ return localStorage.getItem('iv_export_theme'); }catch(e){ return 'x'; } });
    chk(v==='dark','the choice is remembered on this device across a reload',String(v)); }
  chk(p.errs.length===0,'export choice no page errors',p.errs.slice(0,2).join(';')); await p.context().close(); }

await b.close(); srv.close();
console.log(bad?('\n'+bad+' FAILED'):'\nALL PASSED'); process.exit(bad?1:0);
})().catch(e=>{console.error('CRASHED',e&&e.stack||e);process.exit(1);});
