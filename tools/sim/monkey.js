// Randomized student: clicks, types, picks, navigates, reloads. Seeded so any failure can be replayed.
const {chromium}=require('playwright'); const C=require('./common');
const seed=+(process.argv[2]||1), steps=+(process.argv[3]||400), start=process.argv[4]||'sample';
const STRS=['Hospice volunteer','I want to be a physician because… “caring” matters — 100%','<img src=x onerror="window.__xss=1">','</textarea><b>x</b>','   ','😀 émigré naïve Ünïcode','a'.repeat(6000),'Line one\n\nLine two\n\n\nLine three','-5','0','1e9','2026-13-45','WashU','UTSW','TCOM','Mount Sinai','Penn','12','6.5','\t tabs\tand  double  spaces …'];
const SKIP=/^(sync-connect|rec-print|mirror-on|mirror-now|mirror-fix|restore|exp-file|dl-unreadable)$/;
(async()=>{
  const b=await chromium.launch(); const rnd=C.mkRng(seed); const pick=a=>a[Math.floor(rnd()*a.length)];
  const {page,issues}=await C.setup(b,{});
  const found=[]; const log=[]; const note=(m)=>{ if(!found.some(f=>f.msg===m)) found.push({msg:m, step:log.length, trail:log.slice(-6)}); };
  await page.goto('http://localhost:8766/'); await page.waitForTimeout(500);
  if(start==='sample'){ await page.click('[data-act="try-examples"]').catch(()=>{}); await page.waitForTimeout(400); }
  for(let i=0;i<steps;i++){
    const r=rnd(); let did='';
    try{
      const ov=await page.evaluate(()=>['gt','tour'].filter(id=>{const e=document.getElementById(id);return e&&!e.hidden;}));
      if(ov.length){ // a guide or tour card is up: use it like a person would
        const btns=await page.$$('#'+ov[0]+' button'); const v=[]; for(const e of btns) if(await e.isVisible()) v.push(e);
        if(v.length && rnd()<0.85){ const e=pick(v); did='['+ov[0]+'] '+((await e.innerText())||'').slice(0,25).replace(/\s+/g,' '); await e.click({timeout:1500}); } else { did='['+ov[0]+'] Escape'; await page.keyboard.press('Escape'); }
        log.push(did); await page.waitForTimeout(80); for(const x of issues.splice(0)) note(x.kind+': '+x.msg+(x.stack?' @ '+x.stack:'')); continue;
      }
      if(r<0.05){ // reload and compare
        await page.waitForTimeout(400); const before=await C.state(page); await page.reload(); await page.waitForTimeout(500); const after=await C.state(page);
        const strip=s=>JSON.stringify(s,(k,v)=>k==='u'?undefined:v);
        if(before && after && strip(before)!==strip(after)){ const bk=Object.keys(before).filter(k=>JSON.stringify(before[k],(kk,v)=>kk==='u'?undefined:v)!==JSON.stringify(after[k],(kk,v)=>kk==='u'?undefined:v)); note('data changed across a reload in: '+bk.join(',')); }
        did='reload';
      } else if(r<0.12){ const t=await page.$$('[data-tab]'); const v=[]; for(const e of t) if(await e.isVisible()) v.push(e); if(v.length){ const e=pick(v); did='tab '+await e.getAttribute('data-tab'); await e.click({timeout:1500}); } }
      else if(r<0.40){ // type into a field
        const els=await page.$$('#main input:not([type=checkbox]):not([type=radio]):not([type=file]), #main textarea'); const v=[]; for(const e of els) if(await e.isVisible() && await e.isEditable()) v.push(e);
        if(v.length){ const e=pick(v); const type=await e.getAttribute('type'); const id=await e.getAttribute('id');
          let val=pick(STRS); if(type==='date') val=pick(['2026-06-01','2026-08-15','2026-11-02','2027-03-08','']); if(type==='month') val=pick(['2025-01','2026-05','2024-09','']); if(type==='number') val=pick(['5','0','12.5','300','']); if(type==='time') val=pick(['23:30','09:00','']);
          did='fill #'+id+' = '+JSON.stringify(val.slice(0,30)); await e.fill(val,{timeout:1500}); if(rnd()<0.3) await e.press('Enter').catch(()=>{}); }
      } else if(r<0.47){ // finish a form like a person pressing the main button
        const els=await page.$$('#main form button[type=submit], #main form button:not([type])'); const v=[]; for(const e of els) if(await e.isVisible() && await e.isEnabled()) v.push(e);
        if(v.length){ const e=pick(v); did='submit '+((await e.innerText())||'').slice(0,25); await e.click({timeout:1500}); }
      } else if(r<0.50){ const els=await page.$$('#main select'); const v=[]; for(const e of els) if(await e.isVisible() && await e.isEnabled()) v.push(e); if(v.length){ const e=pick(v); const opts=await e.$$eval('option',o=>o.map(x=>x.value)); if(opts.length){ const o=pick(opts); did='select #'+(await e.getAttribute('id'))+' = '+o; await e.selectOption(o,{timeout:1500}); } } }
      else if(r<0.56){ const els=await page.$$('#main input[type=checkbox]'); const v=[]; for(const e of els) if(await e.isVisible() && await e.isEnabled()) v.push(e); if(v.length){ const e=pick(v); did='check #'+(await e.getAttribute('id')||await e.getAttribute('data-bind')); await e.click({timeout:1500}); } }
      else { const els=await page.$$('[data-act]'); const v=[]; for(const e of els){ const a=await e.getAttribute('data-act'); if(SKIP.test(a)) continue; if(/^(gtour|gtour-page|tour|try-examples|exit-sample|backup|ics|exp-intro|more)$/.test(a) && rnd()<0.85) continue; if(await e.isVisible()) v.push([e,a]); }
        if(v.length){ const [e,a]=pick(v); did='click '+a+' '+((await e.innerText().catch(()=>''))||'').slice(0,30).replace(/\s+/g,' '); await e.click({timeout:1500}); } }
    }catch(err){ did+=' (skipped: '+err.message.split('\n')[0].slice(0,60)+')'; }
    log.push(did); await page.waitForTimeout(60);
    for(const x of issues.splice(0)) note(x.kind+': '+x.msg+(x.stack?' @ '+x.stack:''));
    if(i%5===0||/reload/.test(did)){ for(const m of await C.checkPage(page,'')) note(m.trim()); for(const m of C.checkModel(await C.state(page))) note('model: '+m); }
  }
  console.log(JSON.stringify({seed,start,steps,found},null,1)); if(process.env.TRAIL) console.log(log.map((l,i)=>i+": "+l).join("\n")); await b.close();
})();
