// Fonte de planejamento: Anexo 2 público do PAO 2026. Unidade = reais.
export const fundingSource = 'https://transparencia.caupr.gov.br/wp-content/uploads/2026/04/Metas-e-Resultados-CAUPR-2026.pdf';
const partial = {26:220000,28:6000,29:6000,30:6000,31:6000,33:70000};
const full = {41:5750000,46:210000,48:2000000,51:200000,53:42000,59:322000,67:50000,68:50000,69:20000,72:30000,73:26400,74:40000,75:100000,76:40000,77:88540};
export const fundingLabels = {
  full:'Sobrestado (superávit)',
  partial:'Parcialmente sobrestado',
  review:'Fonte a confirmar',
  unlisted:'Sem vínculo no Anexo 2',
  unknown:'Sem classificação'
};
const rawToSeq = {'4.02.03.01.01':26,'4.02.03.01.02':28,'4.02.03.01.03':29,'4.02.03.01.04':30,'4.02.03.01.05':31,'4.01.04.01.01':33,'4.02.03.02.02':40,'4.02.03.02.05':41,'4.01.05.02.11':46,'4.02.03.02.07':48,'4.02.07.02.03':51,'4.01.05.02.14':53,'4.02.07.02.01':59,'4.02.05.2.11':67,'4.02.05.2.12':68,'4.01.05.02.17':69,'4.02.06.2.05':72,'1.02.02.01':73,'1.02.02.06':74,'1.09.02.02':75,'1.09.02.03':76,'1.09.02.04':77};
export function fundingStatus(name,date,knownCenter=false){
  if(!/^2026-\d\d-\d\d$/.test(date||'')) return {kind:'unknown',planned:null};
  const code=String(name).split(/\s+-\s+/)[0].trim();
  const seq=Object.hasOwn(rawToSeq,code)?rawToSeq[code]:knownCenter&&/^\d{1,2}$/.test(code)?Number(code):0;
  if(Object.hasOwn(full,seq)) return {kind:'full',planned:full[seq]};
  if(Object.hasOwn(partial,seq)) return {kind:'partial',planned:partial[seq]};
  // O retrato não discrimina a fonte de cada parcela no PDTI após transposições.
  if(seq===40) return {kind:'review',planned:null};
  return {kind:knownCenter?'unlisted':'unknown',planned:null};
}
// Vínculos da programação inicial, conciliados com a proposta por centro de custo.
const regionalFurniture = {'6.2.2.1.1.02.01.03.001':6000};
const plannedPartialAccounts = {
  28:regionalFurniture,29:regionalFurniture,30:regionalFurniture,31:regionalFurniture,
  33:{'6.2.2.1.1.02.01.03.010.001':50000,'6.2.2.1.1.02.01.03.010.003':20000}
};
const manuallyConfirmedAccounts = {26:{'6.2.2.1.1.02.01.03.001':120000,'6.2.2.1.1.02.01.03.002':30000,'6.2.2.1.1.02.01.03.010.001':20000}};
export function plannedRestrictedAccount(center,account,funding){
  return restrictedAccountFrom(plannedPartialAccounts,center,account,funding);
}
export function manuallyConfirmedRestrictedAccount(center,account,funding){
  return restrictedAccountFrom(manuallyConfirmedAccounts,center,account,funding);
}
function restrictedAccountFrom(mapping,center,account,funding){
  if(funding?.kind!=='partial')return null;
  const centerCode=String(center).split(/\s+-\s+/)[0].trim();
  const seq=Object.hasOwn(rawToSeq,centerCode)?rawToSeq[centerCode]:/^\d{1,2}$/.test(centerCode)?Number(centerCode):0;
  const code=String(account).trim().match(/^(\d+(?:\.\d+)+)(?=\s|[-–—]|$)/)?.[1];
  const accounts=mapping[seq];
  return accounts && Object.hasOwn(accounts,code) ? accounts[code] : null;
}
export function fundingTotals(rows){
  const out={fullBalance:0,partialBalance:0,partialPlanned:0,unlistedBalance:0,reviewBalance:0};
  for(const row of rows){
    const cents=Math.round(row.saldoOrc*100);
    switch(row.funding.kind){
      case 'full':out.fullBalance+=cents;break;
      case 'partial':out.partialBalance+=cents;out.partialPlanned+=row.funding.planned*100;break;
      case 'unlisted':out.unlistedBalance+=cents;break;
      default:out.reviewBalance+=cents;
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k,v])=>[k,v/100]));
}
