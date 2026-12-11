/* AV Monthly Roster calendar design (clean and calm): slanted header, banner and weekday bars, plain day cells, slanted name chips with
   states, AA contrast in both themes, the phone's stacked day cards, motion (and its reduced-motion switch-off), the day card, and the
   exported image's slanted shapes. Standalone: node tests/av-calendar.cjs  (NODE_PATH=$(npm root -g)). Port: PORT env or a free one. */
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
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
const NAMES=['Noora Sayani','Karim Jiwani','Aly Rahemtulla','Shamim Nurmohamed','Zahra Merchant','Farida Lalani','Alexander Montgomery-Featherstone','Rehan Kassam','Sultan Devji','Nazneen Premji','Amyn Hirji','Sana Ladak','Imran Dhanani','Yasmin Visram'];
/* A populated December 2026: majalis, training, additional events, MPH Fridays, hand-locked days, one conflict (away) and one empty day. */
const SEED=`async()=>{
  window.CU={user:'x',display:'Demo',perms:['owner'],uid:'u'};
  const names=${JSON.stringify(NAMES)}, D=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  vols=names.map((n,i)=>({id:i+1,name:n,status:'active',days:[D[i%7],D[(i+3)%7],D[(i+5)%7]],roles:i===2||i===9?['Supervisor']:i===11?['Junior Team Member']:i===0||i===4?['MPH Certified Member']:[],bds:'',type:i===2||i===9?'Supervisor':i===11?'Junior Team Member':'Team Member'}));
  calYr=2026;calMo=11;
  majalisEvs=[{id:1,date:'2026-12-04',name:'Chandraat',type:'Majalis'},{id:2,date:'2026-12-11',name:'Student',type:'Majalis'},{id:3,date:'2026-12-18',name:'Paanch Baar Saal (K)',type:'Majalis'},{id:4,date:'2026-12-24',name:'Bait-ul Khayal',type:'Majalis'},{id:5,date:'2026-12-31',name:'Chandraat (K)',type:'Majalis'}];
  trainings=[{id:1,date:'2026-12-09',trainee:'Sana Ladak',trainer:'Aly Rahemtulla'},{id:2,date:'2026-12-18',trainee:'Sana Ladak',trainer:'Amyn Hirji'}];
  avEvents=[{id:1,date:'2026-12-15',name:'Youth Conference',evcat:'Event'}];
  roster={};
  try{ autoRoster(); }catch(e){}
  const mix=(ds,o)=>{ roster[ds]=Object.assign({},roster[ds]||{},o); };
  mix('2026-12-10',{_primary:'Alexander Montgomery-Featherstone',_manual:true});
  mix('2026-12-16',{_primary:'Karim Jiwani',_sup:'Aly Rahemtulla',_manual:true});
  mix('2026-12-21',{_manual:true,_primary:null});
  mix('2026-12-12',{_primary:'Zahra Merchant'}); vols.find(v=>v.name==='Zahra Merchant').bds='2026-12-12';
  [4,11,18,25].forEach((d,i)=>mix('2026-12-'+String(d).padStart(2,'0'),{_mph_primary:i%2?'Zahra Merchant':'Noora Sayani',_mph_primary2:d===11?'Sana Ladak':undefined}));
  renderAll();
}`;
const lum=c=>{ const f=v=>{ v/=255; return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4); }; return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]); };
const ratio=(a,b)=>{ const x=lum(a),y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
const PARSE=`(s)=>{ let m=s.match(/color\\(srgb ([\\d.]+) ([\\d.]+) ([\\d.]+)/); if(m) return [m[1]*255,m[2]*255,m[3]*255];
  m=s.match(/rgba?\\(([\\d.]+)[, ]+([\\d.]+)[, ]+([\\d.]+)/); return m?[+m[1],+m[2],+m[3]]:null; }`;
(async()=>{
const srv=await serve(); const BASE='http://127.0.0.1:'+srv.address().port; const b=await chromium.launch({args:['--no-sandbox']});
const open=async(vp,o)=>{ o=o||{};
  const ctx=await b.newContext({viewport:vp,isMobile:!!o.touch,hasTouch:!!o.touch,reducedMotion:o.reduce?'reduce':'no-preference'});
  await ctx.addInitScript(t=>{ try{ localStorage.setItem('iv_theme',t); }catch(e){} },o.theme||'dark');
  const p=await ctx.newPage(); await ctx.route(u=>!String(u).startsWith(BASE),r=>r.abort());
  p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
  await p.goto(BASE+'/av.html',{waitUntil:'domcontentloaded'});
  await p.addStyleTag({content:'.noaccess{display:none!important}#loginScreen{display:none!important}#ivVeil{display:none!important}'});
  await p.waitForTimeout(2300);
  await p.evaluate(()=>{ const a=document.getElementById('app'); if(a) a.style.display='block'; });
  await p.evaluate(`(${SEED})()`);
  await p.evaluate(()=>{ document.querySelectorAll('.sb-nav .nav-item').forEach(n=>n.style.display='flex'); nav(document.querySelector('[data-page=calendar]')); });
  await p.waitForTimeout(2600);
  return p; };

for(const theme of ['dark','light']){
  const tag='AV roster '+theme;
  const p=await open({width:1440,height:1000},{theme});
  const r=await p.evaluate(`(()=>{ const P=${PARSE}, cs=e=>getComputedStyle(e), q=s=>document.querySelector('#page-calendar '+s), qa=s=>[...document.querySelectorAll('#page-calendar '+s)];
    const o={}; const slant=e=>e?(cs(e).clipPath.match(/polygon\\(([\\d.]+)px/)||[])[1]:'missing';
    o.clips={ph:cs(q('.ph>div:first-child')).clipPath,banner:cs(q('.r-hdr')).clipPath,h2:cs(q('.r-nav h2')).clipPath,btn:cs(q('.r-nav-btn')).clipPath,legend:cs(q('.r-legend .lg')).clipPath,footer:cs(q('.r-ftr')).clipPath};
    const hd=qa('.col-hdr'); o.hdrN=hd.length; o.hdrAll=hd.every(h=>/^polygon/.test(cs(h).clipPath)); o.hdrSlant=slant(hd[0]);
    o.hdrNames=hd.map(h=>h.textContent.trim()).join(','); o.hdrBg=cs(hd[0]).backgroundColor; o.sec=getComputedStyle(document.documentElement).getPropertyValue('--iv-sec').trim();
    const cells=qa('#calBody > .cell'); o.cells=cells.length; o.cellsPlain=cells.every(c=>cs(c).clipPath==='none'); o.cellBorder=cells.every(c=>cs(c).borderTopWidth==='0px'&&cs(c).borderRadius==='0px');
    const chips=qa('.cell .av-chip'); o.chips=chips.length; o.chipsAll=chips.every(c=>/^polygon/.test(cs(c).clipPath)); o.chipSlant=slant(q('.cell .av-chip:not(.blank)'));
    o.dnClip=cs(q('.cell .dn')).clipPath.slice(0,8); o.bdgClip=cs(q('.av-bdg')).clipPath.slice(0,8); o.lblClip=cs(q('.av-lbl')).clipPath.slice(0,8);
    o.states={man:!!q('.av-chip.man'),lock:!!q('.av-chip.man .av-lock'),away:!!q('.av-chip.away'),awayWord:/away/i.test((q('.av-chip.away')||{}).textContent||''),blank:!!q('.av-chip.blank'),mph:!!q('.av-chip.mph'),sup:!!q('.av-chip.sup'),
      today:!!q('.cell.today .av-bdg.today'),mj:!!q('.cell.ev-jk'),tr:!!q('.cell.ev-training'),both:!!q('.cell.ev-jk.ev-training'),ev:!!q('.av-chip.ev')};
    o.blankEdge=getComputedStyle(q('.av-chip.blank'),'::before').content!=='none';
    o.manBg=cs(q('.av-chip.man')).backgroundImage.slice(0,15);
    o.fri=cs(q('.col-hdr.fri')).boxShadow!=='none';
    const bg=e=>{ while(e){ const c=P(cs(e).backgroundColor); const a=(cs(e).backgroundColor.match(/[\\d.]+\\)$/)||[1])[0]; if(c&&(cs(e).backgroundColor.indexOf('rgba')<0||+a>0.9)) return c; e=e.parentElement; } return [255,255,255]; };
    const pr={}; const pair=(k,e,bgE)=>{ if(!e) return; pr[k]=[P(cs(e).color),bg(bgE||e)]; };
    pair('weekday bar',q('.col-hdr')); pair('month bar',q('.r-nav h2')); pair('page title',q('.ph h1'),q('.ph>div:first-child')); pair('page note',q('.ph p'),q('.ph>div:first-child'));
    pair('banner title',q('.r-title .big'),q('.r-hdr')); pair('banner sub',q('.r-title .sub'),q('.r-hdr')); pair('banner badge',q('.r-badge-txt .b2'),q('.r-hdr'));
    pair('legend',q('.r-legend .lg')); pair('footer',q('.r-ftr-l'),q('.r-ftr')); pair('date',q('.cell:not(.ev-jk):not(.ev-training):not(.other) .dn'));
    pair('date majalis',q('.cell.ev-jk:not(.ev-training) .dn')); pair('date training',q('.cell.ev-training:not(.ev-jk) .dn')); pair('date both',q('.cell.ev-jk.ev-training .dn'));
    pair('badge majalis',q('.cell.ev-jk:not(.ev-training) .av-bdg.mj')); pair('badge training',q('.av-bdg.tr')); pair('badge both',q('.cell.ev-jk.ev-training .av-bdg.mj')); pair('badge today',q('.av-bdg.today'));
    pair('label',q('.av-lbl:not(.mph)')); pair('label MPH',q('.av-lbl.mph')); pair('chip',q('.av-chip:not(.blank):not(.away):not(.mph):not(.tr):not(.sup):not(.ev)'));
    pair('chip locked',q('.av-chip.man')); pair('chip away',q('.av-chip.away')); pair('chip MPH',q('.av-chip.mph:not(.away)')); pair('chip trainee',q('.av-chip.tr')); pair('chip SUP',q('.av-chip.sup')); pair('chip event',q('.av-chip.ev'));
    const bl=q('.cell:not(.ev-jk):not(.ev-training):not(.other) .av-chip.blank'); if(bl) pr['chip empty']=[P(cs(bl).color),P(cs(bl.closest('.cell')).backgroundColor)||[0,0,0]];
    o.pairs=pr; return o; })()`);
  chk(['ph','banner','h2','btn','legend','footer'].every(k=>/^polygon/.test(r.clips[k])),tag+'  page header, AV ROSTER banner, month bar, month buttons, legend and footer are slanted (clip-path)',JSON.stringify(r.clips));
  chk(r.hdrN===7&&r.hdrAll&&r.hdrNames==='Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday'&&+r.hdrSlant>=14,tag+'  the seven weekday bars are bold slants (Monday to Sunday)',r.hdrNames+' '+r.hdrSlant);
  chk(r.fri,tag+'  Friday carries the MPH marker on its bar');
  chk(r.cells>=35&&r.cellsPlain&&r.cellBorder,tag+'  day cells are plain rectangles (no clip-path, no border, no radius)',r.cells+' '+r.cellsPlain);
  chk(r.chips>30&&r.chipsAll&&+r.hdrSlant>+r.chipSlant&&+r.chipSlant>=5&&/^polygon/.test(r.dnClip)&&/^polygon/.test(r.bdgClip)&&/^polygon/.test(r.lblClip),tag+'  name chips, date tags, badges and labels are slanted, lighter than the header bars',r.chips+' '+r.chipSlant+' vs '+r.hdrSlant);
  chk(Object.values(r.states).every(Boolean),tag+'  every state renders: filled, locked by hand (lock), away (in words), empty, MPH, supervisor, today, and the type keys',JSON.stringify(r.states));
  chk(r.blankEdge&&/linear/.test(r.manBg),tag+'  empty chip is an outline drawn as clipped layers; locked chip has its foot marker');
  const bad2=Object.entries(r.pairs).map(([k,[f,g]])=>[k,ratio(f,g)]).filter(([k,v])=>v<4.5);
  chk(Object.keys(r.pairs).length>=24&&!bad2.length,tag+'  text contrast >= 4.5:1 on every pair ('+Object.keys(r.pairs).length+' checked)',JSON.stringify(bad2.map(([k,v])=>k+' '+v.toFixed(2))));
  // keyboard and ARIA: a cell is a button
  const k=await p.evaluate(()=>{ const c=document.querySelector('#calBody .cell'); return {role:c.getAttribute('role'),tab:c.tabIndex}; });
  chk(k.role==='button'&&k.tab===0,tag+'  a day cell is a focusable button');
  // day card
  const d=await p.evaluate(async()=>{ document.querySelector('#calBody .cell[data-ds="2026-12-11"]').click(); await new Promise(r=>setTimeout(r,700));
    const cs=e=>getComputedStyle(e), q=s=>document.querySelector('#mbox '+s), o={};
    o.open=document.getElementById('mo').classList.contains('show'); o.h=cs(q('.dc-h')).clipPath.slice(0,8); o.tile=cs(q('.dc-tile')).clipPath.slice(0,8); o.av=cs(q('.dc-av')).clipPath.slice(0,8);
    o.btn=Math.min(...['.dc-pill','.dc-x','.dc-nav'].map(s=>q(s).getBoundingClientRect().height)); o.top=cs(q('.dc-top')).clipPath;
    dcToggleEdit(); await new Promise(r=>setTimeout(r,300)); o.sech=cs(q('.dc-sech')).clipPath.slice(0,8); o.row=q('.dc-row .btn')?cs(q('.dc-row .btn')).clipPath.slice(0,8):'none';
    cM(); return o; });
  chk(d.open&&d.h==='polygon('&&d.tile==='polygon('&&d.av==='polygon('&&d.sech==='polygon('&&d.row==='polygon('&&d.btn>=44,tag+'  day card: slanted section bars, tiles, initials and buttons (44px tall)',JSON.stringify(d));
  chk(p.errs.length===0,tag+'  no page errors',JSON.stringify(p.errs)); await p.context().close();
}

// phone: the grid becomes a list of slanted day cards; 44px targets; no sideways scroll
for(const theme of ['dark','light']){
  const tag='AV roster 390 '+theme;
  const p=await open({width:390,height:900},{theme,touch:true});
  const r=await p.evaluate(()=>{ const cs=e=>getComputedStyle(e), o={}; const de=document.documentElement;
    o.over=de.scrollWidth-de.clientWidth; const cells=[...document.querySelectorAll('#calBody .cell')].filter(c=>cs(c).display!=='none');
    o.n=cells.length; o.col=cs(document.getElementById('calBody')).flexDirection; o.hdrHidden=[...document.querySelectorAll('.col-hdr')].every(h=>cs(h).display==='none');
    o.clip=cells.every(c=>/^polygon/.test(cs(c).clipPath)); o.cellH=Math.min(...cells.map(c=>c.getBoundingClientRect().height));
    o.chipH=Math.min(...[...document.querySelectorAll('#calBody .av-chip')].filter(c=>c.offsetParent&&!c.closest('.cell.other:not(.ev-jk):not(.ev-training)')).map(c=>c.getBoundingClientRect().height));
    o.btnH=Math.min(...['.ha .btn','#screenshotBtn','#csvBtn','.r-nav-btn'].flatMap(s=>[...document.querySelectorAll('#page-calendar '+s)].map(e=>e.getBoundingClientRect().height)));
    o.dow=cs(document.querySelector('#calBody .av-dow')).display; o.inMonth=cells.filter(c=>!c.classList.contains('other')).length;
    o.vw=cells.every(c=>{ const r=c.getBoundingClientRect(); return r.left>=0&&r.right<=de.clientWidth+1; }); return o; });
  chk(r.over<=0&&r.vw,tag+'  no horizontal scroll, every day card inside the screen',JSON.stringify(r));
  chk(r.col==='column'&&r.hdrHidden&&r.clip&&r.inMonth===31&&r.dow!=='none',tag+'  the month is a vertical list of slanted day cards, one per day, each labelled with its weekday',JSON.stringify(r));
  chk(r.cellH>=44&&r.chipH>=44&&r.btnH>=44,tag+'  tap targets are at least 44px (card, name chip, buttons)',r.cellH+' '+r.chipH+' '+r.btnH);
  const t=await p.evaluate(()=>{ const c=document.querySelector('#calBody .cell[data-ds="2026-12-07"]'); c.click(); return document.getElementById('mo').classList.contains('show'); });
  chk(t,tag+'  tapping a day card opens the day card');
  chk(p.errs.length===0,tag+'  no page errors',JSON.stringify(p.errs)); await p.context().close();
}

// motion: staggered rise on month change, pulse on a changed day, nothing blocks clicks; all off under reduced motion
{ const p=await open({width:1440,height:1000},{});
  const m=await p.evaluate(async()=>{ const o={}; chMo(1); await new Promise(r=>setTimeout(r,120));
    const g=document.querySelector('#page-calendar .cal-grid'), cs=e=>getComputedStyle(e), cells=[...g.querySelectorAll('.cell')];
    o.enter=g.classList.contains('av-enter'); o.anim=cs(cells[3]).animationName; o.d0=parseFloat(cs(cells[0]).animationDelay); o.d5=parseFloat(cs(cells[5]).animationDelay); o.dLast=parseFloat(cs(cells[cells.length-1]).animationDelay);
    o.step=Math.round((o.d5-o.d0)/5*1000); o.cap=o.dLast<=.5;
    const hit=document.elementFromPoint(cells[10].getBoundingClientRect().left+20,cells[10].getBoundingClientRect().top+20); o.clickable=!!hit&&cells[10].contains(hit);
    await new Promise(r=>setTimeout(r,1700)); o.gone=!g.classList.contains('av-enter');
    chMo(-1); await new Promise(r=>setTimeout(r,2200));
    roster['2026-12-14']=Object.assign({},roster['2026-12-14']||{},{_primary:'Karim Jiwani',_manual:true}); renderCal(); await new Promise(r=>setTimeout(r,60));
    const c=document.querySelector('#calBody .cell[data-ds="2026-12-14"]'); o.pulse=c.classList.contains('av-saved')&&cs(c).animationName==='avSaved';
    o.others=document.querySelectorAll('#calBody .cell.av-saved').length;
    c.click(); o.opens=document.getElementById('mo').classList.contains('show'); cM(); return o; });
  chk(m.enter&&m.anim==='avRise'&&m.step>=14&&m.step<=30&&m.cap&&m.gone,'AV motion  cells rise in staggered when the month changes (14 to 30 ms steps, capped), then settle',JSON.stringify(m));
  chk(m.clickable&&m.opens,'AV motion  a cell is clickable while the reveal runs and while it pulses',JSON.stringify(m));
  chk(m.pulse&&m.others===1,'AV motion  only the day that changed pulses (lock, reassign, regenerate all take this path)',JSON.stringify(m));
  chk(p.errs.length===0,'AV motion  no page errors',JSON.stringify(p.errs)); await p.context().close(); }
{ const p=await open({width:1440,height:1000},{reduce:true});
  const m=await p.evaluate(async()=>{ const o={}; chMo(1); await new Promise(r=>setTimeout(r,150)); chMo(-1); await new Promise(r=>setTimeout(r,200));
    const g=document.querySelector('#page-calendar .cal-grid'), cs=e=>getComputedStyle(e); o.noEnter=!g.classList.contains('av-enter');
    g.classList.add('av-enter'); document.querySelector('#calBody .cell').classList.add('av-saved'); await new Promise(r=>setTimeout(r,50));
    const all=[...document.querySelectorAll('#page-calendar *')]; o.running=all.filter(e=>cs(e).animationName!=='none').length;
    o.trans=all.filter(e=>parseFloat(cs(e).transitionDuration)>0).length;
    roster['2026-12-14']=Object.assign({},roster['2026-12-14']||{},{_primary:'Karim Jiwani',_manual:true}); renderCal(); o.noPulse=!document.querySelector('#calBody .cell.av-saved'); return o; });
  chk(m.noEnter&&m.running===0&&m.trans===0&&m.noPulse,'AV motion  prefers-reduced-motion switches every animation and transition off',JSON.stringify(m));
  chk(p.errs.length===0,'AV motion  reduced: no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// export: slanted shapes built from SVG end caps (html2canvas cannot clip-path), full month, long names, CSV untouched
{ const p=await open({width:1440,height:1000},{});
  const r=await p.evaluate(async()=>{ const o={}; let html='', box=null; window.html2canvas=async el=>{ html=el.outerHTML; box={shapes:[...el.querySelectorAll('.avx-sh')].map(s=>{ const sv=[...s.children].filter(c=>c.tagName.toLowerCase()==='svg'); return {n:sv.length,h:sv.map(v=>+v.getAttribute('height')),poly:sv.map(v=>v.querySelector('polygon').getAttribute('points')),fill:sv.map(v=>v.querySelector('polygon').getAttribute('fill')),cls:s.className,sl:+s.getAttribute('data-slant')}; }),
        cells:el.querySelectorAll('.avx-cell').length,hdr:[...el.querySelectorAll('.avx-dh .avx-sh-t')].map(t=>t.textContent+'|'+t.style.background+'|'+t.style.color),title:el.querySelector('.avx-title').textContent,chipText:[...el.querySelectorAll('.avx-chip .avx-sh-t')].map(t=>t.textContent).join('~'),w:el.getBoundingClientRect().width,
        clip:/clip-path/.test(el.outerHTML)}; const c=document.createElement('canvas'); c.width=1820; c.height=1500; c.getContext('2d').fillStyle='#F4F7FC'; c.getContext('2d').fillRect(0,0,1820,1500); return c; };
    await downloadRosterPNG(); await new Promise(r=>setTimeout(r,300));
    o.box=box; o.left=!!document.querySelector('.avx'); o.btn=document.getElementById('screenshotBtn').disabled;
    o.csv=typeof downloadRosterCSV==='function'; o.grid=document.querySelectorAll('#calBody .cell').length; return o; });
  const bx=r.box||{shapes:[],hdr:[]}; const named=bx.shapes.filter(s=>/avx-hd/.test(s.cls));
  chk(bx.shapes.length>100&&bx.shapes.every(s=>s.n===2&&s.h.every(h=>h>1)&&s.poly.every(p=>/^[\d.]+,0 /.test(p))),'AV export  every shape has two SVG end caps with real pixel height and polygon coordinates ('+bx.shapes.length+' shapes)',JSON.stringify(bx.shapes.slice(0,2)));
  chk(named.length===7&&bx.hdr.length===7&&bx.hdr.every(h=>/#34497F|rgb\(52, 73, 127\)/i.test(h)||h.indexOf('52, 73, 127')>0)&&bx.shapes.some(s=>/avx-ttl/.test(s.cls)&&s.sl>=30),'AV export  seven slanted weekday bars in the AV colour, and a slanted title bar',JSON.stringify(bx.hdr));
  chk(bx.cells===r.grid&&bx.cells>=35&&/AV ROSTER/i.test(bx.title||'')&&/DECEMBER 2026/i.test(bx.title||''),'AV export  a full month: every day on screen is on the sheet ('+bx.cells+' days)',bx.title);
  chk((bx.chipText||'').indexOf('Alexander Montgomery-Featherstone')>=0,'AV export  long names are written in full (they wrap, never cut)');
  chk(bx.shapes.some(s=>/avx-chip/.test(s.cls))&&bx.shapes.some(s=>/avx-dn/.test(s.cls))&&bx.shapes.some(s=>/avx-bdg/.test(s.cls))&&bx.shapes.some(s=>/avx-lbl/.test(s.cls)),'AV export  chips, date tags, badges and labels are slanted shapes too');
  chk(bx.clip===false&&bx.w===1820&&!r.left&&!r.btn&&r.csv,'AV export  no clip-path in the capture (html2canvas-safe), clean-up done, CSV export still present',JSON.stringify({clip:bx.clip,w:bx.w,left:r.left,btn:r.btn}));
  chk(p.errs.length===0,'AV export  no page errors',JSON.stringify(p.errs)); await p.context().close(); }


// AV ROSTER banner: the Team hero family in AV cobalt (slanted deep panel, accent word, month tag, ring logo, calm motion)
for(const theme of ['dark','light']){
  const tag='AV banner '+theme; const p=await open({width:1440,height:1000},{theme});
  const r=await p.evaluate(`(()=>{ const P=${PARSE}, cs=e=>getComputedStyle(e), q=s=>document.querySelector('#page-calendar '+s), o={};
    const h=q('.r-hdr'); o.clip=cs(h).clipPath; o.bgImg=cs(h).backgroundImage.slice(0,20); o.bw=cs(h).borderTopWidth;
    const t=q('.r-title .big'); o.fill=cs(t).webkitTextFillColor; o.tbg=cs(t).backgroundImage; o.clipText=cs(t).webkitBackgroundClip||cs(t).backgroundClip;
    o.roFill=cs(q('.r-ro')).webkitTextFillColor; o.avCol=cs(q('.r-av')).color; o.roCol=cs(q('.r-ro')).color; o.titleText=t.textContent.replace(/\s+/g,' ').trim();
    o.eyebrow=q('.r-title .sub').textContent.trim(); o.tag=q('.r-tag').textContent.trim(); o.tagClip=cs(q('.r-tag')).clipPath.slice(0,8); o.sub=document.getElementById('rMonthSub').textContent;
    o.badgeClip=cs(q('.r-badge')).clipPath.slice(0,8); o.ring=cs(q('.r-badge-logo')).boxShadow; o.pl=parseFloat(cs(h).paddingLeft); o.foot=getComputedStyle(h,'::after').content!=='none';
    o.anim=cs(h).animationName; o.footAnim=getComputedStyle(h,'::after').animationName;
    const pr=document.createElement('div'); pr.style.cssText='position:absolute;background:color-mix(in srgb,var(--iv-sec) 24%,var(--bn2,#000))'; h.appendChild(pr); o.panel=P(cs(pr).backgroundColor); pr.remove();
    o.pairs={title:[P(cs(q('.r-av')).color),o.panel],accent:[P(cs(q('.r-ro')).color),o.panel],eyebrow:[P(cs(q('.r-title .sub')).color),o.panel],badge1:[P(cs(q('.r-badge-txt .b1')).color),o.panel],badge2:[P(cs(q('.r-badge-txt .b2')).color),o.panel],tag:[P(cs(q('.r-tag')).color),P(cs(q('.r-tag')).backgroundColor)]};
    return o; })()`);
  chk(/^polygon/.test(r.clip)&&/^polygon/.test(r.tagClip)&&/^polygon/.test(r.badgeClip)&&r.pl>=40,tag+'  banner, month tag and badge are slanted by clip-path; text is padded off the slant',r.clip+' '+r.pl);
  chk(r.bw==='0px'&&/gradient/.test(r.bgImg)&&r.foot,tag+'  banner has no border (layered shapes), a soft glow wash and a foot line',r.bw+' '+r.bgImg);
  chk(r.tbg==='none'&&r.fill!=='rgba(0, 0, 0, 0)'&&r.roFill!=='rgba(0, 0, 0, 0)'&&r.avCol!==r.roCol,tag+'  title has no gradient text fill; AV is ink, ROSTER the AV accent',r.fill+' '+r.avCol+' '+r.roCol);
  chk(/^AV ROSTER$/.test(r.titleText)&&/^OFFICIAL VOLUNTEER AV DEPARTMENT/.test(r.eyebrow),tag+'  title and eyebrow text',r.titleText+' | '+r.eyebrow);
  chk(r.sub==='DECEMBER 2026'&&r.tag==='DECEMBER 2026',tag+'  month tag shows the current month (rMonthSub)',r.sub+' | '+r.tag);
  chk(/(\d+px.*){3,}/.test(r.ring)||r.ring.split('rgb').length>=3,tag+'  logo sits in an AV colour ring',r.ring);
  const bad=Object.entries(r.pairs).map(([k,[f,g]])=>[k,ratio(f,g)]).filter(([k,v])=>v<4.5);
  chk(!bad.length,tag+'  banner title, accent, eyebrow, badge and month tag contrast >= 4.5:1',JSON.stringify(bad));
  chk(r.anim==='avBanIn'&&r.footAnim==='avFoot',tag+'  entrance and foot shimmer are on',r.anim+' '+r.footAnim);
  chk(p.errs.length===0,tag+'  no page errors',JSON.stringify(p.errs)); await p.context().close();
}
for(const w of [768,390]){ const p=await open({width:w,height:900},{touch:w<500});
  const r=await p.evaluate(()=>{ const q=s=>document.querySelector('#page-calendar '+s), cs=e=>getComputedStyle(e), h=q('.r-hdr').getBoundingClientRect(), t=q('.r-title .big').getBoundingClientRect(), g=q('.r-badge-logo').getBoundingClientRect();
    return {sw:document.documentElement.scrollWidth,iw:innerWidth,tIn:t.left>=h.left&&t.right<=h.right-10,logo:g.width>0&&g.right<=h.right,txt:cs(q('.r-badge-txt')).display,tag:q('.r-tag').getBoundingClientRect().right<=h.right}; });
  chk(r.sw<=r.iw&&r.tIn&&r.logo&&r.tag,'AV banner '+w+'px  no horizontal scroll, title, month tag and logo inside the banner',JSON.stringify(r));
  if(w===390) chk(r.txt==='none','AV banner 390px  the right text badge is hidden, the logo stays',r.txt);
  await p.context().close(); }
{ const p=await open({width:1440,height:1000},{reduce:true});
  const r=await p.evaluate(()=>{ const h=document.querySelector('#page-calendar .r-hdr'), cs=getComputedStyle; return {a:cs(h).animationName,f:cs(h,'::after').animationName,l:cs(document.querySelector('#page-calendar .r-badge-logo')).transitionDuration,t:cs(document.querySelector('#page-calendar .r-title')).animationName}; });
  chk(r.a==='none'&&r.f==='none'&&r.t==='none'&&parseFloat(r.l)===0,'AV banner  reduced motion switches the entrance, shimmer and logo spin off',JSON.stringify(r)); await p.context().close(); }
{ const p=await open({width:1440,height:1000},{});
  const r=await p.evaluate(async()=>{ let html=''; window.html2canvas=async el=>{ html=el.outerHTML; const c=document.createElement('canvas'); c.width=1820; c.height=1500; return c; };
    await downloadRosterPNG(); await new Promise(x=>setTimeout(x,300)); return {hdr:/r-hdr|r-tag|r-badge|r-ro/.test(html),title:/AV ROSTER/i.test(html),len:html.length}; });
  chk(!r.hdr&&r.title&&r.len>5000,'AV banner  the Hi-Res JPG export has its own markup and does not carry the banner classes',JSON.stringify(r)); await p.context().close(); }

await b.close(); srv.close();
console.log(bad?('\n'+bad+' FAILED'):'\nall passed'); process.exit(bad?1:0);
})();
