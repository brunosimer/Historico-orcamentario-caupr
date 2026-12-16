import test from 'node:test';
import assert from 'node:assert/strict';
import {itemCode,resolveTranspositionCenter,validateTransposition,validDate,upsertSigners} from '../public/transposition.js';
const centro=(code,name)=>({code,name});
const account=(code,name)=>({code,name});
const origem={center:centro('4.01.04.02.01','Patrocínios'),account:account('6.2.2.1.1.01.07.02.002','Convênios, Acordos e Ajuda a Entidades'),amount:5000000,balance:50000};
const destino={center:centro('4.01.02.01','Assessoria Jurídica'),account:account('6.2.2.1.1.01.01.01.001.008','Indenizações Trabalhistas'),amount:5000000};
const doc={date:'2026-12-01',name:'Responsável de exemplo',role:'Cargo de exemplo',origins:[origem],destinations:[destino]};
test('Preserva todos os dígitos e rejeita aliases sem código',()=>{
  assert.deepEqual(itemCode('6.2.2.1.1.01.01.01.001.008 – Indenizações Trabalhistas'),destino.account);
  assert.equal(itemCode('Indenizações Trabalhistas'),null);
  assert.equal(itemCode('6.2.2.1.1.01.01.01.001.008'),null);
  assert.deepEqual(resolveTranspositionCenter('50 - PROJETOS PATROCÍNIOS',{'4.01.04.02.01':{seq:50,nomeFinal:'Patrocínios'}}),origem.center);
  assert.equal(resolveTranspositionCenter('51 - PROJETOS PATROCÍNIOS',{}),null);
});
test('Permite várias linhas, avisa sobre saldo agregado e exige equivalência de centavos',()=>{
  assert.equal(validateTransposition(doc).sum,5000000);
  const multi={...doc,destinations:[{...destino,amount:3500000},{...destino,account:account('6.2.2.1.1.01.01.01.001.009','Outra despesa'),amount:1500000}]};
  assert.equal(validateTransposition(multi).sum,5000000);
  assert.throws(()=>validateTransposition({...multi,destinations:[{...destino,amount:4999999}]}),/iguais/);
  const grouped=validateTransposition({...doc,origins:[{...origem,amount:3000000},{...origem,amount:2000000,balance:45000}]});
  assert.equal(grouped.notices.length,1);
  assert.match(grouped.notices[0],/saldo desbloqueado insuficiente/);
  assert.throws(()=>validateTransposition({...doc,destinations:[{...origem}]}),/mesma conta/);
});
test('Saldo zerado permite solicitação com ressalva, sem alterar o valor',()=>{
  const result=validateTransposition({...doc,origins:[{...origem,balance:0}]});
  assert.equal(result.sum,5000000);
  assert.match(result.notices[0],/saldo desbloqueado insuficiente.*0,00/);
  assert.deepEqual(validateTransposition(doc).notices,[]);
});
test('Saldo sem leitura exige ressalva e uma data impossível é rejeitada',()=>{
  assert.equal(validateTransposition({...doc,origins:[{...origem,balance:undefined}]}).notices.length,1);
  assert.equal(validDate('2026-02-29'),null);
  assert.ok(validDate('2028-02-29'));
  assert.throws(()=>validateTransposition({...doc,role:''}),/nome e cargo/);
});
test('Cadastro de nomes atualiza cargo sem duplicar a mesma pessoa',()=>{
  assert.deepEqual(upsertSigners([{name:'João Teste',role:'Anterior'}],[{name:'JOAO TESTE',role:'Novo cargo'}]),[{name:'JOAO TESTE',role:'Novo cargo'}]);
  assert.deepEqual(upsertSigners([],[{name:'Já existe',role:''}]),[]);
});
