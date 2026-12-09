// Shared helpers: invariants checked after every step.
const KEY='secondaries-v1';
const BAD_TEXT=/\bundefined\b|\bNaN\b|\[object Object\]|Infinity\b/;
function mkRng(seed){ let s=seed>>>0||1; return ()=>{ s^=s<<13; s>>>=0; s^=s>>17; s^=s<<5; s>>>=0; return s/4294967296; }; }
async function setup(browser, opts={}){
  const ctx=await browser.newContext({viewport:opts.viewport||{width:1366,height:850}, timezoneId:'America/Chicago', acceptDownloads:true, ...(opts.device||{})});
  if(opts.time) await ctx.clock.install({time:new Date(opts.time)});
  await ctx.addInitScript(([seedData,skipIntro])=>{
    window.__xss=0; window.print=()=>{}; window.open=()=>null; window.alert=()=>{}; window.confirm=()=>true; window.prompt=()=>null;
    try{ if(!sessionStorage.getItem('__init')){ sessionStorage.setItem('__init','1'); if(skipIntro){ localStorage.setItem('secondaries-intro-hide-v2','1'); localStorage.setItem('maw-exp-intro','1'); } if(seedData) localStorage.setItem('secondaries-v1', seedData); } }catch(e){}
  }, [opts.seed? JSON.stringify(opts.seed): null, opts.skipIntro!==false]);
  const page=await ctx.newPage(); const issues=[];
  page.on('pageerror', e=>issues.push({kind:'pageerror', msg:e.message, stack:(e.stack||'').split('\n').slice(0,3).join(' | ')}));
  page.on('console', m=>{ if(m.type()==='error' && !/Failed to load resource|ERR_|net::|fonts\.g|accounts\.google|gsi|apis\.google/i.test(m.text())) issues.push({kind:'console', msg:m.text().slice(0,300)}); });
  page.on('dialog', d=>d.dismiss().catch(()=>{}));
  return {ctx,page,issues};
}
async function state(page){ return page.evaluate(k=>{ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return {__unparseable:true}; } }, KEY); }
function checkModel(S){
  const out=[]; if(!S) return out; if(S.__unparseable){ out.push('saved data unparseable'); return out; }
  for(const c of ['schools','essays','bases','experiences','recommenders','apps','acts']) if(S[c]!=null && !Array.isArray(S[c])) out.push(c+' not array');
  const sids=new Set((S.schools||[]).map(s=>s.id).concat((S.apps||[]).map(a=>a.id)));
  const ids=new Set();
  for(const c of ['schools','essays','bases','experiences','recommenders','acts']) for(const r of (S[c]||[])){ if(r.id==null) out.push(c+' record without id'); else if(ids.has(c+r.id)) out.push('duplicate id in '+c+': '+r.id); ids.add(c+r.id); }
  for(const e of S.essays||[]){ if(!sids.has(e.schoolId) && !String(e.schoolId).startsWith('app-')) out.push('essay '+e.id+' points to missing school '+e.schoolId); if(typeof e.text!=='string') out.push('essay '+e.id+' text not string'); if(e.baseId && !(S.bases||[]).some(b=>b.id===e.baseId)) out.push('essay '+e.id+' linked to missing base '+e.baseId);
    for(const v of e.vers||[]) if(typeof v.text!=='string' || !(v.n>0)) out.push('essay '+e.id+' bad version '+JSON.stringify(v).slice(0,80));
    const ns=(e.vers||[]).map(v=>v.n); if(new Set(ns).size!==ns.length) out.push('essay '+e.id+' duplicate version numbers '+ns); }
  for(const a of S.acts||[]) if(a.expId && !(S.experiences||[]).some(x=>x.id===a.expId)) out.push('activity '+a.id+' points to missing experience');
  for(const r of S.recommenders||[]) for(const i of r.expIds||[]) if(!(S.experiences||[]).some(x=>x.id===i)) out.push('writer '+r.id+' picks missing experience '+i);
  for(const x of S.experiences||[]) if(x.hours!==undefined && x.hours!=='' && !(+x.hours>=0)) out.push('experience '+x.id+' bad hours '+x.hours);
  return out;
}
async function checkPage(page, where){
  const out=[];
  const r=await page.evaluate(re=>{ const t=document.body.innerText; const m=t.match(new RegExp(re)); return {bad:m? t.slice(Math.max(0,m.index-60), m.index+40).replace(/\s+/g,' '):null, xss:window.__xss, empty:!document.getElementById('main')||document.getElementById('main').innerText.trim().length<5}; }, BAD_TEXT.source).catch(e=>({err:e.message}));
  if(r.err) out.push(where+': evaluate failed '+r.err);
  if(r.bad) out.push(where+': odd text on screen: "…'+r.bad+'…"');
  if(r.xss) out.push(where+': injected HTML ran (XSS)');
  if(r.empty) out.push(where+': main view is empty');
  return out;
}
// strip volatile fields to compare before/after reload
function stable(S){ return JSON.stringify(S, (k,v)=> (k==='u'||k==='at'&&typeof v==='number'&&false)? undefined : v); }
module.exports={KEY,mkRng,setup,state,checkModel,checkPage,stable,BAD_TEXT};
