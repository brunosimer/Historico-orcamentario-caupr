
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
class El{
  children=[]; listeners={};
  constructor(tag){this.tag=tag;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(){this.children=[];}
  addEventListener(e,fn){this.listeners[e]=fn;}
}
test('category tree filters whole groups and individual categories without closing a group',()=>{
  const tree=new El('div'),count=new El('span');
  let refreshed=0;
  const c=vm.createContext({
    document:{getElementById:()=>count,createElement:tag=>new El(tag)},
    categoryNames:()=>['Administrativo','Comunicação','Fiscalização','Comissões','Planos especiais'],
    stripAccents:s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,''),
    categoryDisplay:s=>s,catMultiList:tree,selectedCategories:null,
    refreshFilteredViews:()=>refreshed++
  });
  vm.runInContext(source.slice(source.indexOf('const openCategoryGroups='),source.indexOf('function passesBalance(')),c);
  c.renderCatMultiList();
  assert.equal(tree.children.length,4);
  assert.equal(tree.children[0].open,true);
  assert.match(count.textContent,/5 de 5/);
  const [title,group,adm,comms]=tree.children[0].children;
  assert.equal(title.children[1].textContent,'2/2');
  comms.children[0].checked=false;
  comms.children[0].listeners.change();
  assert.equal(group.children[0].indeterminate,true);
  assert.equal(c.selectedCategories.includes('Comunicação'),false);
  assert.equal(tree.children[0].open,true);
  group.children[0].checked=true;
  group.children[0].listeners.change();
  assert.equal(adm.children[0].checked,true);
  assert.equal(comms.children[0].checked,true);
  assert.equal(refreshed,2);
});
test('dashboard sidebar preserves both payroll scopes and remaining filter IDs',()=>{
  const aside=html.match(/<aside id="budgetControls"[\s\S]*?<\/aside>/)[0];
  for(const k of ['expenseScope','fundingFilter','filterBusca','ownerFilter','executionMin','executionMax','balanceOrder','balanceScope'])assert.match(aside,new RegExp('id="'+k+'"'));
  assert.match(aside,/<option value="payroll">Só folha/);
  assert.match(aside,/<option value="no-payroll">Sem folha/);
  assert.match(aside,/<option value="travel">Pack Viagem completo/);
});
