// Quick capture on a phone, the brief's acceptance stories, and keyboard-only capture.
// Usage: node capture.js [baseURL]
const {chromium,devices}=require('playwright'); const C=require('./common');
const BASE=process.argv[2]||'http://localhost:8766/';
const FIX=()=>({schools:[],essays:[],bases:[],apps:[],acts:[],prefs:{stage:'log',name:'Test Student'},recommenders:[{id:'r1',name:'Dr. Lee',kind:'research',shared:'x1',expIds:['x1'],xnotes:{},itemOff:{}}],
  experiences:[{id:'x1',kind:'research',title:'Protein lab',org:'Biology',start:'2025-09',ongoing:true,summary:'Western blots for a signalling project.',items:[{id:'i1',head:'Reading the literature first',text:'PUBLICREFLECTION before I touched a pipette.',tags:[]}]},
    {id:'w1',kind:'weakness',title:'Asking for help too late',summary:'WEAKNESSTEXT I sit on problems.',items:[]}]});
const found=[]; const note=m=>found.push(m); const W=(p,ms)=>p.waitForTimeout(ms||300);
(async()=>{ const b=await chromium.launch();
  // 1. phone: capture three moments over months, then combine into one lesson
  { const r=await C.setup(b,{seed:FIX(), device:devices['iPhone 13']}); const p=r.page; await p.goto(BASE+'#experiences'); await W(p,800); await p.evaluate(()=>{const t=document.getElementById('tour'); if(t) t.hidden=true;});
    const t0=Date.now();
    await p.click('[data-act="cap-open"]'); await W(p); const focused=await p.evaluate(()=>document.activeElement&&document.activeElement.id); if(focused!=='cap-what') note('phone: capture form does not focus "What happened?" (focus on '+focused+')');
    await p.fill('#cap-what','The blot failed again, third week running.'); await p.selectOption('#cap-exp','x1'); await p.click('form[data-form="cap-add"] button[type="submit"]'); await W(p);
    const secs=(Date.now()-t0)/1000;
    const wide=await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1); if(wide) note('phone: page scrolls sideways with the capture list');
    // feedback later, then the fix
    await p.click('[data-act="cap-open"]'); await W(p); await p.selectOption('#cap-type','feedback'); await W(p,150); if(await p.isHidden('#cap-from')) note('feedback fields stay hidden after choosing Feedback');
    await p.fill('#cap-what','Mentor said I spend too long troubleshooting before asking.'); await p.selectOption('#cap-exp','x1'); await p.selectOption('#cap-self','w1').catch(()=>note('no link to an area for growth in feedback'));
    await p.fill('#cap-next','Bring blockers to the weekly meeting. Not sure I agree yet.'); await p.click('form[data-form="cap-add"] button[type="submit"]'); await W(p);
    await p.click('[data-act="cap-open"]'); await W(p); await p.fill('#cap-what','Asked on day two this time; the antibody lot was bad. Saved a week.'); await p.selectOption('#cap-exp','x1'); await p.click('form[data-form="cap-add"] button[type="submit"]'); await W(p);
    let S=await p.evaluate(()=>JSON.parse(localStorage.getItem('secondaries-v1'))); if((S.caps||[]).length!==3) note('expected 3 captures, have '+(S.caps||[]).length); if(S.caps.some(c=>!c.priv)) note('a capture is not private by default');
    await p.click('[data-act="open-exp"][data-id="x1"]:visible'); await W(p);
    const boxes=await p.$$('.cap-sel'); if(boxes.length!==3) note('experience page shows '+boxes.length+' captures to select, expected 3');
    for(const c of S.caps){ await p.check('.cap-sel[value="'+c.id+'"]'); await W(p,150); }
    const mk=await p.$('[data-act="cap-lesson-sel"]'); if(!mk) note('no "Make one lesson" button after selecting'); else { await mk.click(); await W(p,500); }
    await p.fill('[id^="xih-"]:not(#xih-i1)','Ask sooner when a method stalls'); await W(p,400);
    S=await p.evaluate(()=>JSON.parse(localStorage.getItem('secondaries-v1'))); const it=S.experiences[0].items.find(i=>i.src);
    if(!it) note('combined lesson not created'); else { if(!it.priv) note('combined lesson not private'); if((it.src.caps||[]).length!==3) note('lesson links to '+(it.src.caps||[]).length+' captures'); if(S.caps.some(c=>!(c.lessonIds||[]).includes(it.id))) note('a capture is not linked back'); }
    // originals still accessible privately; not in the writer summary
    const t=await p.innerText('#main'); if(!/From 3 moments you captured/.test(t)) note('lesson does not say where it came from');
    const pk=await p.evaluate(()=>window.__outputs? null : null);
    // writer summary excludes the private lesson; finalize, then make the public lesson private: the finalized copy must not change
    await p.click('[data-act="back-exp"]'); await W(p); await p.click('[data-act="exp-view"][data-v="writers"]'); await W(p); await p.click('[data-act="open-rec"][data-id="r1"]').catch(async()=>{ await p.click('.list button'); }); await W(p);
    await p.click('[data-act="rec-preview"]'); await W(p); let pv=await p.innerText('#main'); if(pv.includes('antibody')) note('private combined lesson is in the writer preview'); if(!pv.includes('PUBLICREFLECTION')) note('public lesson missing from writer preview');
    if(pv.includes('WEAKNESSTEXT')) note('weakness text in writer preview without being picked');
    await p.click('[data-act="rec-final"]'); await W(p); S=await p.evaluate(()=>JSON.parse(localStorage.getItem('secondaries-v1'))); const fin=S.recommenders[0].sent[0];
    await p.click('[data-act="back-writers"]'); await W(p); await p.click('[data-act="exp-view"][data-v="stories"]'); await W(p); await p.click('[data-act="open-exp"][data-id="x1"]:visible'); await W(p); await p.click('[data-act="exp-priv"][data-i="i1"]'); await W(p);
    const toastTxt=await p.innerText('#toast').catch(()=>''); if(!/finalized writer cop/.test(toastTxt)) note('no warning that a finalized copy still includes the now-private lesson: "'+toastTxt+'"'); if(!/aren’t recalled/.test(toastTxt)) note('no warning that sent copies are not recalled');
    S=await p.evaluate(()=>JSON.parse(localStorage.getItem('secondaries-v1'))); if(S.recommenders[0].sent[0].html!==fin.html) note('finalized copy changed after marking a lesson private');
    await p.click('[data-act="back-exp"]'); await W(p); await p.click('[data-act="exp-view"][data-v="writers"]'); await W(p); await p.click('[data-act="open-rec"][data-id="r1"]').catch(()=>{}); await W(p);
    pv=await p.innerText('#main'); const draft=pv.split(/copies for/i)[0]; if(draft.includes('PUBLICREFLECTION')){ const S9=await p.evaluate(()=>JSON.parse(localStorage.getItem('secondaries-v1'))); note('new draft still includes the lesson after it was made private: items '+JSON.stringify(S9.experiences[0].items.map(i=>[i.id,i.priv]))+' ctx: '+draft.slice(Math.max(0,draft.indexOf('PUBLICREFLECTION')-200), draft.indexOf('PUBLICREFLECTION')+30)); }
    await p.click('[data-act="rec-sent-shared"]'); await W(p); S=await p.evaluate(()=>JSON.parse(localStorage.getItem('secondaries-v1'))); if(!S.recommenders[0].sent[0].shared) note('Mark as shared did not record a date');
    found.push({info:'phone: first capture took '+secs.toFixed(1)+' s of scripted time (not a human measurement)'});
    for(const x of r.issues) note('phone '+x.kind+': '+x.msg); for(const m of C.checkModel(S)) note('data: '+m); for(const m of await C.checkPage(p,'phone end')) note(m); await r.ctx.close(); }
  // 2. keyboard only: open capture, type, submit
  { const r=await C.setup(b,{seed:FIX()}); const p=r.page; await p.goto(BASE+'#experiences'); await W(p,800); await p.evaluate(()=>{const t=document.getElementById('tour'); if(t) t.hidden=true;});
    await p.focus('[data-act="cap-open"]'); await p.keyboard.press('Enter'); await W(p); await p.keyboard.type('Keyboard capture.');
    let ok=false; for(let i=0;i<14;i++){ await p.keyboard.press('Tab'); const a=await p.evaluate(()=>document.activeElement&&(document.activeElement.textContent||'').trim()); if(a==='Save capture'){ await p.keyboard.press('Enter'); ok=true; break; } }
    await W(p); const S=await p.evaluate(()=>JSON.parse(localStorage.getItem('secondaries-v1'))); if(!ok || !(S.caps||[]).some(c=>c.what==='Keyboard capture.')) note('keyboard-only capture failed');
    const labels=await p.evaluate(()=>[...document.querySelectorAll('button,select,input,textarea')].filter(e=>e.offsetParent && !(e.textContent||'').trim() && !e.getAttribute('aria-label') && !(e.labels&&e.labels.length) && !e.placeholder && e.type!=='hidden').map(e=>e.outerHTML.slice(0,80)));
    if(labels.length) note('controls without a label: '+labels.slice(0,4).join(' | '));
    for(const x of r.issues) note('desktop '+x.kind+': '+x.msg); await r.ctx.close(); }
  // 3. sample data stays separate: captures from the sample never sync and don't survive starting fresh
  console.log(JSON.stringify(found,null,1)); await b.close(); })();
