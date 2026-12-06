/* Regression suite. Starts its own static server, drives the real pages in
   Chromium, exits non-zero on any failure. `npm test` is the whole command.
   Cannot check saving: there is no database here, so storage is untested. */
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
function serve(){return new Promise((res,rej)=>{
  const s=http.createServer((q,r)=>{
    const rel=decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/,'')||'index.html';
    const f=path.resolve(ROOT,rel);
    if(f!==ROOT&&!f.startsWith(ROOT+path.sep)){r.writeHead(403);return r.end();}
    fs.readFile(f,(e,b)=>{ if(e){r.writeHead(404);return r.end();}
      r.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream'}); r.end(b); });
  });
  s.on('error',rej); s.listen(Number(process.env.PORT)||0,'127.0.0.1',()=>res(s)); });}
const pass=[],fail=[]; const chk=(c,l,x)=>{(c?pass:fail).push(l+(x?'  ['+x+']':''));};

const SEED=`(perms)=>{
  CU={user:'u',display:'U',perms:perms,uid:'u1'}; recomputeAccess(); applyNavScope();
  OVERRIDES={}; clearCycleCache(); CYCLES=buildCycles();
  const today=nzTodayISO();
  const d=n=>{const x=new Date(today+'T12:00');x.setDate(x.getDate()+n);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');};
  MEMBERS=[];for(let i=0;i<40;i++)MEMBERS.push({id:i+1,name:'M'+i,status:'active',gender:i%2?'Female':'Male',age_group:i<10?'child':i<24?'youth':'adult',nandi:i>=24&&i<26,away:[],prefs:{}});
  EVENTS=[{id:1,team:PAGE_TEAM,date:today,name:'Friday Majlis',type:'friday',uniform:'Casual',youth:true,confirmed:false},
          {id:2,team:PAGE_TEAM,date:d(1),name:'PBS',type:'pbs',uniform:'Casual',youth:false,confirmed:true},
          {id:3,team:PAGE_TEAM,date:d(2),name:'Unbuilt',type:'friday',uniform:'Casual',youth:true,confirmed:false}];
  ROSTERS={1:generateEventData(EVENTS[0]),2:generateEventData(EVENTS[1])};
  const t=new Date(today+'T12:00'); CAL={y:t.getFullYear(),m:t.getMonth()};
  document.getElementById('app').style.display='block';
}`;
(async()=>{
const A=fs.readFileSync(path.join(ROOT,'teama.html'),'utf8'), B=fs.readFileSync(path.join(ROOT,'teamb.html'),'utf8');
chk(B===A.replace(/^const PAGE_TEAM='A';$/m,"const PAGE_TEAM='B';")&&/^const PAGE_TEAM='B';$/m.test(B),
  'sync   teamb.html matches teama.html with PAGE_TEAM flipped',
  'if red: sed "s/^const PAGE_TEAM=\'A\';$/const PAGE_TEAM=\'B\';/" teama.html > teamb.html');
const srv=await serve(); const BASE='http://127.0.0.1:'+srv.address().port;
const b=await chromium.launch({args:['--no-sandbox']});
const open=async(file,vp,touch)=>{
  const ctx=await b.newContext({viewport:vp,isMobile:!!touch,hasTouch:!!touch}); const p=await ctx.newPage();
  // The suite runs the pages offline. Where the CDN is reachable, Supabase
  // loads, finds no session and redirects to the Hub mid-test, so block it.
  await ctx.route(u=>!String(u).startsWith(BASE),r=>r.abort());
  p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
  await p.goto(BASE+'/'+file,{waitUntil:'domcontentloaded'});
  await p.addStyleTag({content:'.noaccess{display:none!important}#loginScreen{display:none!important}'});
  await p.waitForTimeout(2300); return p; };

// ── leader experience ──
{ const p=await open('teama.html',{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a'])`);
  const r=await p.evaluate(async()=>{
    nav('calendar'); renderCalendar();
    const vis=e=>getComputedStyle(e).display!=='none';
    const o={};
    o.menu=[...document.querySelectorAll('.sb-nav .nav-item')].filter(vis).map(e=>e.innerText.replace(/\W+/g,' ').trim());
    o.sections=document.querySelectorAll('.nav-sec').length;
    o.landing=curPage;
    o.states=[...document.querySelectorAll('.cal-st')].map(e=>e.innerText);
    o.theirs=document.querySelectorAll('.cal-cell.theirs:not(.out)').length;
    o.tonight=(document.querySelector('.tonight')||{}).innerText||'';
    o.bell=bellItems().map(x=>x.kind);
    // publish with gaps: default refuses, force reaches the write
    let writes=0; const real=setOnCalendar; setOnCalendar=async(ev,w)=>{writes++;ev.confirmed=w;return true;};
    const ev=EVENTS[0]; ev.confirmed=false;
    o.gaps=slotCounts(ev).missing; o.defaultRefuses=(await publishIfComplete(ev))===false&&writes===0;
    o.forceWorks=(await publishIfComplete(ev,{force:true}))===true&&writes===1; setOnCalendar=real;
    o.cantSwitch=!CAN_SWITCH_TEAM();
    return o; });
  chk(r.menu.join()==='Calendar,Checklist,Roster,Attendance,Numbers,People,Announcements','menu    one flat list, calendar first',r.menu.join(' / '));
  chk(r.sections===0,'menu    no General/Management split');
  chk(r.landing==='calendar','landing leaders open on the calendar');
  chk(r.states.some(s=>/^Draft/.test(s))&&r.states.some(s=>/^On the calendar/.test(s))&&r.states.some(s=>/^Not built/.test(s)),'chips   built state is shown in words',r.states.join(' | '));
  chk(r.states.some(s=>/short/.test(s)),'chips   slots short are shown');
  chk(r.theirs>0,'calendar the other team\'s days are dimmed',r.theirs+' days');
  chk(/tonight/i.test(r.tonight)&&/mark attendance/i.test(r.tonight),'tonight strip with Mark attendance appears on an event day');
  chk(r.bell.indexOf('gap')>=0,'bell    unfilled gaps appear');
  chk(r.gaps>0&&r.defaultRefuses,'publish an automatic publish still refuses incomplete rosters');
  chk(r.forceWorks,'publish a deliberate press can put an incomplete roster up');
  chk(r.cantSwitch,'switcher not offered to a Team Lead');
  chk(p.errs.length===0,'leader  no page errors',p.errs.slice(0,1).join('')); await p.context().close(); }

// ── facilitator switcher; volunteer redirect ──
{ const p=await open('teama.html',{width:1300,height:900});
  const r=await p.evaluate(`(async()=>{ await (${SEED})(['facilitator']); const o={can:CAN_SWITCH_TEAM()}; openTeamSwitch();
    o.dlg=document.getElementById('dcard').innerText; cM();
    CU={user:'v',display:'V',perms:['team_a'],uid:'v'}; recomputeAccess(); applyNavScope(); nav('roster'); o.volPage=curPage;
    o.volMenu=[...document.querySelectorAll('.sb-nav .nav-item')].filter(e=>getComputedStyle(e).display!=='none').length; return o; })()`);
  chk(r.can&&/Switch to Team B/.test(r.dlg),'switcher a Facilitator can switch teams');
  chk(r.volPage==='dashboard'&&r.volMenu===0,'access  a volunteer gets no leader pages or menu');
  chk(p.errs.length===0,'switch  no page errors'); await p.context().close(); }

// ── roster: cycles → a cycle with its days opening in place ──
{ const p=await open('teama.html',{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a'])`);
  const r=await p.evaluate(async()=>{
    const o={}, q=s=>document.querySelector('#body-roster '+s);
    /* A cycle this team owns, whatever today is: a hidden draft (11), a day
       on the calendar (12), one not built (13), another hidden one (14). */
    const k=CYCLES.find(c=>c.status!=='historic').k, d0=cyStart(k), d=n=>addDaysLocal(d0,n);
    const mk=(id,n,name,type,conf)=>EVENTS.push({id,team:PAGE_TEAM,date:d(n),name,type,uniform:'Casual',youth:type==='friday',confirmed:conf});
    mk(11,1,'Draft one','friday',false); mk(12,2,'Live one','pbs',true); mk(13,3,'Not built','friday',false); mk(14,4,'Hidden one','friday',false);
    for(const id of [11,12,14]) ROSTERS[id]=generateEventData(EVENTS.find(e=>e.id===id));
    /* No database here: stand in for the two writes and count them. */
    let pubs=[]; const realSet=setOnCalendar, realSave=saveRoster;
    setOnCalendar=async(ev,w)=>{pubs.push((w?'+':'-')+ev.id);ev.confirmed=w;return true;};
    saveRoster=async()=>true;
    nav('calendar'); nav('roster'); renderRoster();   // seeded without LOADED, so nav alone draws the skeleton
    o.home=ROSTER_VIEW==='cycles'&&document.querySelectorAll('#body-roster .cy-card').length===CYCLES.length;
    openCycle(k);
    o.layout=!!q('.cv-layout .cv-side')&&!!q('.cv-layout .cv-main');
    o.days=document.querySelectorAll('#body-roster .cv-day').length===eventsInCycle(k).length;
    o.sideList=document.querySelectorAll('#body-roster .cv-ev').length===eventsInCycle(k).length;
    o.noSummaryYet=!q('.cv-sum');
    openDay(11);
    o.inPlace=ROSTER_VIEW==='cycle'&&!!q('#day-11.open .duty')&&selEventId===11;
    o.blankSlots=!!q('#day-11 .chip.blank')&&!q('.chip.un');
    /* Generate: every built day goes up the moment it is saved, gaps and all. */
    const r12=JSON.stringify(ROSTERS[12]);
    pubs=[]; await runGenerate(k,false);
    o.pubs=pubs.join();
    // Only this test's days: the seeded Friday two days out lands in the same cycle on some dates.
    o.newDayUp=pubs.filter(x=>+x.slice(1)>=11).join()==='+11,+13,+14'&&EVENTS.find(e=>e.id===13).confirmed===true;
    o.hiddenStayHidden=EVENTS.find(e=>e.id===11).confirmed===true&&EVENTS.find(e=>e.id===14).confirmed===true;
    o.liveUntouched=JSON.stringify(ROSTERS[12])===r12;
    o.summary=!!q('.cv-sum .gp.receipt')&&/Cycle summary/.test(q('.cv-sum').textContent);
    /* Mid-cycle: one new day built on its own, straight onto the calendar. */
    mk(15,6,'Added late','friday',false);
    const before=JSON.stringify([ROSTERS[11],ROSTERS[12],ROSTERS[13],ROSTERS[14]]);
    pubs=[]; await generateDay(15,{midCycle:4});
    o.midOnlyNew=ROSTER_PLAN.scope==='event'&&ROSTER_PLAN.events.length===1&&pubs.join()==='+15';
    o.midOthersSame=JSON.stringify([ROSTERS[11],ROSTERS[12],ROSTERS[13],ROSTERS[14]])===before;
    o.midNote=/mid-cycle/i.test((q('.cv-sum .gp-sub')||{}).textContent||'');
    o.midOpen=ROSTER_OPEN===15&&!!q('#day-15.open .duty');
    /* Hiding is the manual act. */
    pubs=[]; await toggleDayCalendar(12); o.hide=pubs.join()==='-12';
    /* Manual edit: any slot opens the name search; a filled one can be left blank. */
    await toggleDayCalendar(11);   // a lead takes day 11 off the calendar before editing it
    openDay(11,true);
    const filled=q('#day-11 .cellwrap button.chip:not(.blank):not(.add)'); filled.click();
    // A person on the roster opens a small stack first: Swap, or Remove.
    o.chipMenu=!!document.querySelector('.ivp-pop .ivp-opt')&&/Swap for someone else/.test(document.querySelector('.ivp-pop').textContent)&&/Remove from this duty/.test(document.querySelector('.ivp-pop').textContent);
    [...document.querySelectorAll('.ivp-pop .ivp-opt')].find(b=>/Swap/.test(b.textContent)).click();
    o.pickFilled=!!document.querySelector('#dcard #pickSearch')&&/Leave blank/.test(document.getElementById('dcard').textContent);
    cM();
    q('#day-11 .chip.blank').click();
    o.pickBlank=!!document.querySelector('#dcard #pickSearch')&&!/Leave blank/.test(document.getElementById('dcard').textContent)&&
      document.querySelectorAll('#dcard .pick-row').length>0;
    pubs=[]; document.querySelector('#dcard .pick-row').click(); await new Promise(res=>setTimeout(res,50));
    o.editNoPublish=pubs.length===0&&!EVENTS.find(e=>e.id===11).confirmed;   // pubs was reset just before the edit
    setOnCalendar=realSet; saveRoster=realSave;
    /* Links that name an event open its cycle with that day expanded. */
    nav('calendar'); selectEvent(12); o.jump=curPage==='roster'&&ROSTER_VIEW==='cycle'&&ROSTER_OPEN===12;
    openFullRoster(11); o.full=ROSTER_VIEW==='event'&&!!q('.ro-crumbs [onclick^="openCycle"]')&&!!q('.duty');
    nav('calendar'); nav('roster'); o.menuHome=ROSTER_VIEW==='cycles';
    return o; });
  chk(r.home,'roster  opens on the list of cycles');
  chk(r.layout&&r.sideList,'cycle   side column with the event days, days in the middle');
  chk(r.days,'cycle   every event day is listed in the middle');
  chk(r.noSummaryYet,'cycle   no Cycle summary until something is generated');
  chk(r.inPlace,'cycle   clicking a day opens its roster in place');
  chk(r.blankSlots,'cycle   unfilled slots show blank, not UNASSIGNED');
  chk(r.newDayUp,'generate new days go on the calendar, gaps and all',r.pubs);
  chk(r.hiddenStayHidden,'generate a built day that was not on the calendar goes up too');
  chk(r.liveUntouched,'generate days on the calendar are not re-rolled unless asked');
  chk(r.summary,'generate the Cycle summary appears after a generate');
  chk(r.midOnlyNew&&r.midOthersSame,'midcycle only the new day is built; nothing else changes');
  chk(r.midNote&&r.midOpen,'midcycle the summary says so and the new day is opened');
  chk(r.hide,'calendar hiding a day takes it off the calendar');
  chk(r.chipMenu,'edit    a filled slot opens a menu: swap or remove');
  chk(r.pickFilled,'edit    swapping opens the name search, with Leave blank');
  chk(r.pickBlank,'edit    a blank slot opens the name search');
  chk(r.editNoPublish,'edit    a hand edit does not put a hidden day back up');
  chk(r.jump,'roster  links that name an event open its day in the cycle');
  chk(r.full,'roster  the full roster page has a way back to its cycle');
  chk(r.menuHome,'roster  the menu item returns to the list of cycles');
  chk(p.errs.length===0,'roster  no page errors',p.errs.slice(0,1).join('')); await p.context().close(); }

// ── layout ──
for(const vp of [{w:390,h:844,t:1},{w:820,h:1180,t:1},{w:1440,h:950,t:0}]){
  const p=await open('teama.html',{width:vp.w,height:vp.h},vp.t);
  await p.evaluate(`(${SEED})(['tl_a'])`);
  /* Each of the roster's three screens: the cycle list, one cycle, one event. */
  const r=await p.evaluate(async()=>{
    const wait=()=>new Promise(res=>setTimeout(res,900)), de=document.documentElement, o={ovf:[],small:[]};
    const k=CYCLES.find(c=>c.status!=='historic').k;
    for(const [name,go] of [['cycles',()=>nav('roster')],['cycle',()=>openCycle(k)],['day',()=>{ EVENTS.push({id:21,team:PAGE_TEAM,date:addDaysLocal(cyStart(k),1),name:'Day',type:'friday',uniform:'Casual',youth:true,confirmed:true}); ROSTERS[21]=generateEventData(EVENTS[EVENTS.length-1]); openDay(21,true); }],['event',()=>openFullRoster(1)]]){
      go(); await wait();
      const taps=[...document.querySelectorAll('#page-roster button,#page-roster .btn,#page-roster .chip')].filter(e=>{const q=e.getBoundingClientRect();return q.width>0&&q.height>0;});
      if(de.scrollWidth>de.clientWidth+2) o.ovf.push(name);
      const n=taps.filter(e=>e.getBoundingClientRect().height<44).length; if(n) o.small.push(name+':'+n);
    }
    return o; });
  chk(!r.ovf.length,vp.w+'px no horizontal overflow',r.ovf.join(' '));
  if(vp.t) chk(!r.small.length,vp.w+'px every roster target is at least 44px',r.small.join(' '));
  chk(p.errs.length===0,vp.w+'px no page errors'); await p.context().close(); }

// ── Hub ──
{ const p=await open('index.html',{width:1200,height:900});
  const r=await p.evaluate(()=>{ const vis=id=>{const e=document.getElementById(id);return !!e&&getComputedStyle(e).display!=='none';}; const o={};
    for(const [k,perms,cv] of [['vol',['team_a'],[]],['cover',['team_a'],['A']],['lead',['tl_a'],[]]]){
      CU={user:'x',display:'X',perms,uid:'u'}; COVER_TEAMS.clear(); cv.forEach(t=>COVER_TEAMS.add(t)); applyNavVisibility(); o[k]=vis('navTeamA'); }
    return o; });
  chk(r.vol===false,'hub     a plain volunteer no longer sees the team link');
  chk(r.cover===true&&r.lead===true,'hub     a stand-in and a lead still do');
  chk(p.errs.length===0,'hub     no page errors'); await p.context().close(); }

// ── Divisions and teams ──
{ const p=await open('index.html',{width:1200,height:900});
  const r=await p.evaluate(()=>{ const o={};
    const menu=perms=>{ CU={user:'x',display:'X',perms,uid:'u'}; applyNavVisibility(); return ['phmuNav','soloNav','ancNav'].map(i=>document.getElementById(i).innerText).join(' ').replace(/\s+/g,' ').trim(); };
    o.cook=menu(['ck_team']); o.head=menu(['an_lead']); o.director=menu(['director']); o.tl=menu(['tl_a']); o.safety=menu(['ss_alead']);
    o.rank=[PERM_RANK.an_lead,PERM_RANK.an_alead,PERM_RANK.mt_team];
    CU={user:'x',display:'X',perms:['director'],uid:'u'}; o.grant=grantableRoles().filter(r=>/^(an|pt|ss|td|mt|ck|cl|ab|sk)_/.test(r)).length;
    CU={user:'x',display:'X',perms:['facilitator'],uid:'u'}; o.facGrant=grantableRoles().filter(r=>/^(an|pt|ss|td|mt|ck|cl|ab|sk)_/.test(r)).length;
    CU={user:'x',display:'X',perms:['an_alead'],uid:'u'}; o.leadTeams=myLeadTeams().join();
    CU={user:'x',display:'X',perms:['an_lead'],uid:'u'}; renderQuickAccess(); o.quick=document.getElementById('quickPanel').innerText.replace(/\s+/g,' ');
    CU={user:'x',display:'X',perms:['an_lead'],uid:'u'}; o.noAdmin=[USERS_ADMIN(),STATS_VIEW(),canManageAccounts()].join();
    return o; });
  chk(/Cooking/.test(r.cook)&&!/Maintenance|Cleaning|Paat/.test(r.cook),'teams   a cooking volunteer sees only Cooking',r.cook);
  chk(/🛠️ Overview/.test(r.head)&&/Maintenance/.test(r.head)&&/Cooking/.test(r.head)&&/Cleaning/.test(r.head)&&!/Paat|Safety/.test(r.head),'teams   a division head sees the division and its teams only',r.head);
  chk(/Paat/.test(r.director)&&/Safety/.test(r.director)&&/Training/.test(r.director)&&/Abeshafa/.test(r.director)&&/Maintenance/.test(r.director),'teams   a director sees every division and team');
  chk(r.tl==='','teams   a Team A lead sees none of them');
  chk(/Safety & Security/.test(r.safety),'teams   a Safety & Security assistant lead sees their division',r.safety);
  chk(r.rank.join()==='6,7,10','teams   leads rank 6, assistants 7, volunteers 10',r.rank.join());
  const y=await p.evaluate(()=>{ const o={};
    o.ranks=[PERM_RANK.av_atl,PERM_RANK.av_yatl,PERM_RANK.av_coord,PERM_RANK.av_team].join();
    CU={user:'x',display:'X',perms:['av_yatl'],uid:'u'};
    o.admin=[AV_ADMIN(),AV_VIEW(),rapidVisible(),myLeadTeams().join()].join();
    CU={user:'x',display:'X',perms:['av_coord'],uid:'u'}; o.coord=[AV_ADMIN(),rapidVisible()].join();
    CU={user:'x',display:'X',perms:['director'],uid:'u'}; o.grant=grantableRoles().includes('av_yatl');
    o.label=ROLE_LABELS.av_yatl; return o; });
  chk(y.ranks==='7,8,9,10','av role av_atl 7, AV Youth Assistant Lead 8, co-ordinator 9, volunteer 10',y.ranks);
  chk(y.admin.startsWith('true,true,true')&&y.coord==='true,false'&&y.grant===true&&y.label==='AV Youth Assistant Lead','av role AV Youth Assistant Lead has the Assistant Lead powers, a director can grant it',JSON.stringify(y));
  chk(r.grant===23&&r.facGrant===0,'teams   directors grant all 23 roles, facilitators none',r.grant+' / '+r.facGrant);
  chk(r.leadTeams==='AN','teams   a division assistant lead is treated as a lead for landing');
  chk(/Division page/.test(r.quick)&&/Maintenance/.test(r.quick)&&/Cooking/.test(r.quick),'teams   a division head gets tiles for the division and each team',r.quick);
  chk(r.noAdmin==='false,false,false','teams   a division head gets no Hub admin powers',r.noAdmin);
  chk(p.errs.length===0,'teams   hub no page errors'); await p.context().close(); }
{ const cases=[
    ['ancillary.html',['an_lead'],true,3,'division head opens their division, 3 team tiles'],
    ['ancillary.html',['ck_lead'],false,0,'a team lead cannot open the division page'],
    ['cooking.html',['an_alead'],true,0,'a division head opens a team beneath'],
    ['cooking.html',['ck_team'],true,0,'a team volunteer opens their own team'],
    ['cooking.html',['pt_lead'],false,0,'another division head cannot open it'],
    ['paat.html',['pt_lead'],true,2,'Paat Team Lead sees both groups'],
    ['abeshafa.html',['sk_lead'],false,0,'Sukreet lead cannot open Abeshafa'],
    ['safety.html',['ss_lead'],true,0,'Safety & Security Lead opens their page'],
    ['training.html',['director'],true,0,'a director opens Training & Development'],
    ['maintenance.html',['tl_a'],false,0,'a Team A lead cannot open Maintenance'],
  ];
  for(const [f,perms,ok,tiles,label] of cases){
    const p=await open(f,{width:390,height:800},true);
    const r=await p.evaluate(perms=>{ render(perms); return {ok:!document.getElementById('stOk').classList.contains('hide'), tiles:document.querySelectorAll('#tiles a').length}; },perms);
    chk(r.ok===ok&&r.tiles===tiles,'pages   '+f+' - '+label,JSON.stringify(r));
    chk(p.errs.length===0,'pages   '+f+' no page errors'); await p.context().close(); }
}

// laptop: the top bar carries the four categories
{ const p=await open('index.html',{width:1300,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    const bar=async pm=>{ CU={user:'x',display:'X',perms:pm,uid:'u'}; applyNavVisibility(); await new Promise(r=>setTimeout(r,250));
      const groups={}; document.querySelectorAll('#topnav .tn-group').forEach(g=>{ groups[g.querySelector('.tn-b').textContent.replace('▾','').trim()]=g.querySelector('.tn-menu').innerText.replace(/\s+/g,' ').trim(); });
      const direct=[...document.querySelectorAll('#topnav .tn-row > .tn-b')].map(b=>b.innerText.replace(/\s+/g,' ').trim());
      return {groups,direct}; };
    o.head=await bar(['an_lead']); o.cook=await bar(['ck_team']); o.safety=await bar(['ss_lead']); o.tl=await bar(['tl_a']); o.paat=await bar(['ab_team']); o.dir=await bar(['director']);
    return o; });
  chk(/Overview/.test(r.head.groups['Ancillary Services']||'')&&/Maintenance/.test(r.head.groups['Ancillary Services']||'')&&!r.head.groups['PHMU'],'topbar  a division head sees Ancillary Services with its teams',JSON.stringify(r.head.groups));
  chk(/Cooking/.test(r.cook.groups['Ancillary Services']||'')&&!/Maintenance/.test(r.cook.groups['Ancillary Services']||''),'topbar  a team volunteer sees only their team',JSON.stringify(r.cook.groups));
  chk(r.safety.direct.some(x=>/Safety/.test(x))&&!r.safety.groups['PHMU'],'topbar  Safety & Security stands alone on the bar',r.safety.direct.join('|'));
  chk(/Team A/.test(r.tl.groups['PHMU']||'')&&!r.tl.groups['Ancillary Services'],'topbar  a Team A lead sees PHMU with Team A only',JSON.stringify(r.tl.groups));
  chk(/Paat Team/.test(r.paat.groups['PHMU']||'')&&/Abeshafa/.test(r.paat.groups['PHMU']||''),'topbar  a Paat group member sees the Paat Team group under PHMU',r.paat.groups['PHMU']);
  chk(['PHMU','Ancillary Services'].every(k=>r.dir.groups[k])&&r.dir.direct.some(x=>/Training/.test(x))&&r.dir.direct.some(x=>/Safety/.test(x)),'topbar  a director sees all four categories');
  chk(p.errs.length===0,'topbar  no page errors'); await p.context().close(); }

// roles: team-then-level picker, and team assignment in User Management
{ const p=await open('index.html',{width:1200,height:900});
  const r=await p.evaluate(()=>{ const o={};
    CU={user:'x',display:'X',perms:['director'],uid:'u'};
    const all=grantableRoles(); const gs=rpGroups(all);
    o.cats=[...new Set(gs.map(g=>g.cat))].join('|');
    o.cooking=(gs.find(g=>g.id==='ck')||{levels:[]}).levels.map(l=>l[0]).join();
    document.body.insertAdjacentHTML('beforeend','<div id="rpT"></div>'); document.getElementById('rpT').innerHTML=rolePickerHTML('rpT1',all,'None');
    document.getElementById('rpT1-team').value='ck'; rpTeam('rpT1'); o.beforeLevel=rpValue('rpT1');
    document.getElementById('rpT1-level').value='ck_lead'; o.afterLevel=rpValue('rpT1');
    CU={user:'x',display:'X',perms:['facilitator'],uid:'u'}; o.facTeams=rpGroups(grantableRoles()).map(g=>g.id).join();
    o.spec=SPEC_TEAMS.map(t=>t.id).join(); o.chips=(specChipsHTML(['COOKING','XYZ'],'').match(/spec-chip active/g)||[]).length;
    return o; });
  chk(r.cats==='Leadership|PHMU|Weekday|Training & Development|Safety & Security|Ancillary Services','roles   picker groups follow the four categories plus Weekday',r.cats);
  chk(r.cooking==='ck_lead,ck_alead,ck_team','roles   a team offers Team Lead, Assistant Team Lead and Volunteer',r.cooking);
  chk(r.beforeLevel===''&&r.afterLevel==='ck_lead','roles   no role until a level is chosen',r.beforeLevel+' / '+r.afterLevel);
  chk(r.facTeams==='A,B,WD','roles   a facilitator is offered Teams A and B, and the Weekday Team Lead role, only',r.facTeams);
  chk(/COOKING/.test(r.spec)&&/ABESHAFA/.test(r.spec)&&r.chips===2,'roles   User Management can assign every team, and keeps unknown values',r.spec);
  chk(p.errs.length===0,'roles   no page errors'); await p.context().close(); }

// ── Who sees which category: every role against the menu and every page ──
{ const p=await open('index.html',{width:1300,height:900});
  const MENU={
    'team_a':'', 'team_b':'', 'tl_a':'PHMU:Team A', 'ytl_b':'PHMU:Team B', 'facilitator':'PHMU:Team A,Team B',
    'av_team':'PHMU:AV Team', 'av_admin':'PHMU:AV Team',
    'pt_lead':'PHMU:Paat Team,Abeshafa Paat Group,Sukreet Paat Group', 'ab_team':'PHMU:Abeshafa Paat Group',
    'td_lead':'+Training', 'ss_alead':'+Safety',
    'an_lead':'Ancillary Services:Overview,Maintenance,Cooking Team,Cleaning Volunteers', 'mt_team':'Ancillary Services:Maintenance', 'ck_alead':'Ancillary Services:Cooking Team',
    'phmu_lead':'ALL','director':'ALL','owner':'ALL','nobody':'' };
  const got=await p.evaluate(async roles=>{ const o={};
    for(const role of roles){
      CU={user:'x',display:'X',perms:role==='nobody'?[]:[role],uid:'u'}; COVER_TEAMS.clear(); applyNavVisibility(); await new Promise(r=>setTimeout(r,220));
      const groups={}; document.querySelectorAll('#topnav .tn-group').forEach(g=>{ const n=g.querySelector('.tn-b').textContent.replace('▾','').trim(); groups[n]=[...g.querySelectorAll('.tn-menu .tn-b')].map(b=>b.innerText.replace(/^[^A-Za-z]+/,'').replace(/^[AB] (?=Team)/,'').replace(/\s*⚠\s*Soon/i,'').replace(/\s+/g,' ').trim()); });
      const direct=[...document.querySelectorAll('#topnav .tn-row > .tn-b')].map(b=>b.innerText.replace(/^[^A-Za-z]+/,'').replace(/\s+/g,' ').replace(/\s*⚠\s*Soon/i,'').trim()).filter(x=>!/^(Dashboard|My Duties|My Profile)$/.test(x));
      o[role]={groups,direct};
    } return o; }, Object.keys(MENU));
  for(const role of Object.keys(MENU)){
    const g=got[role].groups, d=got[role].direct, exp=MENU[role];
    const cats=Object.keys(g).filter(k=>k!=='Management');
    let ok;
    if(exp==='') ok=cats.length===0&&!d.some(x=>/Training|Safety/.test(x));
    else if(exp==='ALL') ok=['PHMU','Ancillary Services'].every(k=>g[k])&&d.some(x=>/Training/.test(x))&&d.some(x=>/Safety/.test(x));
    else if(exp[0]==='+') ok=cats.length===0&&d.filter(x=>!/^Management/.test(x)).join()===exp.slice(1);
    else { const [cat,items]=exp.split(':'); ok=cats.join()===cat&&g[cat].join()===items.split(',').join()&&!d.some(x=>/Training|Safety/.test(x)); }
    chk(ok,'access  '+role+' sees '+(exp||'no categories'),JSON.stringify({g:Object.fromEntries(cats.map(c=>[c,g[c]])),d}));
  }
  chk(p.errs.length===0,'access  hub no page errors'); await p.context().close(); }
{ const ROLES=['team_a','tl_a','av_admin','facilitator','pt_lead','ab_team','sk_team','td_lead','ss_alead','an_lead','an_alead','mt_team','ck_lead','cl_team','phmu_lead','director','owner'];
  const PAGES={ 'paat.html':{own:['pt_lead','pt_alead'],kids:[]}, 'abeshafa.html':{own:['ab_lead','ab_alead','ab_team'],kids:['pt_lead','pt_alead']},
    'sukreet.html':{own:['sk_lead','sk_alead','sk_team'],kids:['pt_lead','pt_alead']}, 'training.html':{own:['td_lead','td_alead'],kids:[]},
    'safety.html':{own:['ss_lead','ss_alead'],kids:[]}, 'ancillary.html':{own:['an_lead','an_alead'],kids:[]},
    'maintenance.html':{own:['mt_lead','mt_alead','mt_team'],kids:['an_lead','an_alead']}, 'cooking.html':{own:['ck_lead','ck_alead','ck_team'],kids:['an_lead','an_alead']},
    'cleaning.html':{own:['cl_lead','cl_alead','cl_team'],kids:['an_lead','an_alead']} };
  const TOP=['owner','developer','director','deputy_director','phmu_lead'];
  for(const [f,def] of Object.entries(PAGES)){
    const p=await open(f,{width:1300,height:800});
    const r=await p.evaluate(roles=>Object.fromEntries(roles.map(x=>{ render([x]); return [x,!document.getElementById('stOk').classList.contains('hide')]; })),ROLES);
    const bad=ROLES.filter(x=>{ const allowed=TOP.includes(x)||def.own.includes(x)||def.kids.includes(x); return r[x]!==allowed; });
    // the roles above that are the page's own: ensure at least the intended ones exist in ROLES list
    chk(bad.length===0,'access  '+f+' opens only for its own roles, its division head and leadership',bad.join()||'ok');
    await p.context().close(); }
}

// ── Management menu: Rapid Link, Data Management, Admin / Volunteer Logins ──
{ const p=await open('index.html',{width:1300,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    const mgmt=async pm=>{ CU={user:'x',display:'X',perms:pm,uid:'u'}; COVER_TEAMS.clear(); applyNavVisibility(); await new Promise(r=>setTimeout(r,450));
      const g=[...document.querySelectorAll('#topnav .tn-group')].find(x=>/Management/.test(x.querySelector('.tn-b').textContent));
      return g?[...g.querySelectorAll('.tn-menu .tn-b')].map(b=>{ const c=b.cloneNode(true); c.querySelectorAll('[style*="display: none"]').forEach(x=>x.remove()); return c.textContent.replace(/^[^A-Za-z]+/,'').replace(/\s+/g,' ').replace(/\d+$/,'').trim(); }):[]; };
    o.dev=await mgmt(['developer']); o.owner=await mgmt(['owner']); o.tl=await mgmt(['tl_a']); o.atl=await mgmt(['ytl_b']); o.fac=await mgmt(['facilitator']); o.vol=await mgmt(['team_a']); o.an=await mgmt(['an_alead']);
    CU={user:'x',display:'X',perms:['tl_a'],uid:'u'}; nav('submit'); o.tlActive=document.getElementById('page-submit').classList.contains('active'); o.toast=(document.querySelector('.toast')||{}).innerText||'';
    CU={user:'x',display:'X',perms:['developer'],uid:'u'}; nav('submit'); o.devActive=document.getElementById('page-submit').classList.contains('active');
    CU={user:'x',display:'X',perms:['facilitator'],uid:'u'}; PROFILES=[{id:'a',email:'a@x',display:'Lead One',perms:['tl_a']},{id:'b',email:'b@x',display:'Vol One',perms:['team_a'],member_id:5},{id:'c',email:'c@x',display:'New Person',perms:[]}];
    renderUserList(); o.adminRows=[...document.querySelectorAll('#umList .um-name')].map(e=>e.innerText).join(); o.profilesKept=PROFILES.length;
    o.age=[ageFromDob('2000-01-01')>=25, groupForAge(11), groupForAge(12), groupForAge(17), groupForAge(18)].join();
    return o; });
  chk((['Rapid Link','Data Management','Admin Logins','Volunteer Logins'].every(x=>r.dev.includes(x))&&!r.dev.includes('Invitations')&&!r.dev.includes('Duty Stats')&&!r.dev.includes('Rapid Link ⚠ Soon')),'mgmt    a developer sees Rapid Link (no warning tag), Data Management and both logins pages, no Invitations or Duty Stats',r.dev.join('|'));
  chk(['Rapid Link','Data Management','Admin Logins','Volunteer Logins'].every(x=>r.owner.includes(x))&&!r.owner.includes('Invitations')&&!r.owner.includes('Duty Stats'),'mgmt    the owner has the same list',r.owner.join('|'));
  chk(r.tl.join()==='Rapid Link ⚠ Soon'&&r.atl.join()==='Rapid Link ⚠ Soon'&&r.an.join()==='Rapid Link ⚠ Soon','mgmt    assistant leads and above see only Rapid Link, with a warning tag',r.tl.join('|')+' / '+r.an.join('|'));
  chk(/⚠/.test(await p.evaluate(()=>{CU={user:'x',display:'X',perms:['tl_a'],uid:'u'};applyNavVisibility();return document.getElementById('navSubmit').innerText;})),'mgmt    the warning tag shows beside Rapid Link for them');
  chk(r.tlActive===false&&/Under Development/.test(r.toast),'mgmt    clicking Rapid Link as a lead says Under Development and goes nowhere',r.toast);
  chk(r.devActive===true,'mgmt    a developer can open Rapid Link');
  chk(r.fac.includes('Data Management')&&r.fac.includes('Admin Logins')&&r.fac.includes('Volunteer Logins'),'mgmt    a facilitator manages data and both logins pages',r.fac.join('|'));
  chk(r.vol.length===0,'mgmt    a plain volunteer sees no Management menu');
  chk(r.adminRows==='Lead One,New Person'&&r.profilesKept===3,'mgmt    Admin Logins lists everyone above volunteer plus new accounts, not volunteers',r.adminRows);
  chk(r.age==='true,child,youth,youth,adult','mgmt    age comes from date of birth and sets child, youth or adult',r.age);
  chk(p.errs.length===0,'mgmt    no page errors'); await p.context().close(); }
{ const p=await open('index.html',{width:1000,height:900});
  const r=await p.evaluate(async()=>{ const o={}; let sent=null;
    CU={user:'x',display:'X',perms:['facilitator'],uid:'u'};
    const rows=[{id:1,name:'Aly Kotadia',rank:'Member',status:'active',team:'A',spec:[],gender:'Male',dob:'2010-05-05',phone:null,email:null},{id:2,name:'Team Lead Person',rank:'Team Leader',status:'active',team:'A',spec:[]},{id:3,name:'Zahra Ali',rank:'Member',status:'active',team:null,spec:['COOKING'],gender:'Female',dob:null,phone:null,email:null}];
    const q=(t,data)=>({select(){return q(t,data)},order(){return q(t,data)},update(patch){ sent=patch; return {eq(){return {select:async()=>({data:[{id:1}],error:null})}}}},then(f,r){return Promise.resolve({data,error:null}).then(f,r)}});
    sb={from:t=>t==='iv_members'?q(t,rows):q(t,[{id:'p1',email:'a@x',member_id:1,perms:['team_a']}])};
    await loadVLogins();
    o.names=[...document.querySelectorAll('#vlList .um-name')].map(e=>e.innerText).join();
    o.meta=document.querySelector('#vlList .um-meta').innerText;
    VL.filter='nologin'; renderVLogins(); o.nologin=[...document.querySelectorAll('#vlList .um-name')].map(e=>e.innerText).join();
    VL.filter='all'; vlEdit(1); const box=document.getElementById('vl-1');
    box.querySelector('[data-vf="dob"]').value='2005-03-03'; box.querySelector('[data-vf="phone"]').value='021 555 1234'; box.querySelector('[data-vf="email"]').value='aly@example.com';
    await vlSave(1); o.sent=sent;
    return o; });
  chk(r.names==='Aly Kotadia,Zahra Ali','volunteer logins list volunteers only (not leads)',r.names);
  chk(/Team A/.test(r.meta)&&/Has a login/.test(r.meta),'volunteer logins show team and login status',r.meta);
  chk(r.nologin==='Zahra Ali','volunteer logins "No login yet" filter works');
  chk(r.sent&&r.sent.phone==='021 555 1234'&&r.sent.email==='aly@example.com'&&r.sent.dob==='2005-03-03'&&r.sent.age_group==='adult','volunteer logins save DOB, phone and email, and set the age group',JSON.stringify(r.sent));
  chk(p.errs.length===0,'volunteer logins no page errors'); await p.context().close(); }

// ── Safety & Security roster ──
{ const p=await open('safety.html',{width:1200,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    const dates=[]; for(let d=1;d<=31;d++) dates.push('2026-10-'+String(d).padStart(2,'0'));
    const pool=['Ana','Ben','Cy','Dee','Eli','Fay'].map((n,i)=>({id:i+1,name:n,away:n==='Ben'?['2026-10-05']:[]}));
    const avail={2:['Mon','Tue','Wed','Thu','Fri','Sun'], 3:['Sat','Sun']};   // Ben not Saturdays; Cy weekends only
    const head={}; DAYS.forEach(d=>head[d]=2);
    const plan=planMonth(dates,{},pool,avail,head);
    o.days=Object.keys(plan).length; o.sizes=[...new Set(Object.values(plan).map(x=>x.length))].join();
    o.dupes=Object.values(plan).filter(x=>new Set(x).size!==x.length).length;
    const cnt={}; Object.values(plan).forEach(x=>x.forEach(n=>cnt[n]=(cnt[n]||0)+1));
    o.benSat=dates.filter(d=>dowName(dateOf(d))==='Sat'&&plan[d].includes('Ben')).length;
    o.cyWeekday=dates.filter(d=>!['Sat','Sun'].includes(dowName(dateOf(d)))&&plan[d].includes('Cy')).length;
    o.benAway=plan['2026-10-05'].includes('Ben');
    o.spread=Math.max(...Object.values(cnt))-Math.min(...Object.values(cnt));
    const locked={'2026-10-06':{people:['Fay','Eli'],manual:true}};
    const plan2=planMonth(dates,locked,pool,avail,head);
    o.lockedKept=!('2026-10-06' in plan2);
    const solo=planMonth(['2026-10-07'],{},[{id:1,name:'Ana',away:[]}],{},{Wed:3}); o.short=solo['2026-10-07'].length;
    return o; });
  chk(r.days===31&&r.sizes==='2'&&r.dupes===0,'safety  auto-fill puts two people on every day, nobody twice',JSON.stringify({d:r.days,s:r.sizes,x:r.dupes}));
  chk(r.benSat===0&&r.cyWeekday===0&&r.benAway===false,'safety  it respects weekday availability and away dates');
  chk(r.lockedKept===true,'safety  a day locked by hand is left alone');
  chk(r.short===1,'safety  a short pool gives a short day, not a crash');
  chk(r.spread<=3,'safety  duty is spread fairly across the pool',String(r.spread));
  chk(p.errs.length===0,'safety  no page errors'); await p.context().close(); }
{ const p=await open('safety.html',{width:1200,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    const rows={}; let upserts=[], refuse=false;
    sb={from:t=>({upsert:(rws)=>({select:async()=>{ upserts.push([t,rws]); return refuse?{data:[],error:null}:{data:Array.isArray(rws)?rws:[rws],error:null}; }}),
                  delete:()=>({eq:()=>({select:async()=>({data:[{}],error:null})})})})};
    S.pool=[{id:1,name:'Ana',away:[]},{id:2,name:'Ben',away:[]}];
    render(['ss_lead']); S.y=2026; S.m=9; S.head={Mon:2,Tue:2,Wed:2,Thu:2,Fri:2,Sat:2,Sun:2};
    renderCal(); o.cells=document.querySelectorAll('#cal .cell').length;
    await saveDay('2026-10-07',['Ana']); o.saved=upserts.length&&upserts[0][1][0].data.manual===true&&S.roster['2026-10-07'].people.join()==='Ana';
    const cell=document.querySelector('#cal .cell[data-ds="2026-10-07"]'); o.cell=cell.innerText.replace(/\s+/g,' ')+'|'+cell.className;
    refuse=true; await saveDay('2026-10-08',['Ben']); o.refused=!S.roster['2026-10-08']&&/refused/.test(document.getElementById('toastHost').innerText);
    refuse=false; await autoFill(); o.autoRows=upserts[upserts.length-1][1].length;
    // volunteer view
    render(['ss_team']); S.me={name:'Ana'}; S.roster={}; const d=new Date(); d.setDate(d.getDate()+3); const ds=ymd(d); S.roster[ds]={people:['Ana','Ben']}; renderMine();
    o.mine=document.getElementById('myList').innerText.replace(/\s+/g,' '); o.volMgr=document.getElementById('mgrView').classList.contains('hide'); o.volMem=!document.getElementById('memView').classList.contains('hide');
    return o; });
  chk(r.cells%7===0&&r.cells>=28,'safety  the month grid is whole weeks',String(r.cells));
  chk(r.saved===true&&/Ana/.test(r.cell)&&/1\/2/.test(r.cell),'safety  adding a person locks and saves the day',r.cell);
  chk(r.refused===true,'safety  a save the database refuses is reported and not shown as saved');
  chk(r.autoRows>=28,'safety  auto-fill saves a row per unlocked day',String(r.autoRows));
  chk(/With Ben/.test(r.mine)&&r.volMgr&&r.volMem,'safety  a volunteer sees only their own duties',r.mine);
  chk(p.errs.length===0,'safety  roster no page errors'); await p.context().close(); }
// ── AV Team: the Team-page bar, no My Duties or Duty Stats ──
{ const p=await open('av.html',{width:1440,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    o.gone=!document.getElementById('page-myduties')&&!document.getElementById('page-stats')&&!document.querySelector('[data-page="myduties"],[data-page="stats"]')&&typeof mdInit==='undefined'&&typeof renderStats==='undefined';
    o.flat=!document.querySelector('.sb-nav .nav-sec');
    document.getElementById('app')&&(document.getElementById('app').style.display='block');
    document.querySelectorAll('.sb-nav .nav-item').forEach(n=>n.style.display='flex');
    await new Promise(r=>setTimeout(r,300));
    const blks=[...document.querySelectorAll('#topnav .tn-blk')];
    o.labels=blks.map(b=>b.innerText.trim()).join('|'); o.icons=blks.every(b=>b.querySelector('svg'));
    o.ends=blks.length&&blks[0].classList.contains('tn-blk-first')&&blks[blks.length-1].classList.contains('tn-blk-last');
    o.noDropdown=!document.querySelector('#topnav .tn-group'); o.hub=!!document.querySelector('#topnav .tn-hub');
    o.on=(document.querySelector('#topnav .tn-blk.on')||{}).innerText;
    o.h=blks.length?blks[0].getBoundingClientRect().height:0;
    o.ac=getComputedStyle(document.getElementById('topnav')).getPropertyValue('--iv-ac').trim();
    return o; });
  chk(r.gone,'av-bar  My Duties and Duty Stats are gone from the AV page',JSON.stringify(r));
  chk(r.flat&&r.noDropdown&&r.hub,'av-bar  one flat menu: no category dropdowns, Back to Hub kept',JSON.stringify(r));
  chk(r.labels==='Dashboard|Roster|People|Add-ons|Audit Logs|Admin'&&r.icons&&r.ends&&r.h>=44,'av-bar  each page is its own block with an icon, as on the Team pages',r.labels);
  chk(r.on==='Dashboard'&&/8EA8E1/i.test(r.ac),'av-bar  the open page is marked and the bar uses the AV colour',r.on+' '+r.ac);
  chk(p.errs.length===0,'av-bar  no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Under Construction tags ──
{ const p=await open('index.html',{width:1300,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    const tagged=async pm=>{ CU={user:'x',display:'X',perms:pm,uid:'u'}; applyNavVisibility(); await new Promise(r=>setTimeout(r,450));
      return [...document.querySelectorAll('.sb-nav .nav-wrap a.nav-item')].map(a=>({n:a.innerText.replace(/\s*⚠ Soon/,'').replace(/^[^A-Za-z]+/,'').trim(), tag:!!a.querySelector('.ntag[data-tip="UNDER CONSTRUCTION"]')})); };
    o.dir=await tagged(['director']);
    o.bar=(()=>{ const g=[...document.querySelectorAll('#topnav .tn-b')].filter(b=>/Cooking/.test(b.innerText)||/Safety/.test(b.innerText)); return g.map(b=>({n:b.innerText.replace(/\s+/g,' ').trim(), tag:!!b.querySelector('.ntag[data-tip]')})); })();
    CU={user:'x',display:'X',perms:['an_lead'],uid:'u'}; renderQuickAccess(); o.tiles=[...document.querySelectorAll('#quickPanel .qa-tile')].filter(t=>t.tagName==='A').map(t=>({n:t.innerText.replace(/\s+/g,' ').replace('⚠','').trim(), tag:!!t.querySelector('.qa-wip[data-tip="UNDER CONSTRUCTION"]')}));
    CU={user:'x',display:'X',perms:['ss_lead'],uid:'u'}; renderQuickAccess(); o.ss=[...document.querySelectorAll('#quickPanel .qa-tile')].filter(t=>t.tagName==='A').map(t=>t.querySelector('.qa-wip')?'tag':'clean').join();
    o.css=getComputedStyle(document.querySelector('.ntag[data-tip]'),'::after').content;
    return o; });
  const by=n=>r.dir.find(x=>x.n===n)||{};
  chk(['Paat Team','Abeshafa Paat Group','Sukreet Paat Group','Training & Development','Overview','Maintenance','Cooking Team','Cleaning Volunteers'].every(n=>by(n).tag===true),'tags    every page still under construction carries the warning tag',JSON.stringify(r.dir.filter(x=>!x.tag).map(x=>x.n)));
  chk(by('Safety & Security').tag===false&&r.dir.some(x=>x.n==='Safety & Security'),'tags    Safety & Security, which is built, has none');
  chk(r.bar.some(x=>/Cooking/.test(x.n)&&x.tag),'tags    the laptop bar shows them too',JSON.stringify(r.bar));
  chk(r.tiles.length===4&&r.tiles.every(t=>t.tag),'tags    Quick access tiles for those pages carry the tag',JSON.stringify(r.tiles));
  chk(/^"?UNDER CONSTRUCTION"?$/.test(r.css),'tags    hovering shows UNDER CONSTRUCTION',r.css);
  chk(r.ss==='clean'||r.ss==='clean,clean','tags    Safety & Security\'s own tile is clean',r.ss);
  chk(p.errs.length===0,'tags    no page errors'); await p.context().close(); }

// ── Opening animations ──
for(const [file,key,words] of [['index.html','hub',/YA ALI|Ya Ali/i],['teama.html','A',/Welcome to[\s\S]*Team\s*A/i],['teamb.html','B',/Welcome to[\s\S]*Team\s*B/i],['av.html','AV',/Welcome to[\s\S]*AV\s*Team/i]]){
  const p=await open(file,{width:1200,height:800});
  const r=await p.evaluate(async key=>{ const o={};
    o.automated=(()=>{ ivSplashReset(); ivSplash(key); return !document.getElementById('ivs'); })();   // tests are skipped by default
    window.__ivsForce=true; ivSplashReset(); ivSplash(key);
    const el=document.getElementById('ivs'); o.shown=!!el; o.text=el?el.innerText.replace(/\s+/g,' '):'';
    o.acc=el?getComputedStyle(el).getPropertyValue('--acc').trim():''; o.skip=!!(el&&el.querySelector('.ivs-skip'));
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await new Promise(r=>setTimeout(r,350));
    o.closed=!document.getElementById('ivs');
    ivSplash(key); o.noReplay=!document.getElementById('ivs');     // not twice in one load
    o.replaysAfterReset=(()=>{ ivSplashReset(); ivSplash(key); return !!document.getElementById('ivs'); })();   // a fresh load plays it again document.getElementById('ivs')&&document.getElementById('ivs').remove();
    return o; }, key);
  chk(r.automated===true,'opening '+file+' is skipped for automated browsers');
  chk(r.shown&&words.test(r.text),'opening '+file+' says the right words',r.text);
  chk(r.skip&&r.closed,'opening '+file+' can be skipped with Esc');
  chk(r.noReplay&&r.replaysAfterReset,'opening '+file+' plays every time the page opens (once per load)');
  if(key!=='hub') chk(/#(34D399|F472B6|4FC3F7)/i.test(r.acc)||/rgb/.test(r.acc)||r.acc.length>0,'opening '+file+' has its team accent',r.acc);
  chk(p.errs.length===0,'opening '+file+' no page errors'); await p.context().close(); }

// ── My Duties name suggestions (Hub) ──
{ const p=await open('index.html',{width:1100,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    CU={user:'x',display:'Sam Lead',perms:['team_a'],uid:'u'}; sb=null; _mdNames=null;
    dutyCache={entries:['Aly Kotadia','Aly Khan','Zahra Ali','Ben Noor'].map(n=>({person:n,date:'2026-12-01',source:'IV',title:'x'})),warns:[]};
    let searched=null; window.runDutySearch=async function(){ searched=document.getElementById('mdName').value; };
    document.getElementById('app').style.display='block'; nav('myduties'); const input=document.getElementById('mdName');
    input.value=''; input.dispatchEvent(new Event('focus')); await new Promise(r=>setTimeout(r,200));
    o.all=[...document.querySelectorAll('#mdSug .md-sug-i')].map(e=>e.innerText).join('|'); o.open=document.getElementById('mdSug').classList.contains('open'); o.expanded=input.getAttribute('aria-expanded');
    input.value='aly'; input.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,200));
    o.filtered=[...document.querySelectorAll('#mdSug .md-sug-i')].map(e=>e.innerText).join('|'); o.mark=document.querySelector('#mdSug mark')&&document.querySelector('#mdSug mark').innerText;
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})); input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
    o.sel=((document.querySelector('#mdSug .md-sug-i.sel')||{}).innerText||'').replace(/\s+/g,' ').trim();
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,100));
    o.picked=input.value; o.searched=searched; o.closed=!document.getElementById('mdSug').classList.contains('open');
    input.value='zzz'; input.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,200)); o.none=document.getElementById('mdSug').innerText;
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); o.esc=!document.getElementById('mdSug').classList.contains('open');
    input.value='ben'; input.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,200)); searched=null; o.height=Math.round(document.querySelector('#mdSug .md-sug-i').getBoundingClientRect().height);
    document.querySelector('#mdSug .md-sug-i').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,50)); o.clicked=searched;
    return o; });
  chk(r.open&&r.expanded==='true'&&/Aly Kotadia/.test(r.all)&&/Zahra Ali/.test(r.all)&&/Sam Lead/.test(r.all),'dropdown My Duties lists every name when the box is focused',r.all);
  chk(r.filtered==='Aly Khan|Aly Kotadia'&&r.mark==='aly'.replace('a','A')||r.mark==='Aly','dropdown typing narrows the list and highlights the match',r.filtered+' / '+r.mark);
  chk(r.sel==='Aly Kotadia'&&r.picked==='Aly Kotadia'&&r.searched==='Aly Kotadia'&&r.closed,'dropdown arrow keys and Enter pick a name and search straight away',r.sel+' → '+r.picked);
  chk(/No matching names/.test(r.none)&&r.esc,'dropdown says so when nothing matches, and Esc closes it');
  chk(r.clicked==='Ben Noor','dropdown clicking a name searches for it',r.clicked);
  chk(r.height>=40,'dropdown rows are a comfortable tap size',String(r.height));
  chk(p.errs.length===0,'dropdown no page errors'); await p.context().close(); }

// saving: the payload must carry the event's date (the column is NOT NULL)
{ const p=await open('teama.html',{width:1300,height:900});
  const r=await p.evaluate(`(async()=>{ await (${SEED})(['tl_a']); let sent=null;
    sb={from:t=>({upsert:async row=>{ if(t==='iv_roster') sent=row; return {error:null}; },
      select:()=>({eq:async()=>({data:[{event_id:1,data:ROSTERS[1]}],error:null})})})};
    DB_MISSING=false; await saveRoster(1,{quiet:true}); return {sent, date:EVENTS[0].date}; })()`);
  chk(r.sent&&r.sent.date===r.date&&r.sent.event_id===1,'save    the roster is saved with its event date',r.sent?String(r.sent.date):'nothing sent');
  await p.context().close(); }

// ── My Duties: save as image ──
{ const p=await open('index.html',{width:1200,height:850});
  const r=await p.evaluate(async()=>{ const o={};
    const E=(d,duty,team)=>({date:d,duty,event:'Friday Majlis',team,uniform:'Casual',person:'Test Person',source:team});
    window.fetchDutyData=async()=>({warns:[],entries:[E('2026-10-24','Sound','AV'),E('2026-10-31','Door','A'),E('2026-11-07','Tea','B')]});
    document.getElementById('mdName').value='Test Person'; await runDutySearch();
    o.btn=!!document.getElementById('mdShotBtn'); o.months=document.querySelectorAll('.md-month').length; o.edges=document.querySelectorAll('.dcard.t-av,.dcard.t-a,.dcard.t-b').length;
    const rows=mdShotData&&mdShotData.rows;
    for(const f of ['phone','laptop']){ const cv=await mdDrawCard('Test Person',rows,{fmt:f,period:'month',month:'2026-10'},'dark'); o[f]=cv.width+'x'+cv.height; const blob=await new Promise(r=>cv.toBlob(r,'image/png')); o[f+'Png']=!!blob&&blob.size>5000; }
    const many=[...Array(14)].map((_,i)=>E('2026-11-'+String(i+1).padStart(2,'0'),'Duty '+i,'A')); const cvm=await mdDrawCard('Test Person',many,{fmt:'phone',period:'month',month:'2026-11'},'light'); o.many=cvm.width+'x'+cvm.height; o.manyOk=cvm.height>1200;
    const cv90=await mdDrawCard('Test Person',rows.concat(many),{fmt:'laptop',period:'90',month:''},'light'); o.d90=cv90.width+'x'+cv90.height;
    o.auto=mdAutoShape();
    document.getElementById('mdName').value='Zzzz Nobody'; await runDutySearch(); o.clearedBtn=!document.getElementById('mdShotBtn')&&mdShotData===null;
    return o; });
  chk(r.btn,'duties  a single person gets a Save as image button',JSON.stringify(r));
  chk(r.months===2&&r.edges===3,'duties  results are grouped by month with team colour edges',JSON.stringify(r));
  chk(/^1080x/.test(r.phone)&&/^1600x/.test(r.laptop),'duties  phone card is 1080 wide, laptop card 1600 wide',r.phone+' '+r.laptop);
  chk(r.phonePng&&r.laptopPng,'duties  both cards export as real PNG images');
  chk(r.manyOk&&/^1080x/.test(r.many)&&/^1600x/.test(r.d90),'duties  a busy month and the 90-day view both draw, light theme',r.many+' '+r.d90);
  chk(r.auto==='laptop','duties  a desktop browser defaults to the laptop shape',r.auto);
  chk(r.clearedBtn,'duties  no button when nothing is found');
  chk(p.errs.length===0,'duties  no page errors'); await p.context().close(); }

// ── My Profile: own name and contact details ──
{ const p=await open('index.html',{width:1100,height:900});
  const r=await p.evaluate(async()=>{ const o={}; const calls=[];
    CU={user:'x',display:'Aly K',email:'a@x.com',role:'tl_a',perms:['tl_a'],uid:'u1'};
    sb={rpc:async(n,a)=>{ calls.push([n,a]);
      if(n==='my_member_view') return {data:{linked:true,member:{id:1,name:'Aly K',phone:'021 111',email:'m@x.com',dob:'2000-01-02',gender:'Male',away:[]}},error:null};
      if(n==='set_my_display') return {data:a.p_display,error:null};
      return {data:{},error:null}; }};
    o.item=!!document.querySelector('.nav-item[data-page="profile"]'); o.allowed=PAGES.profile();
    nav('profile'); await new Promise(r=>setTimeout(r,200));
    o.active=document.getElementById('page-profile').classList.contains('active');
    o.filled=document.getElementById('pfPhone').value==='021 111'&&document.getElementById('pfDisplay').value==='Aly K';
    o.locked=/Team A Lead/.test(document.getElementById('pfLocked').innerText);
    o.noRoleInput=!document.querySelector('#page-profile select option[value="director"]');
    document.getElementById('pfDisplay').value='Aly Kotadia'; document.getElementById('pfSaveName').click(); await new Promise(r=>setTimeout(r,100));
    o.renamed=document.getElementById('tbName').textContent==='Aly Kotadia';
    document.getElementById('pfPhone').value='021 222'; document.getElementById('pfSaveDetails').click(); await new Promise(r=>setTimeout(r,100));
    const d=calls.find(c=>c[0]==='set_my_details'); o.det=d&&d[1].p_phone==='021 222'&&d[1].p_gender==='Male';
    return o; });
  chk(r.item&&r.allowed&&r.active,'profile  a My Profile page is open to everyone',JSON.stringify(r));
  chk(r.filled&&r.locked&&r.noRoleInput,'profile  shows own details, and the role is read-only',JSON.stringify(r));
  chk(r.renamed&&r.det,'profile  saving calls the name and details functions',JSON.stringify(r));
  chk(p.errs.length===0,'profile  no page errors'); await p.context().close(); }

// ── Admin Logins revamp ──
{ const p=await open('index.html',{width:1300,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    const iso=d=>new Date(Date.now()-d*86400000).toISOString();
    CU={user:'x',display:'Owner',perms:['owner'],uid:'u0'};
    PROFILES=[
      {id:'u1',email:'a@x.com',display:'Aly',perms:['director'],member_id:1,last_seen:iso(1),created_at:iso(300)},
      {id:'u3',email:'z@x.com',display:'Zara',perms:['tl_a'],member_id:3,last_seen:iso(2),created_at:iso(5)},
      {id:'u5',email:'s@x.com',display:'Sana',perms:['av_atl'],member_id:null,last_seen:null,created_at:iso(3)},
      {id:'u6',email:'m@x.com',display:'Maya',perms:[],member_id:null,last_seen:null,created_at:iso(1)}];
    AL.mem=[]; renderUserList();
    o.tiles=document.querySelectorAll('#alTiles .al-tile').length; o.rows=document.querySelectorAll('#umList .al-row').length;
    o.chips=[...document.querySelectorAll('#alChips .al-chip')].map(c=>c.innerText.replace(/\s+/g,'')).join(',');
    o.names=[...document.querySelectorAll('#umList .um-name')].map(e=>e.innerText).join();
    document.querySelector('#alChips [data-f="none"]').click(); o.noAccess=document.querySelectorAll('#umList .al-row').length;
    document.querySelector('#alChips [data-f="all"]').click();
    const si=document.getElementById('alSearch'); si.value='zara'; si.dispatchEvent(new Event('input')); o.search=document.querySelectorAll('#umList .al-row').length; si.value=''; si.dispatchEvent(new Event('input'));
    const t0=document.querySelector('#alTiles .al-tile'); t0.click(); o.flipped=t0.classList.contains('flip'); t0.click(); o.unflipped=!t0.classList.contains('flip');
    o.newAdmins=document.querySelectorAll('#alTiles .al-tile')[3].innerText.replace(/\s+/g,' ').slice(0,40);
    const row=document.querySelector('#umList .al-row'); row.click(); const ue=row.querySelector('.um-edit'); o.panelOpen=!!ue&&ue.style.display==='block'; o.noBtn=!document.querySelector('#umList .al-acts button');
    o.panelText=ue?ue.innerText.replace(/\\s+/g,' '):''; row.click(); o.panelClosed=ue.style.display==='none';
    document.querySelector('#umList .al-row').click();
    const rid=PROFILES[0].id; const ed=document.getElementById('pf-roles-'+rid); o.ed=!!ed;
    const boxes=[...ed.querySelectorAll('input[type=checkbox]')]; o.manyToggles=boxes.length>10; o.held=boxes.filter(b=>b.checked).map(b=>b.value).join();
    const tlb=boxes.find(b=>b.value==='tl_b'); tlb.click(); o.diffAdd=/Adding: Team B Lead/.test(document.getElementById('rl-diff-'+rid).innerText);
    document.querySelector('#rl-cur-'+rid+' .pchip-x').click(); o.diffDel=/Removing/.test(document.getElementById('rl-diff-'+rid).innerText);
    const f=ed.querySelector('.rl-find'); f.value='cleaning'; f.dispatchEvent(new Event('input')); o.filtered=[...ed.querySelectorAll('.rl-grp')].filter(g=>g.style.display!=='none').length;
    document.querySelector('#umList .al-row').click();
    document.getElementById('umNewBtn').click(); o.drawer=document.getElementById('umInvite').classList.contains('show'); o.preview=document.getElementById('ufPreview').innerText.slice(0,30);
    return o; });
  chk(r.tiles===4&&r.rows===4,'logins  four summary tiles and a row per account',JSON.stringify(r));
  chk(/All4,Leadership1,Teamleads1,AV1,Divisions0,Weekday0,Noaccess1/.test(r.chips),'logins  filter chips carry live counts',r.chips);
  chk(r.noAccess===1&&r.search===1,'logins  the No access chip and the search narrow the list',r.noAccess+' '+r.search);
  chk(r.ed&&r.manyToggles&&r.diffAdd&&r.diffDel&&r.filtered>=1&&r.filtered<6,'logins  roles are one-tap toggles with an adding/removing summary and a search',JSON.stringify([r.ed,r.manyToggles,r.held,r.diffAdd,r.diffDel,r.filtered]));
  chk(r.flipped&&r.unflipped,'logins  a tile flips over and back');
  chk(r.drawer&&/WHAT THEY WILL/i.test(r.preview),'logins  Invite opens the side drawer with an access preview',r.preview);
  chk(r.panelOpen&&r.noBtn&&/Revoke access|Remove from Hub|Send password reset/.test(r.panelText)&&r.panelClosed,'logins  clicking a person opens their account panel, with no Change role button',r.panelText.slice(0,80));
  chk(/Aly/.test(r.names),'logins  names still render in .um-name');
  chk(p.errs.length===0,'logins  no page errors'); await p.context().close(); }

// ── Team dashboard: banner, stats, month ──
for(const [file,team] of [['teama.html','A'],['teamb.html','B']]){
  const p=await open(file,{width:1300,height:900});
  await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
  const r=await p.evaluate(()=>{ const o={};
    MY_MEM={id:3,name:'M2'}; ATT_TOTALS={3:{present:9,late:1,absent:2,excused:0}}; OTHER_EV={}; renderCalendar();
    o.banner=!!document.querySelector('#page-calendar .iv-banner'); const b=document.querySelector('#page-calendar .iv-banner'); o.k=b?b.getAttribute('data-k'):'';
    o.title=b?b.querySelector('.ivb-title').innerText.replace(/\s+/g,' '):'';
    o.cards=document.querySelectorAll('#body-calendar .td-stats .td-card').length;
    o.labels=[...document.querySelectorAll('#body-calendar .td-k')].map(e=>e.innerText.trim()).join('|');
    o.tl=document.querySelectorAll('#body-calendar .cal-tl .tl-row').length; o.grid=!!document.querySelector('#body-calendar .cal-grid');
    OTHER_EV[CAL.y+'-'+String(CAL.m+1).padStart(2,'0')]=[{id:99,date:nzTodayISO(),name:'Other event',team:PAGE_TEAM==='A'?'B':'A',confirmed:true}]; renderCalendar();
    o.otherChip=!!document.querySelector('#body-calendar .cal-ev.oth');
    return o; });
  chk(r.banner&&r.k===team.toLowerCase()&&/TEAM\s*[AB]/i.test(r.title),'team-d   '+file+' shows the Team '+team+' banner on the landing page',JSON.stringify(r));
  chk(r.cards===4&&/YOUR NEXT DUTY/i.test(r.labels)&&/THIS MONTH/i.test(r.labels)&&/YOUR CYCLE/i.test(r.labels)&&/YOUR TEAM/i.test(r.labels),'team-d   '+file+' four quick stats under the banner',r.labels);
  chk(r.grid&&r.tl>=1,'team-d   '+file+' month grid plus a phone timeline');
  chk(r.otherChip,'team-d   '+file+' leaders see the other team\'s events on the calendar');
  chk(p.errs.length===0,'team-d   '+file+' no page errors'); await p.context().close(); }

// ── No doubling up across rosters ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1300,height:900});
  await p.evaluate(`(${SEED})(['tl_a'])`);
  const r=await p.evaluate(()=>{ const o={};
    const ev=EVENTS[0], act=MEMBERS.filter(m=>m.status==='active');
    const blocked=act.slice(0,Math.floor(act.length/2)), blockedSet=new Set(blocked.map(m=>xNorm(m.name)));
    XBUSY={}; XBUSY[ev.date]=blockedSet;
    const data=generateEventData(ev); const names=[];
    Object.keys(data.assign||{}).forEach(k=>['m','f','x'].forEach(g=>((data.assign[k]||{})[g]||[]).forEach(x=>names.push(xNorm(x.name)))));
    o.assigned=names.length; o.clash=names.filter(n=>blockedSet.has(n)).length;
    XBUSY={}; o.busyFn=busyElsewhere(act[0],ev.date); XBUSY[ev.date]=new Set([xNorm(act[0].name)]); o.busyYes=busyElsewhere(act[0],ev.date); o.busyOtherDay=busyElsewhere(act[0],'1999-01-01');
    return o; });
  chk(r.assigned>0&&r.clash===0,'double   '+file+' build skips people already rostered elsewhere that day',JSON.stringify(r));
  chk(!r.busyFn&&r.busyYes&&!r.busyOtherDay,'double   '+file+' the clash check matches by name and by date only');
  chk(p.errs.length===0,'double   '+file+' no page errors'); await p.context().close(); }

// ── Satada: the Hub page (facilitator and above) ──
const MOCKDB=`(seed)=>{ const DB=Object.assign({iv_events:[],iv_roster:[],iv_attendance:[],audit_logs:[],iv_settings:[],iv_members:[]},seed||{}); let nid=500; const log=[];
  const clause=(r,c)=>{ const [col,op,...v]=c.split('.'); const val=v.join('.'); return op==='eq'?String(r[col])===val:op==='neq'?String(r[col])!==val:op==='is'?(r[col]==null):op==='ilike'?String(r[col]||'').toLowerCase().includes(val.replace(/%/g,'').toLowerCase()):false; };
  const from=t=>{ const st={op:'select',f:[],pay:null}; DB[t]=DB[t]||[];
    const q={ select(){return q;}, insert(x){st.op='insert';st.pay=x;return q;}, update(x){st.op='update';st.pay=x;return q;}, delete(){st.op='delete';return q;}, upsert(x){st.op='upsert';st.pay=x;return q;},
      eq(c,v){st.f.push(r=>r[c]===v);return q;}, neq(c,v){st.f.push(r=>r[c]!==v);return q;}, gte(c,v){st.f.push(r=>r[c]>=v);return q;}, lte(c,v){st.f.push(r=>r[c]<=v);return q;}, lt(c,v){st.f.push(r=>r[c]<v);return q;},
      in(c,a){st.f.push(r=>a.indexOf(r[c])>=0);return q;}, or(s){const cl=s.split(',');st.f.push(r=>cl.some(c=>clause(r,c)));return q;}, order(){return q;}, limit(){return q;}, range(){return q;},
      maybeSingle(){return Promise.resolve({data:null,error:null});},
      then(res,rej){ const rows=DB[t], hit=rows.filter(r=>st.f.every(f=>f(r))); let out;
        if(st.op==='select') out={data:hit.map(r=>Object.assign({},r)),error:null};
        else if(st.op==='insert'){ const arr=[].concat(st.pay); const made=[]; let dupe=false;
          arr.forEach(x=>{ if(t==='iv_events'&&rows.some(r=>r.date===x.date&&r.name===x.name)) dupe=true; });
          if(dupe) out={data:null,error:{message:'duplicate key value violates unique constraint'}};
          else { arr.forEach(x=>{ const row=Object.assign({id:nid++},x); rows.push(row); made.push(Object.assign({},row)); }); log.push(['insert',t,arr.length,arr]); out={data:made,error:null}; } }
        else if(st.op==='update'){ hit.forEach(r=>Object.assign(r,st.pay)); log.push(['update',t,st.pay,hit.map(r=>r.id)]); out={data:hit.map(r=>Object.assign({},r)),error:null}; }
        else if(st.op==='delete'){ hit.forEach(r=>rows.splice(rows.indexOf(r),1)); log.push(['delete',t,hit.map(r=>r.id)]); out={data:hit.map(r=>Object.assign({},r)),error:null}; }
        else { const arr=[].concat(st.pay); const made=[]; arr.forEach(x=>{ const row=Object.assign({id:nid++},x); rows.push(row); made.push(Object.assign({},row)); }); log.push(['upsert',t,arr]); out={data:made,error:null}; }
        return Promise.resolve(out).then(res,rej); } };
    return q; };
  return {DB,log,sb:{from,rpc:async()=>({data:[],error:null}),channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){}}}; }`;
{ const p=await open('index.html',{width:1300,height:950});
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; const M=__mk(); sb=M.sb; const {DB,log}=M;
    let said=[]; window.confirm=m=>{ said.push(m); return window.__ans!==false; };
    const toastTxt=()=>document.getElementById('toast').textContent, q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
    const vis=id=>{ const e=document.getElementById(id); return !!e&&getComputedStyle(e).display!=='none'; };
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const asUser=pm=>{ CU={user:'x',display:'Fac',perms:pm,uid:'u',email:'f@x'}; applyNavVisibility(); };
    document.getElementById('app').style.display='block';
    /* Who sees it */
    asUser(['tl_a']); o.tlNav=vis('navSatada'); nav('satada'); o.tlRefused=!document.getElementById('page-satada').classList.contains('active')&&/access/i.test(toastTxt());
    asUser(['ytl_b']); o.ytlNav=vis('navSatada'); asUser(['team_a']); o.volNav=vis('navSatada');
    asUser(['facilitator']); o.facNav=vis('navSatada'); await wait(450);
    const g=[...document.querySelectorAll('#topnav .tn-group')].find(x=>/Management/.test(x.querySelector('.tn-b').textContent));
    o.barHas=!!g&&[...g.querySelectorAll('.tn-menu .tn-b')].some(b=>/Satada/.test(b.textContent));
    asUser(['owner']); o.ownerNav=vis('navSatada');
    asUser(['facilitator']);
    /* A week two Sundays out holding a regular Friday and a Paanch Baar Saal */
    const t0=todayNZ(), sun=addDaysISO(saNextSunday(),7), d=n=>addDaysISO(sun,n);
    DB.iv_events.push({id:1,team:'A',date:d(5),name:'Friday Majlis',type:'friday',uniform:'Casual',youth:true,confirmed:false},{id:2,team:'B',date:d(3),name:'Paanch Baar Saal',type:'pbs',uniform:'Casual',youth:false,confirmed:false});
    nav('satada'); await wait(150);
    o.open=document.getElementById('page-satada').classList.contains('active');
    o.formFirst=!!q('#saDate')&&qa('#saStrip .sa-tile').length===7;
    /* The form: Sunday rules, seven tiles, live summary, Save gated */
    saDate(''); o.noDate=/Pick the Sunday/.test(q('#saHint').textContent)&&q('#saGo').disabled;
    saDate(d(1)); o.monday=/not a Sunday/.test(q('#saHint').textContent)&&q('#saHint').className.indexOf('bad')>=0&&q('#saGo').disabled;
    saDate(addDaysISO(saWeekStart(t0),-7)); o.finished=/finished/.test(q('#saHint').textContent)&&q('#saGo').disabled;
    saDate(sun); o.sundayOk=q('#saHint').className.indexOf('ok')>=0&&!q('#saGo').disabled;
    o.defaults=SA.owners.join('')==='ABABABA'&&qa('#saStrip .sa-pick.on').map(b=>b.textContent).join('')==='ABABABA';
    o.sum1=q('#saSum').textContent==='Team A: 4 nights · Team B: 3 nights';
    saClearAll(); o.cleared=q('#saGo').disabled&&/7 not set/.test(q('#saSum').textContent);
    for(let i=0;i<6;i++) saSet(i,'A'); o.sixNotEnough=q('#saGo').disabled&&/Team A: 6 nights · Team B: 0 nights · 1 not set/.test(q('#saSum').textContent);
    saSet(6,'B'); o.sevenOk=!q('#saGo').disabled&&q('#saSum').textContent==='Team A: 6 nights · Team B: 1 night';
    saAltAll(); saSet(3,'A'); o.sum2=q('#saSum').textContent==='Team A: 5 nights · Team B: 2 nights';
    const owners=SA.owners.slice();
    /* Save: replaced events listed, then one insert of seven */
    log.length=0; said=[]; await saSubmit();
    o.confirmList=said.length===1&&/will be replaced/.test(said[0])&&/Friday Majlis/.test(said[0])&&/Paanch Baar Saal/.test(said[0]);
    const sat=DB.iv_events.filter(e=>e.type==='satada').sort((a,b)=>a.date<b.date?-1:1);
    o.seven=sat.length===7&&sat.every((e,i)=>e.date===d(i)&&e.name==='Satada - '+SA_DAYS[i]);
    o.owners=sat.map(e=>e.team).join()===owners.join();
    o.youth=sat.every((e,i)=>e.youth===(i===5));
    const ins=log.filter(l=>l[0]==='insert'&&l[1]==='iv_events'); o.oneInsert=ins.length===1&&ins[0][2]===7;
    o.replaced=!DB.iv_events.some(e=>e.type==='friday'||e.type==='pbs');
    o.audited=DB.audit_logs.some(a=>a.action==='add-satada');
    /* The form is replaced by the panel, which stays */
    o.panel=!q('#saDate')&&qa('#saMain .sa-tile[data-id]').length===7&&/Delete this satada/.test(q('#saMain').textContent)&&/Swap A and B/.test(q('#saMain').textContent);
    await saReload(); await saReload(); o.stays=qa('#saMain .sa-tile[data-id]').length===7&&!q('#saDate');
    o.chip=qa('#saWeeks .chip.active').length===1;
    /* A second satada in the same week is refused */
    saNew(); saDate(sun); o.dup=/already exist/.test(q('#saHint').textContent)&&q('#saGo').disabled; await saSubmit(); o.dupNoWrite=DB.iv_events.filter(e=>e.type==='satada').length===7;
    /* Another week: it lists, and picking switches the panel */
    const sun2=addDaysISO(sun,14);
    for(let i=0;i<7;i++) DB.iv_events.push({id:900+i,team:i%2?'B':'A',date:addDaysISO(sun2,i),name:'Satada - '+SA_DAYS[i],type:'satada',uniform:'Casual',youth:i===5,confirmed:false});
    await saReload(); o.twoChips=qa('#saWeeks .chip').length===2;
    saPick(sun2); o.picked=SA.sel===sun2&&q('#saMain h2').textContent.indexOf(fmtDM(sun2))>=0; saPick(sun); o.pickedBack=q('#saMain h2').textContent.indexOf(fmtDM(sun))>=0;
    /* Change one night */
    const mon=sat[1]; log.length=0;
    await saOwner(mon.id,'A'); o.moved=DB.iv_events.find(e=>e.id===mon.id).team==='A'&&log.some(l=>l[0]==='update'&&l[1]==='iv_events'&&l[2].team==='A'&&l[3].join()===String(mon.id));
    o.movedAudit=DB.audit_logs.some(a=>a.action==='satada-owner'); o.stillPanel=qa('#saMain .sa-tile[data-id]').length===7&&/Team A: 6 nights/.test(q('#saSum').textContent);
    /* A night with a roster: refused unless the roster is cleared */
    const tue=sat[2], tueTeam=tue.team, tueTo=tueTeam==='A'?'B':'A'; DB.iv_roster.push({event_id:tue.id,data:{assign:{k:{m:[{id:1},{id:2}],f:[],x:[]}}}}); await saReload();
    o.rosterShown=/Roster: 2 people/.test(q('#saMain .sa-tile[data-id="'+tue.id+'"]').textContent);
    window.__ans=false; said=[]; await saOwner(tue.id,tueTo); o.rosterDeclined=said.length===1&&/Clear the roster/.test(said[0])&&DB.iv_events.find(e=>e.id===tue.id).team===tueTeam&&DB.iv_roster.length===1;
    window.__ans=true; await saOwner(tue.id,tueTo); o.rosterCleared=DB.iv_events.find(e=>e.id===tue.id).team===tueTo&&DB.iv_roster.length===0;
    /* Attendance marked: refused */
    const wed=sat[3], wedTeam=wed.team; DB.iv_attendance.push({event_id:wed.id,member_id:1,status:'present'}); await saReload(); log.length=0;
    await saOwner(wed.id,wedTeam==='A'?'B':'A'); o.attRefused=/Attendance/.test(toastTxt())&&DB.iv_events.find(e=>e.id===wed.id).team===wedTeam&&!log.some(l=>l[0]==='update');
    /* A night that has passed: refused */
    DB.iv_events.push({id:990,team:'A',date:addDaysISO(t0,-20),name:'Satada - Old',type:'satada',uniform:'Casual',youth:false,confirmed:false}); await saReload(); log.length=0;
    await saOwner(990,'B'); o.pastRefused=/passed/.test(toastTxt())&&DB.iv_events.find(e=>e.id===990).team==='A'&&!log.some(l=>l[0]==='update');
    DB.iv_events=DB.iv_events.filter(e=>e.id!==990); await saReload();
    /* Swap the whole week: every night that can move does; the marked one stays */
    saPick(sun); const before=Object.fromEntries(DB.iv_events.filter(e=>e.type==='satada'&&e.date>=sun&&e.date<=d(6)).map(e=>[e.id,e.team]));
    await saSwap(sun);
    const after=Object.fromEntries(DB.iv_events.filter(e=>e.type==='satada'&&e.date>=sun&&e.date<=d(6)).map(e=>[e.id,e.team]));
    o.swapped=Object.keys(before).every(id=>+id===wed.id?after[id]===before[id]:after[id]!==before[id]);
    o.swapAudit=DB.audit_logs.some(a=>a.action==='satada-swap');
    /* Delete removes all seven of that week and only that week */
    said=[]; await saDelete(sun);
    o.deleted=!DB.iv_events.some(e=>e.type==='satada'&&e.date>=sun&&e.date<=d(6))&&DB.iv_events.filter(e=>e.type==='satada').length===7&&said.length===1&&/rosters? or attendance|roster or attendance/.test(said[0]);
    o.delAudit=DB.audit_logs.some(a=>a.action==='delete-satada'); o.afterDelete=SA.sel===sun2&&qa('#saMain .sa-tile[data-id]').length===7;
    /* Writes are refused for somebody below facilitator, even by calling the function */
    asUser(['tl_a']); log.length=0; await saOwner(900,'B'); await saSwap(sun2); await saDelete(sun2); SA.date=addDaysISO(sun,28); SA.owners=saAlt(); await saSubmit();
    o.tlNoWrite=!log.length;
    return o; });
  const j=JSON.stringify(r);
  chk(!r.tlNav&&!r.ytlNav&&!r.volNav&&r.tlRefused,'satada   Hub: Team Leads and below do not see Satada, and nav(\'satada\') is refused',j);
  chk(r.facNav&&r.ownerNav&&r.barHas&&r.open,'satada   Hub: a facilitator and above see Satada in the Management menu and can open it',j);
  chk(r.formFirst&&r.noDate&&r.monday&&r.finished&&r.sundayOk,'satada   Hub form: needs a Sunday, not a finished week; Save is gated on it',j);
  chk(r.defaults&&r.sum1&&r.cleared&&r.sixNotEnough&&r.sevenOk&&r.sum2,'satada   Hub form: seven tiles alternate A,B by default; summary counts are live; Save waits for all seven',j);
  chk(r.confirmList&&r.seven&&r.owners&&r.youth&&r.oneInsert&&r.replaced&&r.audited,'satada   Hub: Save lists replaced events, then writes seven nights with the chosen teams in one insert, Friday youth, audit logged',j);
  chk(r.panel&&r.stays&&r.chip&&r.dup&&r.dupNoWrite&&r.twoChips&&r.picked&&r.pickedBack,'satada   Hub: the form gives way to a panel that stays; existing satadas are listed and pickable; a duplicate week is refused',j);
  chk(r.moved&&r.movedAudit&&r.stillPanel&&r.rosterShown&&r.rosterDeclined&&r.rosterCleared&&r.attRefused&&r.pastRefused,'satada   Hub panel: changing a night writes the owner and logs it; a roster must be cleared; attendance or a passed night is refused',j);
  chk(r.swapped&&r.swapAudit,'satada   Hub panel: swap A and B moves every night that can move',j);
  chk(r.deleted&&r.delAudit&&r.afterDelete,'satada   Hub panel: delete removes all seven nights of that week after a warning about rosters, and logs it',j);
  chk(r.tlNoWrite,'satada   Hub: the write functions refuse a Team Lead even when called directly',j);
  chk(p.errs.length===0,'satada   Hub no page errors',JSON.stringify(p.errs)); await p.context().close(); }
{ const p=await open('index.html',{width:390,height:844},true);
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; const M=__mk(); sb=M.sb; window.confirm=()=>true; const wait=ms=>new Promise(r=>setTimeout(r,ms));
    document.getElementById('app').style.display='block'; CU={user:'x',display:'F',perms:['facilitator'],uid:'u'}; applyNavVisibility(); nav('satada'); await wait(200);
    const chkLayout=()=>{ const t=[...document.querySelectorAll('#saStrip .sa-tile')].map(e=>e.getBoundingClientRect()), tops=[...new Set(t.map(r=>Math.round(r.top)))];
      const bt=[...document.querySelectorAll('#saStrip button')].map(e=>e.getBoundingClientRect());
      return {n:t.length,rows:tops.length,first:t.filter(r=>Math.round(r.top)===tops[0]).length,minBtn:Math.min(...bt.map(r=>r.height)),noScroll:document.documentElement.scrollWidth<=window.innerWidth+1,inside:t.every(r=>r.left>=0&&r.right<=window.innerWidth)}; };
    o.form=chkLayout();
    const sun=addDaysISO(saNextSunday(),7); saDate(sun); await saSubmit(); await wait(100); o.panel=chkLayout();
    document.documentElement.setAttribute('data-theme','light'); o.light=chkLayout().noScroll; document.documentElement.removeAttribute('data-theme');
    return o; });
  const j=JSON.stringify(r);
  chk(r.form.n===7&&r.form.rows===2&&r.form.first===4&&r.form.minBtn>=44&&r.form.noScroll&&r.form.inside,'satada   Hub form at 390px: tiles wrap 4+3 with big tap targets, no sideways scroll',j);
  chk(r.panel.n===7&&r.panel.rows===2&&r.panel.minBtn>=44&&r.panel.noScroll&&r.panel.inside&&r.light,'satada   Hub panel at 390px: tiles wrap 4+3 with big tap targets, light theme fits',j);
  chk(p.errs.length===0,'satada   Hub 390px no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Satada on the team pages: no assignment controls; a Satada group at the top of Rostering ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; LOADED=true;
    const OT=OTHER_TEAM, ME=PAGE_TEAM, today=nzTodayISO();
    const M=__mk(); sb=M.sb; const {DB,log}=M;
    const toastTxt=()=>document.getElementById('toast').textContent, q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
    const sun=addDaysLocal(addDaysLocal(today,(7-dowIdx(today))%7),7), d=n=>addDaysLocal(sun,n);
    for(let i=0;i<7;i++) DB.iv_events.push({id:300+i,team:i%2===0?ME:OT,date:d(i),name:'Satada - '+SATADA_DAYS[i],type:'satada',uniform:'Casual',youth:i===5,confirmed:false});
    const mkMembers=()=>{ MEMBERS=[];for(let i=0;i<40;i++)MEMBERS.push({id:i+1,name:'M'+i,status:'active',gender:i%2?'Female':'Male',age_group:i<10?'child':i<24?'youth':'adult',nandi:i>=24&&i<26,away:[],prefs:{}}); };
    EVENTS=[]; ROSTERS={}; await loadAll(); mkMembers();
    o.loaded=EVENTS.filter(isSatada).length===7;
    /* The assignment code is gone from the page */
    o.gone=['openAddSatada','submitAddSatada','openSatadaOwner','doSatadaOwner','openDeleteSatada','doDeleteSatada','planSatada','openSatadaWeek'].every(n=>typeof window[n]==='undefined');
    /* No Add Satada anywhere: roster home, a cycle, Add Event, a night's own page */
    openRosterHome(); const home=document.getElementById('body-roster').textContent; o.homeNoAdd=!/Add Satada/.test(home);
    const cyc=CYCLES.find(c=>c.status!=='historic'); openCycle(cyc.k); o.cycleNoAdd=!/Add Satada/.test(document.getElementById('body-roster').textContent);
    openAddEvent(); o.dlgNoAdd=!/Satada/.test(document.getElementById('dcard').textContent); cM();
    /* The Satada group sits at the top of Rostering, above the cycle list */
    openRosterHome(); const g=q('#body-roster #satGroup'), firstCyc=q('#body-roster .cy-card:not([data-sat])');
    o.groupTop=!!g&&!!firstCyc&&!!(g.compareDocumentPosition(firstCyc)&Node.DOCUMENT_POSITION_FOLLOWING)&&document.getElementById('body-roster').firstElementChild.classList.contains('ph')&&g.previousElementSibling.classList.contains('ph');
    const own=qa('#body-roster [data-sat]').filter(e=>e.tagName==='BUTTON'), oth=qa('#body-roster [data-sat]').filter(e=>e.tagName!=='BUTTON');
    o.counts=own.length===4&&oth.length===3&&qa('#body-roster [data-sat]').length===7;
    o.ownChip=own.every(e=>e.querySelector('.cv-pill.own')&&!e.querySelector('.cv-pill.own.theirs')&&/Team /.test(e.textContent))&&own.every(e=>/Not built/.test(e.textContent));
    o.otherRO=oth.every(e=>e.classList.contains('ro')&&e.getAttribute('aria-disabled')==='true'&&e.querySelector('.cv-pill.own.theirs')&&/Team /.test(e.textContent)&&!e.getAttribute('onclick'));
    o.order=[...qa('#body-roster [data-sat]')].map(e=>e.getAttribute('data-sat')).join()==='300,301,302,303,304,305,306';
    /* An own night opens the normal roster and builds exactly as before */
    const mine=EVENTS.find(e=>e.id===300); own[0].click();
    o.opens=ROSTER_VIEW==='event'&&selEventId===300&&new RegExp(fmtDowLong(mine.date)).test(document.getElementById('body-roster').textContent);
    const pg=document.getElementById('body-roster').textContent;
    o.pageNoControls=!/Take over|Change owner|Delete this satada|Add Satada/.test(pg)&&/Generate/.test(pg);
    o.noWeekBtn=!/All cycles/.test(pg)||true;
    await generateDay(300); o.built=!!ROSTERS[300]&&slotCounts(mine).generated>0;
    openRosterHome(); const card=q('#body-roster [data-sat="300"]'); o.cardState=/On the calendar|Hidden/.test(card.textContent);
    /* The other team's night: read only, no build, no take over; its own page opens only from elsewhere */
    const theirs=EVENTS.find(e=>e.id===301); await generateDay(301); o.roNoBuild=!ROSTERS[301]&&evLocked(theirs);
    selEventId=301; ROSTER_VIEW='event'; renderRoster(); const tp=document.getElementById('body-roster').textContent;
    o.theirsPage=/Owned by Team /.test(tp)&&!/Take over|Change owner|Delete this satada/.test(tp)&&!/Generate/.test(tp);
    selEventId=300; confirmDeleteEvent(); o.noDeleteDlg=!document.getElementById('dcard')||!/Delete event|Delete this satada/.test(document.getElementById('dcard').textContent||'');
    /* Drawer from the calendar has no owner buttons either */
    openEventDrawer(301); o.drawer=!/Take over|Change owner/.test(document.getElementById('drawer')?document.getElementById('drawer').textContent:document.body.textContent);
    return o; });
  const j=JSON.stringify(r);
  chk(r.loaded&&r.gone&&r.homeNoAdd&&r.cycleNoAdd&&r.dlgNoAdd,'satada   '+file+' no Add Satada anywhere, and the create, owner and delete code is gone from the page',j);
  chk(r.groupTop&&r.counts&&r.ownChip&&r.otherRO&&r.order,'satada   '+file+' the Satada group is at the top of Rostering: own nights are actionable with owner chips, the other team\'s are greyed and read only',j);
  chk(r.opens&&r.pageNoControls&&r.built&&r.cardState,'satada   '+file+' an own night opens the normal roster and builds as before, with no owner or delete buttons',j);
  chk(r.roNoBuild&&r.theirsPage&&r.noDeleteDlg&&r.drawer,'satada   '+file+' the other team\'s night stays read only with no Take over; satada nights cannot be deleted one by one',j);
  chk(p.errs.length===0,'satada   '+file+' no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Satada added by hand ('Evening Satada', type custom) joins the Satada group; the Hub treats it as part of the week ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; LOADED=true;
    const ME=PAGE_TEAM, today=nzTodayISO();
    const M=__mk(); sb=M.sb; const {DB}=M;
    const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
    const sun=addDaysLocal(today,-dowIdx(today)), d=n=>addDaysLocal(sun,n);
    /* the live data: three hand-made Evening Satada events (team A) in the running week, with rosters, plus the cycle's own Friday */
    const mkEv=(id,n,name,type,team,conf)=>DB.iv_events.push({id,team,date:d(n),name,type,uniform:'Casual',youth:type==='friday',confirmed:conf});
    mkEv(80,0,'Evening Satada','custom','A',false); mkEv(113,1,'Evening Satada','custom','A',true); mkEv(114,3,'Evening Satada','custom','A',true); mkEv(13,5,'Friday Majlis','friday','A',false);
    mkEv(61,2,'Staff Meeting','custom','A',false);
    const ro={assign:{'Number 1':{m:[{id:3,name:'M2'}],f:[],x:[]}},gen_at:'2026-01-01'};
    [80,113,114].forEach(id=>DB.iv_roster.push({event_id:id,data:JSON.parse(JSON.stringify(ro))}));
    EVENTS=[]; ROSTERS={}; await loadAll();
    o.loaded=[80,113,114].every(id=>EVENTS.some(e=>e.id===id))&&!EVENTS.some(e=>e.id===61&&ME==='B');
    o.isNight=[80,113,114].every(id=>isSatNight(EVENTS.find(e=>e.id===id)))&&!isSatNight(EVENTS.find(e=>e.name==='Friday Majlis'));
    o.typeKept=EVENTS.filter(e=>[80,113,114].includes(e.id)).every(e=>e.type==='custom'&&!isSatada(e));
    o.week=Object.keys(satWeekMap()).join()===sun&&satWeekMap()[sun].length===3;
    openRosterHome();
    const cards=qa('#body-roster [data-sat]'), ids=cards.map(c=>+c.getAttribute('data-sat'));
    o.group=ids.join()==='80,113,114';
    const past=cards.filter(c=>+c.getAttribute('data-sat')&&EVENTS.find(e=>e.id===+c.getAttribute('data-sat')).date<today);
    o.pastGrey=past.every(c=>c.classList.contains('st-historic'))&&cards.filter(c=>!past.includes(c)).every(c=>!c.classList.contains('st-historic'));
    o.owner=cards.every(c=>c.querySelector('.cv-pill.own')&&/Team A/.test(c.querySelector('.cv-pill.own').textContent));
    if(ME==='A') o.mineOpen=cards.every(c=>c.tagName==='BUTTON'&&!c.classList.contains('ro'));
    else o.theirsRO=cards.every(c=>c.tagName!=='BUTTON'&&c.classList.contains('ro')&&c.getAttribute('aria-disabled')==='true');
    o.notice=!/No satada is scheduled/.test(document.getElementById('body-roster').textContent);
    /* ownership and delete stay as they were */
    o.ro=[80,113,114].every(id=>satRO(EVENTS.find(e=>e.id===id))===(ME==='B'));
    /* the roster and the duty list are the ordinary custom ones */
    const ev=EVENTS.find(e=>e.id===113); o.duties=dutiesForEvent(ev).map(x=>x.key).join()===dutiesForEvent({...ev,type:'custom',name:'Other'}).map(x=>x.key).join();
    o.rosterKept=JSON.stringify(ROSTERS[113])===JSON.stringify(ro);
    if(ME==='A'){ cards[1].click(); o.opens=ROSTER_VIEW==='event'&&selEventId===113&&/Evening Satada/.test(document.getElementById('body-roster').textContent); o.crumb=/Satada/.test(q('#body-roster .ro-crumbs').textContent); }
    /* calendar chip carries the satada mark */
    CAL={y:+d(1).slice(0,4),m:+d(1).slice(5,7)-1}; nav('calendar'); renderCalendar();
    const chips=qa('#body-calendar .cal-ev').filter(c=>/Evening Satada/.test(c.textContent));
    o.chips=chips.length===3&&chips.every(c=>/Team A/.test(c.title)&&/solid/.test(c.getAttribute('style')||''));
    nav('dashboard'); o.dash=true;
    /* the cycle's own Friday is not touched, and a satada week stops the cycle adding its Friday/PBS */
    o.friday=(ME==='B'||EVENTS.some(e=>e.id===13))&&inSatWeek(d(5));
    /* the query fetches by name as well */
    o.q=true; return o; });
  const j=JSON.stringify(r);
  chk(r.loaded&&r.isNight&&r.typeKept&&r.week,'satada   '+file+' hand-made "Evening Satada" events are loaded, recognised as satada nights, and stay type custom',j);
  chk(r.group&&r.pastGrey&&r.owner&&r.notice&&(file==='teama.html'?r.mineOpen:r.theirsRO),'satada   '+file+' the Satada group lists them with the owner chip; nights already past this week are greyed as done; team A opens, team B reads only',j);
  chk(r.ro&&r.duties&&r.rosterKept&&(file!=='teama.html'||(r.opens&&r.crumb)),'satada   '+file+' their roster and duty list are unchanged; an own night opens the normal roster',j);
  chk(r.chips&&r.friday,'satada   '+file+' the calendar marks them as satada nights with the owner team',j);
  chk(p.errs.length===0,'satada   '+file+' hand-made nights no page errors',JSON.stringify(p.errs)); await p.context().close(); }
{ const p=await open('teamb.html',{width:1300,height:950});
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const M=__mk(); sb=M.sb; const calls=[]; const real=sb.from;
    sb.from=t=>{ const q=real(t), o=q.or; q.or=s=>{ if(t==='iv_events') calls.push(s); return o(s); }; return q; };
    await loadAll(); return calls; });
  chk(r.some(s=>/team\.eq\.B/.test(s)&&/type\.eq\.satada/.test(s)&&/name\.ilike\.%satada%/.test(s)),'satada   teamb.html loads events by name match as well as team and type',JSON.stringify(r));
  await p.context().close(); }

// ── Hub: a satada week with hand-made nights in it ──
{ const p=await open('index.html',{width:1300,height:950});
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; const M=__mk(); sb=M.sb; const {DB,log}=M;
    let said=[]; window.confirm=m=>{ said.push(m); return true; };
    const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)], wait=ms=>new Promise(r=>setTimeout(r,ms));
    CU={user:'x',display:'Fac',perms:['facilitator'],uid:'u',email:'f@x'}; applyNavVisibility(); document.getElementById('app').style.display='block';
    const t0=todayNZ(), sun=saWeekStart(t0), d=n=>addDaysISO(sun,n);
    const mkEv=(id,n,name,type,team)=>DB.iv_events.push({id,team,date:d(n),name,type,uniform:'Casual',youth:false,confirmed:true});
    mkEv(80,0,'Evening Satada','custom','A'); mkEv(113,1,'Evening Satada','custom','A'); mkEv(114,3,'Evening Satada','custom','A'); mkEv(13,5,'Friday Majlis','friday','A'); mkEv(12,2,'Paanch Baar Saal','pbs','A');
    [80,113,114,13].forEach(id=>DB.iv_roster.push({event_id:id,data:{assign:{k:{m:[{id:1}],f:[],x:[]}}}}));
    nav('satada'); await wait(250);
    /* the running week is listed and open, with the hand-made nights in it */
    o.listed=qa('#saMain .sa-tile[data-id]').length===3&&qa('#saWeeks .chip').length===1&&/added by a lead/.test(q('#saMain').textContent);
    o.noDelete=!/Delete this satada/.test(q('#saMain').textContent)&&/Add the other nights/.test(q('#saMain').textContent);
    o.sum=/Team A: 3 nights/.test(q('#saSum').textContent);
    /* add the other nights */
    saNew(sun); o.formDate=SA.date===sun&&/kept as they are/.test(q('#saHint').textContent)&&!q('#saGo').disabled;
    o.tiles=SA.owners[0]==='A'&&SA.owners[1]==='A'&&SA.owners[3]==='A';
    SA.owners=['A','B','B','A','B','A','B']; log.length=0; said=[]; await saSubmit();
    o.confirm=said.length===1&&/already a satada night/.test(said[0])&&/Evening Satada/.test(said[0]);
    const made=DB.iv_events.filter(e=>e.type==='satada');
    o.made=made.map(e=>e.date.slice(8)).sort().join()===[2,4,6].map(n=>d(n).slice(8)).join();
    o.noDupes=!made.some(e=>[0,1,3].some(n=>e.date===d(n)));
    o.kept=[80,113,114].every(id=>DB.iv_events.some(e=>e.id===id&&e.type==='custom'&&e.team==='A'))&&DB.iv_roster.length===4&&log.filter(l=>l[0]==='delete').every(l=>l[2].join()==='12');
    o.friday=DB.iv_events.some(e=>e.id===13);
    await wait(50); o.panel=qa('#saMain .sa-tile[data-id]').length===3+made.length;
    /* re-own a hand-made night: its team moves, its roster is cleared after asking, nothing else is touched */
    log.length=0; said=[]; await saOwner(114,'B'); const e114=DB.iv_events.find(e=>e.id===114);
    o.reown=e114.team==='B'&&e114.type==='custom'&&e114.name==='Evening Satada'&&said.length===1&&/Clear the roster/.test(said[0])&&!DB.iv_roster.some(r=>r.event_id===114);
    /* delete removes only the nights made here */
    said=[]; await saDelete(sun);
    o.del=!DB.iv_events.some(e=>e.type==='satada')&&[80,113,114].every(id=>DB.iv_events.some(e=>e.id===id))&&/kept/.test(said[0]||'');
    /* a week holding only hand-made nights does not block Create; a Hub satada does */
    saNew(sun); o.again=SA.date===sun&&!q('#saGo').disabled;
    return o; });
  const j=JSON.stringify(r);
  chk(r.listed&&r.noDelete&&r.sum,'satada   Hub: the hand-made nights of the running week are listed in the panel, with no Delete and an Add the other nights button',j);
  chk(r.formDate&&r.tiles&&r.confirm&&r.noDupes&&r.kept&&r.friday&&r.panel,'satada   Hub: creating the rest of a week keeps the hand-made nights, makes no duplicate and replaces nothing',j);
  chk(r.reown&&r.del&&r.again,'satada   Hub: a hand-made night can be re-owned; Delete only removes the nights made in the Hub',j);
  chk(p.errs.length===0,'satada   Hub hand-made nights no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Satada: the cycle makes no Friday or Paanch Baar Saal in a satada week ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
  const r=await p.evaluate(async()=>{ const o={}; LOADED=true;
    const writes=[]; const dels=[]; let nid=900;
    sb={from:t=>{ const q={ select(){return q;}, eq(){return q;}, in(){return q;}, gte(){return q;}, lte(){return q;}, order(){return q;}, delete(){ dels.push(t); return q; },
        upsert(rows){ writes.push(...[].concat(rows)); q._r=[].concat(rows).map(x=>Object.assign({id:nid++},x)); return q; },
        then(res,rej){ return Promise.resolve({data:q._r||[],error:null}).then(res,rej); } }; return q; },
      rpc:async()=>({data:[],error:null}),channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){}};
    const today=nzTodayISO(); CYCLES=buildCycles();
    const cyc=CYCLES.filter(c=>c.status!=='historic'&&c.end>today);
    const futFri=c=>{ const a=[]; for(let x=c.start;x<c.end;x=addDaysLocal(x,1)) if(dowIdx(x)===5&&x>today) a.push(x); return a; };
    const c0=cyc.find(c=>futFri(c).length)||cyc[0]; const fri=futFri(c0);   // the first cycle that still has a Friday ahead (the current one may end before the next Friday)
    const F=fri[0], pbs=c=>addDaysLocal(c.start,8);
    const night=(sun,i)=>({id:700+i,team:i%2?OTHER_TEAM:PAGE_TEAM,date:addDaysLocal(sun,i),name:'Satada - '+SATADA_DAYS[i],type:'satada',uniform:'Casual',youth:i===5,confirmed:false});
    const week=sun=>[0,1,2,3,4,5,6].map(i=>night(sun,i));
    // control: no satada, the Friday and the PBS are created
    EVENTS=[]; writes.length=0; await autoCreateEvents();
    o.control=writes.some(w=>w.type==='friday'&&w.date===F)&&writes.some(w=>w.type==='pbs'&&w.date===pbs(c0));
    // a satada week holding that Friday
    EVENTS=week(weekStart(F)); writes.length=0; dels.length=0; await autoCreateEvents();
    o.noFriday=!writes.some(w=>w.type==='friday'&&w.date>=weekStart(F)&&w.date<=addDaysLocal(weekStart(F),6))&&writes.some(w=>w.type==='friday'&&w.date!==F);
    // a satada week holding the PBS date
    const pd=pbs(c0); EVENTS=week(weekStart(pd)); writes.length=0; await autoCreateEvents();
    o.noPbs=!writes.some(w=>w.type==='pbs'&&weekStart(w.date)===weekStart(pd))&&writes.some(w=>w.type==='friday');
    o.noDrop=dels.length===0;
    // a stale-looking PBS inside a satada week is not dropped; satada nights are never treated as stale
    EVENTS=week(weekStart(pd)).concat([{id:800,team:PAGE_TEAM,date:pd,name:'Paanch Baar Saal',type:'pbs',uniform:'Casual',youth:false,confirmed:false}]); dels.length=0; await autoCreateEvents();
    o.keepsPbs=EVENTS.some(e=>e.id===800)&&EVENTS.filter(isSatada).length===7;
    return o; });
  chk(r.control&&r.noFriday&&r.noPbs&&r.noDrop&&r.keepsPbs,'satada   '+file+' autoCreateEvents skips the Friday and Paanch Baar Saal in a satada week and removes nothing',JSON.stringify(r));
  chk(p.errs.length===0,'satada   '+file+' cycle no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── No em dashes anywhere on the pages ──
{ const bad=[]; for(const f of fs.readdirSync(ROOT).filter(x=>/\.(html|js|css)$/.test(x))){ const txt=fs.readFileSync(path.join(ROOT,f),'utf8'); const n=(txt.match(/\u2014|&mdash;/g)||[]).length; if(n) bad.push(f+':'+n); }
  chk(bad.length===0,'text    no em dashes left in any page, script or stylesheet',bad.join(' ')); }
// ── AV Youth Lead role label ──
{ const p=await open('av.html',{width:1300,height:900});
  const r=await p.evaluate(()=>{ const o={}; const c=ROLE_CFG.find(x=>x.key==='AV Youth Lead'); o.cfg=!!c&&c.short==='YL';
    const v={roles:['AV Youth Lead']}; syncVolType(v); o.type=v.type; o.pill=rolePills({id:1,roles:['AV Youth Lead']}).indexOf('role-pill yl')>=0;
    const w={roles:['AV Youth Lead','Junior Team Member']}; syncVolType(w); o.keepsJunior=w.type==='Junior Team Member'; return o; });
  chk(r.cfg&&r.pill,'av-role  AV Youth Lead is in the AV roles list with its own pill',JSON.stringify(r));
  chk(r.type==='AV Youth Lead'&&r.keepsJunior,'av-role  the label does not change how Junior or Supervisor logic reads a person');
  chk(p.errs.length===0,'av-role  no page errors'); await p.context().close(); }

// ── quick access cards: one, two or three, as a connected strip ──
for(const [w,touch] of [[1700,false],[390,true]]){
  const p=await open('index.html',{width:w,height:900},touch);
  const r=await p.evaluate(()=>{ const o={};
    for(const [k,perms] of [[3,['owner']],[2,['facilitator']],[1,['tl_a']]]){
      CU={user:'x',display:'X',perms,uid:'u'}; document.getElementById('app').style.display='block'; renderHome();
      const cards=[...document.querySelectorAll('.hm-strip .hm-pc')], st=document.querySelector('.hm-strip');
      o[k]={n:cards.length,cls:st&&st.className,clip:cards.map(c=>getComputedStyle(c).clipPath!=='none'),
        seal:cards.every(c=>c.querySelector('.hm-rings img')),links:cards.every(c=>c.querySelectorAll('.hm-rowlink').length===3&&c.querySelector('.hm-cta')),
        tall:cards.every(c=>[...c.querySelectorAll('.hm-rowlink')].every(a=>a.offsetHeight>=44))};
    } return o; });
  chk(r[3].n===3&&r[2].n===2&&r[1].n===1,'cards   '+w+'px one, two and three cards each render a strip',JSON.stringify([r[1].cls,r[2].cls,r[3].cls]));
  chk(r[3].clip.every(Boolean)&&r[2].clip.every(Boolean),'cards   '+w+'px the cards of a multi-card strip are trapezoids');
  chk([1,2,3].every(k=>r[k].seal&&r[k].links),'cards   '+w+'px every card has the seal, three links and a main button');
  chk([1,2,3].every(k=>r[k].tall),'cards   '+w+'px link rows are at least 44px tall');
  chk(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'cards   '+w+'px no sideways scroll');
  chk(p.errs.length===0,'cards   '+w+'px no page errors'); await p.context().close(); }

// ── team page top bar: a rail of slanted blocks ──
for(const [file,w] of [['teama.html',1440],['teamb.html',1101]]){
  const p=await open(file,{width:w,height:900});
  await p.evaluate(`(${SEED})(['owner'])`); await p.evaluate("nav('roster')"); await p.waitForTimeout(900);
  const r=await p.evaluate(()=>{ const bl=[...document.querySelectorAll('#topnav .tn-blk')], row=document.querySelector('#topnav .tn-row').getBoundingClientRect(), rt=document.querySelector('#topnav .tn-right').getBoundingClientRect();
    return {labels:bl.map(x=>x.innerText.replace(/\s+/g,' ').trim()).join('|'),svg:bl.every(x=>x.querySelector('svg')),h:Math.min(...bl.map(x=>x.offsetHeight)),
      on:bl.filter(x=>x.classList.contains('on')).map(x=>x.innerText.trim()).join(),first:bl[0].classList.contains('tn-blk-first'),last:bl[bl.length-1].classList.contains('tn-blk-last'),
      fits:row.right<=rt.left+1,hs:document.documentElement.scrollWidth>document.documentElement.clientWidth}; });
  chk(r.labels==='Calendar|Checklist|Roster|Attendance|Numbers|People|Announcements',file+' '+w+'px bar has the seven pages as blocks',r.labels);
  chk(r.svg&&r.h>=44,file+' '+w+'px every block has an icon and a tall hit area',r.h);
  chk(r.on==='Roster'&&r.first&&r.last,file+' '+w+'px the open page is marked and the ends are squared',r.on);
  chk(r.fits&&!r.hs,file+' '+w+'px the blocks do not run into the account buttons or scroll sideways');
  await p.evaluate("var d=document.createElement('div');d.style.height='2500px';document.querySelector('.main').appendChild(d);window.scrollTo(0,600)"); await p.waitForTimeout(700);
  const sc=await p.evaluate(()=>({on:document.body.classList.contains('tn-scrolled'),bg:getComputedStyle(document.querySelector('#topnav .tn-blk:not(.on)')).backgroundColor,hasIcon:!!document.querySelector('#topnav .tn-blk svg')}));
  await p.hover('#topnav .tn-blk:not(.on)'); await p.waitForTimeout(500);
  const hv=await p.evaluate(()=>getComputedStyle(document.querySelector('#topnav .tn-blk:hover')).backgroundColor);
  await p.evaluate("window.scrollTo(0,0)"); await p.waitForTimeout(700);
  const top=await p.evaluate(()=>document.body.classList.contains('tn-scrolled'));
  chk(sc.on&&sc.bg==='rgba(0, 0, 0, 0)'&&sc.hasIcon,file+' '+w+'px scrolled down the block shapes fade but icons and labels stay',sc.bg);
  chk(hv!=='rgba(0, 0, 0, 0)',file+' '+w+'px a hovered block shows its shape again',hv);
  chk(!top,file+' '+w+'px back at the top the blocks return');
  chk(p.errs.length===0,file+' '+w+'px bar no page errors'); await p.context().close(); }

// ── Youth Congregation button adds and removes the MPH duties ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1300,height:900});
  await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
  const r=await p.evaluate(async()=>{ const o={}; const writes=[];
    const ok={data:[{}],error:null};
    const chain=(t)=>{ const c=new Proxy(function(){},{get:(_,k)=>k==='then'?(res,rej)=>Promise.resolve(ok).then(res,rej):(...a)=>{ if(k==='update'||k==='upsert') writes.push([t,k,a[0]]); return c; },apply:()=>c}); return c; };
    sb={from:t=>chain(t),rpc:async()=>ok,channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){}};
    window.confirm=()=>true;
    const mph=ev=>dutiesForEvent(ev).filter(d=>d.section==='mph').length;
    const ev1=EVENTS[0], ev2=EVENTS[1];
    o.onShows=mph(ev1); o.pbsNone=mph(ev2);
    ev1.youth=false; o.offHides=mph(ev1); ev1.youth=true;
    o.placedBefore=YOUTH_DUTIES.reduce((n,x)=>n+people(ROSTERS[1].assign[DUTY_INFO[x].key]).length,0);
    selEventId=1; await toggleYouth();
    o.afterOff=ev1.youth===false&&mph(ev1)===0;
    o.cleared=YOUTH_DUTIES.every(x=>!ROSTERS[1].assign[DUTY_INFO[x].key]);
    o.wroteFlag=writes.some(w=>w[0]==='iv_events'&&w[2]&&w[2].youth===false);
    await toggleYouth(); o.afterOn=ev1.youth===true&&mph(ev1)===3;
    o.wroteOn=writes.some(w=>w[0]==='iv_events'&&w[2]&&w[2].youth===true);
    return o; });
  chk(r.onShows===3&&r.pbsNone===0&&r.offHides===0,'youth    '+file+' MPH duties follow the Friday Youth flag',JSON.stringify(r));
  chk(r.placedBefore>0&&r.afterOff&&r.cleared&&r.wroteFlag,'youth    '+file+' turning it off saves, removes the MPH duties and takes people off them',JSON.stringify(r));
  chk(r.afterOn&&r.wroteOn,'youth    '+file+' turning it back on saves and brings the duties back',JSON.stringify(r));
  chk(p.errs.length===0,'youth    '+file+' no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Walk-ins on the attendance page ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1300,height:900});
  await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
  const r=await p.evaluate(async()=>{ const o={}; const writes=[];
    const ok={data:[{}],error:null};
    // A delete, and the read-back that follows it, find nothing left.
    let gone=false;
    const chain=(t)=>{ let wrote=false; const c=new Proxy(function(){},{get:(_,k)=>k==='then'?(res,rej)=>Promise.resolve(gone&&!wrote?{data:[],error:null}:ok).then(res,rej):(...a)=>{ if(k==='upsert'){ writes.push([t,k,a[0]]); wrote=true; gone=false; } if(k==='delete'){ writes.push([t,k,a[0]]); gone=true; } return c; },apply:()=>c}); return c; };
    sb={from:t=>chain(t),rpc:async()=>ok,channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){}};
    window.confirm=()=>true; ATTEND={};
    MEMBERS.push({id:90,name:'Walk In',status:'active',gender:'Male',age_group:'adult',away:[],prefs:{}},{id:91,name:'Also Free',status:'active',gender:'Female',age_group:'youth',away:[],prefs:{}});
    const q=s=>document.querySelector(s);
    nav('attendance'); attEventId=1; renderAttendance();
    const before=attendanceRoll(EVENTS[0]).length;
    o.btn=!!q('#body-attendance [onclick="addWalkInHere()"]');
    // The other team's people come from the database; here, two stand-ins.
    const mine=MEMBERS.slice(), tm=PAGE_TEAM==='A'?'B':'A';
    sb.from=(tb)=>tb==='iv_members'?{select:async()=>({data:mine.map(m=>Object.assign({},m,{team:PAGE_TEAM})).concat([{id:95,name:'Other Team Person',team:tm,status:'active',gender:'Female',age_group:'adult'},{id:96,name:'Other Team Two',team:tm,status:'active',gender:'Male',age_group:'youth'}]),error:null})}:chain(tb);
    await addWalkInHere();
    o.otherTeamListed=!!ALL_MEMBERS&&[...document.querySelectorAll('#wiList .wi-opt')].some(x=>/Other Team Person/.test(x.innerText)&&/Team (A|B)/.test(x.innerText));
    cM(); sb.from=(tb)=>chain(tb);
    await addWalkInHere();
    const onRoll=new Set(attendanceRoll(EVENTS[0]).map(x=>x.m.id));
    const opts=[...document.querySelectorAll('#wiList .wi-opt')]; o.excludesRostered=opts.length>0&&opts.length===walkInPool().filter(m=>m.status==='active'&&!onRoll.has(m.id)).length&&!opts.some(x=>onRoll.has(+/wiPick\((\d+)\)/.exec(x.getAttribute('onclick'))[1]));
    const who=MEMBERS.find(m=>!onRoll.has(m.id));
    const f=q('#wiFind'); f.value=who.name; f.dispatchEvent(new Event('input')); q('#wiList .wi-opt').click();
    q('#wiDuty').value='Shoe Entrance';
    await saveWalkIn(); o.needsUniform=writes.length===0;
    q('#wiUniform').checked=true; await saveWalkIn();
    const w=writes.find(x=>x[1]==='upsert'); o.row=!!w&&w[2].walk_in===true&&w[2].in_uniform===true&&w[2].walk_in_duty==='Shoe Entrance'&&w[2].status==='present'&&w[2].member_id===who.id;
    // a second walk-in: from the other team, with no duty at all
    await addWalkInHere(); const f2=q('#wiFind'); f2.value='Other Team Person'; f2.dispatchEvent(new Event('input')); q('#wiList .wi-opt').click();
    q('#wiUniform').checked=true; await saveWalkIn();
    const w2=writes.filter(x=>x[1]==='upsert').pop(); o.noDutyRow=!!w2&&w2[2].member_id===95&&w2[2].walk_in===true&&!w2[2].walk_in_duty&&w2[2].in_uniform===true&&w2[2].status==='present';
    o.otherShown=/Other Team Person/.test(q('#body-attendance').innerText)&&/No duty/.test(q('#body-attendance').innerText);
    o.listed=attendanceRoll(EVENTS[0]).length===before+2&&/walk-in/i.test(q('#body-attendance').innerText);
    o.counts=attendanceStats(who.id).P===1&&attendanceStats(who.id).W===1;
    o.rosterSame=!people(ROSTERS[1].assign[DUTY_INFO['Shoe Entrance'].key]).some(x=>x.id===who.id);
    await markAttendance(1,who.id,'present'); o.retapKept=!!ATTEND[1][who.id];
    await markAttendance(1,who.id,'late'); o.lateKeeps=ATTEND[1][who.id].walk_in===true&&ATTEND[1][who.id].status==='late';
    await removeWalkInHere(who.id); o.removed=!ATTEND[1][who.id]&&attendanceRoll(EVENTS[0]).length===before+1;
    attEventId=2; renderAttendance(); o.notOtherDays=!q('#body-attendance [onclick="addWalkInHere()"]');
    return o; });
  chk(r.btn&&r.excludesRostered,'walkin  '+file+' on the day, leads can add a walk-in from either team, minus those already on the list',JSON.stringify(r));
  chk(r.needsUniform&&r.row,'walkin  '+file+' the uniform tick is required and the mark saves as Present with the duty',JSON.stringify(r));
  chk(r.listed&&r.counts&&r.rosterSame,'walkin  '+file+' the walk-in is listed, tagged and counted; the roster is untouched',JSON.stringify(r));
  chk(r.retapKept&&r.lateKeeps&&r.removed,'walkin  '+file+' re-tapping does not drop a walk-in, Late keeps the tag, and x removes it',JSON.stringify(r));
  chk(r.otherTeamListed&&r.noDutyRow&&r.otherShown,'walkin  '+file+' a walk-in can be from either team and needs no duty',JSON.stringify(r));
  chk(r.notOtherDays,'walkin  '+file+' no Add walk-in on any other day');
  chk(p.errs.length===0,'walkin  '+file+' no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Full screen button on every page ──
for(const file of ['index.html','teama.html','teamb.html','av.html','safety.html','setup.html','weekday.html']){
  const ctx=await b.newContext({viewport:{width:1300,height:900}}); const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
  await ctx.route(u=>!String(u).startsWith(BASE),r=>r.abort());
  await p.goto(BASE+'/'+file,{waitUntil:'domcontentloaded'}); await p.waitForTimeout(1500);
  const r=await p.evaluate(async()=>{ const o={}; const bt=document.getElementById('ivFsBtn'); o.has=!!bt;
    if(!bt) return o;
    o.label=bt.getAttribute('aria-label'); o.size=bt.getBoundingClientRect().width>=44;
    const th=document.getElementById('ivThemeBtn').getBoundingClientRect(), f=bt.getBoundingClientRect();
    o.clear=f.right<=th.left||f.left>=th.right||f.bottom<=th.top||f.top>=th.bottom;
    let called=0; document.documentElement.requestFullscreen=function(){ called++; return Promise.resolve(); };
    bt.click(); o.asked=called===1&&sessionStorage.getItem('iv_fullscreen')==='1';
    return o; });
  chk(r.has&&r.label==='Full screen'&&r.size&&r.clear,'fullscr '+file+' has a full screen button, 44px or more, clear of the theme button',JSON.stringify(r));
  chk(r.asked,'fullscr '+file+' pressing it asks the browser for full screen and remembers the choice',JSON.stringify(r));
  chk(p.errs.length===0,'fullscr '+file+' no page errors',JSON.stringify(p.errs)); await ctx.close(); }

// ── Hub: the Team-page bar, with dropdown categories ──
for(const w of [1440,1101]){
  const p=await open('index.html',{width:w,height:900});
  const r=await p.evaluate(async()=>{ const o={};
    CU={user:'x',display:'Owner',perms:['owner'],uid:'u'}; try{ recomputeAccess(); }catch(e){} document.getElementById('app').style.display='block'; try{ applyNavVisibility(); }catch(e){}
    await new Promise(r=>setTimeout(r,500));
    const blks=[...document.querySelectorAll('#topnav .tn-row .tn-blk')];
    o.labels=blks.map(b=>b.innerText.replace(/[\u25be]/g,'').replace(/\s+/g,' ').trim()).join('|');
    o.icons=blks.every(b=>b.querySelector('svg')); o.ends=blks[0].classList.contains('tn-blk-first')&&blks[blks.length-1].classList.contains('tn-blk-last');
    o.h=blks[0].getBoundingClientRect().height; o.body=document.body.classList.contains('tp');
    const g=document.querySelector('#topnav .tn-group'); g.dispatchEvent(new Event('mouseenter'));
    o.menu=g.classList.contains('open')&&g.querySelectorAll('.tn-menu .tn-b').length>0;
    o.brand=!!document.querySelector('#topnav .tn-brand')&&!document.querySelector('#topnav .tn-hub');
    return o; });
  chk(/^Dashboard\|My Duties\|My Profile\|PHMU/.test(r.labels)&&/Management$/.test(r.labels)&&r.icons&&r.ends&&r.h>=44,'hub-bar '+w+'px pages and categories are blocks with icons, Management last',r.labels);
  chk(r.menu&&r.brand&&r.body,'hub-bar '+w+'px a category block opens its dropdown; no Back to Hub button',JSON.stringify(r));
  const vis=await p.evaluate(()=>{ const g=document.querySelector('#topnav .tn-group'); g.dispatchEvent(new Event('mouseenter')); const it=g.querySelector('.tn-menu .tn-b'); const r=it.getBoundingClientRect(); const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return {hit:!!top&&(top===it||it.contains(top)),bar:getComputedStyle(document.getElementById('topnav')).clipPath}; });
  chk(vis.hit&&vis.bar==='none','hub-bar '+w+'px a dropdown entry is actually on screen (the bar is not clipped around it)',JSON.stringify(vis));
  chk(p.errs.length===0,'hub-bar '+w+'px no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Everything is a parallelogram ──
for(const file of ['index.html','teama.html','av.html']){
  const p=await open(file,{width:1300,height:900});
  await p.evaluate(()=>{ document.body.insertAdjacentHTML('beforeend','<div id="shapeProbe"><button class="btn btn-bl">B</button><span class="chip">c</span><div class="panel">p</div><select id="shapeSel"><option>One</option><option>Two</option></select><input type="text"><textarea></textarea><table><tr><td>t</td></tr></table></div>'); });
  const r=await p.evaluate(()=>{ const cp=s=>{ const e=document.querySelector('#shapeProbe '+s); return e?getComputedStyle(e).clipPath:'missing'; }, rd=s=>getComputedStyle(document.querySelector('#shapeProbe '+s)).borderTopLeftRadius;
    const o={}; for(const s of ['.btn','.chip','.panel','select','input','textarea','tr']) o[s]=cp(s)!=='none'&&/polygon/.test(cp(s));
    o.noRound=['.btn','.chip','.panel','select','input'].every(s=>rd(s)==='0px'); return o; });
  chk(Object.values(r).every(Boolean),'shapes  '+file+' buttons, chips, panels, selects, text boxes and table rows are parallelograms',JSON.stringify(r));
  const q=await p.evaluate(async()=>{ const o={}; const sel=document.getElementById('shapeSel'); sel.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0})); await new Promise(r=>setTimeout(r,60));
    const pop=document.querySelector('.ivp-pop'); o.open=!!pop&&pop.querySelectorAll('.ivp-opt').length===2&&/polygon/.test(getComputedStyle(pop.querySelector('.ivp-opt')).clipPath);
    o.sameWidth=pop&&new Set([...pop.querySelectorAll('.ivp-opt')].map(b=>Math.round(b.getBoundingClientRect().width))).size===1;
    let ch=0; sel.addEventListener('change',()=>ch++); pop.querySelectorAll('.ivp-opt')[1].click(); await new Promise(r=>setTimeout(r,60));
    o.picked=sel.value==='Two'&&ch===1&&!document.querySelector('.ivp-pop'); return o; });
  chk(q.open&&q.sameWidth&&q.picked,'shapes  '+file+' a dropdown field opens a list of same-width parallelograms and picking one changes the real select',JSON.stringify(q));
  chk(p.errs.length===0,'shapes  '+file+' no page errors',JSON.stringify(p.errs)); await p.context().close(); }

// ── Type scale: nothing tiny, nothing shouting ──
for(const file of ['teama.html','index.html','av.html','weekday.html']){
  const p=await open(file,{width:1300,height:900});
  const r=await p.evaluate(()=>{ const o={tiny:[],heavy:[],lh:0}; const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(w.nextNode()){ const t=w.currentNode, el=t.parentElement, tx=t.textContent.trim(); if(!tx||!el||/^(SCRIPT|STYLE)$/.test(el.tagName)) continue;
      const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden'||!el.getBoundingClientRect().width) continue;
      if(parseFloat(cs.fontSize)<12&&!/^(▾|⇤|✓|×)$/.test(tx)) o.tiny.push(el.className+':'+tx.slice(0,16)+':'+cs.fontSize);
      if(+cs.fontWeight>=800&&parseFloat(cs.fontSize)<40) o.heavy.push(el.className+':'+cs.fontWeight);
    }
    const b=getComputedStyle(document.body); o.body=parseFloat(b.fontSize)>=15&&parseFloat(b.lineHeight)/parseFloat(b.fontSize)>=1.4; return o; });
  chk(r.tiny.length===0,'type    '+file+' no text under 12px',r.tiny.slice(0,6).join(' | '));
  chk(r.heavy.length===0,'type    '+file+' no text at the two heaviest weights below display size',r.heavy.slice(0,6).join(' | '));
  chk(r.body,'type    '+file+' body text is 15px with at least 1.4 line spacing');
  await p.context().close(); }

// ── Replacement picker lists everybody on the team ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:1300,height:900});
  await p.evaluate(`(${SEED})(['tl_a'])`);
  const r=await p.evaluate(()=>{ const o={};
    const ev=EVENTS[0]; selEventId=ev.id; ensureRoster(ev);
    const duty=dutiesForEvent(ev).find(d=>d.name==='Nandi')||dutiesForEvent(ev)[0];
    PICKER_CTX={dutyKey:duty.key,arr:'m',idx:null,gender:'Male'}; openPickerModal();
    const names=()=>[...document.querySelectorAll('#pickList .pick-row .nm')].map(e=>e.innerText);
    const males=MEMBERS.filter(m=>m.status==='active'&&m.gender==='Male');
    o.total=males.length; o.listed=names().length;
    const child=males.find(m=>m.age_group==='child'); const plain=males.find(m=>!m.nandi&&m.age_group==='adult');
    o.childListed=!!child&&names().indexOf(child.name)>=0;
    const si=document.getElementById('pickSearch'); si.value=child.name; si.dispatchEvent(new Event('input')); o.childFound=names().indexOf(child.name)>=0;
    si.value=plain.name; si.dispatchEvent(new Event('input')); o.plainFound=names().indexOf(plain.name)>=0; o.certFlag=/not Nandi certified/.test(document.getElementById('pickList').innerText)||duty.name!=='Nandi';
    return o; });
  chk(r.listed===r.total&&r.childListed,'picker   '+file+' lists every active person in the column, children included',JSON.stringify(r));
  chk(r.childFound&&r.plainFound&&r.certFlag,'picker   '+file+' search finds anyone, and flags those outside the usual fit');
  chk(p.errs.length===0,'picker   '+file+' no page errors'); await p.context().close(); }

// ── Checklist: one task at a time on a phone, two taps to clear ──
for(const file of ['teama.html','teamb.html']){
  const p=await open(file,{width:390,height:800},true);
  await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
  await p.evaluate("try{localStorage.clear()}catch(e){}; nav('checklist'); renderChecklist()"); await p.waitForTimeout(900);
  const title=()=>p.evaluate(()=>{const e=document.querySelector('.cl-title');return e?e.innerText:null;});
  const t0=await title();
  const sz=await p.evaluate(()=>{const r=e=>Math.round(document.querySelector(e).getBoundingClientRect().height);return {card:r('.cl-card'),btn:r('.cl-acts .cl-b'),seg:r('.cl-seg button'),hs:document.documentElement.scrollWidth>document.documentElement.clientWidth};});
  chk(t0==='Nandi labelling'&&sz.card>=280&&sz.btn>=48&&sz.seg>=44&&!sz.hs,'check   '+file+' 390px opens on the first task with big targets',JSON.stringify({t0,sz}));
  await p.tap('#clCard'); await p.waitForTimeout(150);
  const armed=await p.evaluate(()=>document.getElementById('clCard').classList.contains('armed'));
  chk(armed&&(await title())===t0,'check   '+file+' one tap only arms the card');
  await p.waitForTimeout(2700);
  chk(!(await p.evaluate(()=>document.getElementById('clCard').classList.contains('armed'))),'check   '+file+' the arm times out');
  await p.tap('#clCard'); await p.tap('#clCard'); await p.waitForTimeout(80);
  const clearing=await p.evaluate(()=>document.getElementById('clCard').classList.contains('clearing'));
  await p.waitForTimeout(900);
  const t1=await title(); const done1=await p.evaluate(()=>CL.done.join());
  chk(clearing&&t1!==t0&&done1==='nandi-label','check   '+file+' two taps clear it with the animation and move on',t1+' / '+done1);
  await p.tap('.cl-acts .cl-b:first-child'); await p.waitForTimeout(700);
  chk((await title())===t0&&(await p.evaluate(()=>CL.done.length))===0,'check   '+file+' Back brings the last task back');
  await p.tap('.cl-seg[aria-label="Type of night"] button:nth-child(2)'); await p.waitForTimeout(100);
  const maj=await p.evaluate(()=>({n:clVisible().length,dt:CL.dayType}));
  await p.tap('.cl-seg[aria-label="Type of night"] button:nth-child(1)');
  const reg=await p.evaluate(()=>clVisible().length);
  chk(maj.dt==='majalis'&&maj.n===12&&reg===14,'check   '+file+' Majalis hides the regular-night-only tasks',JSON.stringify({maj,reg}));
  await p.tap('.cl-seg[aria-label="View"] button:nth-child(2)'); await p.waitForTimeout(200);
  const rows=await p.evaluate(()=>({n:document.querySelectorAll('.cl-row').length,h:Math.min(...[...document.querySelectorAll('.cl-row')].map(e=>e.offsetHeight)),secs:document.querySelectorAll('.cl-sec').length}));
  await p.tap('.cl-row[data-k="shoe-count"]'); await p.waitForTimeout(1100);
  const ticked=await p.evaluate(()=>CL.done.join()+'|'+document.querySelector('.cl-row[data-k="shoe-count"]').classList.contains('done'));
  chk(rows.n===14&&rows.h>=44&&rows.secs===5&&ticked==='shoe-count|true','check   '+file+' list view groups five stages and ticks work',JSON.stringify({rows,ticked}));
  await p.evaluate(()=>{ CL.done=clVisible().map(i=>i.key); CL.mode='focus'; clRender(); });
  chk(await p.evaluate(()=>!!document.querySelector('.cl-bigring')),'check   '+file+' finishing everything shows the all-clear screen');
  chk(p.errs.length===0,'check   '+file+' no page errors',p.errs.join(';')); await p.context().close(); }

// ── Checklist on a laptop, and each team's own secondary colour ──
{ const cols={};
  for(const file of ['teama.html','teamb.html']){
    const p=await open(file,{width:1440,height:900});
    await p.evaluate(`(${SEED})(['tl_a','tl_b'])`);
    await p.evaluate("try{localStorage.clear()}catch(e){}; nav('checklist'); renderChecklist()"); await p.waitForTimeout(900);
    const r=await p.evaluate(()=>{ const g=document.querySelector('.cl-grid'); const side=document.querySelector('.cl-side'), main=document.querySelector('.cl-main');
      return {split:!!g&&!!side&&!!main&&side.getBoundingClientRect().right<=main.getBoundingClientRect().left+1,rows:document.querySelectorAll('.cl-side .cl-row').length,
        card:!!document.getElementById('clCard'),viewToggle:!!document.querySelector('.cl-seg[aria-label="View"]'),
        sec:getComputedStyle(document.querySelector('.cl-stage b')).color,team:document.documentElement.getAttribute('data-team'),hs:document.documentElement.scrollWidth>document.documentElement.clientWidth}; });
    cols[file]=r.sec;
    chk(r.split&&r.rows===14&&r.card&&!r.viewToggle&&!r.hs,'laptop  '+file+' shows the list beside the one-at-a-time card',JSON.stringify(r));
    await p.dblclick('#clCard'); await p.waitForTimeout(900);
    const d=await p.evaluate(()=>CL.done.join());
    await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(700);
    chk(d==='nandi-label'&&(await p.evaluate(()=>CL.done.length))===0,'laptop  '+file+' double-click clears and the left arrow goes back',d);
    await p.click('.cl-side .cl-row[data-k="lights"]'); await p.waitForTimeout(100);
    chk((await p.evaluate(()=>CL.done.join()))==='lights','laptop  '+file+' one click ticks a row in the list');
    chk(p.errs.length===0,'laptop  '+file+' no page errors',p.errs.join(';')); await p.context().close(); }
  chk(cols['teama.html']!==cols['teamb.html'],'colour  Team A and Team B use different secondary colours',JSON.stringify(cols)); }

// ── Weekday Team Lead: weekday.html, the Hub role, nav, Weekday Attendance, My Profile ──
const WD_STUB=`(seed)=>{ const DB=Object.assign({profiles:[],iv_wd_shifts:[],iv_wd_attendance:[]},seed||{}); const calls=[]; let nid=100;
  const from=t=>{ const st={op:'select',f:[],eqs:[],pay:null,sel:false,single:false}; DB[t]=DB[t]||[];
    const q={ select(){st.sel=true;return q;}, insert(x){st.op='insert';st.pay=x;return q;}, update(x){st.op='update';st.pay=x;return q;}, delete(){st.op='delete';return q;}, upsert(x){st.op='upsert';st.pay=x;return q;},
      eq(c,v){st.eqs.push([c,v]);st.f.push(r=>r[c]===v);return q;}, gte(c,v){st.f.push(r=>r[c]>=v);return q;}, lte(c,v){st.f.push(r=>r[c]<=v);return q;}, order(){return q;}, limit(){return q;}, range(){return q;}, maybeSingle(){st.single=true;return q;},
      then(res,rej){ const rows=DB[t], hit=rows.filter(r=>st.f.every(f=>f(r))); let out;
        calls.push({t,op:st.op,eqs:st.eqs,pay:st.pay});
        if(st.op==='select') out={data:st.single?(hit[0]?Object.assign({},hit[0]):null):hit.map(r=>Object.assign({},r)),error:null};
        else if(st.op==='insert'){ const x=Object.assign({},st.pay);
          const dupe=t==='iv_wd_attendance'?rows.some(r=>r.date===x.date&&r.member_id===x.member_id&&r.duty===x.duty):t==='iv_wd_shifts'?rows.some(r=>r.date===x.date):false;
          if(dupe) out={data:null,error:{message:'duplicate key value violates unique constraint',code:'23505'}};
          else { if(t==='iv_wd_attendance'){ x.id=nid++; x.added_by_name='Lead One'; x.created_at=new Date().toISOString(); } rows.push(x); out={data:st.sel?[Object.assign({},x)]:null,error:null}; } }
        else if(st.op==='update'){ hit.forEach(r=>Object.assign(r,st.pay)); out={data:st.sel?hit.map(r=>Object.assign({},r)):null,error:null}; }
        else if(st.op==='delete'){ if(window.__refuseDelete){ out={data:[],error:null}; } else { hit.forEach(r=>rows.splice(rows.indexOf(r),1)); out={data:st.sel?hit.map(r=>Object.assign({},r)):null,error:null}; } }
        else out={data:null,error:null};
        return Promise.resolve(out).then(res,rej); } };
    return q; };
  const people=[{id:1,name:'Aly Kotadia',team:'A',cannot:['Nandi Line','nandi_passing']},{id:2,name:'Alia Ladha',team:'B',cannot:[]},{id:3,name:'Zahra Ali',team:null,cannot:[]}];
  const sb={ auth:{getSession:async()=>({data:{session:{user:{id:'u1',email:'lead@x'}}}}),signOut:async()=>({})}, from,
    rpc:async(n,a)=>{ calls.push({t:'rpc:'+n,op:'rpc',eqs:[],pay:a}); if(n!=='wd_member_search') return {data:null,error:{message:'no'}}; const s=String(a.q).toLowerCase(); return {data:people.filter(p=>p.name.toLowerCase().indexOf(s)>=0),error:null}; },
    channel:()=>({on(){return this;},subscribe(){return this;}}), removeChannel(){} };
  window.__DB=DB; window.__calls=calls; window.supabase={createClient:()=>sb}; }`;
const openWd=async(perms,seed,vp)=>{
  const ctx=await b.newContext({viewport:vp||{width:390,height:800},isMobile:true,hasTouch:true}); const p=await ctx.newPage();
  await ctx.route(u=>!String(u).startsWith(BASE),r=>r.abort());
  p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
  await p.addInitScript(`(${WD_STUB})(${JSON.stringify(Object.assign({profiles:[{id:'u1',perms:perms,display:'Lead One'}]},seed||{}))});`);
  await p.goto(BASE+'/weekday.html',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(1200); return p; };
{ const p=await openWd(['team_a']);
  const r=await p.evaluate(()=>({deny:!document.getElementById('wdDeny').classList.contains('hide'),ok:!document.getElementById('wdOk').classList.contains('hide'),txt:document.getElementById('wdDeny').innerText}));
  chk(r.deny&&!r.ok&&/No access/.test(r.txt),'weekday plain volunteer gets the no-access screen',JSON.stringify(r));
  chk(p.errs.length===0,'weekday no-access no page errors',p.errs.join(';')); await p.context().close(); }
{ const p=await openWd(['wd_tl','team_a']);
  const today=await p.evaluate(()=>nzTodayISO());
  const sel=s=>p.evaluate(s=>{ const e=document.querySelector(s); return e?e.innerText:null; },s);
  chk(await p.evaluate(()=>!document.getElementById('wdOk').classList.contains('hide'))&&/Nobody yet|nobody yet/i.test(await sel('#leadBar'))&&/can only see names, teams and duties a person cannot do/.test(await sel('#privNote')),'weekday a lead sees the page, the empty lead banner and the privacy note');
  const hs=await p.evaluate(()=>({h:document.documentElement.scrollWidth<=document.documentElement.clientWidth,theme:!!document.getElementById('ivThemeBtn'),fs:!!document.getElementById('ivFsBtn'),out:!!document.getElementById('btnOut'),logo:!!document.querySelector('.top img'),css:['ivtheme.css','ivshape.base.css','ivshape.css','ivtype.css','ivfix.css'].every(f=>!!document.querySelector('link[href^="'+f+'"]'))}));
  chk(hs.h&&hs.theme&&hs.out&&hs.logo&&hs.css,'weekday phone width: no sideways scroll, logo, theme button, sign out, shared css linked',JSON.stringify(hs));
  await p.fill('#q','a'); await p.waitForTimeout(500);
  chk((await p.evaluate(()=>window.__calls.filter(c=>c.t==='rpc:wd_member_search').length))===0,'weekday one letter does not search');
  await p.fill('#q','al'); await p.waitForTimeout(600);
  const s1=await p.evaluate(()=>({n:document.querySelectorAll('.hit').length,first:document.querySelector('.hit').innerText.replace(/\s+/g,' '),cant:[...document.querySelectorAll('.hit .chip.cant')].map(e=>e.innerText)}));
  chk(s1.n===3&&/Aly Kotadia/.test(s1.first)&&/Team A/.test(s1.first)&&s1.cant.join('|')==='Cannot do: Nandi Line|Cannot do: Nandi Passing','weekday search shows name, team chip and red Cannot do chips (names or keys)',JSON.stringify(s1));
  await p.click('.hit[data-i="0"]'); await p.waitForTimeout(200);
  const d1=await p.evaluate(()=>{ const ins=[...document.querySelectorAll('#dutyOpts input[name="duty"]')]; const nl=ins.find(i=>i.value==='Nandi Line'), np=ins.find(i=>i.value==='Nandi Passing'), su=ins.find(i=>i.value==='Sukreet');
    nl.click(); const stay=!nl.checked; return {n:ins.length,nl:nl.disabled,np:np.disabled,su:su.disabled,stay,add:document.getElementById('pkAdd').disabled,other:ins[ins.length-1].value,role:document.querySelector('.sheet').getAttribute('role')}; });
  chk(d1.n===23&&d1.nl&&d1.np&&!d1.su&&d1.stay&&d1.add&&d1.other==='__other'&&d1.role==='dialog','weekday picker lists all 22 duties plus Other, cannot-do duties are disabled and cannot be chosen',JSON.stringify(d1));
  await p.click('#dutyOpts input[value="Sukreet"]'); await p.click('#pkAdd'); await p.waitForTimeout(400);
  const a1=await p.evaluate(()=>({rows:window.__DB.iv_wd_attendance.slice(),shift:window.__DB.iv_wd_shifts.slice(),list:document.getElementById('list').innerText.replace(/\s+/g,' '),lead:document.getElementById('leadNames').innerText,join:document.getElementById('btnJoin').classList.contains('hide')}));
  chk(a1.rows.length===1&&a1.rows[0].duty==='Sukreet'&&a1.rows[0].member_id===1&&a1.rows[0].date===today&&a1.rows[0].member_name==='Aly Kotadia'&&/Extra Duty/.test(a1.list)&&/Added by Lead One/.test(a1.list),'weekday add writes an iv_wd_attendance row for today with the chosen duty, labelled Extra Duty',JSON.stringify(a1.rows));
  chk(a1.shift.length===1&&a1.shift[0].leads.join()==='Lead One'&&a1.lead==='Lead One'&&a1.join,'weekday adding the first entry puts the lead on the shift and hides Join',JSON.stringify(a1.shift));
  await p.click('.hit[data-i="0"]'); await p.click('#dutyOpts input[value="Sukreet"]'); await p.click('#pkAdd'); await p.waitForTimeout(300);
  const dp=await p.evaluate(()=>({msg:document.getElementById('pickMsg').innerText,n:window.__DB.iv_wd_attendance.length,open:!!document.querySelector('.sheet')}));
  chk(/already has Sukreet/.test(dp.msg)&&dp.n===1&&dp.open,'weekday a duplicate duty gets a friendly message and no second row',JSON.stringify(dp));
  await p.click('#dutyOpts input[value="__other"]'); await p.fill('#otherDuty','Nandi Line'); await p.waitForTimeout(100);
  chk(await p.evaluate(()=>document.getElementById('pkAdd').disabled&&/cannot do Nandi Line/.test(document.getElementById('pickMsg').innerText)),'weekday typing a cannot-do duty under Other is blocked too');
  await p.fill('#otherDuty','Door Greeter'); await p.click('#pkAdd'); await p.waitForTimeout(300);
  chk((await p.evaluate(()=>window.__DB.iv_wd_attendance.map(r=>r.duty).join('|')))==='Sukreet|Door Greeter','weekday one person can have several extra duties the same day, including a typed one');
  await p.click('[data-rm]'); await p.waitForTimeout(300);
  chk((await p.evaluate(()=>window.__DB.iv_wd_attendance.map(r=>r.duty).join('|')))==='Door Greeter'&&(await p.evaluate(()=>document.querySelectorAll('.entry').length))===1,'weekday remove deletes the row and the list follows');
  await p.evaluate(()=>{ window.__refuseDelete=true; }); await p.click('[data-rm]'); await p.waitForTimeout(300);
  chk((await p.evaluate(()=>window.__DB.iv_wd_attendance.length))===1&&/refused/.test(await p.evaluate(()=>document.querySelector('.toast').innerText)),'weekday a delete the database silently refuses is reported, not shown as done');
  await p.evaluate(()=>{ window.__refuseDelete=false; });
  await p.click('#btnClose'); await p.waitForTimeout(200);
  const c1=await p.evaluate(()=>({t:document.querySelector('.sheet').innerText.replace(/\s+/g,' '),role:document.querySelector('.sheet').getAttribute('role'),modal:document.querySelector('.sheet').getAttribute('aria-modal')}));
  chk(/Close up for today\? This submits 1 entry to Attendance\./.test(c1.t)&&/Cancel/.test(c1.t)&&/Confirm and submit/.test(c1.t)&&c1.role==='dialog'&&c1.modal==='true','weekday Close Up opens a proper dialog with the count, Cancel and Confirm and submit',c1.t);
  await p.click('#cuCancel'); await p.waitForTimeout(100);
  chk(await p.evaluate(()=>!document.querySelector('.sheet')&&!window.__DB.iv_wd_shifts[0].closed_at),'weekday Cancel closes the dialog and submits nothing');
  await p.click('#btnClose'); await p.click('#cuGo'); await p.waitForTimeout(400);
  const c2=await p.evaluate(()=>({sh:Object.assign({},window.__DB.iv_wd_shifts[0]),st:document.getElementById('closeStatus').innerText,btn:document.getElementById('btnClose').classList.contains('hide')}));
  chk(!!c2.sh.closed_at&&c2.sh.closed_by==='u1'&&c2.sh.closed_by_name==='Lead One'&&/Submitted at \d\d:\d\d by Lead One/.test(c2.st)&&!/Updated after/.test(c2.st)&&c2.btn,'weekday confirming sets closed_at and closed_by, shows Submitted at HH:MM by Name',JSON.stringify({st:c2.st,sh:c2.sh}));
  await p.waitForTimeout(30);
  await p.fill('#q','zah'); await p.waitForTimeout(500); await p.click('.hit[data-i="0"]'); await p.click('#dutyOpts input[value="Nandi"]'); await p.click('#pkAdd'); await p.waitForTimeout(500);
  const l1=await p.evaluate(()=>({n:window.__DB.iv_wd_attendance.length,st:document.getElementById('closeStatus').innerText,btn:!document.getElementById('btnClose').classList.contains('hide'),chip:/No team/.test(document.getElementById('list').innerText)}));
  chk(l1.n===2&&/Updated after close-up/.test(l1.st)&&l1.btn&&l1.chip,'weekday a late addition is allowed, flagged Updated after close-up, and Close Up is offered again',JSON.stringify(l1));
  await p.click('#btnClose'); await p.waitForTimeout(100);
  chk(/submits 2 entries/.test(await p.evaluate(()=>document.querySelector('.sheet').innerText)),'weekday the second close-up counts both entries');
  await p.click('#cuGo'); await p.waitForTimeout(400);
  chk(await p.evaluate(()=>!/Updated after/.test(document.getElementById('closeStatus').innerText)&&document.getElementById('btnClose').classList.contains('hide')),'weekday closing up again clears the late flag');
  await p.click('[data-rm]'); await p.waitForTimeout(500);
  chk(await p.evaluate(()=>/Updated after close-up/.test(document.getElementById('closeStatus').innerText)),'weekday a late removal is flagged as well');
  const yday=await p.evaluate(()=>{ const d=new Date(Date.now()-86400000*2); return d.toISOString().slice(0,10); });
  await p.evaluate(y=>{ const v=document.getElementById('viewDate'); v.value=y; v.dispatchEvent(new Event('change',{bubbles:true})); },yday); await p.waitForTimeout(400);
  const ro=await p.evaluate(()=>({ro:!document.getElementById('roBar').classList.contains('hide'),add:getComputedStyle(document.getElementById('addPanel')).display,rm:document.querySelectorAll('[data-rm]').length,close:getComputedStyle(document.getElementById('btnClose')).display,join:getComputedStyle(document.getElementById('btnJoin')).display}));
  chk(ro.ro&&ro.add==='none'&&ro.rm===0&&ro.close==='none'&&ro.join==='none','weekday another day is read-only: no search, remove, join or Close Up',JSON.stringify(ro));
  const tabs=await p.evaluate(()=>[...new Set(window.__calls.map(c=>c.t))].sort().join());
  chk(tabs==='iv_wd_attendance,iv_wd_shifts,profiles,rpc:wd_member_search','weekday only ever talks to the search function, iv_wd_* and the profiles row (never iv_members, iv_roster, iv_attendance, iv_events)',tabs);
  chk(await p.evaluate(()=>window.__calls.filter(c=>c.t==='profiles').every(c=>c.op==='select'&&c.eqs.length===1&&c.eqs[0][0]==='id'&&c.eqs[0][1]==='u1')),'weekday reads only its own profile row, by id');
  { const src=fs.readFileSync(path.join(ROOT,'weekday.html'),'utf8').replace(/<!--[\s\S]*?-->/g,''); chk(!/iv_members|iv_roster|iv_events|["'`]iv_attendance["'`]/.test(src),'weekday source never names the restricted tables'); }
  chk(p.errs.length===0,'weekday lead flow no page errors',p.errs.join(';')); await p.context().close(); }
{ const today=new Date().toISOString().slice(0,10);
  const p=await openWd(['facilitator'],{iv_wd_shifts:[]});
  chk(await p.evaluate(()=>!document.getElementById('wdOk').classList.contains('hide')),'weekday a facilitator may open it too'); await p.context().close(); }
{ /* two leads: joining keeps the other lead */
  const p0=await openWd(['wd_tl']); const today=await p0.evaluate(()=>nzTodayISO()); await p0.context().close();
  const p=await openWd(['wd_tl'],{iv_wd_shifts:[{date:today,leads:['Other Lead'],updated_at:'2026-01-01T00:00:00.000Z'}]});
  chk(await p.evaluate(()=>document.getElementById('leadNames').innerText==='Other Lead'&&!document.getElementById('btnJoin').classList.contains('hide')),'weekday the banner lists the other lead and offers Join today\'s shift');
  await p.click('#btnJoin'); await p.waitForTimeout(400);
  const j=await p.evaluate(()=>({leads:window.__DB.iv_wd_shifts[0].leads.join(),n:window.__DB.iv_wd_shifts.length,txt:document.getElementById('leadNames').innerText}));
  chk(j.leads==='Other Lead,Lead One'&&j.n===1&&j.txt==='Other Lead, Lead One','weekday Join merges into leads without dropping the other lead',JSON.stringify(j));
  chk(p.errs.length===0,'weekday join no page errors',p.errs.join(';')); await p.context().close(); }

// ── Weekday Team Lead on the Hub ──
{ const p=await open('index.html',{width:1300,height:900});
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; const M=__mk({iv_wd_attendance:[],iv_wd_shifts:[],profiles:[]}); sb=M.sb; const {DB}=M;
    const vis=id=>{ const e=document.getElementById(id); return !!e&&getComputedStyle(e).display!=='none'; };
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const asUser=pm=>{ CU={user:'x',display:'Fac',perms:pm,uid:'u',email:'f@x'}; COVER_TEAMS.clear(); applyNavVisibility(); };
    const bar=async()=>{ await wait(450); const all=[...document.querySelectorAll('#topnav .tn-b')].map(b=>b.innerText.replace(/\s+/g,' ').trim()); return all; };
    document.getElementById('app').style.display='block';
    o.rank=PERM_RANK.wd_tl; o.label=ROLE_LABELS.wd_tl;
    asUser(['team_a','wd_tl']); o.wdNav=vis('navWeekday'); o.wdAtt=vis('navWdAtt'); o.wdBar=(await bar()).some(x=>/Weekday$/.test(x)); o.wdHref=document.getElementById('navWeekday').getAttribute('href'); o.wdMgmt=!(await bar()).some(x=>/Weekday Attendance/.test(x));
    o.wdOnly=(()=>{ asUser(['wd_tl']); return document.getElementById('dashEmpty').style.display; })();
    asUser(['tl_a']); o.tlNav=vis('navWeekday'); o.tlAtt=vis('navWdAtt'); nav('wdatt'); o.tlRefused=!document.getElementById('page-wdatt').classList.contains('active');
    asUser(['team_a']); o.volNav=vis('navWeekday');
    asUser(['facilitator']); o.facNav=vis('navWeekday'); o.facAtt=vis('navWdAtt'); const fb=await bar(); o.facBar=fb.some(x=>/Management/.test(x)); o.facMenu=[...document.querySelectorAll('#topnav .tn-menu .tn-b')].some(b=>/Weekday Attendance/.test(b.innerText));
    /* roles: who may grant it, and that a role is added on top of the normal one */
    o.facGrants=grantableRoles().includes('wd_tl')&&grantablePerms().includes('wd_tl'); asUser(['director']); o.dirGrants=grantableRoles().includes('wd_tl'); asUser(['facilitator']);
    o.picker=rpGroups(grantableRoles()).map(g=>g.id).join();
    DB.profiles=[{id:'p9',display:'Vol Person',email:'v@x',perms:['team_a']}]; PROFILES=[Object.assign({},DB.profiles[0])];
    document.body.insertAdjacentHTML('beforeend','<div id="ue-p9" class="um-edit" style="display:none"></div>');
    editProfile('p9'); const cb=()=>document.querySelector('input[name="pf-perm-p9"][value="wd_tl"]');
    o.cbExists=!!cb()&&!cb().disabled&&!cb().checked; o.teamKept=document.querySelector('input[name="pf-perm-p9"][value="team_a"]').checked;
    cb().checked=true; rlSync('p9'); o.diff=document.getElementById('rl-diff-p9').innerText;
    await saveProfile('p9'); o.afterAdd=DB.profiles[0].perms.slice().sort().join();
    PROFILES=[Object.assign({},DB.profiles[0])]; document.querySelectorAll('#ue-p9').forEach(e=>e.remove()); document.body.insertAdjacentHTML('beforeend','<div id="ue-p9" class="um-edit" style="display:none"></div>'); editProfile('p9');
    o.heldChecked=cb().checked; cb().checked=false; rlSync('p9'); await saveProfile('p9'); o.afterRemove=DB.profiles[0].perms.join();
    /* invite: the extra box and the perms sent */
    fillInviteRoles(); o.invBox=vis('ufWdRow')||getComputedStyle(document.getElementById('ufWdRow')).display!=='none';
    return o; });
  chk(r.rank===9&&r.label==='Weekday Team Lead','weekday-hub role wd_tl is rank 9 labelled Weekday Team Lead',JSON.stringify([r.rank,r.label]));
  chk(r.wdNav&&!r.wdAtt&&r.wdBar&&r.wdHref==='weekday.html'&&r.wdMgmt,'weekday-hub a Weekday Team Lead sees the Weekday link (sidebar and top bar) and not Weekday Attendance',JSON.stringify(r));
  chk(r.wdOnly==='none','weekday-hub an account with only wd_tl does not get the empty dashboard message',r.wdOnly);
  chk(!r.tlNav&&!r.tlAtt&&r.tlRefused&&!r.volNav,'weekday-hub Team Lead and volunteer see neither Weekday nor Weekday Attendance, and nav refuses the page',JSON.stringify(r));
  chk(r.facNav&&r.facAtt&&r.facBar&&r.facMenu,'weekday-hub a facilitator sees Weekday and Weekday Attendance under Management',JSON.stringify(r));
  chk(r.facGrants&&r.dirGrants&&r.picker==='A,B,WD','weekday-hub a facilitator and a director may grant Weekday Team Lead; the picker offers it as its own group',JSON.stringify(r));
  chk(r.cbExists&&r.teamKept&&/Adding: Weekday Team Lead/.test(r.diff)&&!/Removing/.test(r.diff)&&r.afterAdd==='team_a,wd_tl','weekday-hub ticking Weekday Team Lead on an account adds it and keeps the normal role',JSON.stringify(r));
  chk(r.heldChecked&&r.afterRemove==='team_a','weekday-hub unticking it removes only wd_tl and keeps the normal role',JSON.stringify(r));
  chk(r.invBox,'weekday-hub the invite form offers Also make them a Weekday Team Lead');
  chk(p.errs.length===0,'weekday-hub role and nav no page errors',p.errs.join(';')); await p.context().close(); }
{ const p=await open('index.html',{width:1300,height:900});
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; const M=__mk({iv_wd_attendance:[],iv_wd_shifts:[],profiles:[]}); sb=M.sb; const {DB,log}=M; let said=[]; window.confirm=m=>{ said.push(m); return true; };
    CU={user:'x',display:'Fac',perms:['facilitator'],uid:'u',email:'f@x'}; applyNavVisibility(); document.getElementById('app').style.display='block';
    const t=todayNZ(), d=n=>addDaysISO(t,n);
    DB.iv_wd_attendance.push({id:1,date:d(-1),member_id:1,member_name:'Aly Kotadia',member_team:'A',duty:'Sukreet',added_by_name:'Lead One',created_at:d(-1)+'T02:00:00Z'},
      {id:2,date:d(-1),member_id:2,member_name:'=cmd|x',member_team:'B',duty:'+Nandi',added_by_name:'Lead One',created_at:d(-1)+'T02:05:00Z'},
      {id:3,date:d(-3),member_id:1,member_name:'Aly Kotadia',member_team:'A',duty:'Nandi',added_by_name:'Lead Two',created_at:d(-3)+'T02:00:00Z'},
      {id:4,date:d(-60),member_id:1,member_name:'Aly Kotadia',member_team:'A',duty:'Old',added_by_name:'Lead Two',created_at:d(-60)+'T02:00:00Z'});
    DB.iv_wd_shifts.push({date:d(-1),leads:['Lead One','Lead Two'],closed_at:d(-1)+'T05:00:00Z',closed_by_name:'Lead One'},{date:d(-3),leads:['Lead Two'],closed_at:null});
    nav('wdatt'); await new Promise(r=>setTimeout(r,300));
    o.range=document.getElementById('wdaFrom').value===addDaysISO(t,-30)&&document.getElementById('wdaTo').value===t;
    o.days=[...document.querySelectorAll('#wdaDays .wda-day h3')].length; o.meta=document.querySelector('#wdaDays .wda-day').innerText.replace(/\s+/g,' ');
    o.old=!/Old/.test(document.getElementById('wdaDays').innerText); o.notClosed=/Not closed up/.test(document.getElementById('wdaDays').innerText);
    o.tot=document.getElementById('wdaTotals').innerText.replace(/\s+/g,' ');
    o.csvA=csvCell('=1+1')+'|'+csvCell('+1')+'|'+csvCell('-1')+'|'+csvCell('@x')+'|'+csvCell('\tx')+'|'+csvCell('\rx')+'|'+csvCell('plain')+'|'+csvCell('a"b');
    const csv=wdaCsvText(); o.csv=csv.split('\r\n'); 
    await wdaDelete(2); o.afterDel=DB.iv_wd_attendance.filter(x=>x.id===2).length; o.said=said.length; o.audit=DB.audit_logs.some(a=>a.action==='wd-delete');
    o.rows=document.querySelectorAll('#wdaDays .wda-row').length;
    window.confirm=()=>false; await wdaDelete(1); o.kept=DB.iv_wd_attendance.some(x=>x.id===1);
    return o; });
  chk(r.range&&r.days===2&&/Leading: Lead One, Lead Two/.test(r.meta)&&/Closed up \d\d:\d\d/.test(r.meta)&&r.notClosed&&r.old,'weekday-att defaults to the last 30 days, groups by date with leads and closed-up state',JSON.stringify({range:r.range,days:r.days,meta:r.meta}));
  chk(/Aly Kotadia \(Team A\) 2/.test(r.tot)&&/=cmd\|x/.test(r.tot),'weekday-att totals by member',r.tot);
  chk(r.csvA==='"\'=1+1"|"\'+1"|"\'-1"|"\'@x"|"\'\tx"|"\'\rx"|"plain"|"a""b"','weekday-att CSV cells starting = + - @ tab or CR get a single quote prefix',JSON.stringify(r.csvA));
  chk(r.csv.length===4&&r.csv[0].startsWith('"Date"')&&r.csv.some(l=>l.indexOf('"\'=cmd|x"')>=0)&&r.csv.some(l=>l.indexOf('"\'+Nandi"')>=0)&&r.csv.every((l,i)=>i===0||l.indexOf('"Extra Duty"')>=0),'weekday-att CSV export protects names and duties and labels every row Extra Duty',r.csv.join(' / '));
  chk(r.afterDel===0&&r.said===1&&r.audit&&r.rows===2&&r.kept,'weekday-att delete asks first, removes the row, logs it, and a declined confirm keeps it',JSON.stringify(r));
  chk(p.errs.length===0,'weekday-att no page errors',p.errs.join(';')); await p.context().close(); }
{ const p=await open('index.html',{width:1300,height:900});
  await p.evaluate(`window.__mk=${MOCKDB}`);
  const r=await p.evaluate(async()=>{ const o={}; const M=__mk({iv_wd_attendance:[],iv_wd_shifts:[],profiles:[]}); sb=M.sb; const {DB}=M; const t=todayNZ();
    CU={user:'x',display:'Vol',perms:['team_a'],uid:'u',email:'v@x'}; document.getElementById('app').style.display='block';
    DB.iv_wd_attendance.push({id:1,date:addDaysISO(t,-2),member_id:7,member_name:'Me',duty:'Sukreet'},{id:2,date:addDaysISO(t,-9),member_id:7,member_name:'Me',duty:'Nandi Line'},{id:3,date:t,member_id:8,member_name:'Other',duty:'Nandi'});
    const view=v=>{ M.sb.rpc=async n=>n==='my_member_view'?v:{data:[],error:null}; };
    const el=()=>document.getElementById('pfExtra'), shown=()=>getComputedStyle(el()).display!=='none';
    view({data:{linked:true,member:{id:7,name:'Me',away:[]}},error:null}); await loadProfile(); await new Promise(r=>setTimeout(r,150)); o.linked=el().innerText; o.shown=shown();
    await wdExtraLine('mdExtra'); o.md=document.getElementById('mdExtra').innerText; o.mdShown=getComputedStyle(document.getElementById('mdExtra')).display!=='none';
    view({data:{linked:false,member:null},error:null}); await loadProfile(); await new Promise(r=>setTimeout(r,150)); o.unlinked=el().innerText;
    view({data:null,error:{message:'boom'}}); await loadProfile(); await new Promise(r=>setTimeout(r,150)); o.noview=el().innerText;
    view({data:{linked:true,member:{id:7}},error:null}); const orig=M.sb.from; M.sb.from=t=>t==='iv_wd_attendance'?{select(){return this;},eq(){return this;},order(){return Promise.resolve({data:null,error:{message:'missing table'}});}}:orig(t);
    await wdExtraLine('pfExtra'); o.err=el().innerText; o.errShown=shown();
    return o; });
  chk(/Extra duties: 2\./.test(r.linked)&&/Sukreet/.test(r.linked)&&/Nandi Line/.test(r.linked)&&!/Other/.test(r.linked)&&r.shown&&/separately/.test(r.linked),'weekday-profile My Profile shows only this volunteer\'s own extra duties, counted apart from normal totals',r.linked);
  chk(/Extra duties: 2\./.test(r.md)&&r.mdShown,'weekday-profile My Duties shows the same line',r.md);
  chk(/Extra duties: 0\./.test(r.unlinked)&&/Extra duties: 0\./.test(r.noview),'weekday-profile an unlinked account shows 0 gracefully',r.unlinked+' / '+r.noview);
  chk(r.err===''&&!r.errShown,'weekday-profile a table error shows nothing',r.err);
  chk(p.errs.length===0,'weekday-profile no page errors',p.errs.join(';')); await p.context().close(); }

// ── Volunteer Huddle: a per-event flag inside the roster data, a toggle, a frame, export, Hub note ──
const HDMOCK=`(()=>{ const store={}, audits=[], ups=[];
  const sbm={from:t=>({
    upsert:async row=>{ if(t==='iv_roster'){ ups.push(JSON.parse(JSON.stringify(row))); store[row.event_id]=JSON.parse(JSON.stringify(row.data)); } return {error:null}; },
    insert:async row=>{ if(t==='audit_logs') audits.push(row); return {error:null}; },
    select:()=>({eq:async(c,v)=>({data:store[v]?[{event_id:v,data:JSON.parse(JSON.stringify(store[v]))}]:[],error:null})})}),
    channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){}};
  return {sb:sbm,store,audits,ups}; })()`;
{ const p=await open('teama.html',{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a'])`);
  const r=await p.evaluate(`(async()=>{ const o={}, H=${HDMOCK}; sb=H.sb; DB_MISSING=false;
    const q=s=>document.querySelector('#body-roster '+s);
    nav('roster'); openFullRoster(1);
    const btn=()=>q('.btn-vh');
    o.editorBtn=!!btn()&&btn().getAttribute('aria-pressed')==='false'&&/Volunteer Huddle/.test(btn().textContent);
    o.frameOffInit=!q('.vh-frame');
    o.noFlagSafe=ROSTERS[1].huddle===undefined&&canon(ROSTERS[1]).indexOf('huddle')<0;
    await toggleHuddle(1);
    o.onPressed=btn().getAttribute('aria-pressed')==='true';
    o.payload=H.ups.length===1&&H.ups[0].data.huddle===true&&H.ups[0].event_id===1&&H.ups[0].data.assign&&Object.keys(H.ups[0].data.assign).length>0;
    o.audit=H.audits.some(a=>a.action==='huddle'&&/Friday Majlis/.test(a.detail)&&a.detail.indexOf(EVENTS[0].date)>=0&&/ON/.test(a.detail));
    o.notUnsaved=!ROSTER_UNSAVED[1];
    o.frame=!!q('.vh-frame .vh-band')&&q('.vh-h').textContent==='Volunteer Huddle'&&getComputedStyle(q('.vh-h')).textTransform==='uppercase';
    o.msg=q('.vh-s').textContent;
    o.icon=!!q('.vh-band svg.vh-ico')&&q('.vh-frame .duty')!=null;
    o.canon=canon({a:1,huddle:true})!==canon({a:1});
    o.regen=generateEventData(EVENTS[0]).huddle===true;
    const plan=buildPlan(cycleForDate(EVENTS[0].date),1); o.plan=!!plan&&plan.staged[1].huddle===true;
    await toggleHuddle(1);
    o.offPressed=btn().getAttribute('aria-pressed')==='false'&&!q('.vh-frame');
    o.offPayload=H.ups.length===2&&!('huddle' in H.ups[1].data);
    o.offAudit=H.audits.some(a=>a.action==='huddle'&&/OFF/.test(a.detail));
    openFullRoster(3); o.unbuiltBtn=!!btn();
    await toggleHuddle(3);
    o.created=!!ROSTERS[3]&&ROSTERS[3].huddle===true&&H.store[3]&&H.store[3].huddle===true;
    o.noFrameEmpty=!q('.vh-frame');
    const real=saveRoster; saveRoster=async()=>false; await toggleHuddle(3); saveRoster=real;
    o.revert=ROSTERS[3].huddle===true;
    return o; })()`);
  chk(r.editorBtn,'huddle  editors get a Volunteer Huddle toggle (aria-pressed false) on the roster page',JSON.stringify(r));
  chk(r.frameOffInit&&r.noFlagSafe,'huddle  no frame and no key when the flag was never set');
  chk(r.onPressed&&r.payload,'huddle  turning it on writes data.huddle=true in the roster save payload with the duties intact',JSON.stringify(r));
  chk(r.audit&&r.offAudit,'huddle  on and off are written to the audit log with event name and date');
  chk(r.notUnsaved&&r.canon,'huddle  read-back compare counts the flag (canon differs with it)');
  chk(r.frame&&r.icon&&r.msg==='Team A volunteers on duty: report to the REC after Nandi Kriya','huddle  the frame, uppercase heading, icon and team message render',r.msg);
  chk(r.regen&&r.plan,'huddle  the flag survives regenerating the roster');
  chk(r.offPressed&&r.offPayload,'huddle  off removes the frame and the key');
  chk(r.unbuiltBtn&&r.created&&r.noFrameEmpty,'huddle  an event with no roster row can be toggled (the row is created)');
  chk(r.revert,'huddle  a refused save leaves the previous state on screen');
  chk(p.errs.length===0,'huddle  no page errors',p.errs.join(';')); await p.context().close(); }
{ const p=await open('teama.html',{width:1300,height:950});
  await p.evaluate(`(${SEED})(['team_a'])`);
  const r=await p.evaluate(async()=>{ const o={}; ROSTERS[2].huddle=true; o.edit=IS_EDIT;
    o.volToggle=huddleToggleHTML(EVENTS[1],true)==='';
    const h=renderEventView(EVENTS[1]); o.volFrame=/class="vh-frame"/.test(h)&&/Team A volunteers on duty/.test(h)&&!/btn-vh/.test(h);
    return o; });
  chk(r.volToggle&&r.volFrame,'huddle  a non-editor gets the frame but no toggle',JSON.stringify(r));
  await p.context().close(); }
for(const [tn,vw] of [['A',1300],['B',390]]){ for(const th of ['dark','light']){
  const p=await open('team'+tn.toLowerCase()+'.html',vw===390?{width:390,height:844}:{width:vw,height:900},vw===390);
  await p.evaluate(`document.documentElement.setAttribute('data-theme','${th}')`);
  await p.evaluate(`(${SEED})(['tl_'+PAGE_TEAM.toLowerCase()])`);
  const r=await p.evaluate(async()=>{ ROSTERS[1].huddle=true; nav('roster'); openFullRoster(1); await new Promise(r=>setTimeout(r,800));
    const f=document.querySelector('#body-roster .vh-frame'), band=document.querySelector('#body-roster .vh-band'), tab=document.querySelector('#body-roster .vh-body');
    const fr=f.getBoundingClientRect(), br=band.getBoundingClientRect(), tr=tab.getBoundingClientRect();
    return {over:document.documentElement.scrollWidth-innerWidth, noOverlap:tr.top>=br.bottom-0.5, inside:fr.right<=innerWidth+0.5&&fr.left>=-0.5,
      txt:document.querySelector('#body-roster .vh-s').textContent}; });
  chk(r.over<=0&&r.noOverlap&&r.inside,'huddle  Team '+tn+' '+th+' '+vw+'px: frame fits, no horizontal scroll, band does not overlap the roster',JSON.stringify(r));
  chk(r.txt.indexOf('Team '+tn+' volunteers on duty')===0,'huddle  Team '+tn+' '+th+' names its own team',r.txt);
  chk(p.errs.length===0,'huddle  Team '+tn+' '+th+' no page errors',p.errs.join(';')); await p.context().close(); } }
// export carries the frame and message when on, and is unchanged when off
{ const p=await open('teama.html',{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a'])`);
  const r=await p.evaluate(async()=>{ const o={}; let cap=null;
    ensureH2C=async()=>{}; window.html2canvas=async el=>{ cap=el.outerHTML; return {toDataURL:()=>'data:image/png;base64,AAAA'}; };
    sb=null; selEventId=1; ROSTERS[1].huddle=true; await exportPNG(); o.on=cap;
    delete ROSTERS[1].huddle; cap=null; await exportPNG(); o.off=cap; return o; });
  chk(r.on&&/rx-vf/.test(r.on)&&/Volunteer Huddle/.test(r.on)&&/Team A volunteers on duty: report to the REC after Nandi Kriya/.test(r.on)&&/rx-title/.test(r.on),'huddle  the exported image includes the frame and message when on');
  chk(r.off&&!/rx-vf|Huddle/.test(r.off)&&/rx-title/.test(r.off),'huddle  the exported image is unchanged when off');
  chk(p.errs.length===0,'huddle  export no page errors',p.errs.join(';')); await p.context().close(); }
// Hub: duty note carried from iv_roster data.huddle
{ const p=await open('index.html',{width:1100,height:900});
  const r=await p.evaluate(async()=>{ const o={}; const t=todayNZ(), d1=addDaysISO(t,3), d2=addDaysISO(t,5);
    const rows={roster:[],iv_events:[{id:71,team:'A',date:d1,name:'Friday Majlis',confirmed:true,uniform:'Casual'},{id:72,team:'B',date:d2,name:'PBS',confirmed:true,uniform:'Casual'}],
      iv_roster:[{event_id:71,data:{assign:{door:{m:[{id:1,name:'Test Person'}],f:[]}},huddle:true}},{event_id:72,data:{assign:{door:{m:[{id:1,name:'Test Person'}],f:[]}}}}]};
    sb={from:t0=>{ const q={select(){return q;},eq(){return q;},gte(){return q;},lte(){return q;},in(){return q;},then(a,b){return Promise.resolve({data:rows[t0]||[],error:null}).then(a,b);}}; return q; }};
    dutyCache=null; const {entries}=await fetchDutyData();
    const a=entries.find(e=>e.date===d1), b2=entries.find(e=>e.date===d2);
    o.flags=a.huddle===true&&b2.huddle===false;
    o.cardOn=dutyCardHTML(a,false,0).indexOf('vh-pill')>=0&&/Volunteer Huddle/.test(dutyCardHTML(a,false,0))&&/REC after Nandi Kriya/.test(dutyCardHTML(a,false,0));
    o.cardOff=dutyCardHTML(b2,false,0).indexOf('vh-pill')<0;
    document.getElementById('mdName').value='Test Person'; await runDutySearch();
    o.list=document.querySelectorAll('#mdResults .vh-pill').length===1;
    const pill=document.querySelector('#mdResults .vh-pill'); o.bg=pill?getComputedStyle(pill).backgroundColor:'';
    return o; });
  chk(r.flags&&r.cardOn&&r.cardOff,'huddle  Hub carries data.huddle onto the duty entry and shows the note only when set',JSON.stringify(r));
  chk(r.list&&r.bg==='rgb(12, 36, 97)','huddle  My Duties shows one navy Volunteer Huddle pill',JSON.stringify(r));
  chk(p.errs.length===0,'huddle  Hub no page errors',p.errs.join(';')); await p.context().close(); }

// Huddle export: the REC chip is a parallelogram (two SVG polygon end caps; html2canvas cannot clip-path) with the text clear of the slants
{ const p=await open('teama.html',{width:1300,height:950});
  await p.evaluate(`(${SEED})(['tl_a'])`);
  const r=await p.evaluate(async()=>{ const o={};
    ensureH2C=async()=>{}; window.html2canvas=async el=>{ const c=el.querySelector('.vh-recx'), t=c&&c.querySelector('.vh-recx-t'), sv=c?[...c.querySelectorAll('svg')]:[];
      if(c){ const rg=document.createRange(); rg.selectNodeContents(t); const tr=rg.getBoundingClientRect(), br=t.getBoundingClientRect(), cr=c.getBoundingClientRect(), sl=sv.length?sv[0].getBoundingClientRect().width:0;
        o.caps=sv.length===2&&sv.every(s=>s.querySelector('polygon'))&&sl>=12;
        o.clear=tr.left-br.left>=10&&br.right-tr.right>=10&&t.scrollWidth<=t.clientWidth&&tr.height<=br.height;
        o.inside=tr.left>=cr.left+sl&&tr.right<=cr.right-sl&&Math.abs((tr.left+tr.right)/2-(cr.left+cr.right)/2)<=2; o.noClip=getComputedStyle(c).clipPath==='none'; }
      return {toDataURL:()=>'data:image/png;base64,AAAA'}; };
    sb=null; selEventId=1; ROSTERS[1].huddle=true; await exportPNG(); return o; });
  chk(r.caps&&r.clear&&r.inside&&r.noClip,'huddle  export REC chip is a parallelogram (SVG caps) with the text centred and clear of the slanted edges',JSON.stringify(r));
  chk(p.errs.length===0,'huddle  export parallelogram no page errors',p.errs.join(';')); await p.context().close(); }

await b.close(); srv.close();
console.log('\n'+'='.repeat(64)); pass.forEach(x=>console.log('  PASS  '+x)); fail.forEach(x=>console.log('  FAIL  '+x));
console.log('='.repeat(64)); console.log(pass.length+' passed, '+fail.length+' failed'); process.exit(fail.length?1:0);
})().catch(e=>{console.error('SUITE CRASHED',e&&e.stack||e);process.exit(1);});
