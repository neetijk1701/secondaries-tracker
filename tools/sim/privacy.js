// Privacy exposure matrix and quick-capture checks. Marked strings are planted in private places;
// every output path is then searched for them. Also: old-workspace migration, strength rename, frozen writer copies,
// capture -> lesson, and capture sync between two devices.
// Usage: node privacy.js [baseURL]
const {chromium}=require('playwright'); const C=require('./common'); const fs=require('fs');
const BASE=process.argv[2]||'http://localhost:8766/';
const SECRET={lesson:'ZZPRIVLESSON', exp:'ZZPRIVEXP', expLesson:'ZZPRIVEXPLESSON', cap:'ZZCAPTURE', capWhy:'ZZCAPWHY', recNote:'ZZWRITERNOTE'};
const PUBLIC={lesson:'PUBLESSONOK', exp:'PUBEXPOK'};
// An older workspace (before captures and private flags): no caps, no del, no priv fields.
const OLD=()=>({v:1, schools:[], essays:[{id:'e1', schoolId:'app-amcas', prompt:'Describe a time you received difficult feedback and what you learned from it at the hospice.', limit:1000, unit:'chars', family:'challenge', text:'', status:'todo'}], bases:[], apps:[], acts:[],
  prefs:{name:'Test Student'},
  recommenders:[{id:'r1', name:'Dr. Cole', kind:'clinical', shared:'x1', expIds:['x1','x2','x3'], together:'Hospice shifts.', notes:SECRET.recNote, xnotes:{}, itemOff:{}}],
  experiences:[
    {id:'x1', kind:'clinical', title:'Hospice volunteer', org:'Mercy Hospice', start:'2024-01', ongoing:true, hours:120, summary:'Weekly shifts at the hospice. '+PUBLIC.exp, items:[
      {id:'i1', head:'Sitting with Mr. B', text:'Sat with him at the hospice. '+PUBLIC.lesson, tags:['Steady under pressure']},
      {id:'i2', head:'Feedback from the nurse', text:'Hospice feedback about rushing. '+SECRET.lesson, tags:['Steady under pressure']}]},
    {id:'x2', kind:'clinical', title:'Clinic scribe', org:'Eastside Clinic', start:'2023-01', end:'2023-12', summary:'Scribing in a hospice-adjacent clinic. '+SECRET.exp, items:[{id:'i3', head:'A hard week', text:'Hospice referral week. '+SECRET.expLesson, tags:[]}]},
    {id:'x3', kind:'research', title:'Lab assistant', org:'Biology', start:'2022-09', summary:'PCR and gels.', items:[]},
    {id:'s1', kind:'strength', title:'Steady under pressure', summary:'I stay calm.', items:[]}]});
const findings=[]; const rows=[]; const note=m=>findings.push(m);
(async()=>{ const b=await chromium.launch(); const W=(p,ms)=>p.waitForTimeout(ms||350);
  const F={}; let n=0;
  function drive(path,opt){ const m=opt.method||'GET'; const u=new URL(path); const idm=u.pathname.match(/files\/([^/]+)$/); const id=idm&&idm[1];
    if(m==='GET'&&!id){ const q=u.searchParams.get('q')||''; return {files:Object.values(F).filter(f=>q.includes(f.name)).map(f=>({id:f.id,version:String(f.version)}))}; }
    if(m==='GET'&&id){ const f=F[id]; if(u.searchParams.get('alt')==='media') return JSON.parse(f.content); return {id:f.id,version:String(f.version)}; }
    if(m==='POST'){ const parts=opt.body.split(/--sec\w+/).filter(x=>x.includes('Content-Type')); const meta=JSON.parse(parts[0].split('\r\n\r\n')[1]); const content=parts[1].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/,''); const f={id:'f'+(++n),name:meta.name,content,version:1}; F[f.id]=f; return {id:f.id,version:'1'}; }
    if(m==='PATCH'){ const f=F[id]; f.content=opt.body; f.version++; return {id:f.id,version:String(f.version)}; } }
  const open=async(seed,mock)=>{ const r=await C.setup(b,{seed}); if(mock){ await r.ctx.exposeFunction('__driveNode',(p,o)=>drive(p,o)); await r.ctx.addInitScript(()=>{ window.__DRIVE_MOCK=(p,o)=>window.__driveNode(p,{method:(o||{}).method,body:(o||{}).body}); }); }
    else await r.ctx.addInitScript(()=>{ window.__DRIVE_MOCK=()=>Promise.reject(new Error('offline test')); });
    await r.page.goto(BASE+'#experiences'); await W(r.page,700); await r.page.evaluate(()=>{const t=document.getElementById('tour'); if(t) t.hidden=true;}); return r; };
  const L=await open(OLD(), true); const pg=L.page;
  const view=async v=>{ for(const a of ['back-writers','back-exp','back-self']){ const e=await pg.$('[data-act="'+a+'"]'); if(e){ await e.click(); await W(pg); } } await pg.click('[data-act="exp-view"][data-v="'+v+'"]'); await W(pg); };
  // migration: old workspace loads, gains caps
  { const S=await pg.evaluate(()=>window.__peek()); if(!Array.isArray(S.caps)) note('old workspace: caps collection not added'); if((S.experiences||[]).length!==4) note('old workspace: experiences changed on load'); }
  // mark privacy through the real UI
  await pg.click('[data-act="open-exp"][data-id="x1"]'); await W(pg); await pg.click('[data-act="exp-priv"][data-i="i2"]'); await W(pg);
  await pg.evaluate(()=>{location.hash='experiences'}); await W(pg); await pg.click('[data-act="back-exp"]').catch(()=>{}); await W(pg);
  await pg.click('[data-act="open-exp"][data-id="x2"]'); await W(pg); await pg.click('[data-act="exp-priv-all"]'); await W(pg); await pg.click('[data-act="back-exp"]'); await W(pg);
  // capture through the UI
  await pg.click('[data-act="cap-open"]'); await W(pg); await pg.selectOption('#cap-type','feedback'); await pg.selectOption('#cap-exp','x1'); await pg.fill('#cap-what','Nurse said I rushed the family. '+SECRET.cap+' hospice'); await pg.fill('#cap-why',SECRET.capWhy); await pg.fill('#cap-from','Charge nurse'); await pg.click('form[data-form="cap-add"] button[type="submit"]'); await W(pg);
  await pg.click('[data-act="cap-open"]'); await W(pg); await pg.fill('#cap-what','Unfiled question. '+SECRET.cap+'2'); await pg.click('form[data-form="cap-add"] button[type="submit"]'); await W(pg);
  { const t=await pg.innerText('#main'); if(!/Captured moments/.test(t)) note('capture inbox not shown'); if(!t.includes(SECRET.cap)) note('capture text not shown to its owner'); }
  // connect Drive with the mirror on, so readable docs are produced
  await pg.click('[data-act="sync-connect"]'); await W(pg,1200);
  // finalize a writer copy through the UI
  await pg.click('[data-act="exp-view"][data-v="writers"]'); await W(pg); await pg.click('[data-act="open-rec"][data-id="r1"], .list [data-id="r1"]').catch(()=>{}); await W(pg);
  const onWriter=await pg.$('[data-act="rec-final"]'); if(!onWriter) note('could not open writer view'); else { await pg.click('[data-act="rec-final"]'); await W(pg); }
  const O=await pg.evaluate(()=>window.__outputs()); const S=await pg.evaluate(()=>window.__peek());
  // UI paths: preview and copy
  let preview='', copied='';
  if(onWriter){ await pg.click('[data-act="rec-preview"]'); await W(pg); preview=await pg.innerText('#main');
    await pg.evaluate(()=>{ window.__copied=''; const w=navigator.clipboard; try{ navigator.clipboard.writeText=t=>{ window.__copied=t; return Promise.resolve(); }; }catch(e){} }); await pg.click('[data-act="rec-copy"]'); await W(pg); copied=await pg.evaluate(()=>window.__copied||''); }
  const paths={
    'Story suggestions (allStories)': O.stories.join('\n'),
    'Prompt story matches (storyMatches)': O.matches.join('\n'),
    'Letter-writer summary text (Copy)': copied || O.packets.join('\n'),
    'Letter-writer summary document / print': O.packetHtml.join('\n'),
    'Letter-writer preview on screen': preview.replace(/Private notes[\s\S]*/,''),
    'Finalized writer copy': (S.recommenders[0].sent||[]).map(c=>c.html+c.plain).join('\n'),
    'Download all as a document': O.all,
    'Writer suggestions (Suggest)': JSON.stringify(O.suggest),
    'Readable Drive docs (mirror)': O.mirror.map(d=>d.name+' '+d.body).join('\n'),
  };
  for(const [name,txt] of Object.entries(paths)){ const leaks=Object.entries(SECRET).filter(([k,v])=>txt.includes(v)).map(([k])=>k); const pub=Object.values(PUBLIC).every(v=>txt.includes(v));
    rows.push({path:name, privateLeaked:leaks, publicStillThere:pub}); if(leaks.length) note('LEAK in '+name+': '+leaks.join(', ')); }
  // by design the student's own data file and backup hold everything
  rows.push({path:'Drive data file / backup (own copy, by design)', privateLeaked:Object.entries(SECRET).filter(([k,v])=>JSON.stringify(S).includes(v)).map(([k])=>k), publicStillThere:true, note:'contains private material by design: it is the student’s own data'});
  // capture -> lesson
  await view('stories');
  const capBtn=await pg.$('[data-act="cap-lesson"]'); if(!capBtn) note('no "Turn into a lesson" button'); else { await capBtn.click(); await W(pg,500);
    const S2=await pg.evaluate(()=>window.__peek()); const it=S2.experiences.find(x=>x.id==='x1').items.find(i=>i.src); if(!it) note('capture did not become a lesson'); else { if(!it.priv) note('lesson from a capture is not private by default'); if(!(it.text||'').includes(SECRET.cap)) note('lesson lost the capture text'); }
    const c=S2.caps.find(z=>(z.lessonIds||[]).length); if(!c) note('capture not linked to its lesson');
    const t=await pg.innerText('#main'); if(!/From a feedback you captured/.test(t)) note('lesson does not show where it came from');
    const O2=await pg.evaluate(()=>window.__outputs()); if(JSON.stringify(O2).includes(SECRET.cap)) note('LEAK: lesson made from a capture appears in outputs while private'); }
  // strength rename keeps tags
  await view('self'); await pg.click('[data-act="open-exp"][data-id="s1"]'); await W(pg);
  await pg.fill('#xt-s1','Calm in a crisis'); await W(pg,500); { const S3=await pg.evaluate(()=>window.__peek()); const tags=S3.experiences.find(x=>x.id==='x1').items.find(i=>i.id==='i1').tags; if(!tags.includes('Calm in a crisis')) note('strength rename did not carry lesson tags: '+tags.join(',')); }
  // frozen copy does not change after edits
  { const S4=await pg.evaluate(()=>window.__peek()); const before=(S4.recommenders[0].sent||[])[0]; await pg.evaluate(()=>window.__edit(new Function('S',"S.recommenders[0].together='CHANGED AFTER FINALIZING'"))); await W(pg); const S5=await pg.evaluate(()=>window.__peek()); const after=(S5.recommenders[0].sent||[])[0]; if(!before) note('no finalized copy saved'); else if(before.html!==after.html) note('finalized copy changed after editing'); }
  // backup round trip keeps captures and private flags
  { const S6=await pg.evaluate(()=>window.__peek()); const R=await open(S6,false); const back=await R.page.evaluate(()=>window.__peek()); if((back.caps||[]).length!==(S6.caps||[]).length) note('captures lost on restore'); if(!back.experiences.find(x=>x.id==='x2').priv) note('private experience flag lost on restore'); await R.ctx.close(); }
  // capture made on a second device arrives with privacy intact
  { const P=await open(null,true); await P.page.click('[data-act="sync-connect"]'); await W(P.page,1200); await P.page.evaluate(()=>window.__edit(new Function('S',"S.caps.push({id:'cPhone',type:'idea',date:'2027-01-02',expId:'',what:'Phone idea ZZPHONECAP',why:'',from:'',priv:true})"))); await P.page.evaluate(()=>window.__syncNow()); await W(P.page,700);
    await pg.evaluate(()=>window.__syncNow()); await W(pg,900); const S7=await pg.evaluate(()=>window.__peek()); if(!S7.caps.some(c=>c.id==='cPhone')) note('capture from the phone did not reach the laptop'); const O3=await pg.evaluate(()=>window.__outputs()); if(JSON.stringify(O3).includes('ZZPHONECAP')) note('LEAK: synced capture shows in outputs');
    for(const x of P.issues) note('phone '+x.kind+': '+x.msg); await P.ctx.close(); }
  for(const x of L.issues) note('laptop '+x.kind+': '+x.msg); for(const m of C.checkModel(await pg.evaluate(()=>window.__peek()))) note('data: '+m);
  for(const m of await C.checkPage(pg,'end')) note(m);
  console.log(JSON.stringify({rows,findings},null,1)); await b.close(); })();
