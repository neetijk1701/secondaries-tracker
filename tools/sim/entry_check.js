// What a brand-new visitor sees when arriving from the guide at /#experiences versus /.
const {chromium}=require('playwright'); const BASE=process.argv[2]||'http://localhost:8766/';
(async()=>{ const b=await chromium.launch(); const out={};
  for(const h of ['', '#experiences']){ const ctx=await b.newContext({viewport:{width:390,height:844}}); const p=await ctx.newPage(); await p.goto(BASE+h); await p.waitForTimeout(900);
    out[h||'/']={hash:await p.evaluate(()=>location.hash), visible:(await p.evaluate(()=>{ const t=document.getElementById('tour'); const s=[...document.querySelectorAll('dialog[open], #tour:not([hidden]), .stage-opt')].map(e=>(e.innerText||'').slice(0,200)); return s; })), main:(await p.innerText('#main')).slice(0,300)}; await ctx.close(); }
  console.log(JSON.stringify(out,null,1)); await b.close(); })();
