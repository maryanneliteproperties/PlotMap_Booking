import { handleQuotations } from '../netlify/functions/quotations.mjs';
export default async function handler(req,res){
  const headers=new Headers();
  for(const [key,value] of Object.entries(req.headers||{}))if(value!=null)headers.set(key,Array.isArray(value)?value.join(','):String(value));
  const request=new Request('https://plotmap.local'+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:typeof req.body==='string'?req.body:JSON.stringify(req.body??{})});
  const response=await handleQuotations(request,r=>Boolean(process.env.ADMIN_PIN)&&r.headers.get('x-admin-pin')===process.env.ADMIN_PIN);
  response.headers.forEach((v,k)=>res.setHeader(k,v));
  res.status(response.status).json(await response.json());
}
