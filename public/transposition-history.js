import {itemCode,resolveTranspositionCenter,validDate} from './transposition.js?v=2';
const round = v => typeof v==='number'&&Number.isFinite(v) ? Math.round(v*100):null;
const key = (center,account)=>center+'|'+account;
export function comparisonDates(requestDate, snapshots, comparisonEnd){
  const dates=Object.keys(snapshots??{}).filter(d=>validDate(d)&&snapshots[d]?.centros&&d.slice(0,4)===requestDate.slice(0,4)).sort();
  const before=dates.filter(d=>d<requestDate).at(-1)??'';
  const options=dates.filter(d=>d>=requestDate);
  const after=options.includes(comparisonEnd)?comparisonEnd:options.at(-1)??'';
  return {before,after,options};
}
function balances(snapshot,mapping){
  const values=new Map();
  for(const [raw,c] of Object.entries(snapshot?.centros??{})){
    const center=resolveTranspositionCenter(raw,mapping);
    if(!center)continue;
    for(const [acct,total] of Object.entries(c.contas??{})){
      const parsed=itemCode(acct);
      if(!parsed)continue;
      const k=key(center.code,parsed.code);
      const freed=round(total?.Orc_Desbloq),encumbered=round(total?.Empenhado);
      values.set(k,values.has(k)||freed===null||encumbered===null?null:freed+encumbered);
    }
  }
  return values;
}
export function compareTransposition(doc,snapshots,mapping,comparisonEnd){
  const {before,after,options}=comparisonDates(doc.date,snapshots,comparisonEnd);
  if(!before||!after)return {kind:'pending',before,after,options,rows:[]};
  const indexA=balances(snapshots[before],mapping),indexB=balances(snapshots[after],mapping);
  const lines=new Map();
  for(const [entries,sign] of [[doc.origins,-1],[doc.destinations,1]]){
    for(const line of entries){
      const k=key(line.center.code,line.account.code);
      const previous=lines.get(k)?.expected??0;
      lines.set(k,{center:line.center,account:line.account,expected:previous+sign*line.amount});
    }
  }
  const rows=[...lines].map(([k,row])=>{
    const a=indexA.get(k),b=indexB.get(k);
    return {...row,before:a??null,after:b??null,delta:a==null||b==null?null:b-a};
  });
  const incomplete=rows.some(r=>r.delta===null);
  const kind=incomplete?'incomplete':rows.every(r=>r.delta===r.expected)?'compatible':rows.every(r=>r.delta===0)?'unchanged':'different';
  return {kind,before,after,options,rows};
}
