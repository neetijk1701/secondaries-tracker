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
  const dev=async(name,seed,device)=>{ const r=await C.setup(b,{seed, device, time: name==='phone'?'2027-06-03T10:00:00-05:00':'2027-06-01T10:00:00-05:00'}); await r.ctx.exposeFunction('__driveNode',(p,o)=>handle(name,p,o)); await r.ctx.addInitScript(()=>{ window.__DRIVE_MOCK=(p,o)=>window.__driveNode(p,{method:(o||{}).method,body:(o||{}).body}); }); await r.page.goto('http://localhost:8766/#next'); await r.page.waitForTimeout(600); await r.page.evaluate(()=>{const t=document.getElementById('tour'); if(t) t.hidden=true;}); r.name=name; return r; };
  const seed=JSON.parse(fs.readFileSync('maya-end.json','utf8'));
  const W=(p,ms)=>p.waitForTimeout(ms||500); const sync=async r=>{ await r.page.evaluate(()=>window.__syncNow && window.__syncNow()); await W(r.page,1200); }; const S=r=>C.state(r.page);
  const laptop=await dev('laptop',seed); await laptop.page.click('#sync-chip [data-act="sync-connect"]'); await W(laptop.page,1500);
  const phone=await dev('phone',null,devices['iPhone 13']); await phone.page.click('#sync-chip [data-act="sync-connect"]').catch(()=>{}); await W(phone.page,1800);
  const e=(await S(laptop)).essays.find(x=>x.text.trim() && !String(x.schoolId).startsWith('app-'));
  const typeEssay=async(r,txt)=>{ await r.page.evaluate(()=>{location.hash='schools'}); await W(r.page); await r.page.click('[data-act="open-school"][data-id="'+e.schoolId+'"]').catch(()=>{}); await W(r.page); await r.page.click('[data-act="open-essay"][data-id="'+e.id+'"]').catch(()=>{}); await W(r.page); await r.page.fill('#essay-text',txt); await W(r.page,600); };
  await typeEssay(phone,'Edited on the phone (clock two days fast).'); await sync(phone); await sync(laptop);
  await typeEssay(laptop,'Edited later on the laptop.'); await sync(laptop); await sync(phone); await sync(laptop);
  const tl=(await S(laptop)).essays.find(x=>x.id===e.id).text, tp=(await S(phone)).essays.find(x=>x.id===e.id).text;
  console.log(JSON.stringify({laptop:tl, phone:tp})); await b.close(); })();
