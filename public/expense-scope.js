// Grupos e contas analíticas do plano de contas do SISCONT usado nos retratos de 2026.
export const scopeLabels=Object.freeze({
  all:'Todas as despesas', payroll:'Só folha', 'no-payroll':'Sem folha', travel:'Pack Viagem',
  perDiem:'Diárias', tickets:'Passagens', mobility:'Locomoção', boarding:'Auxílio embarque/desembarque',
});
const travelKinds=new Set(['perDiem','tickets','mobility','boarding']);
const root='6.2.2.1.1.01.';
const fields=['Orc_Desbloq','Empenhado','Liquidado','Pago'];
const accountCode=name=>String(name).match(/^\s*(\d+(?:\.\d+)+)(?=\s|[-–—]|$)/)?.[1];
const under=(code,prefix)=>code===prefix||code.startsWith(prefix+'.');
export function accountKind(name){
  const code=accountCode(name);
  if(!code)return null;
  if(under(code,root+'01.02')||under(code,root+'03.02'))return 'perDiem';
  if(under(code,root+'03.03'))return 'mobility';
  if(['001','002','003'].some(end=>under(code,root+'04.06.'+end)))return 'tickets';
  if(['004','005','006'].some(end=>under(code,root+'04.06.'+end)))return 'boarding';
  if(under(code,root+'01.01')||under(code,root+'03.01.002')||under(code,root+'03.01.004'))return 'payroll';
  return 'other';
}
const asCents=value=>typeof value==='number'&&Number.isFinite(value)&&Number.isSafeInteger(Math.round(value*100))?Math.round(value*100):null;

// A seleção é uma nova visão do retrato, nunca uma alteração em suas contas ou no subtotal original.
export function scopeCenter(block,mode){
  if(mode==='all')return {status:'ok',block};
  const source=Object.entries(block?.contas||{});
  if(!source.length)return {status:'incomplete'};
  const totals=fields.map(()=>0), chosen=fields.map(()=>0), accounts=[];
  for(const [name,amounts] of source){
    const kind=accountKind(name);
    const cents=fields.map(key=>asCents(amounts?.[key]));
    if(!kind||cents.includes(null))return {status:'incomplete'};
    for(let i=0;i<fields.length;i++)totals[i]+=cents[i];
    const include=mode==='no-payroll'?kind!=='payroll':mode==='travel'?travelKinds.has(kind):kind===mode;
    if(include){
      accounts.push([name,amounts]);
      for(let i=0;i<fields.length;i++)chosen[i]+=cents[i];
    }
  }
  if(fields.some((key,i)=>!Number.isSafeInteger(totals[i])||asCents(block?.subtotal?.[key])!==totals[i]))return {status:'incomplete'};
  if(!accounts.length)return {status:'empty'};
  return {status:'ok',block:{...block,contas:Object.fromEntries(accounts),subtotal:Object.fromEntries(fields.map((key,i)=>[key,chosen[i]/100]))}};
}
