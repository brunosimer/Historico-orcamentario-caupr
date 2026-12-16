const CODE = /^\d+(?:\.\d+)+$/;
const tidy = value => typeof value === 'string' ? value.trim().replace(/\s+/g,' ') : '';
const cents = value => typeof value==='number' && Number.isFinite(value) ? Math.round(value*100) : NaN;
export const brl = i => (i/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function itemCode(value){
  const m=tidy(value).match(/^(\d+(?:\.\d+)+)\s*(?:(?:[-–—])\s*)?(.+)$/);
  if(!m || !CODE.test(m[1]) || !m[2].trim() || /^[\d.]/.test(m[2].trim()))return null;
  return {code:m[1],name:m[2].trim()};
}
export function resolveTranspositionCenter(value, centers){
  const raw=itemCode(value);
  if(raw)return raw;
  const match=tidy(value).match(/^(\d+)\s*[-–—]\s*(.+)$/);
  if(!match)return null;
  const seq=Number(match[1]);
  const entry=Object.entries(centers).find(([,row])=>row.seq===seq);
  if(entry)return {code:entry[0],name:entry[1].nomeFinal};
  if(seq===39&&/patroc[ií]nios/i.test(match[2])){
    const compatible=centers['4.01.04.02.01'];
    if(compatible&&/patroc[ií]nios/i.test(compatible.nomeFinal))return {code:'4.01.04.02.01',name:compatible.nomeFinal};
  }
  return null;
}
export function validDate(value){
  if(typeof value!=='string' || !/^20\d\d-\d\d-\d\d$/.test(value))return null;
  const d=new Date(value+'T12:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value?d:null;
}
export function validateTransposition(doc){
  if(!validDate(doc.date))throw Error('Informe a data da transposição.');
  if(!tidy(doc.name)||!tidy(doc.role))throw Error('Informe nome e cargo do responsável.');
  if(!doc.origins?.length||!doc.destinations?.length)throw Error('Inclua pelo menos uma origem e um destino.');
  const sourceGroups=new Map(), targetKeys=new Set(), notices=new Set();
  const check=(list,origin)=>list.reduce((sum,row,i)=>{
    const side=origin?'Origem':'Destino';
    if(!CODE.test(row.center?.code||'')||!tidy(row.center?.name))throw Error(side+' '+(i+1)+': confirme o código e o nome do centro.');
    if(!CODE.test(row.account?.code||'')||!tidy(row.account?.name))throw Error(side+' '+(i+1)+': informe o código e o nome da conta.');
    if(!Number.isSafeInteger(row.amount)||row.amount<=0||!Number.isSafeInteger(sum+row.amount))throw Error(side+' '+(i+1)+': informe um valor maior que zero, em reais e centavos.');
    const key=row.center.code+'|'+row.account.code;
    if(origin){
      const group=sourceGroups.get(key)||{sum:0,balance:null,row};
      group.sum+=row.amount;
      const available=cents(row.balance);
      if(Number.isSafeInteger(available))group.balance=group.balance===null?available:Math.min(group.balance,available);
      sourceGroups.set(key,group);
    } else targetKeys.add(key);
    return sum+row.amount;
  },0);
  const sum=check(doc.origins,true), totalDestination=check(doc.destinations,false);
  if(sum!==totalDestination)throw Error('Os totais de origem e destino precisam ser iguais: '+brl(sum)+' × '+brl(totalDestination)+'.');
  for(const [key,g] of sourceGroups){
    if(targetKeys.has(key))throw Error('A mesma conta no mesmo centro aparece na origem e no destino. Revise as linhas.');
    if(g.balance===null)notices.add('Origem '+g.row.center.code+' / '+g.row.account.code+': saldo não verificado no retrato.');
    else if(g.sum>g.balance)notices.add('Origem '+g.row.center.code+' / '+g.row.account.code+': saldo desbloqueado insuficiente no retrato ('+brl(g.balance)+' para '+brl(g.sum)+' solicitados).');
  }
  return {sum,notices:[...notices]};
}
export function upsertSigners(list, batch){
  const byName=new Map();
  for(const person of [...list,...batch]){
    const name=tidy(person?.name),role=tidy(person?.role);
    if(!name||!role||name.length>150||role.length>160)continue;
    const key=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleUpperCase('pt-BR');
    byName.set(key,{name,role});
  }
  return [...byName.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).slice(0,400);
}
function el(tag,txt,cls){
  const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;
}
function linesTable(list,label,total){
  const t=el('table',undefined,'tr-doc-table'),thead=el('thead');
  const columns=el('colgroup');for(const part of ['44%','37%','19%']){const c=el('col');c.style.width=part;columns.append(c);}t.append(columns);
  const band=el('tr'),head=el('th',label,'tr-band');head.colSpan=3;band.append(head);thead.append(band);
  const cols=el('tr');for(const v of ['CONTA','CENTRO CUSTO','VALOR (R$)'])cols.append(el('th',v));thead.append(cols);t.append(thead);
  const body=el('tbody');
  for(const row of list){
    const tr=el('tr');tr.append(el('td',row.account.code+' – '+row.account.name),el('td',row.center.code+' – '+row.center.name),el('td',brl(row.amount),'tr-money'));body.append(tr);
  }
  const tr=el('tr',undefined,'tr-total');const th=el('th','Total:', 'tr-money');th.colSpan=2;tr.append(th,el('td',brl(total),'tr-money'));body.append(tr);t.append(body);return t;
}
export function buildTranspositionDocument(doc,result){
  const sheet=el('article',undefined,'tr-sheet');
  const image=el('img');image.className='tr-document-logo';image.src='./timbre-transposicao.png';image.alt='CAU/PR e Serviço Público Federal';
  const date=validDate(doc.date).toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'});
  sheet.append(image,el('h2','SOLICITAÇÃO DE TRANSPOSIÇÃO','tr-document-title'),el('p','Curitiba, '+date+'.','tr-document-date'));
  const projects=el('table',undefined,'tr-projects');
  const distinct=list=>[...new Map(list.map(r=>[r.center.code,r.center.code+' – '+r.center.name])).values()].join('\n');
  for(const [label,list] of [['PROJETO/ATIVIDADE: (ORIGEM)',doc.origins],['PROJETO/ATIVIDADE: (DESTINO)',doc.destinations]]){
    const row=el('tr');row.append(el('th',label),el('td',distinct(list)));projects.append(row);
  }
  sheet.append(projects,el('p','Prezados,','tr-indent'),el('p','Solicitamos a transposição orçamentária de '+brl(result.sum)+', conforme os quadros de ORIGEM e DESTINO.','tr-indent'),
    linesTable(doc.origins,'ORIGEM:',result.sum),linesTable(doc.destinations,'DESTINO:',result.sum));
  const paragraph=tidy(doc.justification)||'Transposição orçamentária para suplementar '+doc.destinations.map(r=>'a conta de '+r.account.name+' no centro de custo '+r.center.name).join('; ')+'.';
  const box=el('section',undefined,'tr-justification');box.append(el('h3','JUSTIFICATIVA:'),el('p',paragraph));sheet.append(box);
  if(result.notices.length){
    const caution=el('section',undefined,'tr-unverified');
    caution.append(el('p','Emissão para instrução do processo. Antes de efetivar a transposição, confirme saldo suficiente na origem, após a anulação do empenho quando aplicável. Este documento não comprova liberação de saldo.'));
    for(const notice of result.notices)caution.append(el('p',notice));
    sheet.append(caution);
  }
  sheet.append(el('p','Sem mais para o momento, nos colocamos à sua inteira disposição, reiterando nossos votos de elevada estima e consideração.','tr-close'),
    el('p','Atenciosamente,','tr-close'));
  const sig=el('div',undefined,'tr-signature');sig.append(el('div',tidy(doc.name).toLocaleUpperCase('pt-BR')),el('div',tidy(doc.role).toLocaleUpperCase('pt-BR')),el('div','SEDE CURITIBA'));sheet.append(sig);
  return sheet;
}
