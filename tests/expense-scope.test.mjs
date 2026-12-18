import test from 'node:test';
import assert from 'node:assert/strict';
import {accountKind,scopeCenter} from '../public/expense-scope.js';
const root='6.2.2.1.1.01.';
const salary=root+'01.01.001.001 - Salários';
const daily=root+'01.02.001-Diárias - Funcionários';
const benefits=root+'01.01.003.005 - Vale alimentação';
const boarding=root+'04.06.006 - Auxílio embarque e desembarque';
const tickets=root+'04.06.002 - Funcionários (Passagens)';
const mobility=root+'03.03.003 - Locomoção - Colaboradores e Convidados';
const other=root+'04.04.030 - Seguros de Vida de Funcionários e Terceiros';
const val=(saldo,emp,liq,pago)=>({Orc_Desbloq:saldo,Empenhado:emp,Liquidado:liq,Pago:pago});
const block={contas:{[salary]:val(20,700,500,400),[daily]:val(10,20,10,5),[benefits]:val(50,80,70,60),[boarding]:val(2,18,10,9),[tickets]:val(-10,30,25,20),[mobility]:val(0,25,22,11),[other]:val(10,4,0,0)},subtotal:val(82,877,637,505)};

test('Pack Viagem reconhece famílias por código; diária de funcionário não é folha',()=>{
  for(const [name,kind] of [[daily,'perDiem'],[root+'03.02.002-convidados','perDiem'],[boarding,'boarding'],[tickets,'tickets'],[mobility,'mobility'],[salary,'payroll'],[benefits,'payroll'],[other,'other'],[root+'03.01.002 - Estágio','payroll'],[root+'03.01.004 - Aprendiz','payroll'],['passagem sem código',null],[root+'04.06.010 - Não é passagem','other']]){
    assert.equal(accountKind(name),kind,name);
  }
});
test('Recorte soma cada estágio pelas contas, mantém negativo e não modifica o retrato',()=>{
  const before=structuredClone(block);
  const noPayroll=scopeCenter(block,'no-payroll').block,travel=scopeCenter(block,'travel').block;
  assert.deepEqual(noPayroll.subtotal,val(12,97,67,45));
  assert.deepEqual(travel.subtotal,val(2,93,67,45));
  assert.deepEqual(Object.keys(travel.contas),[daily,boarding,tickets,mobility]);
  assert.deepEqual(scopeCenter(block,'tickets').block.subtotal,val(-10,30,25,20));
  assert.deepEqual(scopeCenter(block,'all').block,block);
  assert.deepEqual(block,before);
});
test('Sem conta, ausência de detalhe e conta com zero real são estados distintos',()=>{
  assert.equal(scopeCenter({contas:{},subtotal:val(0,0,0,0)},'travel').status,'incomplete');
  assert.equal(scopeCenter({...block,subtotal:val(100,877,637,505)},'travel').status,'incomplete');
  assert.equal(scopeCenter({contas:{'sem código':val(0,0,0,0)},subtotal:val(0,0,0,0)},'travel').status,'incomplete');
  assert.equal(scopeCenter({contas:{[salary]:val(0,0,0,0)},subtotal:val(0,0,0,0)},'travel').status,'empty');
  assert.deepEqual(scopeCenter({contas:{[tickets]:val(0,0,0,0)},subtotal:val(0,0,0,0)},'travel').block.subtotal,val(0,0,0,0));
});

test('Só folha is the inverse of Sem folha and exposes only personnel accounts',()=>{
  const result=scopeCenter(block,'payroll');
  assert.equal(result.status,'ok');
  assert.deepEqual(Object.keys(result.block.contas),[salary,benefits]);
  assert.deepEqual(result.block.subtotal,val(70,780,570,460));
  assert.equal(scopeCenter({contas:{[daily]:val(0,0,0,0)},subtotal:val(0,0,0,0)},'payroll').status,'empty');
});
