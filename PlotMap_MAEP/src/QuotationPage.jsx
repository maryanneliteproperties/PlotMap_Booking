import { useEffect, useMemo, useState } from 'react';
import { GEOMETRIES } from './App.jsx';
import { AD0, makeApi } from './adminData.js';
import { emptyQuote, validateQuote, quoteTotals, amount, UNIT_FACTORS, UNIT_LABELS, lineValue, indiaToday } from './quotationModel.js';
import { PHONE } from './config.js';
import './QuotationPage.css';

const read=async(action,auth={},data)=>{
  const response=await fetch('/api/quotations?action='+action,{method:data===undefined?'GET':'POST',headers:{...auth,...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});
  const json=await response.json().catch(()=>({}));
  if(!response.ok||!json.ok)throw Error(json.error||'Quotation request failed.');
  return json;
};
const fetchJson=async url=>{const r=await fetch(url,{cache:'no-store'});const j=await r.json();if(!r.ok||!j.ok)throw Error(j.error||'Could not load project.');return j;};
const linkFor=row=>window.location.origin+'/quotation#'+row.token;
const active=row=>row.status!=='revoked'&&row.quote.validUntil>=indiaToday();
const statusText=row=>row.status==='published'&&!active(row)?'expired':row.status;
const wa=(phone,text)=>'https://wa.me/91'+phone+'?text='+encodeURIComponent(text);
const mapLink=q=>window.location.origin+'/'+q.slug+(GEOMETRIES[q.slug]?'/layout':'');
const quoteLinks=(q,number,url)=>[['Open interactive quotation',url],['View plot layout',mapLink(q)],['Google Maps',q.maps],['Site video',q.video],['Approved layout',q.layout],['WhatsApp enquiry',wa(PHONE,'Quotation '+number)]].filter(([,u])=>u);
function Field({label,value,onChange,type='text',required=false}){
  return <label className="qt-field">{label}<input required={required} type={type} value={value} min={type==='number'?0:undefined} step={type==='number'?'any':undefined} onChange={e=>onChange(type==='number'?(e.target.value===''?'':Number(e.target.value)):e.target.value)}/></label>;
}
function QuoteSummary({quote:q,number}){
  const t=quoteTotals(q);
  const charges=[['Plot value',amount(t.land)],['Road charges',t.road===0?'Free':amount(t.road)],['Registration',amount(q.registration)],['Documentation',amount(q.documentation)],['Development',amount(q.development)],['Discount',amount(q.discount)]];
  return <article className="qt-preview">
    <div className="qt-hero"><img src="/mary-ann-sidebar-white-logo.svg" alt="Mary Ann Elite Properties"/><div><span>Property quotation</span><h2>{q.project||'Select project'}</h2><p>{q.location}</p><small>{number} · Valid until {q.validUntil}</small></div></div>
    <div className="qt-preview-body"><p>Prepared for <strong>{q.customer||'Customer'}</strong></p>{q.approval&&<p>Approval: {q.approval}</p>}
      {q.plots.map(p=><div key={p.id} className="qt-plot-preview"><div className="qt-spread"><strong>Plot {p.number}</strong><strong>{amount(lineValue(p))}</strong></div><dl className="qt-grid"><div><dt>Plot area</dt><dd>{p.area||'—'} {UNIT_LABELS[p.unit]}</dd></div><div><dt>Road area</dt><dd>{p.roadArea===''?'Not entered':p.roadArea+' '+UNIT_LABELS[p.unit]}</dd></div><div><dt>Total area</dt><dd>{Number(p.area)+Number(p.roadArea)} {UNIT_LABELS[p.unit]}</dd></div><div><dt>Rate / {UNIT_LABELS[p.unit]}</dt><dd>{amount(p.rate)}</dd></div><div><dt>Road rate</dt><dd>{Number(p.roadRate)===0?'Free':amount(p.roadRate)+' / '+UNIT_LABELS[p.unit]}</dd></div>{p.survey&&<div><dt>Survey</dt><dd>{p.survey}</dd></div>}{p.facing&&<div><dt>Facing</dt><dd>{p.facing}</dd></div>}{p.roadWidth&&<div><dt>Road width</dt><dd>{p.roadWidth}</dd></div>}{p.dimensions&&<div><dt>Dimensions</dt><dd>{p.dimensions}</dd></div>}</dl></div>)}
      <div className="qt-area"><div className="qt-spread"><span>Total plot area</span><strong>{t.plotArea} Sq.ft</strong></div><div className="qt-spread"><span>Total road area</span><strong>{t.roadArea} Sq.ft</strong></div><div className="qt-spread"><span>Combined area</span><strong>{t.totalArea} Sq.ft ({(t.totalArea/435.6).toFixed(3)} cents)</strong></div></div>
      {charges.map(([label,v])=><div className="qt-spread" key={label}><span>{label}</span><strong>{v}</strong></div>)}
      <div className="qt-total"><span>Total quotation</span><h2>{amount(t.total)}</h2><div className="qt-spread"><span>Proposed advance</span><b>{amount(q.advance)}</b></div><div className="qt-spread"><span>Balance</span><b>{amount(t.balance)}</b></div></div>
      {q.emiMonths>0&&<p className="qt-note">Illustrative installment: {amount(t.balance/q.emiMonths)} per month for {q.emiMonths} months (before any interest or further charges).</p>}
      {q.notes&&<p className="qt-note">{q.notes}</p>}
    </div>
  </article>;
}
async function downloadPdf(q,number,url){
  const [{jsPDF},{default:html2canvas}]=await Promise.all([import('jspdf'),import('html2canvas')]);
  const pdf=new jsPDF({unit:'mm',format:'a4'}),t=quoteTotals(q);
  const pages=[];
  for(let i=0;i<q.plots.length;i+=3)pages.push(q.plots.slice(i,i+3).flatMap(p=>['Plot '+p.number+'  •  '+amount(lineValue(p)),'Plot area: '+p.area+' '+UNIT_LABELS[p.unit]+'    Road area: '+p.roadArea+' '+UNIT_LABELS[p.unit],'Combined: '+(p.area+p.roadArea)+' '+UNIT_LABELS[p.unit]+'   Rate: '+amount(p.rate)+' / '+UNIT_LABELS[p.unit],'Road rate: '+(p.roadRate===0?'FREE':amount(p.roadRate)+' / '+UNIT_LABELS[p.unit]),[p.survey&&'Survey: '+p.survey,p.facing&&'Facing: '+p.facing,p.roadWidth&&'Road width: '+p.roadWidth].filter(Boolean).join('  |  '),p.dimensions,'']));
  pages.push(['Total plot area: '+t.plotArea+' Sq.ft','Total road area: '+t.roadArea+' Sq.ft','Combined area: '+t.totalArea+' Sq.ft / '+(t.totalArea/435.6).toFixed(3)+' cents','Plot value: '+amount(t.land),'Road charges: '+(t.road===0?'FREE':amount(t.road)),'Registration: '+amount(q.registration),'Documentation: '+amount(q.documentation),'Development: '+amount(q.development),'Discount: '+amount(q.discount),'TOTAL: '+amount(t.total),'Proposed advance: '+amount(q.advance),'Balance: '+amount(t.balance),q.emiMonths?'Illustrative installment: '+amount(t.balance/q.emiMonths)+' per month × '+q.emiMonths+' (before additional charges)':'',q.notes]);
  for(let i=0;i<pages.length;i++){
    if(i)pdf.addPage();
    const el=document.createElement('div');el.style.cssText='position:fixed;left:-10000px;top:0;width:794px;padding:38px;color:#19382e;background:#fff;box-sizing:border-box;font:17px "Noto Sans Tamil",Arial,sans-serif;overflow-wrap:anywhere';
    const add=(s,style='')=>{const n=document.createElement('div');n.textContent=s;n.style.cssText=style;el.append(n);};
    add('MARY ANN ELITE PROPERTIES','font-size:26px;font-weight:bold;border-bottom:3px solid #d9a94e;padding-bottom:10px');add('PROPERTY QUOTATION  |  '+number,'font-weight:bold;margin-top:16px');add(q.project+' • '+q.location,'font-size:22px;font-weight:bold;margin-top:10px');add('Prepared for: '+q.customer+'  |  Valid until: '+q.validUntil,'margin:9px 0');if(q.approval)add('Approval: '+q.approval);
    for(const s of pages[i])add(s,s.startsWith('TOTAL:')?'font-weight:bold;font-size:24px;margin:12px 0':'padding:4px 0;min-height:12px');
    const logo=document.createElement('img');logo.src='/mary-ann-logo.svg';logo.alt='';logo.style.cssText='display:block;width:140px;height:auto;margin-bottom:12px';el.prepend(logo);
    document.body.append(el);
    try{
      await logo.decode().catch(()=>{logo.remove();});
      await document.fonts.ready;
      const canvas=await html2canvas(el,{scale:2,backgroundColor:'#ffffff'});const h=Math.min(223,190*canvas.height/canvas.width),w=h*canvas.width/canvas.height;
      pdf.addImage(canvas.toDataURL('image/jpeg',.94),'JPEG',(210-w)/2,8,w,h);
      pdf.setFontSize(11);pdf.setTextColor(20,95,65);
      quoteLinks(q,number,url).forEach(([title,href],j)=>pdf.textWithLink(title,12,238+j*8,{url:href}));
      pdf.setFontSize(9);pdf.setTextColor(80);pdf.text((i+1)+' / '+pages.length,196,289,{align:'right'});
    }finally{el.remove();}
  }
  pdf.save(number+'.pdf');
}
export function CustomerQuotation(){
  const token=window.location.hash.slice(1),[row,setRow]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false);
  useEffect(()=>{document.body.classList.add('quotation-public-mode');document.title='Property quotation | Mary Ann Elite Properties';const meta=document.createElement('meta');meta.name='robots';meta.content='noindex,nofollow';document.head.append(meta);let live=true;read('view',{},{token}).then(r=>{if(live)setRow(r.quotation);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;meta.remove();document.body.classList.remove('quotation-public-mode');};},[token]);
  async function accept(){if(!confirmed||busy)return;setBusy(true);setError('');try{await read('accept',{},{token});setRow(r=>({...r,status:'accepted'}));}catch(e){setError(e.message);}finally{setBusy(false);}}
  if(!row)return <main className="qt-public"><div className="qt-card" role="status">{error||'Loading quotation…'}</div></main>;
  const q=row.quote;
  return <main className="qt-public"><QuoteSummary quote={q} number={row.number}/><section className="qt-card qt-actions">{quoteLinks(q,row.number,window.location.href).slice(1).map(([label,url])=><a className="qt-btn secondary" href={url} key={label} target="_blank" rel="noopener noreferrer">{label}</a>)}<a className="qt-btn secondary" target="_blank" rel="noopener noreferrer" href={wa(PHONE,'I would like a site visit for '+row.number)}>Book site visit</a><button className="qt-btn secondary" type="button" onClick={()=>downloadPdf(q,row.number,window.location.href).catch(e=>setError(e.message))}>Download PDF</button></section>{row.status==='accepted'?<div className="qt-card qt-success">Quotation accepted. Our team will contact you. This is not a completed booking or payment.</div>:<section className="qt-card"><label className="qt-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I confirm the quoted plot details and price. Acceptance does not reserve or book a plot.</label><button className="qt-btn" type="button" disabled={!confirmed||busy} onClick={accept}>{busy?'Submitting…':'Accept quotation'}</button></section>}{error&&<p className="qt-error" role="alert">{error}</p>}</main>;
}
export default function QuotationPage({pin,employeeToken,role}){
  const initial=useMemo(()=>new URLSearchParams(window.location.search),[]);
  const auth=useMemo(()=>employeeToken?{'x-employee-token':employeeToken}:{'x-admin-pin':pin},[pin,employeeToken]);
  const [projects,setProjects]=useState([]),[project,setProject]=useState(initial.get('project')||''),[inventory,setInventory]=useState([]),[inventoryBusy,setInventoryBusy]=useState(false),[inventoryError,setInventoryError]=useState('');
  const [q,setQ]=useState(emptyQuote),[rows,setRows]=useState([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[editing,setEditing]=useState(initial.has('project')),[plotSearch,setPlotSearch]=useState(''),[search,setSearch]=useState('');
  const update=(key,v)=>setQ(old=>({...old,[key]:v}));
  const patch=(id,key,v)=>setQ(old=>({...old,plots:old.plots.map(p=>p.id===id?{...p,[key]:v}:p)}));
  const refresh=async()=>{const j=await read('list',auth);setRows(j.quotations||[]);};
  useEffect(()=>{let live=true;fetchJson('/api/projects').then(j=>{if(live)setProjects(j.projects||[]);}).catch(e=>{if(live)setError(e.message);});read('list',auth).then(j=>{if(live)setRows(j.quotations||[]);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[auth]);
  useEffect(()=>{
    const item=projects.find(p=>p.slug===project);if(!item)return;
    const g=GEOMETRIES[project]||(item.geometry&&{...item.geometry,key:item.geometry.key||item.slug,projectId:item.project_id,projectName:item.name});if(!g)return;
    let live=true;setInventoryBusy(true);setInventory([]);setInventoryError('');
    Promise.all([fetchJson('/api/plots?project_id='+encodeURIComponent(g.projectId)),fetchJson('/api/map-edits?project='+encodeURIComponent(g.key))]).then(([statuses,edits])=>{
      if(!live)return;
      const ax=makeApi({...AD0(),...(edits.data||{})},g);
      const options=g.P.map(([id])=>({id:String(id),number:ax.lbl(id),area:Number(ax.areaOf(id))||0,rate:Number(ax.rate)||0,status:statuses.plots?.[ax.lbl(id)]||statuses.plots?.[String(id)]||'Unverified'}));
      setInventory(options);
      const pre=initial.get('project')===project?options.find(p=>p.id===initial.get('plot')&&['Available','Reserved'].includes(p.status)):null;
      setQ(old=>old.slug===project&&old.plots.length?old:{...old,project:item.name,slug:project,projectId:String(g.projectId),location:item.location||'',plots:pre?[newPlot(pre)]:[]});
    }).catch(e=>{if(live)setInventoryError(e.message+' Check shared layout and live inventory before creating a quotation.');}).finally(()=>{if(live)setInventoryBusy(false);});
    return()=>{live=false;};
  },[project,projects,initial]);
  function newPlot(p){return {id:p.id,number:p.number,area:p.area||'',roadArea:'',rate:p.rate||'',roadRate:0,unit:'sqft',survey:'',facing:'',roadWidth:'',dimensions:''};}
  function toggle(p){setQ(old=>({...old,plots:old.plots.some(row=>row.id===p.id)?old.plots.filter(row=>row.id!==p.id):old.plots.length<30?[...old.plots,newPlot(p)]:old.plots}));}
  function changeProject(slug){setProject(slug);setQ(old=>({...old,project:'',projectId:'',slug:'',plots:[]}));}
  function changeUnit(p,unit){const a=UNIT_FACTORS[p.unit],b=UNIT_FACTORS[unit],r=n=>n===''?'':Number((n*a/b).toFixed(6)),rate=n=>n===''?'':Number((n*b/a).toFixed(6));setQ(old=>({...old,plots:old.plots.map(v=>v.id===p.id?{...v,unit,area:r(v.area),roadArea:r(v.roadArea),rate:rate(v.rate),roadRate:rate(v.roadRate)}:v)}));}
  async function publish(e){e.preventDefault();if(busy)return;setError('');setNotice('');let valid;try{valid=validateQuote(q,{admin:role==='admin'});}catch(ex){setError(ex.message);return;}setBusy(true);try{const r=await read('publish',auth,valid);setEditing(false);setNotice('Created '+r.quotation.number+'. Share the PDF or customer link below.');await refresh();}catch(ex){setError(ex.message);}finally{setBusy(false);}}
  async function action(fn,message){setError('');setNotice('');try{await fn();setNotice(message);}catch(ex){setError(ex.message);}}
  function revise(row){setProject(row.quote.slug);setQ({...row.quote,discount:role==='admin'?row.quote.discount:0,validUntil:row.quote.validUntil<indiaToday()?indiaToday():row.quote.validUntil});setEditing(true);window.scrollTo(0,0);}
  const matches=rows.filter(r=>[r.number,r.quote.customer,r.quote.project,r.quote.phone,statusText(r)].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <section className="qt-module"><div className="qt-spread qt-heading"><div><h2>Quotation management</h2><p>Select plots from your projects and send a customer quotation.</p></div><button className="qt-btn" type="button" onClick={()=>{setQ(emptyQuote());setProject('');setEditing(!editing);setError('');}}>{editing?'Close form':'+ New quotation'}</button></div>
    <div className="qt-kpis">{[['Recent quotations',rows.length],['Active',rows.filter(r=>r.status==='published'&&active(r)).length],['Viewed',rows.filter(r=>r.viewed_at).length],['Accepted',rows.filter(r=>r.status==='accepted').length]].map(([k,v])=><div className="qt-card" key={k}><span>{k}</span><h2>{v}</h2></div>)}</div>
    {error&&<p className="qt-error" role="alert">{error}</p>}{notice&&<p className="qt-success" role="status">{notice}</p>}
    {editing&&<div className="qt-editor"><form className="qt-card qt-form" onSubmit={publish}><h3>Create quotation</h3><div className="qt-grid">
      { [['customer','Customer name'],['phone','Mobile number','tel'],['address','Address'],['validUntil','Valid through','date']].map(([k,l,t])=><Field key={k} label={l} type={t} required={k!=='address'} value={q[k]} onChange={v=>update(k,v)}/>)}
      <label className="qt-field">Project<select value={project} onChange={e=>changeProject(e.target.value)} required><option value="">Select project</option>{projects.map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label><Field label="Location" value={q.location} onChange={v=>update('location',v)}/><Field label="Approval number" value={q.approval} onChange={v=>update('approval',v)}/></div>
      {project&&<><h3>Select plots ({q.plots.length})</h3><a className="qt-link" href={mapLink({...q,slug:project})} target="_blank" rel="noreferrer">Open project map ↗</a><input className="qt-search" placeholder="Find plot number" value={plotSearch} onChange={e=>setPlotSearch(e.target.value)}/>{inventoryBusy?<p>Loading live inventory…</p>:inventoryError?<p className="qt-error">{inventoryError}</p>:<div className="qt-picker">{inventory.filter(p=>p.number.toLowerCase().includes(plotSearch.toLowerCase())).map(p=><button key={p.id} type="button" disabled={!['Available','Reserved'].includes(p.status)} className={'qt-tile '+(q.plots.some(v=>v.id===p.id)?' selected':'')} onClick={()=>toggle(p)}><b>{p.number}</b><small>{p.area||'Area unknown'}{p.area?' Sq.ft':''}</small><small>{p.status}</small></button>)}</div>}</>}
      {q.plots.map(p=><section className="qt-plot-edit" key={p.id}><div className="qt-spread"><strong>Plot {p.number}</strong><button type="button" className="qt-btn secondary" onClick={()=>update('plots',q.plots.filter(v=>v.id!==p.id))}>Remove</button></div><div className="qt-grid"><label className="qt-field">Area / rate unit<select value={p.unit} onChange={e=>changeUnit(p,e.target.value)}>{Object.entries(UNIT_LABELS).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>{[['area','Plot area'],['roadArea','Road area (0 if none)'],['rate','Plot rate per unit'],['roadRate','Road rate (0 = free)']].map(([k,l])=><Field key={k} type="number" required label={l} value={p[k]} onChange={v=>patch(p.id,k,v)}/>)}{[['survey','Survey number'],['facing','Facing'],['roadWidth','Road width'],['dimensions','N / S / E / W dimensions']].map(([k,l])=><Field key={k} label={l} value={p[k]} onChange={v=>patch(p.id,k,v)}/>)}</div></section>)}
      <p className="qt-note">Verify map area before publishing. Road area is entered separately; unknown areas must be confirmed manually.</p>
      <div className="qt-grid">{[['registration','Registration charges'],['documentation','Documentation charges'],['development','Development charges'],['advance','Proposed advance'],['emiMonths','Installment months (0 if none)'],...(role==='admin'?[['discount','Discount']]:[])].map(([k,l])=><Field type="number" required key={k} label={l} value={q[k]} onChange={v=>update(k,v)}/>)}{[['maps','Google Maps URL'],['video','Site video URL'],['layout','Approved layout URL'],['notes','Terms / notes']].map(([k,l])=><Field key={k} label={l} value={q[k]} onChange={v=>update(k,v)}/>)}</div><button className="qt-btn" disabled={busy||inventoryBusy||!!inventoryError||!q.plots.length}>{busy?'Publishing…':'Publish quotation & create link'}</button>
    </form><QuoteSummary quote={q} number="Preview"/></div>}
    <div className="qt-card"><div className="qt-spread"><h3>Quotation history</h3><input className="qt-search" placeholder="Search customer, project, number" value={search} onChange={e=>setSearch(e.target.value)}/><button className="qt-btn secondary" type="button" onClick={()=>action(refresh,'Refreshed.')}>Refresh</button></div>{matches.length===0?<p>No quotations in this list.</p>:matches.map(row=><div className="qt-history" key={row.id}><div className="qt-spread"><div><strong>{row.quote.customer} · {row.quote.project}</strong><p>{row.number} · Plots {row.quote.plots.map(p=>p.number).join(', ')} · {row.owner_name}</p></div><div><b>{amount(quoteTotals(row.quote).total)}</b><p>{statusText(row)}{row.viewed_at?' · Viewed':''}</p></div></div><div className="qt-actions"><button type="button" className="qt-btn secondary" onClick={()=>revise(row)}>Duplicate / revise</button>{active(row)&&<><button className="qt-btn secondary" type="button" onClick={()=>action(()=>navigator.clipboard.writeText(linkFor(row)),'Link copied.')}>Copy link</button><button className="qt-btn secondary" type="button" onClick={()=>action(()=>downloadPdf(row.quote,row.number,linkFor(row)),'PDF generated.')}>PDF</button><a className="qt-btn" href={wa(row.quote.phone,'Hello '+row.quote.customer+', your Mary Ann Elite Properties quotation: '+linkFor(row))} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}{role==='admin'&&row.status==='published'&&<button type="button" className="qt-btn danger" onClick={()=>{if(confirm('Revoke this quotation link?'))action(async()=>{await read('revoke',auth,{id:row.id});await refresh();},'Quotation revoked.');}}>Revoke</button>}</div></div>)}</div>
  </section>;
}
