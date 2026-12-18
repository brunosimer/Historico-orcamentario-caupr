import { fundingStatus, fundingLabels, fundingTotals, fundingSource, plannedRestrictedAccount, manuallyConfirmedRestrictedAccount } from './funding-status.js?v=3';
import { mountTranspositionUI } from './transposition-ui.js?v=5';
import { scopeCenter, scopeLabels } from './expense-scope.js?v=2';
import { readPdf } from './pdf-import.js';
import { budgetPercent, executionMatches, simulateTransfer, simulateSupplement, defaultCenterOwner } from './archive-math.js?v=fechamento-2026-r3';
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, collection, getDocs, deleteDoc, FieldPath
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  "apiKey": "AIzaSyAkloEU1am_WTHdO3FIFkPaiX885bx8uuQ",
  "authDomain": "historico-orcamentario-cau-pr.firebaseapp.com",
  "projectId": "historico-orcamentario-cau-pr",
  "storageBucket": "historico-orcamentario-cau-pr.firebasestorage.app",
  "messagingSenderId": "334076153916",
  "appId": "1:334076153916:web:d69f099641d8af9c88b339"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;   // { uid, email }
let currentRole = null;   // 'master' | 'viewer'
let authRevision = 0;

// ---------- elementos ----------
const loginScreen = document.getElementById('loginScreen');
const onboardScreen = document.getElementById('onboardScreen');
const appShell = document.getElementById('appShell');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const loginBtn = document.getElementById('loginBtn');
const loginError = document.getElementById('loginError');
const onboardMsg = document.getElementById('onboardMsg');
const sidebarUser = document.getElementById('sidebarUser');
const logoutBtn = document.getElementById('logoutBtn');
// ---------- login ----------
loginBtn.addEventListener('click', function(){
  loginError.textContent = '';
  signInWithEmailAndPassword(auth, loginEmail.value.trim(), loginPassword.value)
    .catch(function(err){ loginError.textContent = 'E-mail ou senha incorretos.'; });
});
loginPassword.addEventListener('keydown', function(e){ if (e.key === 'Enter') loginBtn.click(); });

logoutBtn.addEventListener('click', function(){ signOut(auth); });

function provisionNewUser(user, isCurrent){
  onboardMsg.textContent = 'Preparando sua conta...';
  return getDoc(doc(db, 'config', 'roles')).then(function(rolesSnap){
    if (!isCurrent()) return null;
    var masterEmail = rolesSnap.exists() ? rolesSnap.data().masterEmail : null;
    var role = (masterEmail && user.email === masterEmail) ? 'master' : 'viewer';
    return setDoc(doc(db, 'users', user.uid), {
      email: user.email, role: role, displayName: user.email.split('@')[0]
    }).then(function(){ return isCurrent() ? role : null; });
  });
}

// ---------- observador de autenticação ----------
onAuthStateChanged(auth, function(user){
  const revision = ++authRevision;
  currentUser = user || null;
  currentRole = null;
  window.dispatchEvent(new Event("budget-session-reset"));
  appShell.style.display = 'none';
  onboardScreen.style.display = 'none';
  loginScreen.style.display = user ? 'none' : 'flex';
  const isCurrent = () => revision === authRevision && currentUser?.uid === user?.uid;
  if (!user){
    return;
  }
  getDoc(doc(db, 'users', user.uid)).then(function(snap){
    if (!isCurrent()) return;
    if (snap.exists()){
      currentRole = snap.data().role;
      enterApp();
    } else {
      loginScreen.style.display = 'none';
      onboardScreen.style.display = 'flex';
      provisionNewUser(user, isCurrent).then(function(role){
        if (!isCurrent() || !role) return;
        currentRole = role;
        enterApp();
      }).catch(function(err){
        if (!isCurrent()) return;
        onboardMsg.textContent = 'Não foi possível preparar sua conta. Peça para o master verificar o acesso. (' + err.message + ')';
      });
    }
  }).catch(function(){
    if (!isCurrent()) return;
    loginScreen.style.display = 'flex';
    loginError.textContent = 'Não foi possível verificar seu perfil. Tente entrar novamente.';
  });
});

function enterApp(){
  loginScreen.style.display = 'none';
  onboardScreen.style.display = 'none';
  appShell.style.display = 'flex';
  sidebarUser.textContent = currentUser.email + ' · ' + (currentRole === 'master' ? 'master' : 'visualizador(a)');
  document.querySelectorAll('.master-only').forEach(function(el){
    el.style.display = (currentRole === 'master' && !el.classList.contains('view')) ? '' : 'none';
  });
  document.querySelectorAll('.view').forEach(function(el){ el.style.display = el.id === 'view-inicio' ? 'block' : 'none'; });
  document.querySelectorAll('.nav-item[data-view]').forEach(function(el){ el.classList.toggle('active', el.dataset.view === 'inicio'); });
  document.getElementById('budgetControls').hidden = false;
  const revision = authRevision;
  initDataAndViews(() => revision === authRevision && !!currentUser);
}

// ---------- navegação da barra lateral ----------
function showView(view){
  if (['categorias','retratos'].includes(view) && currentRole !== 'master') return;
  if (view === 'transposicoes' && (!currentUser?.uid || !currentRole)) return;
  document.querySelectorAll('.nav-item[data-view]').forEach(function(btn){
    var active = btn.dataset.view === (view === 'categorias' ? 'conta' : view);
    btn.classList.toggle('active',active);
    if (active) btn.setAttribute('aria-current','page'); else btn.removeAttribute('aria-current');
  });
  document.querySelectorAll('.view').forEach(function(v){ v.style.display = v.id === 'view-'+view ? 'block' : 'none'; });
  document.getElementById('budgetControls').hidden = view !== 'inicio';
  if (view === 'simulacoes') refreshSimulationInputs();
  if (view === 'transposicoes') transpositionUI.update();
}
document.querySelectorAll('.nav-item[data-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.view)));
document.getElementById('openCategories').addEventListener('click',()=>showView('categorias'));
const sidebarToggle=document.getElementById('toggleSidebar');
function setSidebarCollapsed(collapsed){
  appShell.classList.toggle('sidebar-collapsed',collapsed);
  sidebarToggle.setAttribute('aria-expanded',String(!collapsed));
  sidebarToggle.title=collapsed?'Expandir menu':'Recolher menu';
  sidebarToggle.setAttribute('aria-label',sidebarToggle.title);
}
setSidebarCollapsed(localStorage.getItem('historico:sidebar-collapsed')==='1');
sidebarToggle.addEventListener('click',()=>{
  const collapsed=sidebarToggle.getAttribute('aria-expanded')==='true';
  setSidebarCollapsed(collapsed);
  localStorage.setItem('historico:sidebar-collapsed',collapsed?'1':'0');
});

// ---------- utilitários ----------
function stripAccents(s){ return (s||'').toString().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(); }
function fmt(n){
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  var amount = Math.abs(n).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
  return 'R$ ' + (n < 0 && amount !== '0,00' ? '-' : '') + amount;
}
function fmtSigned(n){
  var amount = fmt(n);
  return n > 0 && amount !== '—' && amount !== 'R$ 0,00' ? amount.replace('R$ ', 'R$ +') : amount;
}
function fmtDate(iso){ var p = iso.split('-'); return p[2]+'/'+p[1]+'/'+p[0]; }

// ---------- Firestore: snapshots (retrato por data, com detalhe por conta contábil) ----------
// Coleção 'snapshotsDetalhe': cada retrato guarda, por centro de custo, o
// subtotal e a lista de contas contábeis. É a única fonte de dados do
// sistema — alimentada pelo upload do relatório bruto do SISCONT.
function listSnapshotDates(){
  return getDocs(collection(db, 'snapshotsDetalhe')).then(function(qs){
    var dates = []; qs.forEach(function(d){ dates.push(d.id); }); return dates.sort();
  });
}
function loadSnapshot(date){
  return getDoc(doc(db, 'snapshotsDetalhe', date)).then(function(d){ return d.exists() ? d.data() : null; });
}
function saveSnapshot(date, centros, totalGeral, origem){
  return setDoc(doc(db, 'snapshotsDetalhe', date), { date: date, centros: centros, totalGeral: totalGeral, savedAt: new Date().toISOString(), ownerId: currentUser.uid, origem: origem || { formato: 'excel', coluna: 'na_data', parserVersion: 4 } });
}
function deleteSnapshot(date){
  return deleteDoc(doc(db, 'snapshotsDetalhe', date));
}

// Converte o retrato (centros -> subtotal por Orç.Desbloq/Empenhado/Liquidado/Pago)
// na lógica de cálculo de sempre: o Orçado é uma referência FIXA que não se
// altera conforme o dinheiro é empenhado/liquidado/pago — só os saldos mudam.
// Reconstrução validada: Orçado = Orç.Desbloq (atual) + Empenhado (atual),
// pois o relatório bruto do SISCONT só informa o que "sobra" a cada etapa
// (Orç.Desbloq. já É o Saldo do Orçamento), não o total original.
function rowsFromSnapshot(snap){
  if (!snap || !snap.centros) return [];
  return Object.keys(snap.centros).map(function(centro){
    return {centro,...fromSubtotal(snap.centros[centro].subtotal)};
  });
}

// ---------- Firestore: apelidos de conta contábil ----------
function loadApelidosDoc(){
  return getDoc(doc(db, 'config', 'apelidosContas')).then(function(d){ return d.exists() ? d.data() : { map:{} }; });
}
function saveApelidosDoc(data){ return setDoc(doc(db, 'config', 'apelidosContas'), data); }
var apelidosState = { map:{} };
function nomeExibicaoConta(conta){
  return (apelidosState.map && apelidosState.map[conta]) ? apelidosState.map[conta] : conta;
}

// ---------- Firestore: categorias ----------
var DEFAULT_CATS = ['Comissões','Fiscalização','Atendimento','Fundo de Apoio','Projetos','Administrativo/Outros'];
function loadCategoriasDoc(){
  return getDoc(doc(db, 'config', 'categorias')).then(function(d){
    return d.exists() ? d.data() : { map: {}, list: DEFAULT_CATS.slice(), colors: {} };
  });
}
function saveCategoriasDoc(data){ return setDoc(doc(db, 'config', 'categorias'), {map:data.map,list:data.list,colors:data.colors}, {mergeFields:['map','list','colors']}); }

function suggestCategory(nome){
  if (/^0[2-9]\s*-/.test(nome)) return 'Comissões';
  var n = stripAccents(nome);
  if (n.indexOf('fiscalizacao') !== -1) return 'Fiscalização';
  if (n.indexOf('atendimento') !== -1) return 'Atendimento';
  if (n.indexOf('fundo de apoio') !== -1) return 'Fundo de Apoio';
  if (n.indexOf('projeto') !== -1) return 'Projetos';
  if (n.indexOf('comissao') !== -1 || n.indexOf('camara') !== -1 || n.indexOf('conselho diretor') !== -1) return 'Comissões';
  return 'Administrativo/Outros';
}

// ---------- estado em memória (cache local pós-login) ----------
var catState = { map: {}, list: DEFAULT_CATS.slice(), colors: {} };
var lastCurrentSnap = null;
var selectedCategories = null; // null = todas selecionadas

// Detecta chaves de categoria salvas com o nome cru do SISCONT (de uploads
// feitos antes do mapeamento existir) e migra pro nome padronizado,
// eliminando duplicatas na tela de Categorias. Roda automaticamente, sem
// precisar de botão — e é seguro rodar toda vez (não faz nada se já estiver tudo limpo).
function migrarNomenclaturaAntiga(){
  var changed = false;
  Object.keys(catState.map).forEach(function(key){
    var resolvido = resolverNomeCentro(key).nome;
    if (resolvido !== key){
      if (catState.map[resolvido]){
        delete catState.map[key];
      } else {
        catState.map[resolvido] = catState.map[key];
        delete catState.map[key];
      }
      changed = true;
    }
  });
  return changed;
}

function initDataAndViews(isCurrent){
  const revision = authRevision;
  if (typeof isCurrent !== 'function') isCurrent = () => revision === authRevision && !!currentUser;
  Promise.all([loadCategoriasDoc(), listSnapshotDates(), loadApelidosDoc()]).then(function(res){
    if (!isCurrent()) return;
    catState = res[0];
    if (!catState.colors) catState.colors = {};
    var dates = res[1];
    apelidosState = res[2];
    if (!apelidosState.map) apelidosState.map = {};
    var changed = currentRole === 'master' ? migrarNomenclaturaAntiga() : false;
    return Promise.all(dates.map(loadSnapshot)).then(function(snaps){
      if (!isCurrent()) return;
      snaps.forEach(function(snap){
        rowsFromSnapshot(snap).forEach(function(r){
          if (!catState.map[r.centro]){ catState.map[r.centro] = suggestCategory(r.centro); changed = true; }
        });
      });
      var save = changed && currentRole === 'master' ? saveCategoriasDoc(catState) : Promise.resolve();
      return save.then(function(){
        if (!isCurrent()) return;
        selectedCategories = categoryNames();
        renderCatMultiList();
        updateCatMultiBtnLabel();
        renderCatColorList();
        renderCatTable();
        renderSnapshotChips(dates);
        setupDateSlider(dates, snaps);
        lastCurrentSnap = dates.length ? snapshotsByDate[dates[dates.length-1]] : null;
        refreshFilteredViews();
        refreshSimulationInputs();
      });
    });
  });
  document.getElementById('contaInfo').textContent = 'Logado como ' + currentUser.email + ' (' + (currentRole==='master'?'master':'visualizador(a)') + ').';
}

// escapa texto digitado pelo usuário antes de colocar em HTML
function escHtml(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function safeHexColor(value, fallback){
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

// ---------- filtros ----------
var filterBusca = document.getElementById('filterBusca');
var catMultiList = document.getElementById('catMultiList');
var balanceOrder = document.getElementById('balanceOrder');
var balanceScope = document.getElementById('balanceScope');
function categoryNames(){return Array.from(new Set(catState.list.concat(Object.values(catState.map)))).sort(function(a,b){return a.localeCompare(b,'pt-BR');});}
const ownerFilter=document.getElementById('ownerFilter');
const expenseScope=document.getElementById('expenseScope');
const fundingFilter=document.getElementById('fundingFilter');
fundingFilter.addEventListener('change',refreshFilteredViews);
const expenseScopeHelp=document.getElementById('expenseScopeHelp');
expenseScope.addEventListener('change',refreshFilteredViews);
ownerFilter.addEventListener('change',refreshFilteredViews);
const executionStage=document.getElementById('executionStage'),executionMin=document.getElementById('executionMin'),executionMax=document.getElementById('executionMax');
[executionStage,executionMin,executionMax].forEach(el=>el.addEventListener('input',refreshFilteredViews));
document.getElementById('filterClear').addEventListener('click',function(){selectedCategories=categoryNames();filterBusca.value='';balanceOrder.value='desc';balanceScope.value='all';ownerFilter.value='';expenseScope.value='all';fundingFilter.value='all';executionStage.value='pagamento';executionMin.value=executionMax.value='';renderCatMultiList();refreshFilteredViews();});
filterBusca.addEventListener('input',refreshFilteredViews);
balanceOrder.addEventListener('change',refreshFilteredViews);balanceScope.addEventListener('change',refreshFilteredViews);
document.getElementById('catMultiAll').addEventListener('click',function(){selectedCategories=categoryNames();renderCatMultiList();refreshFilteredViews();});
document.getElementById('catMultiNone').addEventListener('click',function(){selectedCategories=[];renderCatMultiList();refreshFilteredViews();});
const budgetFilterToggle=document.getElementById('toggleBudgetFilters');
budgetFilterToggle?.addEventListener('click',function(){
  const body=document.getElementById('budgetFilterBody');
  body.hidden=!body.hidden;
  document.getElementById('budgetWorkspace').classList.toggle('filters-collapsed',body.hidden);
  budgetFilterToggle.setAttribute('aria-expanded',String(!body.hidden));
  budgetFilterToggle.textContent=body.hidden?'› Filtros':'‹ Recolher';
});
const openCategoryGroups=new Set(['Áreas administrativas']);
function categoryGroup(name){
  const key=stripAccents(name.toLowerCase()).trim();
  if(/^(comiss|plenaria)/.test(key))return 'Comissões e colegiados';
  if(/^(fiscaliz|atendimento)/.test(key))return 'Fiscalização e atendimento';
  if(/^(admin|financeir|comunic|jurid|gabinete|gerencia|presidencia)/.test(key))return 'Áreas administrativas';
  return 'Projetos e outras categorias';
}
function renderCatMultiList(){
  const names=categoryNames();
  if(selectedCategories===null)selectedCategories=names.slice();
  catMultiList.replaceChildren();
  const groups=new Map(['Áreas administrativas','Comissões e colegiados','Fiscalização e atendimento','Projetos e outras categorias'].map(name=>[name,[]]));
  names.forEach(c=>groups.get(categoryGroup(c)).push(c));
  const refreshes=[];
  function updateTree(){refreshes.forEach(fn=>fn());updateCatMultiBtnLabel();refreshFilteredViews();}
  for(const [group,children] of groups){
    if(!children.length)continue;
    const section=document.createElement('details');
    section.className='budget-group';section.open=openCategoryGroups.has(group);
    section.addEventListener('toggle',()=>{if(section.open)openCategoryGroups.add(group);else openCategoryGroups.delete(group);});
    const title=document.createElement('summary'), name=document.createElement('span'), count=document.createElement('small');
    name.textContent=group;title.append(name,count);section.append(title);
    function checkbox(label,parent){
      const row=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');
      row.className='budget-check'+(parent?' budget-check-group':'');input.type='checkbox';text.textContent=label;
      row.append(input,text);section.append(row);return input;
    }
    const pickAll=checkbox('Marcar grupo',true);
    const picks=children.map(c=>[c,checkbox(categoryDisplay(c),false)]);
    for(const [c,input] of picks)input.addEventListener('change',()=>{
      selectedCategories=selectedCategories.filter(x=>x!==c);
      if(input.checked)selectedCategories.push(c);
      updateTree();
    });
    pickAll.addEventListener('change',()=>{
      selectedCategories=selectedCategories.filter(c=>!children.includes(c));
      if(pickAll.checked)selectedCategories.push(...children);
      updateTree();
    });
    const refresh=()=>{
      const n=children.filter(c=>selectedCategories.includes(c)).length;
      count.textContent=n+'/'+children.length;
      pickAll.checked=n===children.length;pickAll.indeterminate=n>0&&n<children.length;
      picks.forEach(([c,input])=>{input.checked=selectedCategories.includes(c);});
    };
    refresh();refreshes.push(refresh);catMultiList.append(section);
  }
  updateCatMultiBtnLabel();
}
function updateCatMultiBtnLabel(){document.getElementById('categorySelectionStatus').textContent=(selectedCategories || categoryNames()).length+' de '+categoryNames().length+' categorias selecionadas';}
function passesBalance(r){return balanceScope.value==='all'||(balanceScope.value==='positive'&&r.saldoOrc>0.005)||(balanceScope.value==='negative'&&r.saldoOrc< -0.005)||(balanceScope.value==='zero'&&Math.abs(r.saldoOrc)<=0.005);}
function compareBudgetRows(a,b){return (balanceOrder.value==='name'?0:(balanceOrder.value==='asc'?a.saldoOrc-b.saldoOrc:b.saldoOrc-a.saldoOrc)) || a.centro.localeCompare(b.centro,'pt-BR');}
function visibleSelection(snap){
  const rows=[],mode=expenseScope.value;
  let incomplete=0;
  for(const [centro,block] of Object.entries(snap.centros||{})){
    if(!passesFilter(centro))continue;
    const result=scopeCenter(block,mode);
    if(result.status==='incomplete')incomplete++;
    if(result.status!=='ok')continue;
    const funding=centerFunding(centro,snap.date);
    if(fundingFilter.value!=='all'&&fundingFilter.value!==funding.kind)continue;
    const row={centro,funding,...fromSubtotal(result.block.subtotal)};
    if(passesBalance(row)&&executionMatches(row,executionStage.value,executionMin.value,executionMax.value))rows.push(row);
  }
  return {rows:rows.sort(compareBudgetRows),incomplete};
}

function passesFilter(centro){
  if(ownerFilter.value==='__no_owner' && ownerFor(centro))return false;
  if(ownerFilter.value && ownerFilter.value!=='__no_owner' && ownerFor(centro)!==ownerFilter.value)return false;
  if (selectedCategories !== null){
    var cat = catState.map[centro] || 'Sem categoria';
    if (selectedCategories.indexOf(cat) === -1) return false;
  }
  var busca = stripAccents(filterBusca.value.trim());
  if (busca && stripAccents(centro).indexOf(busca) === -1) return false;
  return true;
}
function refreshFilteredViews(){
  const mode=expenseScope.value;
  expenseScopeHelp.hidden=mode==='all';
  expenseScopeHelp.textContent=mode==='all'?'':mode==='no-payroll'
    ?'Exclui salários, encargos, benefícios, rescisões, estágio e menor aprendiz. Diárias de funcionários continuam na seleção.'
    :mode==='payroll'?'Mostra apenas salários, encargos, benefícios, rescisões, estágio e menor aprendiz. Abra um centro na tabela para ver as contas.'
    :'O Pack Viagem reúne diárias, passagens, locomoção e auxílio embarque/desembarque. O orçado global não muda.';
  const invalid=executionMin.validity.badInput || executionMax.validity.badInput ||
    (executionMin.value !== '' && executionMax.value !== '' && Number(executionMin.value)>Number(executionMax.value));
  document.getElementById('executionNote').textContent=invalid?'Informe uma faixa válida: o mínimo não pode ser maior que o máximo.':'';
  const selection=lastCurrentSnap?visibleSelection(lastCurrentSnap):{rows:[],incomplete:0};
  renderCurrent(lastCurrentSnap,selection); renderCategorySummary(lastCurrentSnap,selection.rows);
}

// ---------- categorias (tabela + cores) ----------
var catTableBody = document.querySelector('#catTable tbody');
var catColorList = document.getElementById('catColorList');
document.getElementById('newCatBtn').addEventListener('click', function(){
  var name = (document.getElementById('newCatInput').value || '').trim();
  if (!name || currentRole !== 'master') return;
  if (catState.list.indexOf(name) === -1){
    catState.list.push(name);
    saveCategoriasDoc(catState).then(function(){
      selectedCategories = categoryNames();
      renderCatMultiList(); updateCatMultiBtnLabel(); renderCatColorList(); renderCatTable();
    });
  }
  document.getElementById('newCatInput').value = '';
});

function renderCatColorList(){
  if (!catColorList) return;
  if (!catState.colors) catState.colors = {};
  catColorList.innerHTML = '';
  catState.list.forEach(function(c){
    var row = document.createElement('div');
    row.className = 'cat-color-row';
    var input = document.createElement('input');
    input.type = 'color';
    input.value = safeHexColor(catState.colors[c], '#F5F1E7');
    input.addEventListener('change', function(){
      catState.colors[c] = input.value;
      saveCategoriasDoc(catState).then(function(){ renderCatMultiList(); refreshFilteredViews(); });
    });
    var name = document.createElement('span');
    name.className = 'cat-color-name';
    name.textContent = c;
    row.appendChild(input); row.appendChild(name);
    catColorList.appendChild(row);
  });
}

function renderCatTable(){
  var centros = Object.keys(catState.map).sort(function(a,b){return a.localeCompare(b);});
  catTableBody.innerHTML = '';
  if (!centros.length){ catTableBody.innerHTML = '<tr><td colspan="2" class="muted">Nenhum retrato salvo ainda.</td></tr>'; return; }
  centros.forEach(function(centro){
    var tr = document.createElement('tr');
    var tdCentro = document.createElement('td'); tdCentro.textContent = centro;
    var tdSel = document.createElement('td');
    if (currentRole === 'master'){
      var sel = document.createElement('select');
      catState.list.forEach(function(c){ var o=document.createElement('option'); o.value=c; o.textContent=c; if (c===catState.map[centro]) o.selected=true; sel.appendChild(o); });
      sel.addEventListener('change', function(){
        catState.map[centro] = sel.value;
        saveCategoriasDoc(catState).then(refreshFilteredViews);
      });
      tdSel.appendChild(sel);
    } else {
      tdSel.textContent = catState.map[centro] || '—';
    }
    tr.appendChild(tdCentro); tr.appendChild(tdSel);
    catTableBody.appendChild(tr);
  });
}

// ---------- situação atual ----------
var currentCard = document.getElementById('currentCard');
function totalBudget(rows){
  return rows.reduce((sum,row)=>{
    for (const k of Object.keys(sum)) sum[k]+=row[k];
    return sum;
  },{orcado:0,empenho:0,liquidacao:0,pagamento:0,saldoOrc:0,saldoLiq:0,saldoPagar:0});
}
const metricHelp={
  orcado:'Dotação vigente na referência: saldo desbloqueado mais empenhado.',
  empenho:'Valor já comprometido por empenhos. O percentual de execução divide pelo orçado do mesmo recorte.',
  liquidacao:'Valor cujo direito do credor foi reconhecido. O percentual divide pelo orçado do mesmo recorte.',
  pagamento:'Valor pago até a data do retrato. O percentual divide pelo orçado do mesmo recorte.',
  saldoOrc:'Saldo orçamentário desbloqueado na coluna Na Data.',
  saldoLiq:'Empenhado menos liquidado.',
  saldoPagar:'Liquidado menos pago.'
};
const metricLabels={orcado:'Orçado',empenho:'Empenhado',liquidacao:'Liquidado',pagamento:'Pago',saldoOrc:'Saldo do orçamento',saldoLiq:'Saldo a liquidar',saldoPagar:'Saldo a pagar'};
function info(message){
  return '<span class="info-wrap"><button type="button" class="info-dot" aria-label="'+escHtml(message)+'" aria-expanded="false">?</button></span>';
}
function displayPct(value,base){
  const pct=budgetPercent(value,base);
  return pct===null?'—':pct.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2})+'%';
}
function withShare(value,base,label=''){
  return fmt(value)+' <small class="value-share">'+displayPct(value,base)+(label?' '+label:'')+'</small>';
}
function metricCard(label,value,base,explanation,shareLabel){
  return '<div class="metric"><div class="label">'+label+' '+info(explanation)+'</div><div class="value">'+withShare(value,base,shareLabel)+'</div></div>';
}
function rowMetrics(row,parentBudget,parentLabel){
  const dotacao=metricLabels.orcado+' '+info(metricHelp.orcado+' A participação é calculada sobre o orçado '+parentLabel+'.');
  return '<div class="cc-orcado">'+dotacao+': <strong>'+withShare(row.orcado,parentBudget,parentLabel)+'</strong></div>'+
    ['empenho','liquidacao','pagamento'].map(key=>{
      const p=budgetPercent(row[key],row.orcado);
      return '<div class="pbar-row"><span>'+metricLabels[key]+' '+info(metricHelp[key])+'</span><span>'+withShare(row[key],row.orcado)+'</span></div>'+
        '<div class="pbar"><div class="pbar-fill '+({empenho:'empenho',liquidacao:'liquidado',pagamento:'pago'}[key])+(p>100?' over':'')+'" style="width:'+Math.min(100,Math.max(0,p??0))+'%"></div></div>';
    }).join('')+
    '<div class="cc-saldos">'+['saldoOrc','saldoLiq','saldoPagar'].map(k=>'<div class="cc-saldo-box"><div class="cc-saldo-label">'+metricLabels[k]+' '+info(metricHelp[k]+' O percentual é sobre a dotação do próprio recorte.')+'</div><div class="cc-saldo-value">'+withShare(row[k],row.orcado)+'</div></div>').join('')+'</div>';
}
function centerKey(name){return /^\d+\s*-/.test(name)?name.split(/\s*-/)[0]:name;}
function ownerFor(center){
  const owners=catState.responsaveis;
  const key=centerKey(center);
  return owners && Object.hasOwn(owners,key) ? owners[key] : defaultCenterOwner(center);
}
function centerFunding(name,date){
  const match=String(name).match(/^(\d{1,2})\s+-\s+/);
  const known=match&&Object.keys(MAPEAMENTO_CENTROS).some(key=>MAPEAMENTO_CENTROS[key].seq===Number(match[1])&&resolverNomeCentro(key).nome===name);
  return fundingStatus(name,date,Boolean(known));
}
function fundingBadge(funding){
  if(funding.kind!=='full'&&funding.kind!=='partial')return '';
  return '<span class="funding-chip funding-'+funding.kind+'">'+fundingLabels[funding.kind]+'</span>';
}
function categoryDisplay(name){
  return /^(?:bloquead|sobrestad)/i.test((name||'').trim()) ? name+' (agrupamento antigo)' : name;
}
function renderFundingSummary(rows,selected){
  if(!rows.length)return '';
  const t=fundingTotals(rows);
  let html='<h3>Restrição pelo superávit</h3><p class="source-note">Referência: <a href="'+fundingSource+'" target="_blank" rel="noopener">PAO 2026, Anexo 2</a>. O saldo do SISCONT não comprova liberação. A classificação usa a fonte prevista por centro, não a natureza da despesa.</p><div class="summary-metrics funding-summary">'+
    metricCard('Saldo nos centros 100% superávit',t.fullBalance,selected.saldoOrc,'Saldo do retrato em centros integralmente vinculados ao superávit no PAO. Não substitui a confirmação da fonte e da liberação.','do saldo da seleção')+
    metricCard('Saldo nos centros parciais',t.partialBalance,selected.saldoOrc,'Saldo total desses centros, somando fontes distintas. Não é todo sobrestado nem todo liberado.','do saldo da seleção')+'</div>';
  if(t.partialPlanned>0)html+='<p class="source-note">Nos centros parciais, o PAO prevê <strong>'+fmt(t.partialPlanned)+'</strong> de superávit para as iniciativas inteiras. Esse valor não é saldo atual e não é rateado entre contas ou filtros de despesa.</p>';
  return html;
}
function renderCurrent(snap,{rows,incomplete}){
  const all=rowsFromSnapshot(snap);
  if(ownerFilter){
    const names=[...new Set(all.map(row=>ownerFor(row.centro)).filter(Boolean))].sort((x,y)=>x.localeCompare(y,'pt-BR'));
    refillSelect(ownerFilter,['__no_owner',...names],name=>name==='__no_owner'?'Não informado':name,'Todos');
  }
  if (!all.length){ currentCard.innerHTML='<p class="muted">Nenhum retrato salvo ainda.</p>'; return; }
  const global=totalBudget(all), selected=totalBudget(rows);
  let html='<p class="source-note">Posição de '+fmtDate(snap.date)+' · '+rows.length+' de '+all.length+' centros exibidos'+(snap.origem?.arquivo?' · '+escHtml(snap.origem.arquivo):'')+'</p>';
  if(!snap.origem||snap.origem.coluna!=='na_data'||snap.origem.parserVersion<3) html+='<p class="import-warning">Retrato de versão anterior; confira na fonte a coluna Na Data.</p>';
  if(expenseScope.value!=='all')html+='<p class="source-note">Recorte de despesas: '+scopeLabels[expenseScope.value]+'.</p>';
  if(incomplete)html+='<p class="import-warning">'+incomplete+' centro(s) sem detalhe contábil conciliado ficaram fora deste recorte. Os totais filtrados são parciais.</p>';
  html+='<div class="summary-metrics">'+metricCard('Orçado global',global.orcado,global.orcado,'Soma de todos os centros no retrato, sem filtros.','do global')+
    metricCard('Orçado da seleção',incomplete&&!rows.length?null:selected.orcado,global.orcado,'Orçado da seleção dividido pelo orçado global da mesma data.','do global')+
    metricCard('Pago na seleção',incomplete&&!rows.length?null:selected.pagamento,selected.orcado,metricHelp.pagamento,'da seleção')+
    metricCard('Saldo na seleção',incomplete&&!rows.length?null:selected.saldoOrc,selected.orcado,metricHelp.saldoOrc,'da seleção')+'</div>';
  const restriction=/^2026-/.test(snap.date)?renderFundingSummary(rows,selected):'';
  if (!rows.length){currentCard.innerHTML=html+'<p class="muted">Nenhum centro atende aos filtros.</p>';return;}
  html+='<div class="budget-overview"><section class="budget-overview-box"><h3>Execução orçamentária</h3>'+rowMetrics(selected,global.orcado,'do global')+'</section>'+
    (restriction?'<section class="budget-overview-box">'+restriction+'</section>':'')+'</div>';
  html+='<h3 class="budget-table-heading">Centros de custo</h3><div class="table-scroll"><table class="budget-center-table">'+
    '<thead><tr><th scope="col">Centro</th><th scope="col">Orçado</th><th scope="col">Saldo</th><th scope="col">Pago / orçado</th><th scope="col">Sobrestamento</th></tr></thead><tbody>'+
    rows.map((row,i)=>'<tr><th scope="row"><button type="button" class="center-detail-link" data-center-index="'+i+'">'+escHtml(row.centro)+'</button>'+
      '<small>'+escHtml(categoryDisplay(catState.map[row.centro]||'Sem categoria'))+' · '+escHtml(ownerFor(row.centro)||'Responsável não informado')+'</small></th>'+
      '<td>'+fmt(row.orcado)+'</td><td>'+fmt(row.saldoOrc)+'</td><td>'+
      (row.orcado>0?(100*row.pagamento/row.orcado).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2})+'%':'—')+
      '</td><td>'+(fundingBadge(row.funding)||'—')+'</td></tr>').join('')+'</tbody></table></div>';
  currentCard.innerHTML=html;
  currentCard.querySelectorAll('[data-center-index]').forEach(btn=>btn.addEventListener('click',()=>openDetalheCentro(rows[Number(btn.dataset.centerIndex)].centro,snap.date)));
}
// ---------- resumo por categoria ----------
var categorySummaryCard = document.getElementById('categorySummaryCard');
function renderCategorySummary(snap,rows){
  const all=rowsFromSnapshot(snap);
  if (!all.length){categorySummaryCard.innerHTML='<p class="muted">Nenhum retrato salvo ainda.</p>';return;}
  const byCat=new Map(), global=totalBudget(all);
  for(const row of rows){
    const key=catState.map[row.centro]||'Sem categoria';
    if(!byCat.has(key)) byCat.set(key,[]);
    byCat.get(key).push(row);
  }
  const totals=[...byCat].map(([key,rows])=>({key,n:rows.length,...totalBudget(rows)}));
  totals.sort((a,b)=>(balanceOrder.value==='name'?0:(balanceOrder.value==='asc'?a.saldoOrc-b.saldoOrc:b.saldoOrc-a.saldoOrc))||a.key.localeCompare(b.key,'pt-BR'));
  categorySummaryCard.innerHTML='<p class="source-note">Orçado: participação no global. Demais valores: percentual da dotação da categoria na seleção.</p>'+
    '<div class="table-scroll"><table><thead><tr><th>Categoria</th><th>Centros</th>'+
    Object.keys(metricLabels).map(k=>'<th>'+metricLabels[k]+' '+info(metricHelp[k])+'</th>').join('')+'</tr></thead><tbody>'+
    totals.map(row=>'<tr><td>'+escHtml(categoryDisplay(row.key))+'</td><td>'+row.n+'</td>'+
      Object.keys(metricLabels).map(k=>'<td>'+withShare(row[k],k==='orcado'?global.orcado:row.orcado)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}

// ---------- retratos (upload) — só master ----------
var fileInput = document.getElementById('fileInput');
var saveBtn = document.getElementById('saveBtn');
var parseStatus = document.getElementById('parseStatus');
var chipsWrap = document.getElementById('chipsWrap');

function extractDateFromFilename(name){
  var matches = name.match(/\d{8}/g);
  if (!matches || !matches.length) return null;
  var last = matches[matches.length - 1];
  var dd = parseInt(last.slice(0,2), 10), mm = parseInt(last.slice(2,4), 10), yyyy = parseInt(last.slice(4,8), 10);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 2000 || yyyy > 2100) return null;
  return yyyy + '-' + String(mm).padStart(2,'0') + '-' + String(dd).padStart(2,'0');
}

// ---------- parser único do relatório bruto do SISCONT (Conta x Centro de Custo) ----------
// Formato em blocos de 4 linhas por combinação Conta+Centro, com colunas
// Conta | Centro Custos | Despesa | Na Data | No Exercício | Saldo | Na Data | No Exercício.
// Todas as métricas usam exclusivamente Na Data. No Exercício não representa
// necessariamente a posição histórica selecionada. Retratos antigos devem ser reimportados.
var METRICAS_DETALHE = ['Orc_Desbloq','Empenhado','Liquidado','Pago'];
var LINHA_BLOCO_DETALHE = [
  { metrica:'Orc_Desbloq', lado:'saldo',   coluna:'na_data' },
  { metrica:'Empenhado',   lado:'despesa', coluna:'na_data' },
  { metrica:'Liquidado',   lado:'despesa', coluna:'na_data' },
  { metrica:'Pago',        lado:'despesa', coluna:'na_data' }
];

function isRelatorioBrutoSiscont(data){
  for (var i=0;i<Math.min(data.length,4);i++){
    var row = data[i] || [];
    var texto = stripAccents(row.map(function(x){ return (x===null||x===undefined)?'':String(x); }).join('|'));
    if (texto.indexOf('centro custos')!==-1 && texto.indexOf('despesa')!==-1 && texto.indexOf('saldo')!==-1) return true;
  }
  return false;
}

// ---------- mapeamento de centro de custo: código bruto do SISCONT -> nome padronizado ----------
// Preserva a numeração sequencial e a nomenclatura da metodologia anterior
// (ex.: "1.01.01" do SISCONT -> "02 - ATIVIDADES CEF"), pra bater com as
// categorias já cadastradas e manter a ordem de exibição de sempre.
// Válido para o ano de 2027; a reparametrização anual é responsabilidade do master.
var MAPEAMENTO_CENTROS = {
  '1.07': { seq: 1, nomeFinal: 'REALIZAÇÃO DAS PLENÁRIAS CAU/PR' },
  '1.01.01': { seq: 2, nomeFinal: 'ATIVIDADES CEF' },
  '1.02.01': { seq: 3, nomeFinal: 'ATIVIDADES - CED' },
  '1.03.01': { seq: 4, nomeFinal: 'ATIVIDADES CEP' },
  '1.05.01': { seq: 5, nomeFinal: 'ATIVIDADES COA' },
  '1.04.01': { seq: 6, nomeFinal: 'ATIVIDADES CPF' },
  '3.01': { seq: 7, nomeFinal: 'COLEGIADOS DAS ENTIDADES ESTADUAIS DE ARQUITETOS E URBANISTAS (CEAU-CAU/PR)' },
  '2.02': { seq: 8, nomeFinal: 'COMISSÃO DE POLÍTICAS URBANAS E AMBIENTAL DO CAU/PR (CPUA/PR)' },
  '3.02': { seq: 9, nomeFinal: 'CONSELHO DIRETOR CAU/PR' },
  '4.01.05.01': { seq: 10, nomeFinal: 'ATIVIDADES DA PRESIDÊNCIA' },
  '4.02.07.01': { seq: 11, nomeFinal: 'ATIVIDADES GERÊNCIA GERAL' },
  '4.02.05.1.01': { seq: 12, nomeFinal: 'ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO (SEDE)' },
  '4.02.05.1.02': { seq: 14, nomeFinal: 'ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO - CASCAVEL' },
  '4.02.05.1.03': { seq: 15, nomeFinal: 'ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO - LONDRINA' },
  '4.02.05.1.04': { seq: 16, nomeFinal: 'ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO - MARINGÁ' },
  '4.02.05.1.05': { seq: 17, nomeFinal: 'ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO - PATO BRANCO' },
  '4.02.05.1.07': { seq: 18, nomeFinal: 'ATIVIDADES GERÊNCIA DE FISCALIZAÇÃO - CSC DA FISCALIZAÇÃO' },
  '4.02.06.1.01': { seq: 19, nomeFinal: 'ATIVIDADES GERÊNCIA DE ATENDIMENTO (SEDE)' },
  '4.02.06.1.03': { seq: 22, nomeFinal: 'ATIVIDADES GERÊNCIA DE ATENDIMENTO - LONDRINA' },
  '4.02.06.1.07': { seq: 25, nomeFinal: 'ATIVIDADES GERÊNCIA DE ATENDIMENTO - CSC DO ATENDIMENTO' },
  '4.02.03.01.01': { seq: 26, nomeFinal: 'ATIVIDADES GERÊNCIA ADMINISTRATIVA (SEDE)' },
  '4.02.03.01.02': { seq: 28, nomeFinal: 'ATIVIDADES GERÊNCIA ADMINISTRATIVA - CASCAVEL' },
  '4.02.03.01.03': { seq: 29, nomeFinal: 'ATIVIDADES GERÊNCIA ADMINISTRATIVA - LONDRINA' },
  '4.02.03.01.04': { seq: 30, nomeFinal: 'ATIVIDADES GERÊNCIA ADMINISTRATIVA - MARINGÁ' },
  '4.02.03.01.05': { seq: 31, nomeFinal: 'ATIVIDADES GERÊNCIA ADMINISTRATIVA - PATO BRANCO' },
  '4.02.03.01.07': { seq: 32, nomeFinal: 'ATIVIDADES GERÊNCIA ADMINISTRATIVA - CAPACITAÇÃO E TREINAMENTOS' },
  '4.01.04.01.01': { seq: 33, nomeFinal: 'ATIVIDADES ASSESSORIA DE COMUNICAÇÃO' },
  '4.02.04.01.01': { seq: 34, nomeFinal: 'ATIVIDADES GERÊNCIA FINANCEIRA' },
  '4.02.04.01.02': { seq: 35, nomeFinal: 'FUNDO DE APOIO - CAU BÁSICO' },
  '4.01.02.01': { seq: 36, nomeFinal: 'ASSESSORIA JURÍDICA' },
  '4.02.04.01.03': { seq: 37, nomeFinal: 'RESERVA DE CONTINGÊNCIA' },
  '4.01.05.02.18': { seq: 38, nomeFinal: 'ASSISTÊNCIA TÉCNICA EM HABITAÇÃO DE INTERESSE SOCIAL (ATHIS)' },
  '4.02.03.02.02': { seq: 40, nomeFinal: 'PROJETOS GERÊNCIA ADMINISTRATIVA - PDTI - PLANO DIRETOR DE TECNOLOGIA DA INFORMAÇÃO' },
  '4.02.03.02.05': { seq: 41, nomeFinal: 'PROJETOS GERÊNCIA ADMINISTRATIVA - REFORMA DA SEDE PRÓPRIA' },
  '4.01.04.02.03': { seq: 43, nomeFinal: 'PROJETOS ASSESSORIA DE COMUNICAÇÃO - DIA DO ARQUITETO E URBANISTA' },
  '4.01.05.02.11': { seq: 46, nomeFinal: 'PROJETO ESPECÍFICO/ESTRATÉGICO- CAU EDUCA - CADERNO DE ATIVIDADES DA TURMA DA MÔNICA' },
  '4.01.04.02.14': { seq: 47, nomeFinal: 'PROJETO FESTIVAL DA ARQUITETURA' },
  '4.02.03.02.07': { seq: 48, nomeFinal: 'PROJETO AQUISIÇÃO DE IMÓVEIS NAS REGIONAIS DO CAU/PR' },
  '4.01.05.02.12': { seq: 49, nomeFinal: 'PROJETO CÂMARAS TÉCNICAS' },
  '4.01.04.02.01': { seq: 50, nomeFinal: 'PROJETOS ASSESSORIA DE COMUNICAÇÃO - PATROCINIOS' },
  '4.02.07.02.03': { seq: 51, nomeFinal: 'PROJETO ESTRATÉGICO TEIA DE SOLUÇÕES EM ARQUITETURA E URBANISMO P/ DESENVOLV. SUSTENTÁVEL DO PR' },
  '4.01.05.02.14': { seq: 53, nomeFinal: 'PROJETO ESTRATÉGICO AÇÕES PRIORITÁRIAS DO CEAU - PR (PRODUZIR VIDEOCATS)' },
  '4.02.07.02.02': { seq: 55, nomeFinal: 'PROJETO COMISSÃO TEMPORÁRIA DE REVISÃO DO MÉTODOS DE COMUNICAÇÃO' },
  '2.13': { seq: 56, nomeFinal: 'PROJETO CPUA - COMISSÃO TEMPORÁRIA PARA PROMOÇÃO DOS CONCURSOS PÚBLICOS' },
  '2.17': { seq: 57, nomeFinal: 'COMISSÃO TEMPORÁRIA DE ANÁLISE DE PROCESSO ÉTICO' },
  '2.18': { seq: 58, nomeFinal: 'COMISSÕES TEMPORÁRIAS DE PROCESSOS DE SINDICÂNCIAS NO ÂMBITO DO CAU/PR' },
  '4.02.07.02.01': { seq: 59, nomeFinal: 'PROJETO ESPECÍFICO/ESTRATÉGICO - LGPD - LEI DE PROTEÇÃO DE DADOS PESSOAIS' },
  '2.20': { seq: 60, nomeFinal: 'COMISSÃO ESPECIAL DE POLÍTICAS AFIRMATIVAS' },
  '2.19': { seq: 61, nomeFinal: 'COMISSÃO ESPECIAL DE ASSISTÊNCIA TÉCNICA DE HABITAÇÃO DE INTERESSE SOCIAL (CATHIS)' },
  '1.08': { seq: 62, nomeFinal: 'COMISSÃO PERMANENTE DE ÉTICA E INTEGRIDADE' },
  '2.04': { seq: 63, nomeFinal: 'COMISSÃO ELEITORAL TEMPORÁRIA' },
  '4.01.05.02.15': { seq: 64, nomeFinal: 'CÂMARA TEMÁTICA DE PATRIMÔNIO' },
  '1.09.02.01': { seq: 65, nomeFinal: 'CÂMARA TEMÁTICA DE EMERGÊNCIAS CLIMÁTICAS E CIDADES RESILIENTES' },
  '4.01.05.02.16': { seq: 66, nomeFinal: 'CÂMARA TEMÁTICA DE EMPREENDEDORISMO E INOVAÇÃO' },
  '4.02.05.2.11': { seq: 67, nomeFinal: 'PROJETO ESTRATÉGICO - DESENVOLVER PLATAFORMA DE INTEGRAÇÃO E INTELIGÊNCIA DE DADOS DA FISCALIZAÇÃO' },
  '4.02.05.2.12': { seq: 68, nomeFinal: 'PROJETO ESTRATÉGICO - IMPLANTAÇÃO DO PROGRAMA CAU/JR NO ÂMBITO DO CAU/PR' },
  '4.01.05.02.17': { seq: 69, nomeFinal: 'PROJETO ESTRATÉGICO - IMPLANTAÇÃO DO PROGRAMA DE VOTAÇÃO NO ÂMBITO DO CAU/PR' },
  '4.02.03.02.08': { seq: 70, nomeFinal: 'PROJETOS GERÊNCIA ADMINISTRATIVA - SISTEMA DE POWER BI (BUSINESS INTELIGENCE)' },
  '4.02.03.02.09': { seq: 71, nomeFinal: 'PROJETOS GERÊNCIA ADMINISTRATIVA - SISTEMA DE CHAT BOT' },
  '4.02.06.2.05': { seq: 72, nomeFinal: 'PROJETO ESTRATÉGICO - DIAGNÓSTICO E IMPLEMENTAÇÃO DA GESTÃO DOCUMENTAL DO CAU/PR' },
  '1.02.02.01': { seq: 73, nomeFinal: 'PROJETO ESPECÍFICO/ESTRATÉGICO - AÇÕES PRIORITÁRIAS DA CED' },
  '1.02.02.06': { seq: 74, nomeFinal: 'PROJETO ESTRATÉGICO - REALIZAR CAMPANHA EDUCACIOAL-PREVENTIVA SOBRE TEMAS À ÉTICA E DISCIPLINA' },
  '1.09.02.02': { seq: 75, nomeFinal: 'PROJETO ESTRATÉGICO-PUBLIC.MANUAL PARA SOLUÇÕES BASEADAS NA NATUREZA EM CIDADES E COMUNIDADES DO PR' },
  '1.09.02.03': { seq: 76, nomeFinal: 'PROJETO ESTRATÉGICO-EDITAL P/ OFICINAS DE SOLUÇÕES BASEADAS NA NATUREZA EM CIDADES E COMUNIDADES' },
  '1.09.02.04': { seq: 77, nomeFinal: 'PROJETO ESTRATÉGICO-EVENTO "POLÍTICAS AFIRMATIVAS NO CAU" E LANÇAMENTO DE PESQUISA JUNTO DAS IES' }
};

function resolverNomeCentro(centroBruto){
  var codigo = centroBruto.indexOf(' - ') !== -1 ? centroBruto.split(' - ')[0].trim() : centroBruto.trim();
  var m = MAPEAMENTO_CENTROS[codigo];
  if (!m) return { nome: centroBruto, novo: true };
  var seqPadded = (m.seq < 10 ? '0' : '') + m.seq;
  return { nome: seqPadded + ' - ' + m.nomeFinal, novo: false };
}

function parseDetalhadoFromData(data){
  var centros = {};
  var totalGeral = {}; METRICAS_DETALHE.forEach(function(m){ totalGeral[m]=0; });
  var avisos = [];
  var contaAtual=null, centroAtual=null, valoresAtuais=null, posicao=0;

  function zera(){ var o={}; METRICAS_DETALHE.forEach(function(m){ o[m]=0; }); return o; }
  function textoLimpo(v){ return (v===null||v===undefined) ? '' : String(v).replace(/\s+/g,' ').trim(); }
  function fecha(){
    if (!contaAtual || !centroAtual) return;
    if (!centros[centroAtual]) centros[centroAtual] = { contas:{}, subtotal:zera() };
    if (!centros[centroAtual].contas[contaAtual]) centros[centroAtual].contas[contaAtual] = zera();
    METRICAS_DETALHE.forEach(function(m){
      centros[centroAtual].contas[contaAtual][m] += valoresAtuais[m];
      centros[centroAtual].subtotal[m] += valoresAtuais[m];
      totalGeral[m] += valoresAtuais[m];
    });
  }

  for (var i=2;i<data.length;i++){
    var row = data[i] || [];
    var conta = textoLimpo(row[0]);
    var centroBruto = textoLimpo(row[1]);
    var centro = centroBruto ? resolverNomeCentro(centroBruto).nome : '';
    var naData1 = row[3], noExercicio1 = row[4];
    var naData2 = row[6], noExercicio2 = row[7];

    if (conta && centro){
      fecha();
      contaAtual = conta; centroAtual = centro; valoresAtuais = zera(); posicao = 0;
      if (centroBruto && resolverNomeCentro(centroBruto).novo && avisos.indexOf('Centro de custo não mapeado: "'+centroBruto+'" — usando o nome bruto do SISCONT.') === -1){
        avisos.push('Centro de custo não mapeado: "'+centroBruto+'" — usando o nome bruto do SISCONT.');
      }
    }
    if (!contaAtual) continue;

    var esperado = LINHA_BLOCO_DETALHE[posicao];
    if (esperado){
      var naData = esperado.lado==='saldo' ? naData2 : naData1;
      var noExercicio = esperado.lado==='saldo' ? noExercicio2 : noExercicio1;
      // Sem fallback para No Exercício, mesmo se Na Data estiver zerado.
      var valor = naData;
      if (valor === null || valor === undefined || valor === '') throw new Error('Na Data ausente na linha '+(i+1));
      if (typeof valor === 'string') {
        valor = valor.trim().replace(/R\$\s*/g,'').replace(/\s/g,'');
        if (valor.includes(',')) valor = valor.replace(/\./g,'').replace(',','.');
      }
      var numero = Number(valor);
      if (!Number.isFinite(numero)) throw new Error('Na Data inválido na linha '+(i+1));
      valoresAtuais[esperado.metrica] = numero;
    }
    posicao++;
  }
  fecha();

  if (!Object.keys(centros).length) throw new Error('Nenhum centro de custo encontrado no arquivo.');
  return { centros: centros, totalGeral: totalGeral, avisos: avisos };
}

function parseWorkbookDetalhado(file, cb){
  var reader = new FileReader();
  reader.onload = function(e){
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), {type:'array'});
      var ws = wb.Sheets[wb.SheetNames[0]];
      var data = XLSX.utils.sheet_to_json(ws, {header:1, defval:null});
      if (!data.length) throw new Error('Planilha vazia.');
      if (!isRelatorioBrutoSiscont(data)){
        throw new Error('Esse arquivo não parece ser o relatório bruto de Disponibilidade Orçamentária do SISCONT (Conta x Centro de Custo). Confira se exportou o relatório certo.');
      }
      cb(null, parseDetalhadoFromData(data));
    } catch(err){ cb(err); }
  };
  reader.onerror = function(){ cb(new Error('Falha ao ler o arquivo.')); };
  reader.readAsArrayBuffer(file);
}

var preparedImports = [];
var importGeneration = 0;
if (fileInput) fileInput.addEventListener('change', async function(){
  var generation = ++importGeneration;
  preparedImports = []; saveBtn.disabled = true;
  var files = Array.from(fileInput.files || []), results = [], seen = new Set();
  fileInput.disabled = true;
  try {
    var existing = await listSnapshotDates();
    for (var file of files){
      try {
        var det;
        if (/\.pdf$/i.test(file.name)) det = await readPdf(file, resolverNomeCentro, function(n,total){parseStatus.textContent = 'Lendo '+file.name+' — página '+n+' de '+total;});
        else {det = await new Promise(function(resolve,reject){parseWorkbookDetalhado(file,function(err,d){err?reject(err):resolve(d);});});det.date=extractDateFromFilename(file.name);det.origem={formato:'excel',coluna:'na_data',parserVersion:4,arquivo:file.name};}
        if (!det.date) throw new Error('Data não encontrada. Use ddmmaaaa no nome da planilha.');
        if (seen.has(det.date)) throw new Error('Outra seleção já usa esta data. Selecione um arquivo por referência.');
        seen.add(det.date); preparedImports.push(det);
        var t=det.totalGeral;
        results.push('<article class="import-preview"><strong>'+escHtml(file.name)+'</strong><p>Referência: '+fmtDate(det.date)+' · '+Object.keys(det.centros).length+' centros · '+(existing.includes(det.date)?'Substituirá o retrato existente':'Novo retrato')+'</p><p>Saldo orçamentário: '+fmt(t.Orc_Desbloq)+' · Empenhado: '+fmt(t.Empenhado)+' · Liquidado: '+fmt(t.Liquidado)+' · Pago: '+fmt(t.Pago)+'</p>'+(det.origem.formato==='excel'?'<p class="import-warning">O Excel customizado já apresentou divergências em Pago — Na Data. Confira com o PDF antes de salvar.</p>':'<p>Valores extraídos exclusivamente da coluna Na Data do PDF.</p>')+(det.avisos || []).map(function(w){return '<p class="import-warning">'+escHtml(w)+'</p>';}).join('')+'</article>');
      }catch(err){results.push('<p class="import-warning">'+escHtml(file.name)+': '+escHtml(err.message)+'</p>');}
    }
    if(generation!==importGeneration)return;
    parseStatus.innerHTML=results.join('') || 'Selecione os relatórios.';
    saveBtn.textContent='Salvar '+preparedImports.length+' retrato(s) conferido(s)';saveBtn.disabled=!preparedImports.length;
  }catch(err){parseStatus.textContent='Falha ao preparar: '+err.message;}
  finally{fileInput.disabled=false;}
});
if (saveBtn) saveBtn.addEventListener('click', async function(){
  if(!preparedImports.length || currentRole!=='master')return;
  saveBtn.disabled=true;fileInput.disabled=true;
  var remaining=[], messages=[];
  for(var det of preparedImports){
    try{
      await saveSnapshot(det.date,det.centros,det.totalGeral,det.origem);
      messages.push('Salvo: '+fmtDate(det.date));
      Object.keys(det.centros).forEach(function(centro){if(!catState.map[centro])catState.map[centro]=suggestCategory(centro);});
    }catch(err){remaining.push(det);messages.push('Falha em '+fmtDate(det.date)+': '+err.message);}
  }
  try{await saveCategoriasDoc(catState);await initDataAndViews();}catch(err){messages.push('Falha ao atualizar a visualização: '+err.message);}
  preparedImports=remaining;parseStatus.textContent=messages.join(' · ');fileInput.disabled=false;saveBtn.disabled=!remaining.length;saveBtn.textContent=remaining.length?'Tentar salvar novamente':'Salvar retrato(s)';if(!remaining.length)fileInput.value='';
});

function renderSnapshotChips(dates){
  if (!chipsWrap) return;
  if (!dates.length){ chipsWrap.innerHTML = '<span class="muted">Nenhum retrato salvo ainda.</span>'; return; }
  chipsWrap.innerHTML = '';
  dates.forEach(function(d){
    var chip = document.createElement('span'); chip.className='chip'; chip.innerHTML = '<span>'+fmtDate(d)+'</span>';
    var del = document.createElement('button');
    del.innerHTML = '&times;';
    del.title = 'Excluir este retrato';
    del.addEventListener('click', function(){
      var ok = window.confirm('Excluir o retrato de ' + fmtDate(d) + '? Essa ação não pode ser desfeita.');
      if (!ok) return;
      del.disabled = true;
      deleteSnapshot(d).then(function(){
        initDataAndViews();
      }).catch(function(err){
        alert('Não foi possível excluir: ' + err.message);
        del.disabled = false;
      });
    });
    chip.appendChild(del);
    chipsWrap.appendChild(chip);
  });
}
var availableDates = [];
var snapshotsByDate = {};
var dateSlider = document.getElementById('dateSlider');
var dateSliderLabel = document.getElementById('dateSliderLabel');

var referenceMonth = document.getElementById('referenceMonth');
var referenceDate = document.getElementById('referenceDate');
var referenceHeading = document.getElementById('referenceHeading');
function selectReference(date){
  var idx=availableDates.indexOf(date);if(idx<0)return;
  dateSlider.value=idx;dateSliderLabel.textContent=fmtDate(date);
  dateSlider.setAttribute('aria-label','Data de referência');dateSlider.setAttribute('aria-valuetext',fmtDate(date));
  referenceHeading.textContent=fmtDate(date);referenceMonth.value=date.slice(0,7);
  document.getElementById('budgetReferenceSummary').textContent=referenceHeading.textContent;
  referenceDate.replaceChildren();
  availableDates.filter(function(d){return d.slice(0,7)===date.slice(0,7);}).forEach(function(d){var o=new Option(fmtDate(d),d);referenceDate.add(o);});referenceDate.value=date;
  lastCurrentSnap=snapshotsByDate[date];refreshFilteredViews();refreshSimulationInputs();
}
function setupDateSlider(dates, snaps){
  availableDates=dates;snapshotsByDate={};snaps.forEach(function(s,i){snapshotsByDate[dates[i]]=s;});
  dateSlider.min=0;dateSlider.max=Math.max(0,dates.length-1);dateSlider.disabled=!dates.length;
  referenceMonth.disabled=referenceDate.disabled=!dates.length;referenceMonth.replaceChildren();referenceDate.replaceChildren();
  Array.from(new Set(dates.map(function(d){return d.slice(0,7);}))).forEach(function(m){var label=new Date(m+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});referenceMonth.add(new Option(label,m));});
  if(dates.length)selectReference(dates[dates.length-1]);else{dateSliderLabel.textContent=referenceHeading.textContent='Sem retratos';}
}
dateSlider.addEventListener('input',function(){selectReference(availableDates[Number(dateSlider.value)]);});
referenceDate.addEventListener('change',function(){selectReference(referenceDate.value);});
referenceMonth.addEventListener('change',function(){var dates=availableDates.filter(function(d){return d.slice(0,7)===referenceMonth.value;});if(dates.length)selectReference(dates[dates.length-1]);});

// ---------- detalhe por conta contábil (aberto ao clicar num centro de custo) ----------
var viewDetalheCentro = document.getElementById('view-detalheCentro');
var detalheVoltarBtn = document.getElementById('detalheVoltarBtn');
var detalheCentroTitulo = document.getElementById('detalheCentroTitulo');
var detalheCentroData = document.getElementById('detalheCentroData');
var detalheCentroCard = document.getElementById('detalheCentroCard');
var viewAntesDoDetalhe = 'inicio';

function openDetalheCentro(centro,date){
  viewAntesDoDetalhe='inicio';
  showView('detalheCentro');
  detalheCentroTitulo.textContent=centro;
  detalheCentroData.textContent='Referente a '+fmtDate(date);
  const snap=snapshotsByDate[date];
  const result=scopeCenter(snap?.centros?.[centro],expenseScope.value);
  const bloco=result.block;
  renderCenterOwner(centro);
  if(!bloco){detalheCentroCard.innerHTML='<p class="muted">Não há detalhamento por conta para essa data.</p>';return;}
  renderDetalheCentro(bloco,totalBudget(rowsFromSnapshot(snap)).orcado,expenseScope.value,centerFunding(centro,date),centro);
}
detalheVoltarBtn.addEventListener('click',()=>showView(viewAntesDoDetalhe));
function fromSubtotal(v){
  return {orcado:v.Orc_Desbloq+v.Empenhado,empenho:v.Empenhado,liquidacao:v.Liquidado,pagamento:v.Pago,
    saldoOrc:v.Orc_Desbloq,saldoLiq:v.Empenhado-v.Liquidado,saldoPagar:v.Liquidado-v.Pago};
}
function renderCenterOwner(centro){
  const box=document.getElementById('centerOwner');
  const name=ownerFor(centro);
  if(currentRole!=='master'){box.textContent='Responsável: '+(name||'Não informado');return;}
  box.innerHTML='<form class="filter-fields"><label>Responsável pelo centro<input maxlength="120" placeholder="Ainda não informado" /></label><button type="submit" class="btn">Salvar responsável</button></form><p class="source-note" role="status"></p>';
  const form=box.querySelector('form'),input=box.querySelector('input'),status=box.querySelector('p'),save=box.querySelector('button');
  input.value=name;
  const key=centerKey(centro);
  if(name && !Object.hasOwn(catState.responsaveis??{},key)) status.textContent='Responsável padrão. Você pode editar neste centro.';
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(currentRole!=='master'||save.disabled)return;
    const value=input.value.trim(),revision=authRevision;
    save.disabled=true;
    try{
      await setDoc(doc(db,'config','categorias'),{responsaveis:{[key]:value}},
        {mergeFields:[new FieldPath('responsaveis',key)]});
      if(revision!==authRevision)return;
      catState.responsaveis={...catState.responsaveis,[key]:value};
      status.textContent='Responsável salvo.';
      refreshFilteredViews();
    }catch{status.textContent='Não foi possível salvar. Tente novamente.';}
    finally{save.disabled=false;}
  });
}
function renderDetalheCentro(bloco,global,mode,funding,centro){
  const subtotal=fromSubtotal(bloco.subtotal);
  let html=(mode==='all'?'':'<p class="source-note">Recorte: '+scopeLabels[mode]+' · as participações por conta usam a dotação do centro neste recorte.</p>')+rowMetrics(subtotal,global,'do global');
  html+=fundingBadge(funding);
  if(funding.kind==='partial')html+='<p class="source-note">O selo na conta identifica o vínculo pelo PAO 2026 ou por conferência manual, conforme indicado. Não comprova a fonte do saldo atual.</p>';
  html+='<h3 class="account-heading">Contas contábeis</h3><p class="source-note">O orçado de cada conta é comparado com o orçado do centro. As etapas e os saldos são comparados com o orçado da própria conta.</p>';
  for(const conta of Object.keys(bloco.contas||{}).sort((a,b)=>nomeExibicaoConta(a).localeCompare(nomeExibicaoConta(b),'pt-BR'))){
    const planned=plannedRestrictedAccount(centro,conta,funding);
    const confirmed=manuallyConfirmedRestrictedAccount(centro,conta,funding);
    html+='<article class="conta-row"><div class="conta-row-head"><strong class="conta-nome" title="'+escHtml(conta)+'">'+escHtml(nomeExibicaoConta(conta))+'</strong>'+
      (currentRole==='master'?'<button type="button" class="conta-edit-btn" data-conta="'+escHtml(encodeURIComponent(conta))+'">Editar apelido</button>':'')+
      '</div>'+(confirmed!==null?'<span class="funding-chip funding-full" title="'+escHtml(fmt(confirmed)+' identificados em conferência manual; não indica a fonte do saldo atual.')+'">Sobrestado (conferência manual)</span>':planned===null?'':'<span class="funding-chip funding-full" title="'+escHtml(fmt(planned)+' de superávit na programação inicial de 2026; não indica a fonte do saldo atual.')+'">Sobrestado (PAO 2026)</span>')+
      rowMetrics(fromSubtotal(bloco.contas[conta]),subtotal.orcado,'do centro')+'</article>';
  }
  detalheCentroCard.innerHTML=html;
  if(currentRole==='master') detalheCentroCard.querySelectorAll('.conta-edit-btn').forEach(btn=>{
    btn.addEventListener('click',async ()=>{
      if(currentRole!=='master')return;
      const conta=decodeURIComponent(btn.dataset.conta),now=apelidosState.map[conta]||'';
      const novo=window.prompt('Apelido para '+conta,now);
      if(novo===null)return;
      const next={...apelidosState,map:{...apelidosState.map}};
      if(novo.trim())next.map[conta]=novo.trim();else delete next.map[conta];
      const revision=authRevision;
      try{await saveApelidosDoc(next);if(revision===authRevision){apelidosState=next;renderDetalheCentro(bloco,global,mode,funding,centro);}}
      catch{window.alert('Não foi possível salvar o apelido.');}
    });
  });
}

// ---------- minha conta ----------
document.getElementById('changePasswordBtn').addEventListener('click', function(){
  var msg = document.getElementById('passwordMsg');
  var v = document.getElementById('newPasswordInput').value;
  if (!v || v.length < 6){ msg.textContent = 'A senha precisa ter ao menos 6 caracteres.'; return; }
  updatePassword(currentUser, v).then(function(){
    msg.textContent = 'Senha alterada com sucesso.';
    document.getElementById('newPasswordInput').value = '';
  }).catch(function(err){
    msg.textContent = 'Não foi possível trocar agora — faça login novamente e tente de novo (' + err.code + ').';
  });
});

// Balão fora dos cartões e tabelas, com posição limitada à janela.
const tip = document.getElementById('budgetTooltip');
let tipTrigger = null;
let tipPinned = false;
function hideTip(){
  if(tipTrigger) tipTrigger.setAttribute('aria-expanded','false');
  tipTrigger=null;
  tipPinned=false;
  tip.hidden=true;
}
function positionTip(){
  if(!tipTrigger)return;
  if(!tipTrigger.isConnected)return hideTip();
  const anchor=tipTrigger.getBoundingClientRect();
  const width=document.documentElement.clientWidth, height=document.documentElement.clientHeight;
  if(anchor.bottom<=0||anchor.top>=height||anchor.right<=0||anchor.left>=width)return hideTip();
  const edge=8, gap=7;
  const box=tip.getBoundingClientRect();
  const centered=anchor.left+(anchor.width-box.width)/2;
  const left=Math.max(edge,Math.min(centered,width-box.width-edge));
  const above=anchor.top-box.height-gap;
  const preferred=above>=edge?above:anchor.bottom+gap;
  const top=Math.max(edge,Math.min(preferred,height-box.height-edge));
  tip.style.left=left+'px';
  tip.style.top=top+'px';
}
function openTip(trigger,pin=false){
  if(tipTrigger!==trigger) hideTip();
  tipTrigger=trigger;
  tipPinned=pin;
  tip.textContent=trigger.getAttribute('aria-label');
  tip.hidden=false;
  trigger.setAttribute('aria-expanded','true');
  positionTip();
}
document.addEventListener('pointerover',event=>{
  const trigger=event.target.closest('.info-dot');
  if(event.pointerType==='mouse'&&trigger&&!tipPinned)openTip(trigger);
});
document.addEventListener('pointerout',event=>{
  if(event.pointerType==='mouse'&&event.target===tipTrigger&&!tipPinned&&!tipTrigger.matches(':focus-visible'))hideTip();
});
document.addEventListener('focusin',event=>{
  const trigger=event.target.closest('.info-dot');
  if(trigger?.matches(':focus-visible'))openTip(trigger);
});
document.addEventListener('focusout',event=>{
  if(tipTrigger&&tipTrigger===event.target)hideTip();
});
document.addEventListener('click',event=>{
  const trigger=event.target.closest('.info-dot');
  if(!trigger||(trigger===tipTrigger&&tipPinned))hideTip();
  else openTip(trigger,true);
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&tipTrigger)hideTip();
});
window.addEventListener('resize',positionTip);
window.addEventListener('scroll',positionTip,{capture:true,passive:true});
new MutationObserver(()=>{
  if(tipTrigger&&!tipTrigger.isConnected)hideTip();
}).observe(appShell,{childList:true,subtree:true});

const simForm=document.getElementById('simulationForm'),simResults=document.getElementById('simulationResults');
const simType=document.getElementById('simType');
const simCenters=['simSourceCenter','simTargetCenter'].map(id=>document.getElementById(id));
const simAccounts=['simSourceAccount','simTargetAccount'].map(id=>document.getElementById(id));
const transpositionUI=mountTranspositionUI({
  getSnapshots:()=>snapshotsByDate,
  getCurrent:()=>lastCurrentSnap,
  getUser:()=>currentUser,
  canUse:()=>Boolean(currentUser?.uid && currentRole),
  centers:MAPEAMENTO_CENTROS,
  alias:nomeExibicaoConta
});
function refillSelect(select,values,label,placeholder){
  const previous=select.value;
  select.replaceChildren(new Option(placeholder,''));
  for(const value of values) select.add(new Option(label(value),value));
  if(values.includes(previous))select.value=previous;
}
function fillAccounts(i){
  const accounts=lastCurrentSnap?.centros?.[simCenters[i].value]?.contas||{};
  refillSelect(simAccounts[i],Object.keys(accounts).sort((a,b)=>nomeExibicaoConta(a).localeCompare(nomeExibicaoConta(b),'pt-BR')),nomeExibicaoConta,'Selecione a conta');
  simResults.replaceChildren();
}
function updateSimulationType(){
  const supplement=simType.value==='supplement';
  for(const id of ['simSourceCenterLabel','simSourceAccountLabel']) document.getElementById(id).hidden=supplement;
  for(const el of [simCenters[0],simAccounts[0]]) {el.disabled=supplement;el.required=!supplement;}
  document.getElementById('simulationHelp').textContent=supplement
    ? 'Mostra o impacto de um recurso adicional hipotético. Não identifica a fonte nem autoriza suplementação.'
    : 'Usa só o saldo desbloqueado da conta de origem. Não anula empenho e não altera o retrato.';
  simResults.replaceChildren();
}
simType.addEventListener('change',updateSimulationType);
function refreshSimulationInputs(){
  const available=Object.keys(lastCurrentSnap?.centros||{}).sort((a,b)=>a.localeCompare(b,'pt-BR'));
  document.getElementById('simulationDate').textContent=lastCurrentSnap?'Retrato de '+fmtDate(lastCurrentSnap.date):'Selecione um retrato no painel.';
  simCenters.forEach((el,i)=>{refillSelect(el,available,String,'Selecione o centro');fillAccounts(i);});
  updateSimulationType();
  transpositionUI.update();
}
simCenters.forEach((el,i)=>el.addEventListener('change',()=>{simAccounts[i].value='';fillAccounts(i);}));
simForm.addEventListener('input',()=>simResults.replaceChildren());
simForm.addEventListener('submit',event=>{
  event.preventDefault();
  const [source,target]=simCenters.map((el,i)=>{
    const name=simAccounts[i].value,entry=lastCurrentSnap?.centros?.[el.value]?.contas?.[name];
    if(!entry)return null;
    return {id:JSON.stringify([el.value,name]),label:el.value+' · '+nomeExibicaoConta(name),orcado:entry.Orc_Desbloq+entry.Empenhado,empenho:entry.Empenhado,saldo:entry.Orc_Desbloq};
  });
  try{
    const amount=document.getElementById('simAmount').valueAsNumber;
    const global=totalBudget(rowsFromSnapshot(lastCurrentSnap)).orcado;
    const supplement=simType.value==='supplement';
    const result=supplement?simulateSupplement(target,amount,global):simulateTransfer(source,target,amount);
    const globalAfter=supplement?result.global:global;
    const rows=supplement?[[target,result.target]]:[[source,result.source],[target,result.target]];
    const headline=supplement?'Dotação global simulada: '+fmt(global)+' → '+fmt(globalAfter)+'. O empenhado não muda.':
      'Valor transferido na simulação: '+fmt(result.amount)+'. O orçado global e o empenhado não mudam.';
    simResults.innerHTML='<p><strong>'+headline+'</strong></p>'+
      '<table><thead><tr><th>Conta</th><th>Orçado antes</th><th>Orçado depois</th><th>Saldo antes</th><th>Saldo depois</th><th>Empenhado ÷ orçado</th></tr></thead><tbody>'+
      rows.map(([a,b])=>'<tr><td>'+escHtml(a.label)+'</td><td>'+withShare(a.orcado,global,'do global')+'</td><td>'+withShare(b.orcado,globalAfter,'do global')+'</td><td>'+withShare(a.saldo,a.orcado)+'</td><td>'+withShare(b.saldo,b.orcado)+'</td><td>'+displayPct(a.empenho,a.orcado)+' → '+displayPct(b.empenho,b.orcado)+'</td></tr>').join('')+
      '</tbody></table>';
  }catch(e){simResults.textContent=e.message;}
});

window.addEventListener('budget-session-reset',()=>{
  transpositionUI.reset();
  lastCurrentSnap=null;snapshotsByDate={};availableDates=[];
  simForm.reset();ownerFilter.value='';expenseScope.value='all';fundingFilter.value='all';expenseScopeHelp.hidden=true;expenseScopeHelp.textContent='';
  currentCard.replaceChildren();categorySummaryCard.replaceChildren();detalheCentroCard.replaceChildren();
  document.getElementById('centerOwner').replaceChildren();
  refreshSimulationInputs();
});
