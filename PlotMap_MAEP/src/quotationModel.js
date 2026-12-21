export const UNIT_FACTORS = { sqft: 1, cent: 435.6, acre: 43560 };
export const UNIT_LABELS = { sqft: 'Sq.ft', cent: 'Cent', acre: 'Acre' };
const round = n => Math.round((n + Number.EPSILON)*100)/100;
export const amount = n => '₹' + Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
export const indiaToday = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const lineValue = p => round(p.area*p.rate)+round(p.roadArea*p.roadRate);
export function quoteTotals(q) {
  const sum = fn => round(q.plots.reduce((s,p)=>s+fn(p),0));
  const plotArea=sum(p=>p.area*UNIT_FACTORS[p.unit]), roadArea=sum(p=>p.roadArea*UNIT_FACTORS[p.unit]);
  const land=sum(p=>round(p.area*p.rate)), road=sum(p=>round(p.roadArea*p.roadRate));
  const subtotal=round(land+road+Number(q.registration)+Number(q.documentation)+Number(q.development));
  const total=round(subtotal-q.discount);
  return {plotArea,roadArea,totalArea:round(plotArea+roadArea),land,road,subtotal,total,balance:round(total-q.advance)};
}
export function emptyQuote() {
  return {customer:'',phone:'',address:'',project:'',projectId:'',slug:'',location:'',approval:'',validUntil:indiaToday(),plots:[],registration:0,documentation:0,development:0,discount:0,advance:0,emiMonths:0,maps:'',video:'',layout:'',notes:''};
}
export function validateQuote(raw,{admin=false}={}) {
  if (!raw || typeof raw!=='object') throw Error('Enter quotation details.');
  const str=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))throw Error('Missing or invalid quotation text.');return v.trim();};
  const num=(v,positive=false)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e8||(positive&&v===0))throw Error('Enter valid positive plot area and rates, and non-negative charges.');return v;};
  const link=v=>{const s=str(v,1000);if(s){let u;try{u=new URL(s);}catch{throw Error('Enter a valid HTTPS link.');}if(u.protocol!=='https:')throw Error('Use HTTPS links only.');}return s;};
  const q={...emptyQuote(),customer:str(raw.customer,100,true),phone:str(raw.phone,10,true),address:str(raw.address,300),project:str(raw.project,120,true),projectId:str(raw.projectId,16,true),slug:str(raw.slug,100,true),location:str(raw.location,200),approval:str(raw.approval,120),validUntil:str(raw.validUntil,10,true),maps:link(raw.maps),video:link(raw.video),layout:link(raw.layout),notes:str(raw.notes,600)};
  if(!/^[6-9]\d{9}$/.test(q.phone))throw Error('Enter a valid 10-digit Indian mobile number.');
  if(!/^\d+$/.test(q.projectId)||!/^[a-z0-9_-]+$/.test(q.slug))throw Error('Select a valid project.');
  const date=new Date(q.validUntil+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(q.validUntil)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==q.validUntil||q.validUntil<indiaToday())throw Error('Validity date must be today or later.');
  if(!Array.isArray(raw.plots)||raw.plots.length<1||raw.plots.length>30)throw Error('Select 1 to 30 plots.');
  const ids=new Set();
  q.plots=raw.plots.map(p=>{
    const id=str(p.id,40,true),number=str(p.number,40,true);
    if(ids.has(id))throw Error('Each plot can be included only once.');ids.add(id);
    if(!Object.hasOwn(UNIT_FACTORS,p.unit))throw Error('Select a supported area unit.');
    if(p.roadArea===''||p.roadArea==null)throw Error('Confirm the road area for every plot (enter 0 if none).');
    return {id,number,unit:p.unit,area:num(p.area,true),roadArea:num(p.roadArea),rate:num(p.rate,true),roadRate:num(p.roadRate),survey:str(p.survey,100),facing:str(p.facing,30),roadWidth:str(p.roadWidth,40),dimensions:str(p.dimensions,200)};
  });
  for (const k of ['registration','documentation','development','discount','advance','emiMonths'])q[k]=num(raw[k]);
  if(q.discount>0&&!admin)throw Error('Only Admin can issue discounted quotations.');
  if(!Number.isInteger(q.emiMonths)||q.emiMonths>120)throw Error('Installment months must be 0–120.');
  const t=quoteTotals(q);
  if(t.subtotal>1e12||q.discount>t.subtotal||q.advance>t.total)throw Error('Check discount, advance, and total amount.');
  return q;
}
export function publicQuote(q){const {phone,address,...safe}=q;return safe;}
