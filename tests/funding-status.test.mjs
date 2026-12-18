import assert from 'node:assert/strict';
import test from 'node:test';
import { fundingStatus, fundingTotals, plannedRestrictedAccount, manuallyConfirmedRestrictedAccount } from '../public/funding-status.js';
const date='2026-12-15', from=n=>fundingStatus(n,date,true);
test('capital and dependence on superavit are different dimensions',()=>{
  assert.deepEqual(from('41 - Reforma da sede'),{kind:'full',planned:5750000});
  assert.deepEqual(from('59 - LGPD'),{kind:'full',planned:322000});
  assert.deepEqual(from('33 - Comunicação'),{kind:'partial',planned:70000});
  assert.deepEqual(from('40 - PDTI'),{kind:'review',planned:null});
  assert.equal(from('34 - Financeiro').kind,'unlisted');
  assert.equal(fundingStatus('41 - Outro','2027-01-10',true).kind,'unknown');
  assert.equal(fundingStatus('410.1 - Novo',date).kind,'unknown');
  assert.equal(fundingStatus('41 - Novo',date).kind,'unknown');
});
test('only institutional planning sum is fixed and never subtracted from mixed saldo',()=>{
  assert.equal(Array.from({length:77},(_,i)=>from(String(i+1))).reduce((s,x)=>s+(x.planned||0),0),9282940);
  const out=fundingTotals([
    {saldoOrc:5750000,funding:from('41 - Reforma')},
    {saldoOrc:10.05,funding:from('33 - Comunicação')},
    {saldoOrc:9,funding:from('40 - PDTI')},
    {saldoOrc:2.01,funding:from('34 - Financeiro')}
  ]);
  assert.deepEqual(out,{fullBalance:5750000,partialBalance:10.05,partialPlanned:70000,unlistedBalance:2.01,reviewBalance:9});
});

test('account badge is mapped by verified original center and account pair, not by capital alone',()=>{
  const av='6.2.2.1.1.02.01.03.010.001 - Equipamentos';
  assert.equal(plannedRestrictedAccount('33 - Comunicação',av,from('33 - Comunicação')),50000);
  assert.equal(plannedRestrictedAccount('4.01.04.01.01','6.2.2.1.1.02.01.03.010.003-Estúdio',from('33 - Comunicação')),20000);
  for(const seq of [28,29,30,31]) assert.equal(plannedRestrictedAccount(seq+' - Regional','6.2.2.1.1.02.01.03.001 - Móveis',from(seq+' - Regional')),6000);
  assert.equal(plannedRestrictedAccount('26 - Administrativo Sede',av,from('26 - Administrativo Sede')),null);
  assert.equal(plannedRestrictedAccount('33 - Comunicação','6.2.2.1.1.02.01.03.010.002 - Acessórios',from('33 - Comunicação')),null);
  assert.equal(plannedRestrictedAccount('33 - Comunicação',av,fundingStatus('33 - Comunicação','2027-01-01',true)),null);
});

test('Sede includes only the three manually confirmed accounts',()=>{
 const sede='26 - Administrativo Sede', f=from(sede);
 for(const [suffix,val] of [['01.03.001',120000],['01.03.002',30000],['01.03.010.001',20000],['01.05.002',null]]) assert.equal(manuallyConfirmedRestrictedAccount(sede,'6.2.2.1.1.02.'+suffix+' - Conta',f),val);
 assert.equal(manuallyConfirmedRestrictedAccount(sede,'6.2.2.1.1.02.01.03.001',{kind:'unknown'}),null);
});
