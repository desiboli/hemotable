import fs from 'node:fs'
// Draws chart.html from the saved results. Usage: node spike/chart/chart.mjs
const here=import.meta.dirname
const names={'page-open':'Open a table sorted by name','page-sort-number':'First sort by a number column','page-sort-text':'First sort by a text column','page-flip':'Flip the sort direction','page-filter':'Type 4 letters in a filter'}
const get=f=>JSON.parse(fs.readFileSync(`${here}/../bench/out/${f}.json`)).rows.filter(r=>r.id in names)
const data={'1,000,000 rows':get('1m'),'100,000 rows':get('100k')}
const fmt=ms=>ms>=100?Math.round(ms).toLocaleString('en-US'):ms>=10?ms.toFixed(0):ms.toFixed(1)
const x=r=>r>=20?Math.round(r):r.toFixed(1).replace(/\.0$/,'')
const who=[['tanstack','TanStack 9.3.8','t'],['inside','Blood in TanStack','a'],['table','Blood table','b']]
const panel=(title,rows,i)=>{const max=Math.max(...rows.map(r=>r.tanstack.ms));return `<section id="p${i}" role="tabpanel" aria-label="${title}" ${i?'hidden':''}>${rows.map(r=>`<div class="task"><h3>${names[r.id]}<span>${x(r.tanstack.ms/r.table.ms)}× faster</span></h3>${who.map(([k,n,c])=>`<div class="row" tabindex="0" data-tip="${n}: median ${fmt(r[k].ms)} ms, range ${fmt(r[k].min)}–${fmt(r[k].max)} ms over ${r[k].samples} runs"><span class="n">${n}</span><span class="track"><i class="${c}" style="width:${(r[k].ms/max*100).toFixed(2)}%"></i><b>${fmt(r[k].ms)} ms</b></span></div>`).join('')}</div>`).join('')}</section>`}
fs.writeFileSync(`${here}/chart.html`,`<!doctype html><html lang="en"><meta charset="utf-8"><title>Blood against TanStack Table</title><style>
.tabs{display:flex;gap:6px;margin:0 0 14px}.tabs button{font:inherit;font-size:13px;padding:5px 12px;border-radius:var(--radius);border:1px solid var(--border);background:transparent;color:var(--muted-foreground);cursor:pointer}.tabs button[aria-selected=true]{background:var(--secondary);color:var(--foreground)}
.task{margin:0 0 16px}h3{font-size:13px;font-weight:600;margin:0 0 5px;display:flex;justify-content:space-between;gap:12px}h3 span{font-weight:600;white-space:nowrap}
.row{display:grid;grid-template-columns:124px minmax(0,1fr);align-items:center;height:20px;font-size:12px;border-radius:4px}.row:hover,.row:focus-visible{background:var(--muted);outline:none}
.n{color:var(--muted-foreground)}.track{display:flex;align-items:center;gap:7px;padding-right:62px}i{display:block;height:11px;min-width:2px;border-radius:0 4px 4px 0;flex-shrink:0}b{font-weight:500;white-space:nowrap;font-variant-numeric:tabular-nums}
.t{background:var(--muted-foreground);opacity:.55}.a{background:var(--chart-2)}.b{background:var(--chart-1)}
#tip{min-height:18px;font-size:12px;color:var(--muted-foreground);margin:2px 0 0}[hidden]{display:none}</style>
<div class="tabs" role="tablist">${Object.keys(data).map((t,i)=>`<button role="tab" aria-selected="${!i}" aria-controls="p${i}">${t}</button>`).join('')}</div>
${Object.entries(data).map(([t,r],i)=>panel(t,r,i)).join('')}
<p id="tip" aria-live="polite">Shorter is better. The multiple compares the Blood table with TanStack. Hover a bar for its range.</p>
<script>const tabs=[...document.querySelectorAll('[role=tab]')],tip=document.getElementById('tip'),base=tip.textContent;tabs.forEach((b,i)=>b.onclick=()=>tabs.forEach((c,j)=>{c.setAttribute('aria-selected',i===j);document.getElementById('p'+j).hidden=i!==j}));document.querySelectorAll('.row').forEach(r=>{r.onmouseenter=r.onfocus=()=>tip.textContent=r.dataset.tip;r.onmouseleave=r.onblur=()=>tip.textContent=base})</script></html>`)
