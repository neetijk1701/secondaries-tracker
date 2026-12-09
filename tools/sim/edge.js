// Edge situations on top of Maya's finished year.
const {chromium,devices}=require('playwright'); const C=require('./common'); const fs=require('fs');
const seed=JSON.parse(fs.readFileSync('maya-end.json','utf8')); const findings=[]; let cur='';
(async()=>{ const b=await chromium.launch();
  const note=(sev,msg)=>{ if(!findings.some(f=>f.msg===msg)) findings.push({sev,where:cur,msg}); };
  const open=async(o={})=>{ const r=await C.setup(b,{seed:o.seed||seed, viewport:o.viewport, device:o.device, time:o.time||'2026-12-16T10:00:00-06:00'}); await r.page.goto('http://localhost:8766/'+(o.hash||'')); await r.page.waitForTimeout(600); await r.page.evaluate(()=>{const t=document.getElementById('tour'); if(t) t.hidden=true;}); return r; };
  const finish=async(r)=>{ for(const x of r.issues.splice(0)) note('bug',x.kind+': '+x.msg+(x.stack?' @ '+x.stack:'')); for(const m of await C.checkPage(r.page,'')) note('bug',m.trim()); for(const m of C.checkModel(await C.state(r.page))) note('bug','data: '+m); };
  const W=(p,n)=>p.waitForTimeout(n||450);
  // a. delete an experience that an activity and a writer use
  cur='delete an experience used by an AMCAS activity'; { const r=await open({hash:'#experiences'}); const p=r.page; try{ const S=await C.state(p); const x=S.experiences.find(e=>S.acts.some(a=>a.expId===e.id)); if(!x) note('info','no experience with an activity');
    else { await p.click('[data-act="open-exp"][data-id="'+x.id+'"]'); await W(p); const del=await p.$('[data-act="ask-confirm"][data-key="del-exp:'+x.id+'"]'); if(!del) note('blocked','no delete button on experience'); else { await del.click(); await W(p); await p.click('[data-act="confirm"]'); await W(p); await p.evaluate(()=>{location.hash='primary'}); await W(p,600); } }
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  // b. delete a base that copies use
  cur='delete a base with linked copies'; { const r=await open({hash:'#essays'}); const p=r.page; try{ const S=await C.state(p); const bs=S.bases[0]; if(!bs) note('info','no base');
    else { await p.click('[data-act="open-base"][data-id="'+bs.id+'"]'); await W(p); const del=await p.$('[data-act="ask-confirm"][data-key="del-base:'+bs.id+'"]'); if(!del) note('blocked','no delete on base'); else { await del.click(); await W(p); await p.click('[data-act="confirm"]'); await W(p); await p.evaluate(()=>{location.hash='schools'}); await W(p); } }
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  // c. delete a school that has an interview and letters
  cur='delete a school with an interview and a thank-you note'; { const r=await open({hash:'#schools'}); const p=r.page; try{ const S=await C.state(p); const s=S.schools.find(x=>x.iv); if(!s) note('info','no school with interview');
    else { await p.click('[data-act="open-school"][data-id="'+s.id+'"]'); await W(p); const del=await p.$('[data-key="del-school:'+s.id+'"]'); if(!del){ await p.click('[data-act="edit-details"]').catch(()=>{}); await W(p); } const d2=await p.$('[data-key="del-school:'+s.id+'"]'); if(!d2) note('blocked','could not find delete for a school'); else { await d2.click(); await W(p); await p.click('[data-act="confirm"]'); await W(p); for(const h of ['next','cycle','essays']){ await p.evaluate(h=>{location.hash=h},h); await W(p); } } }
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  // d. lower a limit below the text and mark it ready
  cur='lower a word limit below what is written'; { const r=await open({hash:'#schools'}); const p=r.page; try{ const S=await C.state(p); const e=S.essays.find(x=>x.text.trim() && !String(x.schoolId).startsWith('app-') && !/thanks|update|loi/.test(x.family)); if(!e) note('info','no written secondary');
    else { await p.click('[data-act="open-school"][data-id="'+e.schoolId+'"]'); await W(p); await p.click('[data-act="open-essay"][data-id="'+e.id+'"]'); await W(p); await p.click('[data-act="edit-prompt"]').catch(()=>{}); await W(p); const lim=await p.$('#ep-l'); if(!lim) note('info','no limit field found'); else { await lim.fill('5'); await p.click('form[data-form="edit-prompt"] button[type=submit], form[data-form="edit-prompt"] button.primary'); await W(p); }
      await p.selectOption('#st2-'+e.id,'ready').catch(()=>{}); await W(p); const t=await p.innerText('#main'); if(!/over/i.test(t)) note('ux','essay over its new limit is not shown as over'); }
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  // e. two tabs editing the same essay
  cur='two tabs open on the same essay'; { const r=await open({hash:'#schools'}); const p1=r.page; try{ const p2=await r.ctx.newPage(); p2.on('pageerror',e=>note('bug','tab 2 pageerror: '+e.message)); await p2.goto('http://localhost:8766/#schools'); await W(p2,700);
    const lock=await p1.evaluate(()=>{const e=document.getElementById('lockout'); return e && !e.hidden;}); const lock2=await p2.evaluate(()=>{const e=document.getElementById('lockout'); return e && !e.hidden;});
    if(!lock && !lock2) note('bug','two tabs both editable: risk of overwriting'); 
    if(lock){ await p1.click('#lock-take').catch(()=>{}); await W(p1); }
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  // f. older backup, then undo
  cur='restore an older backup, then Undo restore'; { const old=JSON.parse(JSON.stringify(seed)); old.schools=old.schools.slice(0,2); old.essays=old.essays.filter(e=>old.schools.some(s=>s.id===e.schoolId)||String(e.schoolId).startsWith('app-')); fs.writeFileSync('old.json',JSON.stringify(old));
    const r=await open({hash:'#next'}); const p=r.page; try{ const n0=(await C.state(p)).schools.length; await p.setInputFiles('#restore-file','old.json'); await W(p,800); const n1=(await C.state(p)).schools.length; const u=await p.$('[data-act="undo-restore"]'); if(!u) note('bug','no Undo restore after restoring'); else { await u.click(); await W(p,600); } const n2=(await C.state(p)).schools.length; if(n1!==2||n2!==n0) note('bug','restore/undo counts '+n0+' → '+n1+' → '+n2);
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  // g. phone: every tab, look for sideways scrolling and covered buttons
  cur='phone width on every page'; { const r=await open({device:devices['iPhone 13']}); const p=r.page; try{ const S=await C.state(p);
    const pages=['#next','#schools','#cycle','#essays','#primary','#experiences','#library']; const sid=S.schools[0]&&S.schools[0].id; const eid=S.essays.find(e=>e.schoolId===sid);
    for(const h of pages){ await p.evaluate(h=>{location.hash=h},h); await W(p,500); const o=await p.evaluate(()=>({sw:document.documentElement.scrollWidth, w:innerWidth, wide:[...document.querySelectorAll('#main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2 && e.offsetParent).slice(0,3).map(e=>e.tagName+'.'+(e.className||'').toString().slice(0,30)+' '+Math.round(e.getBoundingClientRect().right))})); if(o.sw>o.w+2) note('ux','phone: '+h+' scrolls sideways ('+o.sw+' > '+o.w+'): '+o.wide.join(', ')); }
    if(sid){ await p.click('[data-act="open-school"][data-id="'+sid+'"]').catch(()=>{}); await W(p); const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); if(o>2) note('ux','phone: school page scrolls sideways by '+o+'px'); if(eid){ await p.click('[data-act="open-essay"][data-id="'+eid.id+'"]').catch(()=>{}); await W(p); const o2=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); if(o2>2) note('ux','phone: essay page scrolls sideways by '+o2+'px'); await p.screenshot({path:'phone-essay.png'}); } }
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  // h. a heavy applicant: 35 schools, typing speed
  cur='35 schools: page speed and typing lag'; { const big=JSON.parse(JSON.stringify(seed)); const lib=null; const r0=await open({hash:'#schools'}); const names=await r0.page.evaluate(()=>window.PROMPT_LIBRARY.schools.slice(0,35).map(s=>s.name)); await r0.ctx.close();
    const sd=JSON.parse(JSON.stringify(seed)); sd.prefs.stage='secondaries'; const r=await open({hash:'#schools', seed:sd}); const p=r.page; try{
    const t0=Date.now(); for(const n of names.slice(0,29)){ if(!(await p.isVisible('#pick-q').catch(()=>false))) await p.click('[data-act="toggle-add-school"]').catch(()=>{}); await W(p,150); await p.fill('#pick-q',n); await p.keyboard.press('Enter'); await W(p,120); const sb=await p.$('form[data-form="add-school"] button[type=submit]'); if(sb) await sb.click(); await W(p,150); const bk=await p.$('[data-act="back-schools"]'); if(bk) await bk.click(); await W(p,120); }
    const S=await C.state(p); const t1=Date.now(); await p.evaluate(()=>{location.hash='next'}); await W(p,100); const tr=await p.evaluate(async()=>{ const s=performance.now(); location.hash='schools'; await new Promise(r=>setTimeout(r,0)); return performance.now()-s; });
    const e=S.essays.find(x=>!String(x.schoolId).startsWith('app-')); await p.click('[data-act="open-school"][data-id="'+e.schoolId+'"]'); await W(p); await p.click('[data-act="open-essay"][data-id="'+e.id+'"]'); await W(p);
    const lag=await p.evaluate(async()=>{ const ta=document.getElementById('essay-text'); const times=[]; for(let i=0;i<40;i++){ const s=performance.now(); ta.value+='x'; ta.dispatchEvent(new Event('input',{bubbles:true})); times.push(performance.now()-s); await new Promise(r=>setTimeout(r,5)); } times.sort((a,b)=>a-b); return {median:times[20], worst:times[39]}; });
    note('info', S.schools.length+' schools, '+S.essays.length+' essays; typing handler median '+lag.median.toFixed(1)+' ms, worst '+lag.worst.toFixed(1)+' ms'); if(lag.median>30) note('ux','typing is slow with many schools ('+lag.median.toFixed(0)+' ms per keystroke)');
    const raw=await p.evaluate(()=>localStorage.getItem('secondaries-v1').length); note('info','saved data size '+(raw/1024).toFixed(0)+' KB');
    }catch(err){ note('blocked','could not: '+err.message.split('\n')[0].slice(0,160)); }
    await finish(r); await r.ctx.close(); }
  console.log(JSON.stringify(findings,null,1)); await b.close(); })();
