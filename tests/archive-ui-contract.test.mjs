import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');

test('The closing-year panel preserves the master upload and all UI bindings',()=>{
  for(const [,id] of app.matchAll(/getElementById\('([^']+)'\)/g)){
    if(id==='guidelineDate') assert.ok(html.includes('id="guidelineDate"'));
    else assert.ok(html.includes('id="'+id+'"') || app.includes('id="'+id+'"'),id);
  }
  assert.match(html,/class="nav-item master-only" data-view="retratos"/);
  assert.match(html,/id="fileInput" accept="\.pdf,\.xlsx,\.xls"/);
  assert.match(app,/await saveSnapshot\(det.date,det.centros,det.totalGeral,det.origem\)/);
  assert.match(app,/return setDoc\(doc\(db, 'snapshotsDetalhe', date\)/);
});
