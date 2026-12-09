// Laptop + phone sharing one simulated Google Drive. The Drive lives in Node; both browsers talk to it.
const {chromium,devices}=require('playwright'); const C=require('./common'); const fs=require('fs');
const F={}; let n=0; const offline=new Set();
function handle(dev, path, opt){
  if(offline.has(dev)) throw new Error('Failed to fetch');
  const m=opt.method||'GET'; const u=new URL(path); const idm=u.pathname.match(/files\/([^/]+)$/); const id=idm&&idm[1];
  if(m==='GET' && !id){ const q=u.searchParams.get('q')||''; return {files:Object.values(F).filter(f=>q.includes(f.name)).map(f=>({id:f.id,version:String(f.version),modifiedTime:f.mt}))}; }
  if(m==='GET' && id){ const f=F[id]; if(!f) throw Object.assign(new Error('Google Drive said: File not found'),{status:404}); if(u.searchParams.get('alt')==='media') return JSON.parse(f.content); return {id:f.id,version:String(f.version),modifiedTime:f.mt}; }
  if(m==='POST'){ const parts=opt.body.split(/--sec\w+/).filter(x=>x.includes('Content-Type')); const meta=JSON.parse(parts[0].split('\r\n\r\n')[1]); const content=parts[1].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/,''); const f={id:'f'+(++n), name:meta.name, content, version:1, mt:new Date().toISOString()}; F[f.id]=f; return {id:f.id,version:'1'}; }
  if(m==='PATCH'){ const f=F[id]; f.content=opt.body; f.version++; f.mt=new Date().toISOString(); return {id:f.id,version:String(f.version)}; }
  throw new Error('mock: '+m+' '+path);
}
const findings=[]; const note=(sev,msg)=>{ if(!findings.some(f=>f.msg===msg)) findings.push({sev,msg}); };
(async()=>{ const b=await chromium.launch();
  const dev=async(name,seed,device)=>{ const r=await C.setup(b,{seed, device, time:'2027-06-01T10:00:00-05:00'}); await r.ctx.exposeFunction('__driveNode',(p,o)=>handle(name,p,o)); await r.ctx.addInitScript(()=>{ window.__DRIVE_MOCK=(p,o)=>window.__driveNode(p,{method:(o||{}).method,body:(o||{}).body}); }); await r.page.goto('http://localhost:8766/#next'); await r.page.waitForTimeout(600); await r.page.evaluate(()=>{const t=document.getElementById('tour'); if(t) t.hidden=true;}); r.name=name; return r; };
  const seed=JSON.parse(fs.readFileSync('maya-end.json','utf8'));
  const W=(p,ms)=>p.waitForTimeout(ms||500);
  const sync=async r=>{ await r.page.evaluate(()=>window.__syncNow && window.__syncNow()); await W(r.page,1200); };
  const S=r=>C.state(r.page);
  const laptop=await dev('laptop',seed); await laptop.page.click('#sync-chip [data-act="sync-connect"]'); await W(laptop.page,1500);
  const phone=await dev('phone',null,devices['iPhone 13']); await phone.page.click('#sync-chip [data-act="sync-connect"]').catch(async()=>{ await phone.page.click('[data-act="sync-connect"]'); }); await W(phone.page,1800);
  { const a=await S(laptop), z=await S(phone); if((z.schools||[]).length!==(a.schools||[]).length || (z.experiences||[]).length!==(a.experiences||[]).length) note('bug','phone did not receive the laptop data: '+(z.schools||[]).length+' schools vs '+(a.schools||[]).length); }
  // both edit offline
  offline.add('laptop'); offline.add('phone');
  const A0=await S(laptop); const e=A0.essays.find(x=>x.text.trim() && !String(x.schoolId).startsWith('app-')); const act=A0.acts[0]; const sch=A0.schools[0];
  const edit=async(r,fn,arg)=>{ await r.page.evaluate(fn,arg); await W(r.page,400); };
  // drive the real UI for the essay; for activity/notes, change via the same bindings the UI uses
  const typeEssay=async(r,txt,freeze)=>{ await r.page.evaluate(()=>{location.hash='schools'}); await W(r.page); await r.page.click('[data-act="open-school"][data-id="'+e.schoolId+'"]').catch(()=>{}); await W(r.page); await r.page.click('[data-act="open-essay"][data-id="'+e.id+'"]').catch(()=>{}); await W(r.page); await r.page.fill('#essay-text',txt); await W(r.page,500); if(freeze){ await r.page.click('[data-act="ver-done"]'); await W(r.page); await r.page.fill('#ver-note',freeze); await r.page.click('[data-act="ver-save"]'); await W(r.page); await r.page.fill('#essay-text',txt+' (more after freezing)'); await W(r.page,500); } };
  await typeEssay(laptop,'LAPTOP version of the essay.','Laptop draft done');
  await typeEssay(phone,'PHONE version of the essay.','Phone draft done');
  for(const r of [laptop,phone]){ const x=(await S(r)).essays.find(q=>q.id===e.id); console.error(r.name,'local essay:',JSON.stringify(x.text).slice(0,60),'vers',(x.vers||[]).map(v=>v.note), 'hash', await r.page.evaluate(()=>location.hash), 'lock', await r.page.evaluate(()=>!document.getElementById('lockout').hidden), 'sync', await r.page.innerText('#sync-chip').catch(()=>'?')); }
  console.error('essay school', e.schoolId, 'family', e.family);
  const typeAct=async(r,txt)=>{ await r.page.evaluate(()=>{location.hash='primary'}); await W(r.page); await r.page.click('[data-act="act-open"][data-id="'+act.id+'"]').catch(()=>{}); await W(r.page); await r.page.fill('#ax-'+act.id, txt); await W(r.page,500); };
  if(act){ await typeAct(laptop,'LAPTOP activity description: what I did at hospice.'); await typeAct(phone,'PHONE activity description: a different draft.'); }
  const typeNotes=async(r,txt)=>{ await r.page.evaluate(()=>{location.hash='schools'}); await W(r.page); await r.page.click('[data-act="open-school"][data-id="'+sch.id+'"]'); await W(r.page); const nb=await r.page.$('#cy-notes-'+sch.id); if(nb){ await r.page.fill('#cy-notes-'+sch.id, txt); await W(r.page,500); return true; } return false; };
  const hasNotes=await typeNotes(laptop,'LAPTOP interview notes'); if(hasNotes) await typeNotes(phone,'PHONE interview notes');
  offline.clear(); for(const r of [laptop,phone,laptop,phone]){ await sync(r); const x=(await S(r)).essays.find(q=>q.id===e.id); console.error('after sync',r.name,JSON.stringify(x.text).slice(0,60),'prev',(x.prev||[]).length,'sync',await r.page.innerText('#sync-chip').catch(()=>'?')); }
  const A=await S(laptop), Z=await S(phone);
  const ea=A.essays.find(x=>x.id===e.id), ez=Z.essays.find(x=>x.id===e.id);
  const all=JSON.stringify(A);
  if(ea.text!==ez.text) note('bug','devices disagree on the essay after syncing');
  for(const t of ['LAPTOP version of the essay.','PHONE version of the essay.']) if(!all.includes(t)) note('bug','essay text lost after a two-device conflict: "'+t+'"');
  const labels=(ea.vers||[]).map(v=>v.note); for(const t of ['Laptop draft done','Phone draft done']) if(!labels.some(l=>(l||'').startsWith(t))) note('bug','a version marked done on one device was lost in the merge: "'+t+'" (versions now: '+labels.join(', ')+')');
  if(act){ for(const t of ['LAPTOP activity description','PHONE activity description']) if(!all.includes(t)) note('bug','activity description lost after editing on both devices: "'+t+'…"'); }
  if(hasNotes){ for(const t of ['LAPTOP interview notes','PHONE interview notes']) if(!all.includes(t)) note('bug','school notes lost after editing on both devices: "'+t+'"'); }
  // the student must be able to see and choose: open the activity and the school on the laptop
  await laptop.page.evaluate(()=>{location.hash='primary'}); await W(laptop.page); if(!(await laptop.page.$('#ax-'+act.id))){ await laptop.page.click('[data-act="act-open"][data-id="'+act.id+'"]').catch(()=>{}); await W(laptop.page); }
  const t1=await laptop.page.innerText('#main'); if(!/edited on two devices/.test(t1)) note('bug','activity conflict kept but not shown to the student');
  else { await laptop.page.click('[data-act="alt-use"][data-c="acts"][data-id="'+act.id+'"]'); await W(laptop.page); const a2=(await S(laptop)).acts.find(q=>q.id===act.id); console.error('after Use other: desc=',a2.desc.slice(0,30),'alt=',a2.alt&&a2.alt.data.desc.slice(0,30)); }
  await laptop.page.evaluate(()=>{location.hash='schools'}); await W(laptop.page); await laptop.page.click('[data-act="open-school"][data-id="'+sch.id+'"]'); await W(laptop.page); if(!/edited on two devices/.test(await laptop.page.innerText('#main'))) note('bug','school conflict kept but not shown to the student');
  const ev=(await S(laptop)).essays.find(q=>q.id===e.id); console.error('versions now:', (ev.vers||[]).map(v=>'v'+v.n+' '+v.note).join(' | '));
  for(const r of [laptop,phone]){ for(const x of r.issues.splice(0)) note('bug',r.name+' '+x.kind+': '+x.msg); for(const m of C.checkModel(await S(r))) note('bug',r.name+' data: '+m); }
  console.log(JSON.stringify(findings,null,1)); await b.close(); })();
