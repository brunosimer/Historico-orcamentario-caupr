import assert from 'node:assert/strict';
import test from 'node:test';
import { fundingStatus, fundingTotals } from '../public/funding-status.js';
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
