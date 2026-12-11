import {itemCode,resolveTranspositionCenter,validateTransposition,buildTranspositionDocument,upsertSigners,brl} from './transposition.js?v=2';
import {compareTransposition} from './transposition-history.js?v=1';
const MANUAL='__tr_manual__';
const $=id=>document.getElementById(id);
function control(tag,attrs={},txt){
  const e=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs))e[k]=v;
  if(txt!==undefined)e.textContent=txt;
  return e;
}
function field(label,element){const box=control('label',{},label);box.append(element);return box;}
function options(select,list,empty){
  select.replaceChildren(new Option(empty,''),...list.map(x=>new Option(x[1],x[0])));
}
export function mountTranspositionUI({getSnapshots,getCurrent,getUser,getRole,centers,alias}){
  const panel=$('trPanel'), form=$('trForm'), preview=$('trPreview'), printBody=$('trPrintContent'), open=$('trOpen');
  const date=$('trDate'), name=$('trName'), role=$('trRole'), saved=$('trSaved'), signerStatus=$('trSignerStatus');
  const balance=$('trTotals'), message=$('trMessage'), confirm=$('trConfirm'), confirmLabel=$('trConfirmLabel');
  const setters={origins:$('trOrigins'),destinations:$('trDestinations')};
  let model={origins:[],destinations:[]},snapshot=null, roster=[], currentDocument=null;
  const reference=$('trReference'), archive=$('trSavedDocuments'), archivePreview=$('trSavedPreview');
  let archiveMessage='';
  const key=()=>getUser()?.uid ? 'historico:signers:v1:'+getUser().uid : '';
  function hydrate(){
    try{roster=upsertSigners([],JSON.parse(localStorage.getItem(key())||'[]'));}catch{roster=[];}
    options(saved,roster.map((p,i)=>[String(i),p.name+' — '+p.role]),'Escolher responsável salvo');
  }
  function persist(next){
    if(getRole()!=='master'||!key())return false;
    try{localStorage.setItem(key(),JSON.stringify(next));hydrate();return true;}
    catch{signerStatus.textContent='O navegador não permitiu salvar o cadastro.';return false;}
  }
  function remember(){
    if(!name.value.trim()||!role.value.trim())return;
    if(persist(upsertSigners(roster,[{name:name.value,role:role.value}]))){
      signerStatus.textContent='Nome e cargo salvos neste navegador.';
    }
  }
  [name,role].forEach(e=>e.addEventListener('change',remember));
  saved.addEventListener('change',()=>{
    if(saved.value==='')return;
    const selected=roster[Number(saved.value)];if(!selected)return;
    name.value=selected.name;role.value=selected.role;signerStatus.textContent='Responsável selecionado.';invalidate();
  });
  $('trSignerImport').addEventListener('change',async e=>{
    const file=e.target.files?.[0];const current=key();
    if(!file||getRole()!=='master')return;
    try{
      if(file.size>160000)throw Error();
      const parsed=JSON.parse(await file.text());
      if(current!==key())return;
      if(!Array.isArray(parsed)||!parsed.length||parsed.length>400)throw Error();
      if(parsed.some(p=>typeof p?.name!=='string'||typeof p?.role!=='string'||!p.name.trim()||!p.role.trim()||p.name.length>150||p.role.length>160))throw Error();
      if(persist(upsertSigners(roster,parsed)))signerStatus.textContent='Lista de responsáveis importada neste navegador.';
    }catch{signerStatus.textContent='Não consegui importar. Selecione o arquivo JSON de responsáveis.';}
    finally{e.target.value='';}
  });
  function amount(raw){
    if(!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(raw.trim()))return NaN;
    const [a,b='']=raw.replace(',','.').split('.');
    return Number(a)*100+Number(b.padEnd(2,'0'));
  }
  function displayTotals(){
    const sums=Object.values(model).map(rows=>rows.reduce((acc,r)=>acc+(Number.isSafeInteger(amount(r.value))?amount(r.value):0),0));
    balance.textContent='Origem: '+brl(sums[0])+'  ·  Destino: '+brl(sums[1])+'  ·  Diferença: '+brl(sums[0]-sums[1]);
  }
  function invalidate(){
    currentDocument=null;preview.replaceChildren();printBody.replaceChildren();$('trPrint').disabled=true;$('trSaveDocument').disabled=true;message.textContent='';
    confirmLabel.hidden=true;confirm.checked=false;displayTotals();
  }
  function getAccount(r){
    if(r.raw===MANUAL){
      const byCode=Object.keys(snapshot?.centros?.[r.center]?.contas||{}).find(x=>itemCode(x)?.code===r.manualCode.trim());
      return byCode?itemCode(byCode):{code:r.manualCode.trim(),name:r.manualName.trim()};
    }
    return itemCode(r.raw);
  }
  function asRow(r){
    const center=resolveTranspositionCenter(r.center,centers)||{code:r.centerCode.trim(),name:r.centerName.trim()};
    const account=getAccount(r);
    const accounts=snapshot?.centros?.[r.center]?.contas||{};
    const lookup=r.raw===MANUAL?Object.keys(accounts).find(x=>itemCode(x)?.code===account?.code):r.raw;
    return {center,account,amount:amount(r.value),balance:accounts[lookup]?.Orc_Desbloq};
  }
  function fillRows(side, focus=false){
    const host=setters[side];host.replaceChildren();
    const rows=model[side];
    const cs=Object.keys(snapshot?.centros||{}).sort((a,b)=>a.localeCompare(b,'pt-BR'));
    rows.forEach((r,i)=>{
      const section=control('div',{className:'tr-entry'});
      const center=control('select',{required:true});
      options(center,cs.map(k=>{const e=resolveTranspositionCenter(k,centers);return [k,e?e.code+' — '+e.name:k];}),'Selecione o centro');
      center.value=r.center;
      const account=control('select',{required:true});
      const available=snapshot?.centros?.[r.center]?.contas||{};
      const opts=Object.keys(available).sort((a,b)=>alias(a).localeCompare(alias(b),'pt-BR')).map(k=>{
        const parsed=itemCode(k);return [k,parsed?parsed.code+' — '+alias(k):alias(k)];
      });
      if(r.center)opts.push([MANUAL,'Digitar código e nome da conta']);
      options(account,opts,'Selecione a conta');account.value=r.raw;
      function textInput(key,label,max,opts={}){
        const input=control('input',{type:'text',maxLength:max,value:r[key],...opts});
        input.addEventListener('input',()=>{r[key]=input.value;invalidate();});
        return field(label,input);
      }
      const remove=control('button',{type:'button',className:'btn'},'Remover');
      remove.setAttribute('aria-label','Remover linha '+(i+1));remove.disabled=rows.length===1;
      remove.addEventListener('click',()=>{rows.splice(i,1);fillRows(side);invalidate();});
      center.addEventListener('change',()=>{r.center=center.value;r.raw='';r.centerCode='';r.centerName='';fillRows(side);invalidate();host.children[i].querySelectorAll('select')[1].focus();});
      account.addEventListener('change',()=>{r.raw=account.value;fillRows(side);invalidate();host.children[i].querySelectorAll('select')[1].focus();});
      section.append(field('Centro de custo',center),field('Conta contábil',account),textInput('value','Valor (R$)',15,{inputMode:'decimal',placeholder:'0,00',required:true}),remove);
      if(r.center&&!resolveTranspositionCenter(r.center,centers)){
        section.append(textInput('centerCode','Código do centro',50,{required:true}),textInput('centerName','Nome do centro',220,{required:true}));
      }
      if(r.raw===MANUAL){
        section.append(textInput('manualCode','Código da conta',50,{required:true}),textInput('manualName','Nome da conta',220,{required:true}));
      } else if(r.raw&& !itemCode(r.raw)){
        const warn=control('small',{},'Esta conta veio sem código no retrato. Selecione a opção para digitar o código e nome.');
        section.append(warn);
      }
      host.append(section);
    });
    if(focus)host.lastElementChild?.querySelector('select')?.focus();
  }
  function blank(x={}){return {center:x.center||'',raw:x.raw||'',value:x.value||'',manualCode:'',manualName:'',centerCode:'',centerName:''};}
  $('trAddOrigin').addEventListener('click',()=>{model.origins.push(blank());fillRows('origins',true);invalidate();});
  $('trAddDestination').addEventListener('click',()=>{model.destinations.push(blank());fillRows('destinations',true);invalidate();});
  function shownDate(d){return d?d.split('-').reverse().join('/'):'—';}
  function updateReference(dateValue){
    const dates=Object.keys(getSnapshots()||{}).filter(k=>getSnapshots()[k]?.centros).sort().reverse();
    options(reference,dates.map(d=>[d,shownDate(d)]),'Selecione um retrato');
    reference.value=dates.includes(dateValue)?dateValue:dates[0]||'';
    snapshot=getSnapshots()?.[reference.value]??null;
    $('trSnapshot').textContent=snapshot?'Retrato usado: '+shownDate(snapshot.date)+'. Não altera o retrato nem faz lançamento.':'Não há retrato disponível.';
    fillRows('origins');fillRows('destinations');invalidate();
  }
  reference.addEventListener('change',()=>updateReference(reference.value));
  open.addEventListener('click',()=>{
    if(getRole()!=='master')return;
    if(!panel.hidden){panel.hidden=true;open.textContent='Novo documento';open.setAttribute('aria-expanded','false');invalidate();return;}
    model={origins:[blank()],destinations:[blank()]};
    form.reset();hydrate();signerStatus.textContent='';
    panel.hidden=false;open.textContent='Fechar formulário';open.setAttribute('aria-expanded','true');
    updateReference(getCurrent()?.date);date.focus();
  });
  form.addEventListener('input',e=>{if(e.target!==confirm&&e.target.type!=='file')invalidate();});
  form.addEventListener('submit',e=>{
    e.preventDefault();if(getRole()!=='master')return;
    const wasConfirmed=confirm.checked;invalidate();
    const data={date:date.value,name:name.value,role:role.value,justification:$('trJustification').value,
      origins:model.origins.map(asRow),destinations:model.destinations.map(asRow)};
    try{
      const result=validateTransposition(data);
      if(result.notices.length&&!wasConfirmed){
        message.textContent=result.notices.join(' ')+' Marque a confirmação para gerar a minuta.';
        confirmLabel.hidden=false;confirm.focus();return;
      }
      const rendered=buildTranspositionDocument(data,result);
      preview.replaceChildren(rendered);currentDocument={data,result,reference:reference.value};
      $('trPrint').disabled=false;$('trSaveDocument').disabled=false;
      message.textContent=result.notices.length?'Minuta preparada, com ressalva de saldo não verificado.':'Documento conferido. Você já pode salvar em PDF.';
      remember();
    }catch(e){message.textContent=e.message;}
  });
  const archiveKey=()=>getUser()?.uid?'historico:transpositions:v1:'+getUser().uid:'';
  function readArchive(){
    if(!archiveKey()||getRole()!=='master')return [];
    try{const entries=JSON.parse(localStorage.getItem(archiveKey())||'[]');return Array.isArray(entries)?entries.filter(e=>e?.data?.date&&Array.isArray(e.data.origins)&&Array.isArray(e.data.destinations)&&e.result).slice(0,200):[];}
    catch{return [];}
  }
  function archivePut(records){
    if(!archiveKey()||getRole()!=='master')return false;
    try{localStorage.setItem(archiveKey(),JSON.stringify(records));return true;}
    catch{return false;}
  }
  function print(data,result){
    if(getRole()!=='master')return;
    printBody.replaceChildren(buildTranspositionDocument(data,result));
    const original=document.title;
    document.title='Solicitação de transposição - '+data.date;
    document.body.classList.add('tr-printing');
    try{window.print();}finally{document.body.classList.remove('tr-printing');document.title=original;printBody.replaceChildren();}
  }
  $('trPrint').addEventListener('click',()=>{if(currentDocument)print(currentDocument.data,currentDocument.result);});
  $('trSaveDocument').addEventListener('click',()=>{
    if(!currentDocument||getRole()!=='master')return;
    const records=readArchive();
    if(records.length>=200){message.textContent='O arquivo local chegou ao limite de 200 documentos. Salve a cópia em PDF.';return;}
    const item={...currentDocument,id:crypto.randomUUID(),savedAt:new Date().toISOString()};
    if(!archivePut([item,...records])){message.textContent='O navegador não salvou o documento. Use a opção de salvar em PDF.';return;}
    $('trSaveDocument').disabled=true;message.textContent='Documento arquivado neste navegador. Veja a conferência abaixo.';
    renderArchive();
  });
  const badge={
    pending:'Aguardando retratos antes e depois',
    incomplete:'Conferência incompleta',
    compatible:'✓ Variação compatível nos retratos',
    unchanged:'Sem variação na dotação',
    different:'Variação diferente da prevista'
  };
  function evidenceBox(item,resultBox,end){
    const compared=compareTransposition(item.data,getSnapshots(),centers,end);
    const signed=raw=>raw==null?'—':raw>0?'+'+brl(raw):brl(raw);
    resultBox.replaceChildren(control('p',{className:'tr-archive-badge'},badge[compared.kind]||badge.pending));
    if(compared.options.length>0){
      const select=control('select');
      options(select,compared.options.map(d=>[d,shownDate(d)]),'Selecione o retrato posterior');
      select.value=compared.after;
      select.addEventListener('change',()=>evidenceBox(item,resultBox,select.value));
      resultBox.append(field('Comparar com o retrato de',select));
    }
    if(compared.before&&compared.after)resultBox.append(control('p',{className:'source-note'},'Base: '+shownDate(compared.before)+' · Comparação: '+shownDate(compared.after)+' · Dotação = saldo desbloqueado + empenhado.'));
    if(compared.rows.length){
      const wrap=control('div',{className:'tr-archive-table'}),table=control('table'),head=control('thead'),row=control('tr');
      for(const col of ['Centro de custo / conta','Esperado','Observado'])row.append(control('th',{},col));
      head.append(row);table.append(head);
      const tb=control('tbody');
      for(const line of compared.rows){
        const r=control('tr');
        for(const cell of [line.center.code+' / '+line.account.code,signed(line.expected),signed(line.delta)])r.append(control('td',{},cell));
        tb.append(r);
      }
      table.append(tb);wrap.append(table);resultBox.append(wrap);
    }
  }
  function renderArchive(){
    archive.replaceChildren();
    if(getRole()!=='master')return;
    const items=readArchive();
    if(archiveMessage)archive.append(control('p',{role:'status'},archiveMessage));
    if(!items.length){archive.append(control('p',{className:'muted'},'Nenhum documento salvo neste navegador.'));return;}
    for(const item of items){
      const card=control('article'),top=control('div',{className:'tr-archive-row'});
      top.append(control('strong',{},shownDate(item.data.date)+' · '+brl(item.result.sum)+' · '+item.data.name));
      const openSaved=control('button',{className:'btn',type:'button'},'Abrir prévia');
      const pdf=control('button',{className:'btn',type:'button'},'Salvar PDF');
      const evidence=control('details'),result=control('div');
      evidence.append(control('summary',{},'Conferir dotação nas contas'),result);
      const forBadge=compareTransposition(item.data,getSnapshots(),centers);
      top.append(openSaved,pdf,control('span',{className:'tr-archive-badge'},badge[forBadge.kind]));
      openSaved.addEventListener('click',()=>{
        archivePreview.replaceChildren(buildTranspositionDocument(item.data,item.result));
        archivePreview.scrollIntoView({block:'start',behavior:'smooth'});
      });
      pdf.addEventListener('click',()=>print(item.data,item.result));
      evidence.addEventListener('toggle',()=>{if(evidence.open)evidenceBox(item,result);});
      card.append(top,evidence);
      archive.append(card);
    }
  }
  function reset(){
    if(!panel.hidden){panel.hidden=true;open.textContent='Novo documento';open.setAttribute('aria-expanded','false');form.reset();invalidate();}
    snapshot=null;
    preview.replaceChildren();printBody.replaceChildren();archive.replaceChildren();archivePreview.replaceChildren();roster=[];signerStatus.textContent='';archiveMessage='';
  }
  return {reset,update(){
    open.hidden=getRole()!=='master'||!Object.keys(getSnapshots()||{}).length;
    if($('view-transposicoes').style.display!=='none')renderArchive();
  }};
}
