// Deterministic two-device sync races on a simulated Google Drive held in Node.
// The Drive can hold one device's request until the other device reaches a chosen point, so races repeat exactly.
// Usage: node drive_barrier.js [baseURL]   (default http://localhost:8766/)
const {chromium}=require('playwright'); const C=require('./common');
const BASE=process.argv[2]||'http://localhost:8766/';
const F={}; let n=0; const offline=new Set(); let gate=null; let fail=null; const log=[];
function defer(){ let r; const p=new Promise(x=>r=x); p.resolve=r; return p; }
async function handle(dev, path, opt){
  if(offline.has(dev)) throw new Error('Failed to fetch');
  if(fail && fail.dev===dev && fail.left>0){ fail.left--; return {__err:fail.kind}; }
  const m=opt.method||'GET'; const u=new URL(path); const idm=u.pathname.match(/files\/([^/]+)$/); const id=idm&&idm[1];
  if(m==='GET' && !id){ const q=u.searchParams.get('q')||''; return {files:Object.values(F).filter(f=>q.includes(f.name)).map(f=>({id:f.id,version:String(f.version)}))}; }
  if(m==='GET' && id){ const f=F[id]; if(u.searchParams.get('alt')==='media'){ log.push(dev+' read v'+f.version); return JSON.parse(f.content); }
    log.push(dev+' meta v'+f.version); if(gate && gate.onMeta) gate.onMeta(dev); return {id:f.id,version:String(f.version)}; }
  if(m==='POST'){ const parts=opt.body.split(/--sec\w+/).filter(x=>x.includes('Content-Type')); const meta=JSON.parse(parts[0].split('\r\n\r\n')[1]); const content=parts[1].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/,''); const f={id:'f'+(++n), name:meta.name, content, version:1}; F[f.id]=f; return {id:f.id,version:'1'}; }
  if(m==='PATCH'){ if(gate && gate.beforePatch) await gate.beforePatch(dev); const f=F[id]; f.content=opt.body; f.version++; log.push(dev+' upload -> v'+f.version); if(gate && gate.afterPatch) gate.afterPatch(dev); return {id:f.id,version:String(f.version)}; }
  throw new Error('mock: '+m+' '+path);
}
const findings=[]; const note=(sev,msg)=>findings.push({sev,msg});
const FIXTURE=()=>({schools:[],essays:[],bases:[],apps:[],acts:[],recommenders:[],prefs:{},experiences:[
  {id:'x1',kind:'clinical',title:'Hospice volunteer',org:'Mercy Hospice',start:'2024-01',ongoing:true,hours:120,summary:'Weekly shifts.',items:[{id:'i1',head:'Mr. B',text:'Sat with him on his last night.',tags:[]}]},
  {id:'x2',kind:'research',title:'Lab assistant',org:'Biology dept',start:'2023-09',summary:'PCR and gels.',items:[]},
  {id:'x3',kind:'service',title:'Food pantry',org:'Eastside',start:'2022-05',summary:'Saturday mornings.',items:[]}]});
(async()=>{ const b=await chromium.launch(); const W=(p,ms)=>p.waitForTimeout(ms||400);
  const dev=async(name,seed)=>{ const r=await C.setup(b,{seed}); await r.ctx.exposeFunction('__driveNode',(p,o)=>handle(name,p,o));
    await r.ctx.addInitScript(()=>{ window.__DRIVE_MOCK=async(p,o)=>{ const x=await window.__driveNode(p,{method:(o||{}).method,body:(o||{}).body}); if(x && x.__err==='auth') throw Object.assign(new Error('auth'),{auth:true}); if(x && x.__err==='500') throw Object.assign(new Error('Google Drive said: Backend Error'),{status:500}); return x; }; });
    await r.page.goto(BASE+'#experiences'); await W(r.page,700); await r.page.evaluate(()=>{const t=document.getElementById('tour'); if(t) t.hidden=true;}); r.name=name; return r; };
  const edit=(r,src)=>r.page.evaluate(s=>window.__edit(new Function('S',s)), src);
  const sync=async r=>{ await r.page.evaluate(()=>window.__syncNow()); await W(r.page,300); };
  const peek=r=>r.page.evaluate(()=>window.__peek());
  const chip=r=>r.page.innerText('#sync-chip').catch(()=>'?');
  const settle=async(L,P)=>{ for(const r of [L,P,L,P]) await sync(r); };
  const fresh=async()=>{ for(const k in F) delete F[k]; gate=null; fail=null; offline.clear(); log.length=0;
    const L=await dev('laptop',FIXTURE()); await L.page.click('[data-act="sync-connect"]'); await W(L.page,900);
    const P=await dev('phone',null); await P.page.click('[data-act="sync-connect"]'); await W(P.page,900); await settle(L,P);
    const a=await peek(L), z=await peek(P); if((z.experiences||[]).length!==3) note('setup','phone did not receive the fixture: '+(z.experiences||[]).length);
    return {L,P}; };
  // Both devices read the same Drive version, then both upload: laptop first, phone overwrites it.
  const race=async(L,P)=>{ const phoneMeta=defer(), laptopDone=defer(); let armed=true;
    gate={ onMeta:d=>{ if(armed && d==='phone') phoneMeta.resolve(); },
      beforePatch:async d=>{ if(!armed) return; if(d==='laptop') await phoneMeta; if(d==='phone') await laptopDone; },
      afterPatch:d=>{ if(armed && d==='laptop') laptopDone.resolve(); if(armed && d==='phone') armed=false; } };
    const p1=L.page.evaluate(()=>window.__syncNow()); await W(L.page,150); const p2=P.page.evaluate(()=>window.__syncNow()); await Promise.all([p1,p2]); gate=null; await W(L.page,500); };
  const close=async o=>{ for(const r of [o.L,o.P]){ for(const x of r.issues.splice(0)) note('bug',r.name+' '+x.kind+': '+x.msg); for(const m of C.checkModel(await peek(r))) note('bug',r.name+' data: '+m); await r.ctx.close(); } };
  const has=(S,t)=>JSON.stringify(S).includes(t);
  const results=[]; const check=(name,ok,detail)=>{ results.push({name,ok,detail}); if(!ok) note('bug',name+': '+detail); };

  // 1. race on the same record
  { const o=await fresh(); const {L,P}=o;
    await edit(L,"S.experiences.find(x=>x.id==='x2').summary='LAPTOP summary of the lab.'"); await edit(P,"S.experiences.find(x=>x.id==='x2').summary='PHONE summary of the lab.'");
    await race(L,P); const mid=log.slice(-6).join(' | '); await settle(L,P);
    const a=await peek(L), z=await peek(P);
    check('same-record race: both texts kept somewhere', has(a,'LAPTOP summary')&&has(a,'PHONE summary')&&has(z,'LAPTOP summary')&&has(z,'PHONE summary'), 'drive log '+mid);
    const xa=a.experiences.find(x=>x.id==='x2'), xz=z.experiences.find(x=>x.id==='x2');
    check('same-record race: devices agree', xa.summary===xz.summary && JSON.stringify(xa.alt&&xa.alt.data.summary)===JSON.stringify(xz.alt&&xz.alt.data.summary), xa.summary+' / '+xz.summary);
    check('same-record race: other copy shown to student', !!xa.alt, 'no conflict copy');
    await close(o); }
  // 2. race on different records
  { const o=await fresh(); const {L,P}=o;
    await edit(L,"S.experiences.find(x=>x.id==='x1').items.push({id:'i2',head:'Family call',text:'LAPTOP lesson about calling the daughter.',tags:[]})"); await edit(P,"S.experiences.find(x=>x.id==='x3').summary='PHONE pantry summary.'");
    await race(L,P); await settle(L,P); const a=await peek(L), z=await peek(P);
    check('different-record race: both edits on both devices', has(a,'LAPTOP lesson')&&has(a,'PHONE pantry')&&has(z,'LAPTOP lesson')&&has(z,'PHONE pantry'), '');
    check('different-record race: no false conflict', !a.experiences.some(x=>x.alt) && !z.experiences.some(x=>x.alt), 'conflict copy where none was needed');
    await close(o); }
  // 3. two lessons added to one experience on different devices (offline)
  { const o=await fresh(); const {L,P}=o; offline.add('laptop'); offline.add('phone');
    await edit(L,"S.experiences.find(x=>x.id==='x1').items.push({id:'iL',head:'Laptop lesson',text:'LAPTOP lesson text.',tags:[]})");
    await W(L.page,50); await edit(P,"S.experiences.find(x=>x.id==='x1').items.push({id:'iP',head:'Phone lesson',text:'PHONE lesson text.',tags:[]})");
    offline.clear(); await settle(L,P); const a=await peek(L), z=await peek(P); const xa=a.experiences.find(x=>x.id==='x1'), xz=z.experiences.find(x=>x.id==='x1');
    const ids=x=>x.items.map(i=>i.id).sort().join(',');
    check('lessons on two devices: both lessons in the experience', ids(xa)==='i1,iL,iP' && ids(xz)==='i1,iL,iP', ids(xa)+' / '+ids(xz));
    check('lessons on two devices: no needless conflict note', !xa.alt && !xz.alt, 'alt kept');
    await close(o); }
  // 4. same lesson edited on both devices
  { const o=await fresh(); const {L,P}=o; offline.add('laptop'); offline.add('phone');
    await edit(L,"S.experiences.find(x=>x.id==='x1').items[0].text='LAPTOP rewrite of Mr. B.'"); await W(L.page,50); await edit(P,"S.experiences.find(x=>x.id==='x1').items[0].text='PHONE rewrite of Mr. B.'");
    offline.clear(); await settle(L,P); const a=await peek(L), z=await peek(P);
    check('same lesson on two devices: both kept and conflict shown', has(a,'LAPTOP rewrite')&&has(a,'PHONE rewrite')&&!!a.experiences.find(x=>x.id==='x1').alt, '');
    await close(o); }
  // 5. delete on one device, edit on the other
  for(const order of ['delete-then-edit','edit-then-delete']){ const o=await fresh(); const {L,P}=o; offline.add('laptop'); offline.add('phone');
    const del=()=>edit(L,"S.experiences=S.experiences.filter(x=>x.id!=='x3')"), ed=()=>edit(P,"S.experiences.find(x=>x.id==='x3').summary='PHONE edit after/before delete.'");
    if(order==='delete-then-edit'){ await del(); await W(L.page,30); await ed(); } else { await ed(); await W(P.page,30); await del(); }
    offline.clear(); await settle(L,P); const a=await peek(L), z=await peek(P); const ka=a.experiences.some(x=>x.id==='x3'), kz=z.experiences.some(x=>x.id==='x3');
    results.push({name:'delete vs edit ('+order+')', ok:ka===kz, detail:'kept on laptop '+ka+', on phone '+kz});
    if(ka!==kz) note('bug','delete vs edit ('+order+'): devices disagree');
    await close(o); }
  // 6. network failure during upload, then retry
  { const o=await fresh(); const {L,P}=o; await edit(L,"S.experiences.find(x=>x.id==='x2').summary='LAPTOP after outage.'"); fail={dev:'laptop',left:1,kind:'500'};
    await sync(L); const c1=await chip(L); await sync(L); const c2=await chip(L); await settle(L,P); const z=await peek(P);
    check('upload failure: status is not "saved" while failing', !/saved|synced|up to date/i.test(c1) || /error|couldn|retry|problem/i.test(c1), 'chip said: '+c1);
    check('upload failure: retry delivers the edit', has(z,'LAPTOP after outage'), 'chip after retry: '+c2);
    await close(o); }
  // 7. token expiry: pauses, keeps the edit locally, delivers after resume
  { const o=await fresh(); const {L,P}=o; await edit(L,"S.experiences.find(x=>x.id==='x2').summary='LAPTOP during expiry.'"); fail={dev:'laptop',left:1,kind:'auth'};
    await sync(L); const c1=await chip(L); const a=await peek(L); check('token expiry: edit kept locally', has(a,'LAPTOP during expiry'), '');
    check('token expiry: status shows it needs attention', !/^\s*(saved|synced)/i.test(c1), 'chip said: '+c1);
    await L.page.click('#sync-chip [data-act="sync-resume"], #sync-chip button').catch(()=>{}); await W(L.page,600); await settle(L,P); const z=await peek(P);
    check('token expiry: delivered after reconnect', has(z,'LAPTOP during expiry'), 'chip: '+await chip(L));
    await close(o); }
  console.log(JSON.stringify({results,findings},null,1)); await b.close(); })();
