import { randomBytes } from 'node:crypto';
import { verifyAdmin } from '../lib/admin-session.mjs';
import { verifyEmployeeToken } from './employee-auth.mjs';
import { validateQuote,publicQuote,indiaToday } from '../../src/quotationModel.js';

const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const config=()=>({url:(process.env.SUPABASE_URL||'').replace(/\/+$/,''), key:(process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim()});
const fields='id,number,token,owner_name,quote,status,created_at,viewed_at,accepted_at';
async function db(c,table,method,params={},body) {
  const headers={apikey:c.key,Authorization:'Bearer '+c.key,Accept:'application/json'};
  if(body!==undefined){headers['Content-Type']='application/json';headers.Prefer='return=representation';}
  const r=await fetch(c.url+'/rest/v1/'+encodeURIComponent(table)+'?'+new URLSearchParams(params),{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw Error('Quotation database request failed. Check PlotMap quotation SQL setup.');
  return data;
}
async function identity(c,request,adminCheck){
  if(await adminCheck(request))return {id:'admin',name:'Admin',admin:true};
  const claims=verifyEmployeeToken(request.headers.get('x-employee-token'),process.env.EMPLOYEE_SESSION_SECRET||'');
  if(!claims)return null;
  const rows=await db(c,process.env.EMPLOYEES_TABLE||'employees','GET',{select:'id,username,active',id:'eq.'+claims.sub,limit:1});
  if(!rows?.[0]||rows[0].active===false)return null;
  return {id:'employee:'+rows[0].id,name:rows[0].username,admin:false};
}
const tokenValid=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
export async function handleQuotations(request,adminCheck=verifyAdmin){
  const c=config();
  if(!c.url||!c.key)return json({ok:false,error:'Quotation database requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'},503);
  const action=new URL(request.url).searchParams.get('action')||'list';
  try{
    if(action==='view'||action==='accept'){
      if(request.method!=='POST')return json({ok:false,error:'Method not allowed.'},405);
      const body=await request.json().catch(()=>({}));
      if(!tokenValid(body.token))return json({ok:false,error:'Invalid quotation link.'},404);
      const base={token:'eq.'+body.token,valid_until:'gte.'+indiaToday()};
      if(action==='accept'){
        const rows=await db(c,'plot_quotations','PATCH',{...base,status:'eq.published',select:'id'},{status:'accepted',accepted_at:new Date().toISOString()});
        return rows?.length?json({ok:true}):json({ok:false,error:'Quotation expired, revoked or already accepted. Refresh to check.'},409);
      }
      const rows=await db(c,'plot_quotations','GET',{...base,status:'in.(published,accepted)',select:'id,number,quote,status,accepted_at',limit:1});
      const row=rows?.[0];if(!row)return json({ok:false,error:'This quotation is expired or unavailable.'},404);
      await db(c,'plot_quotations','PATCH',{id:'eq.'+row.id,viewed_at:'is.null'},{viewed_at:new Date().toISOString()});
      return json({ok:true,quotation:{number:row.number,quote:publicQuote(row.quote),status:row.status,accepted_at:row.accepted_at}});
    }
    const who=await identity(c,request,adminCheck);
    if(!who)return json({ok:false,error:'Admin or active employee login required.'},401);
    if(action==='list'&&request.method==='GET'){
      const query={select:fields,order:'created_at.desc',limit:200};
      if(!who.admin)query.owner_id='eq.'+who.id;
      return json({ok:true,quotations:await db(c,'plot_quotations','GET',query)});
    }
    if(action==='publish'&&request.method==='POST'){
      let q;try{q=validateQuote(await request.json(),{admin:who.admin});}catch(e){return json({ok:false,error:e.message},422);}
      // Verify inventory against the live plot table at publication. No booking or status changes are made.
      const inventory=await db(c,process.env.PLOTS_TABLE||'plots','GET',{select:'*',project_id:'eq.'+q.projectId,limit:2000});
      const byNumber=new Map((inventory||[]).map(p=>[String(p.plot_number??p.unit_number??p.plot_no??p.unit_no??p.id),p]));
      for(const p of q.plots){
        const row=byNumber.get(p.id)||byNumber.get(p.number);
        if(!row||!['available','reserved'].includes(String(row.status||'').trim().toLowerCase()))return json({ok:false,error:'Plot '+p.number+' is not available or reserved in the live inventory. Refresh the layout.'},409);
      }
      const token=randomBytes(32).toString('hex'),number='QT-'+indiaToday().slice(0,4)+'-'+randomBytes(6).toString('hex').toUpperCase();
      const rows=await db(c,'plot_quotations','POST',{select:fields},{number,token,owner_id:who.id,owner_name:who.name,quote:q,valid_until:q.validUntil});
      return json({ok:true,quotation:rows[0]},201);
    }
    if(action==='revoke'&&request.method==='POST'){
      if(!who.admin)return json({ok:false,error:'Only Admin can revoke quotations.'},403);
      const body=await request.json().catch(()=>({}));
      if(!/^[0-9a-f-]{36}$/i.test(body.id||''))return json({ok:false,error:'Invalid quotation.'},422);
      const rows=await db(c,'plot_quotations','PATCH',{id:'eq.'+body.id,status:'eq.published',select:'id'},{status:'revoked'});
      return rows?.length?json({ok:true}):json({ok:false,error:'Only active quotations may be revoked.'},409);
    }
    return json({ok:false,error:'Unsupported quotation action.'},405);
  }catch(e){console.error('[quotations]',e.message);return json({ok:false,error:'Could not complete quotation request. Check database setup or try again.'},502);}
}
export default function handler(request){return handleQuotations(request);}
