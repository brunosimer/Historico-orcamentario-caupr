import test from 'node:test';
import assert from 'node:assert/strict';
import {compareTransposition} from '../public/transposition-history.js';

const a={center:{code:'1.01.01',name:'CEF'},account:{code:'6.2.2.1.1.01.03.03.001'},amount:6000};
const b={center:{code:'1.01.01',name:'CEF'},account:{code:'6.2.2.1.1.01.04.06.004'},amount:6000};
const document={date:'2026-10-16',origins:[a],destinations:[b]};
const map={'1.01.01':{seq:2,nomeFinal:'ATIVIDADES CEF'}};
const snap=(a1,b1,missing=false)=>{
  const contas={
    [a.account.code+' - Locomoção']:{Orc_Desbloq:a1,Empenhado:200},
    [b.account.code+' - Auxílio']:{Orc_Desbloq:b1,Empenhado:50}
  };
  if(missing)delete contas[b.account.code+' - Auxílio'];
  return {centros:{'02 - ATIVIDADES CEF':{contas}}};
};
test('Compara por código, exige dotação antes da data e identifica os dois lados',()=>{
  const s={'2026-10-15':snap(600,10),'2026-10-16':snap(540,70)};
  const r=compareTransposition(document,s,map);
  assert.equal(r.kind,'compatible');
  assert.deepEqual(r.rows.map(x=>[x.expected,x.delta]),[[-6000,-6000],[6000,6000]]);
  assert.equal(compareTransposition(document,{'2026-10-16':s['2026-10-16']},map).kind,'pending');
});
test('Ausência ou duplicidade nunca vira saldo zero',()=>{
  const before=snap(600,10), after=snap(540,70,true);
  assert.equal(compareTransposition(document,{'2026-10-15':before,'2026-10-20':after},map).kind,'incomplete');
  after.centros['1.01.01 - CEF']=snap(540,70).centros['02 - ATIVIDADES CEF'];
  assert.equal(compareTransposition(document,{'2026-10-15':before,'2026-10-20':after},map).kind,'incomplete');
});
test('Empenhar ou liquidar não equivale a alterar a dotação',()=>{
  const before=snap(600,10), after=snap(590,0);
  for(const row of Object.values(after.centros['02 - ATIVIDADES CEF'].contas))row.Empenhado+=10;
  assert.equal(compareTransposition(document,{'2026-10-15':before,'2026-10-17':after},map).kind,'unchanged');
  assert.equal(compareTransposition(document,{'2026-10-15':before,'2026-10-17':snap(560,50)},map).kind,'different');
});
test('Escolhe comparação posterior explicitamente sem misturar exercícios',()=>{
  const s={'2025-10-15':snap(600,10),'2026-10-15':snap(600,10),'2026-10-16':snap(540,70),'2026-10-20':snap(560,50),'2027-01-05':snap(540,70)};
  assert.equal(compareTransposition(document,s,map).after,'2026-10-20');
  assert.equal(compareTransposition(document,s,map,'2026-10-16').kind,'compatible');
});
