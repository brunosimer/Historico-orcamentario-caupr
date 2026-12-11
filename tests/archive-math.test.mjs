import assert from 'node:assert/strict';
import test from 'node:test';
import {budgetPercent,executionMatches,guidelines2026,evaluateGuideline,simulateTransfer,defaultCenterOwner,simulateSupplement} from '../public/archive-math.js';

test('Budget shares distinguish a missing or zero base from a real zero numerator',()=>{
  assert.equal(budgetPercent(250,1000),25);
  assert.ok(Math.abs(budgetPercent(70,250)-28)<1e-9);
  assert.equal(budgetPercent(0,250),0);
  assert.equal(budgetPercent(50,0),null);
  assert.equal(budgetPercent(null,1000),null);
});
test('Execution ranges include 15% and 40%, use the selected stage, and exclude an undefined denominator',()=>{
  const row={orcado:100,empenho:55,liquidacao:40,pagamento:15};
  assert.ok(executionMatches(row,'pagamento','15','40'));
  assert.ok(executionMatches(row,'liquidacao','15','40'));
  assert.ok(!executionMatches(row,'empenho','15','40'));
  assert.ok(!executionMatches(row,'pagamento','40','15'));
  assert.ok(!executionMatches({...row,orcado:0},'pagamento','15','40'));
});
test('Official guideline ratios do not treat missing bases or indicative execution as verified programming',()=>{
  const fis=guidelines2026[0],folha=guidelines2026[3];
  assert.equal(evaluateGuideline(fis,25,100,'programacao').status,'Dentro do limite informado');
  assert.equal(evaluateGuideline(fis,24,100,'programacao').status,'Fora do limite');
  assert.equal(evaluateGuideline(fis,24,100,'execucao').status,'Indicativo de execução; limite da programação');
  assert.equal(evaluateGuideline(folha,600,1000,'execucao').status,'Acima de 57%: verificar restrições');
  assert.equal(evaluateGuideline(folha,601,1000,'execucao').status,'Fora do limite');
  assert.equal(evaluateGuideline(folha,0,0,'execucao').pct,null);
});
test('Simulated transfer conserves global appropriations and commitment, rejects unavailable balance, does not mutate',()=>{
  const a=Object.freeze({id:'fisc-passagem',orcado:162.99,empenho:150,saldo:12.99});
  const b=Object.freeze({id:'fisc-locomocao',orcado:40,empenho:38,saldo:2});
  const simulation=simulateTransfer(a,b,12.99);
  assert.deepEqual(simulation.source,{id:a.id,orcado:150,empenho:150,saldo:0});
  assert.deepEqual(simulation.target,{id:b.id,orcado:52.99,empenho:38,saldo:14.99});
  assert.equal(a.saldo,12.99);
  assert.throws(()=>simulateTransfer(a,b,13),/saldo desbloqueado/);
  assert.throws(()=>simulateTransfer(a,a,1),/contas diferentes/);
  assert.throws(()=>simulateTransfer(a,b,0),/maior que zero/);
});

test('GEFIS é padrão das atividades de fiscalização e não de projetos homônimos',()=>{
  for(const center of ['12 - ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO (SEDE)','14 - ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO - CASCAVEL','4.02.05.1.03 - Fiscalização Londrina','18 - ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO - CSC DA FISCALIZAÇÃO'])assert.equal(defaultCenterOwner(center),'GEFIS');
  for(const center of ['67 - PROJETO ESTRATÉGICO DE FISCALIZAÇÃO','4.02.05.2.11 - Projeto','2 - Administrativo',''])assert.equal(defaultCenterOwner(center),'');
});
test('Reforço de dotação altera apenas saldo e dotação simulados, nunca empenho',()=>{
  const target=Object.freeze({id:'t',orcado:200,empenho:150,saldo:50});
  assert.deepEqual(simulateSupplement(target,49.99,1000),{amount:49.99,target:{id:'t',orcado:249.99,empenho:150,saldo:99.99},global:1049.99});
  assert.equal(target.saldo,50);
  assert.throws(()=>simulateSupplement(target,10,undefined),/insuficientes/);
  assert.throws(()=>simulateSupplement(target,0,1000),/maior que zero/);
});
