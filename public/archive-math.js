export const stages = {empenho:'Empenhado',liquidacao:'Liquidado',pagamento:'Pago'};
export function budgetPercent(amount, base){
  return Number.isFinite(amount) && Number.isFinite(base) && base > 0 ? amount/base*100 : null;
}
export function executionMatches(row, stage, minimum, maximum){
  if (minimum === '' && maximum === '') return true;
  const low = minimum === '' ? -Infinity : Number(minimum);
  const high = maximum === '' ? Infinity : Number(maximum);
  const pct = budgetPercent(row[stage], row.orcado);
  return pct !== null && pct + 1e-9 >= low && pct - 1e-9 <= high;
}
export const guidelines2026 = [
  {id:'fiscalizacao',name:'Fiscalização',limit:25,kind:'min',base:'RAL',note:'Inclua somente despesas elegíveis à fiscalização, como salários de fiscais em atividade, custeio dos veículos, capacitação e telefonia móvel. Não inclua aquisição ou aluguel de imóveis nem aquisição de automóveis.'},
  {id:'athis',name:'ATHIS',limit:3,kind:'min',base:'RAL',note:'Use as despesas dos projetos de assistência técnica em habitação de interesse social que atendem às diretrizes.'},
  {id:'capacitacao',name:'Capacitação',limit:2,kind:'min',base:'Folha total',note:'Base: salários, encargos, benefícios e rescisões. Numerador: ações elegíveis do plano de capacitação.'},
  {id:'pessoal',name:'Despesas com pessoal',limit:60,kind:'max',base:'Receitas correntes',note:'Exclua benefícios e rescisões indenizatórias do numerador. A diretriz também prevê restrições se a execução superar 57% da base.'},
  {id:'reserva',name:'Reserva de contingência',limit:2,kind:'max',base:'RAL',note:'Use a dotação da atividade de reserva de contingência.'},
  {id:'parcerias',name:'Parcerias',limit:5,kind:'max',base:'RAL',note:'Use apenas parcerias elegíveis vinculadas ao objetivo Expandir a atuação em rede com parceiros públicos e privados.'}
];
export function evaluateGuideline(rule, value, base, type){
  const pct = budgetPercent(value,base);
  if (pct === null || value < 0) return {pct:null,status:'Informe os valores conferidos'};
  if (rule.kind === 'min' && type === 'execucao') return {pct,status:'Indicativo de execução; limite da programação'};
  if ((rule.kind === 'min' && pct + 1e-9 < rule.limit) || (rule.kind === 'max' && pct - 1e-9 > rule.limit)) return {pct,status:'Fora do limite'};
  return {pct,status:rule.id==='pessoal' && type==='execucao' && pct > 57+1e-9 ? 'Acima de 57%: verificar restrições' : 'Dentro do limite informado'};
}
export function simulateTransfer(source, target, amount){
  if (!source || !target || source.id===target.id) throw new Error('Selecione contas diferentes. Elas podem ser do mesmo centro.');
  const cents = asCents;
  const n = cents(amount);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Informe um valor maior que zero.');
  if (![source,target].every(x=>[x.orcado,x.empenho,x.saldo].every(v=>Number.isSafeInteger(cents(v))))) throw new Error('Dados insuficientes para simular.');
  if (n > cents(source.saldo)) throw new Error('O valor supera o saldo desbloqueado da origem. A simulação não considera anulação de empenho.');
  function apply(x, change){
    return {...x,orcado:(cents(x.orcado)+change)/100,saldo:(cents(x.saldo)+change)/100};
  }
  return {amount:n/100,source:apply(source,-n),target:apply(target,n)};
}

const asCents = amount => typeof amount==='number' && Number.isFinite(amount) ? Math.round(amount*100) : NaN;

// Unidades confirmadas para 2026. Não inferir vínculo por palavras soltas:
// um projeto ou comissão pode mencionar a mesma área sem pertencer a ela.
const ownerCodes = {
  GEFIS: new Set(['4.02.05.1.01','4.02.05.1.02','4.02.05.1.03','4.02.05.1.04','4.02.05.1.05','4.02.05.1.07']),
  GEADM: new Set(['4.02.03.01.01','4.02.03.01.02','4.02.03.01.03','4.02.03.01.04','4.02.03.01.05','4.02.03.01.07',
    '4.02.03.02.02','4.02.03.02.05','4.02.03.02.07','4.02.03.02.08','4.02.03.02.09']),
  GEFIN: new Set(['4.02.04.01.01']),
  GEJUR: new Set(['4.01.02.01']),
  GAB: new Set(['4.01.05.01','4.01.04.01.01','4.01.04.02.01','4.01.04.02.03','4.01.05.02.18'])
};
const ownerLabels = {
  GEFIS: /^ATIVIDADES(?: DA)? GERENCIA DE FISCALIZACAO\b/,
  GEADM: /^(?:(?:ATIVIDADES|PROJETOS)(?: DA)? GERENCIA ADMINISTRATIVA\b|PROJETO AQUISICAO DE IMOVEIS NAS REGIONAIS DO CAU\/PR$)/,
  GEFIN: /^ATIVIDADES(?: DA)? GERENCIA FINANCEIRA\b/,
  GEJUR: /^(?:ATIVIDADES (?:DA )?)?ASSESSORIA JURIDICA$/,
  GAB: /^(?:ATIVIDADES (?:DA PRESIDENCIA|(?:DO )?GABINETE)$|GABINETE$|(?:ATIVIDADES|PROJETOS)(?: DA)? ASSESSORIA DE COMUNICACAO\b|ASSISTENCIA TECNICA (?:EM|DE) HABITACAO DE INTERESSE SOCIAL \(ATHIS\)$)/
};
export function defaultCenterOwner(center) {
  const label=String(center??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  const match=label.match(/^([\d.]+)(?:\s*-\s*|$)/);
  const code=match?.[1];
  if(code?.includes('.')){
    for(const [unit,codes] of Object.entries(ownerCodes)) if(codes.has(code)) return unit;
    return '';
  }
  const name=match?label.slice(match[0].length):label;
  for(const [unit,pattern] of Object.entries(ownerLabels)) if(pattern.test(name)) return unit;
  return '';
}
export function simulateSupplement(target, amount, globalBefore) {
  if(!target) throw new Error('Selecione a conta de destino.');
  const n=asCents(amount), g=asCents(globalBefore), budget=asCents(target.orcado), balance=asCents(target.saldo);
  if(!Number.isSafeInteger(n)||n<=0) throw new Error('Informe um valor maior que zero.');
  if(![g,budget,balance,asCents(target.empenho),g+n,budget+n,balance+n].every(Number.isSafeInteger)) throw new Error('Dados insuficientes para simular.');
  return {amount:n/100,target:{...target,orcado:(budget+n)/100,saldo:(balance+n)/100},global:(g+n)/100};
}
