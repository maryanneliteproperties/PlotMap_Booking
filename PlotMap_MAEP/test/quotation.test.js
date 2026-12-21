import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyQuote,quoteTotals,validateQuote,publicQuote} from '../src/quotationModel.js';
import {handleQuotations} from '../netlify/functions/quotations.mjs';
const plot={id:'1',number:'1',unit:'cent',area:2,roadArea:0.5,rate:50000,roadRate:0,survey:'',facing:'',roadWidth:'',dimensions:''};
const q={...emptyQuote(),customer:'Test customer',phone:'9876543210',project:'Grace City',projectId:'6',slug:'grace_city',registration:1000,discount:500,advance:50000,plots:[plot,{...plot,id:'2',number:'2',unit:'sqft',area:100,roadArea:10,rate:299,roadRate:100}]};
test('mixed units, free and paid road, charges and balance',()=>{
  assert.deepEqual(quoteTotals(validateQuote(q,{admin:true})),{plotArea:971.2,roadArea:227.8,totalArea:1199,land:129900,road:1000,subtotal:131900,total:131400,balance:81400});
});
test('requires confirmed road area; rejects duplicate plots and employee discount',()=>{
  assert.throws(()=>validateQuote(q,{admin:false}),/Admin/);
  assert.throws(()=>validateQuote({...q,plots:[{...plot,roadArea:''}]},{admin:true}),/road area/);
  assert.throws(()=>validateQuote({...q,plots:[plot,plot]},{admin:true}),/only once/);
  assert.throws(()=>validateQuote({...q,maps:'javascript:alert(1)'},{admin:true}),/HTTPS/);
  assert.equal('phone' in publicQuote(q),false);assert.equal('address' in publicQuote(q),false);
});
test('server rejects unauthenticated list, refuses sold plot, strips customer contact from public link, gates acceptance',async()=>{
  const oldFetch=globalThis.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL='https://mock.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test-only';
  const request=(action,data)=>new Request('https://app.invalid/api/quotations?action='+action,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
  try{
    const unauth=await handleQuotations(request('list'),async()=>false);assert.equal(unauth.status,401);
    globalThis.fetch=async()=>Response.json([{plot_number:'1',status:'Sold'},{plot_number:'2',status:'Available'}]);
    const sold=await handleQuotations(request('publish',q),async()=>true);assert.equal(sold.status,409);
    const token='a'.repeat(64);
    globalThis.fetch=async(url,init)=>{
      if(init.method==='GET')return Response.json([{id:'test',number:'QT-TEST',status:'published',quote:q,accepted_at:null}]);
      assert.equal(init.method,'PATCH');return Response.json([{id:'test'}]);
    };
    const view=await handleQuotations(request('view',{token}),async()=>false);assert.equal(view.status,200);
    const data=await view.json();assert.equal('phone' in data.quotation.quote,false);assert.equal('address' in data.quotation.quote,false);assert.equal('token' in data.quotation,false);
    globalThis.fetch=async(url,init)=>{assert.match(url,/status=eq.published/);assert.match(url,/valid_until=gte./);return Response.json([]);};
    const accepted=await handleQuotations(request('accept',{token}),async()=>false);assert.equal(accepted.status,409);
  }finally{globalThis.fetch=oldFetch;if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;}
});
