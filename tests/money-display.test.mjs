import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { budgetPercent, defaultCenterOwner } from '../public/archive-math.js';

import { fundingTotals, fundingLabels, fundingSource, plannedRestrictedAccount, manuallyConfirmedRestrictedAccount } from '../public/funding-status.js';

const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function section(start,end){const from=source.indexOf(start);assert.ok(from>=0,start);const to=end?source.indexOf(end,from):source.length;assert.ok(to>from,end);return source.slice(from,to);}
const utilities=section('function stripAccents','// ---------- Firestore: snapshots');
const basic=vm.createContext({});vm.runInContext(utilities,basic);

test('Shared formatter always includes BRL, grouping and two fractional digits',()=>{
 for(const [value,expected]of [[0,'R$ 0,00'],[-0,'R$ 0,00'],[1,'R$ 1,00'],[1234.56,'R$ 1.234,56'],[-1234.56,'R$ -1.234,56'],[1234567.8,'R$ 1.234.567,80'],[1.005,'R$ 1,01'],[-0.001,'R$ 0,00']])assert.equal(basic.fmt(value),expected);
 for(const missing of [null,undefined,NaN,Infinity,-Infinity,'1234.56','',true])assert.equal(basic.fmt(missing),'—');
});

test('Study deltas place signs after the same currency prefix and normalize rounded zero',()=>{
 assert.equal(basic.fmtSigned(1234.56),'R$ +1.234,56');assert.equal(basic.fmtSigned(-1234.56),'R$ -1.234,56');
 assert.equal(basic.fmtSigned(0),'R$ 0,00');assert.equal(basic.fmtSigned(0.001),'R$ 0,00');assert.equal(basic.fmtSigned(-0.001),'R$ 0,00');assert.equal(basic.fmtSigned(NaN),'—');
});

function renderer(){
 const nodes={currentCard:{innerHTML:'',querySelectorAll:()=>[]},categorySummaryCard:{innerHTML:''},studiesContent:{innerHTML:''},studyFrom:{value:'2026-06-30',addEventListener(){}},studyTo:{value:'2026-07-31',addEventListener(){}}};
 const previous={date:'2026-06-30',rows:[{centro:'Centro',funding:{kind:'partial',planned:1000},orcado:10000,empenho:4000,liquidacao:3000,pagamento:2000,saldoOrc:6000,saldoLiq:1000,saldoPagar:1000}],origem:{formato:'pdf',coluna:'na_data',parserVersion:4}};
 const current={date:'2026-07-31',rows:[{centro:'Centro',funding:{kind:'partial',planned:1000},orcado:10000,empenho:5234.56,liquidacao:3000,pagamento:1999,saldoOrc:4765.44,saldoLiq:2234.56,saldoPagar:1001}],origem:{formato:'pdf',coluna:'na_data',parserVersion:4}};
 const detail={innerHTML:'',querySelectorAll:()=>[]};
 const ctx=vm.createContext({document:{getElementById:id=>nodes[id]},
  rowsFromSnapshot:s=>s.rows,visibleRows:s=>s.rows,selectedCategories:['Categoria'],categoryNames:()=>['Categoria'],filterBusca:{value:''},balanceOrder:{value:'name'},catState:{map:{Centro:'Categoria'},colors:{}},
  fundingTotals,fundingLabels,fundingSource,plannedRestrictedAccount,manuallyConfirmedRestrictedAccount,ownerFilter:null,expenseScope:{value:'all'},budgetPercent,defaultCenterOwner,escHtml:String,safeHexColor:(value,fallback)=>fallback,currentRole:'viewer',nomeExibicaoConta:String,detalheCentroCard:detail,
  lastCurrentSnap:current,availableDates:[previous.date,current.date],snapshotsByDate:{[previous.date]:previous,[current.date]:current},passesFilter:()=>true
 });
 vm.runInContext(utilities,ctx);
 vm.runInContext(section('var currentCard','// ---------- resumo por categoria ----------'),ctx);
 vm.runInContext(section('var categorySummaryCard','// ---------- retratos (upload)'),ctx);
 vm.runInContext(section('function fromSubtotal','// ---------- minha conta ----------'),ctx);

 return{ctx,nodes,current,detail};
}

test('Cards, category summary, and account detail display currencies once',()=>{
 const {ctx,nodes,current,detail}=renderer();ctx.renderCurrent(current,{rows:current.rows,incomplete:0});ctx.renderCategorySummary(current,current.rows);
 ctx.renderDetalheCentro({subtotal:{Orc_Desbloq:4765.44,Empenhado:5234.56,Liquidado:3000,Pago:1999},contas:{Conta:{Orc_Desbloq:4765.44,Empenhado:5234.56,Liquidado:3000,Pago:1999}}},current.rows[0].orcado,'all',current.rows[0].funding);
 for(const [name,node]of [['cards',nodes.currentCard],['summary',nodes.categorySummaryCard],['detail',detail]]){
  assert.ok(node.innerHTML.includes('R$ 5.234,56'),name+' must show currency and grouping');assert.ok(!/R\$\s*R\$/.test(node.innerHTML),name+' must not duplicate BRL');assert.ok(!/R\$\s*[\d.,]+%/.test(node.innerHTML),name+' must not label a percentage as currency');
 }
 assert.ok(nodes.categorySummaryCard.innerHTML.includes('R$ 4.765,44'));
 assert.ok(nodes.currentCard.innerHTML.includes('19,99%'));
 assert.match(nodes.currentCard.innerHTML,/Parcialmente sobrestado/);
 assert.match(detail.innerHTML,/Não comprova a fonte do saldo atual/);
 assert.ok(detail.innerHTML.includes('100,0% do centro'));
});

test('All legacy monetary callsites delegate the currency prefix to the formatter',()=>{
 assert.ok(!/R\$ '\+fmt\(/.test(source),'Manual prefixes would duplicate the shared formatter in upload/cards/detail');
 assert.ok(!/return 'R\$ '\+fmt\(/.test(source),'studyMoney must not add another prefix');
});

test('Account detail shows original PAO badge only on the mapped account lines',()=>{
 const {ctx,detail}=renderer();
 const v={Orc_Desbloq:50000,Empenhado:0,Liquidado:0,Pago:0};
 const bloco={subtotal:v,contas:{'6.2.2.1.1.02.01.03.010.001 - Equipamentos':v,'6.2.2.1.1.01.01.01.001.001 - Salários':v}};
 ctx.renderDetalheCentro(bloco,50000,'all',{kind:'partial',planned:70000},'33 - Comunicação');
 assert.equal((detail.innerHTML.match(/Sobrestado \(PAO 2026\)/g)||[]).length,1);
 assert.match(detail.innerHTML,/R\$ 50\.000,00 de superávit na programação inicial/);
 ctx.renderDetalheCentro(bloco,50000,'all',{kind:'partial',planned:220000},'26 - Administrativo Sede');
 assert.doesNotMatch(detail.innerHTML,/Sobrestado \(PAO 2026\)/);
 assert.match(detail.innerHTML,/Sobrestado \(conferência manual\)/);
 assert.match(detail.innerHTML,/20\.000,00 identificados/);
});
