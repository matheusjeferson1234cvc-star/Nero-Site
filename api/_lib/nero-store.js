'use strict';
const crypto=require('node:crypto');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const snow=/^\d{17,20}$/;
const templates=new Set(['fac-coop','familia','pm','pc','bope','prf','hospital','comunidade']);
const same=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length>0&&x.length===y.length&&crypto.timingSafeEqual(x,y)};
const error=(message,status=400)=>Object.assign(new Error(message),{status,public:true});
// Operações continuam restritas ao proprietário, ao segredo interno e à carteira de teste.
const testFlag=value=>['','true','1','yes','on'].includes(String(value??'').trim().toLowerCase());
function config(env=process.env){
 return {enabled:testFlag(env.NERO_STORE_ENABLED),testMode:testFlag(env.NERO_STORE_TEST_MODE),owner:String(env.NERO_STORE_OWNER_ID||env.BOT_OWNER_DISCORD_ID||'').trim(),secret:String(env.NERO_STORE_INTERNAL_SECRET||env.BOT_SYNC_SECRET||'').trim(),token:String(env.MERCADO_PAGO_TEST_ACCESS_TOKEN||env.MERCADO_PAGO_ACCESS_TOKEN||'').trim(),webhook:String(env.MERCADO_PAGO_WEBHOOK_SECRET||'').trim(),base:env.SUPABASE_URL,key:env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY};
}
function testToken(c){if(!c.token.startsWith('TEST-'))throw error('Pix de teste indisponível: é necessário um Access Token de teste do Mercado Pago. Nenhuma cobrança foi criada.',503);return c.token}
async function rpc(c,params,fetcher=fetch){
 if(!c.base||!c.key)throw error('Banco do Nero Pay indisponível.',503);
 const base=new URL(c.base);if(base.protocol!=='https:')throw error('Banco do Nero Pay inválido.',503);
 const url=base.origin+base.pathname.replace(/\/rest\/v1\/?$/,'').replace(/\/+$/,'')+'/rest/v1/rpc/nero_store_test_action';
 const headers={'Content-Type':'application/json',apikey:c.key};if(!c.key.startsWith('sb_secret_'))headers.Authorization='Bearer '+c.key;
 const r=await fetcher(url,{method:'POST',headers,body:JSON.stringify(params),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw error('Não foi possível concluir a operação da carteira de teste.',503);
 return r.json();
}
async function mp(c,path,options={},fetcher=fetch){
 const token=testToken(c);
 const r=await fetcher('https://api.mercadopago.com/v1/payments'+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw error('Mercado Pago não autorizou o Pix de teste. Verifique as credenciais e a disponibilidade do Pix na conta de teste.',502);
 return r.json();
}
function validatePayment(payment,row){
 if(!row||payment.live_mode!==false||payment.payment_method_id!=='pix'||payment.currency_id!=='BRL'||!/^\d{1,30}$/.test(String(payment.id))||String(payment.external_reference)!==row.id||Math.round(Number(payment.transaction_amount)*100)!==row.amount_cents||(row.provider_id&&String(payment.id)!==row.provider_id))throw error('Pagamento incompatível com a carteira de teste.',409);
}
function signedWebhook(req,c,id){
 const signature=String(req.headers['x-signature']||'');const parts=Object.fromEntries(signature.split(',').map(v=>v.trim().split('=')));
 const rid=String(req.headers['x-request-id']||'');
 if(!c.webhook||!rid||!/^\d{1,16}$/.test(parts.ts||'')||!/^\d{1,30}$/.test(id)||!/^[0-9a-f]{64}$/i.test(parts.v1||''))return false;
 const manifest='id:'+id+';request-id:'+rid+';ts:'+parts.ts+';';
 return same(crypto.createHmac('sha256',c.webhook).update(manifest).digest('hex'),parts.v1.toLowerCase());
}
async function handle({req,res,json,path,c=config(),fetcher=fetch}){
 try{
  if(!c.enabled||!c.testMode||!snow.test(c.owner))throw error('Nero Pay em homologação indisponível.',503);
  if(req.method!=='POST')throw error('Método não permitido.',405);
  const run=(action,user,params={})=>rpc(c,{p_action:action,p_user:user,...params},fetcher);
  if(path==='nero-store/webhook/mercadopago'){
   const id=String(req.query?.['data.id']||'');
   if(!signedWebhook(req,c,id))throw error('Assinatura inválida.',401);
   if(req.body?.type&&req.body.type!=='payment')return json(res,200,{ok:true});
   const payment=await mp(c,'/'+id,{},fetcher);
   if(payment.live_mode!==false||!uuid.test(String(payment.external_reference||'')))return json(res,200,{ok:true});
   const row=await run('payment_get',c.owner,{p_id:payment.external_reference});
   validatePayment(payment,row);
   if(payment.status==='approved')await run('payment_credit',c.owner,{p_id:row.id,p_provider:String(payment.id),p_amount:row.amount_cents});
   return json(res,200,{ok:true});
  }
  if(!same(req.headers['x-nero-store-secret'],c.secret))throw error('Não autorizado.',401);
  const d=req.body||{};if(d.userId!==c.owner||d.testMode!==true)throw error('Loja disponível apenas para o proprietário em modo de teste.',403);
  if(d.action==='balance')return json(res,200,await run('balance',d.userId));
  if(!uuid.test(String(d.id||'')))throw error('Identificador inválido.');
  const params={p_id:d.id};
  if(d.action==='pix_create'){
   if(!Number.isSafeInteger(d.amountCents)||d.amountCents<1000||d.amountCents>1000000||typeof d.email!=='string'||d.email.length>180||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))throw error('Informe um e-mail válido e um valor entre R$ 10,00 e R$ 10.000,00.');
   testToken(c);
   const row=await run('payment_create',d.userId,{...params,p_amount:d.amountCents});
   const payment=row.provider_id?await mp(c,'/'+row.provider_id,{},fetcher):await mp(c,'',{method:'POST',headers:{'X-Idempotency-Key':row.id},body:JSON.stringify({transaction_amount:row.amount_cents/100,payment_method_id:'pix',description:'Nero Pay - recarga TESTE',payer:{email:d.email},external_reference:row.id})},fetcher);
   validatePayment(payment,row);
   await run('payment_bind',d.userId,{...params,p_provider:String(payment.id)});
   if(payment.status==='approved')await run('payment_credit',d.userId,{...params,p_provider:String(payment.id),p_amount:row.amount_cents});
   const info=payment.point_of_interaction?.transaction_data||{};
   return json(res,200,{id:row.id,status:payment.status,qrCode:typeof info.qr_code==='string'?info.qr_code.slice(0,2048):null,qrImage:typeof info.qr_code_base64==='string'?info.qr_code_base64.slice(0,400000):null});
  }
  if(d.action==='pix_status'){
   const row=await run('payment_get',d.userId,params);
   if(!row.provider_id)throw error('Pix ainda não criado.');
   const payment=await mp(c,'/'+row.provider_id,{},fetcher);
   validatePayment(payment,row);
   if(payment.status==='approved')await run('payment_credit',d.userId,{...params,p_provider:String(payment.id),p_amount:row.amount_cents});
   return json(res,200,{status:payment.status,...await run('balance',d.userId)});
  }
  if(d.action==='install_begin'){
   if(!snow.test(d.guildId)||!templates.has(d.template))throw error('Servidor ou modelo inválido.');
   return json(res,200,await run(d.action,d.userId,{...params,p_guild:d.guildId,p_template:d.template}));
  }
  if(['install_complete','install_fail'].includes(d.action))return json(res,200,await run(d.action,d.userId,params));
  throw error('Operação inválida.');
 }catch(e){if(!e.public)console.warn('[Nero Pay] Falha interna:',e.name);return json(res,e.public?e.status:503,{error:e.public?e.message:'Nero Pay temporariamente indisponível.'});}
}
module.exports={handle,config,validatePayment,signedWebhook,testToken};
