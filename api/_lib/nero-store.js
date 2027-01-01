'use strict';
const pricing=require('./nero-pricing.json');
const orders=require('./nero-orders');
const crypto=require('node:crypto');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const snow=/^\d{17,20}$/;
const templates=new Set(['fac-coop','familia','pm','pc','bope','prf','hospital','comunidade']);
const same=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length>0&&x.length===y.length&&crypto.timingSafeEqual(x,y)};
const error=(message,status=400)=>Object.assign(new Error(message),{status,public:true});
// Operações continuam restritas ao proprietário, ao segredo interno e à carteira de teste.
const testFlag=value=>['','true','1','yes','on'].includes(String(value??'').trim().toLowerCase());
function readToken(value) {
 const token = String(value ?? '').trim();
 const quote = token[0];
 if ((quote === '"' || quote === "'") && token.endsWith(quote)) return token.slice(1, -1).trim();
 return token;
}
function config(env=process.env){
 const dedicated = readToken(env.MERCADO_PAGO_TEST_ACCESS_TOKEN);
 const legacy = readToken(env.MERCADO_PAGO_ACCESS_TOKEN);
 const testMode = testFlag(env.NERO_STORE_TEST_MODE);
 const legacyTest = legacy.startsWith('TEST-');
 return {
  dedicated: Boolean(dedicated),
  // APP_USR também pode identificar produção. A variável geral só serve para
  // consultar /users/me até o Mercado Pago confirmar o vendedor de teste.
  accountLookupToken: testMode && !dedicated && !legacyTest ? legacy : '',
  token: testMode ? dedicated || (legacyTest ? legacy : '') : '',
  testMode,
  testPayer: String(env.MERCADO_PAGO_TEST_PAYER_EMAIL || '').trim(),
  collector: String(env.MERCADO_PAGO_COLLECTOR_ID || '').trim(),
  enabled: testFlag(env.NERO_STORE_ENABLED),
  owner: String(env.NERO_STORE_OWNER_ID || env.BOT_OWNER_DISCORD_ID || '').trim(),
  secret: String(env.NERO_STORE_INTERNAL_SECRET || env.BOT_SYNC_SECRET || '').trim(),
  webhook: String(env.MERCADO_PAGO_WEBHOOK_SECRET || '').trim(),
  base: env.SUPABASE_URL,
  key: env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
 };
}
function accountToken(c){
 if (c.testMode !== true) throw error('A homologação do Pix está pausada.', 503);
 const token = c.token || c.accountLookupToken;
 if (!token) {
  throw error('O NERO Site não recebeu MERCADO_PAGO_TEST_ACCESS_TOKEN. Salve essa variável na aplicação do site na Discloud e execute Rebuild.', 503);
 }
 if (/^TEST-[^\s"']+$/.test(token)) return token;
 if ((c.dedicated || c.accountLookupToken) && /^APP_USR-[^\s"']+$/.test(token)) return token;
 const variable = c.dedicated ? 'MERCADO_PAGO_TEST_ACCESS_TOKEN' : 'MERCADO_PAGO_ACCESS_TOKEN';
 throw error('Formato inválido em '+variable+'. Copie o Access Token em NERO PAY → Teste → Credenciais para MERCADO_PAGO_TEST_ACCESS_TOKEN no site e execute Rebuild.', 503);
}
function testToken(c){
 const token = accountToken(c);
 if (token.startsWith('APP_USR-') && (!c.verifiedTestCollector || c.verifiedTestCollector !== c.collector)) {
  throw error('O Pix exige um vendedor de teste confirmado pelo Mercado Pago.', 409);
 }
 return token;
}
async function fetchCollector(c,fetcher,requireTestUser){
 const token=accountToken(c);
 const res=await fetcher('https://api.mercadopago.com/users/me',{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(10000)});
 console.info('[Nero Pay] homologação users/me',res.status);
 if(res.status===401||res.status===403)throw error('O Mercado Pago recusou a credencial. Salve o Access Token de NERO PAY → Teste → Credenciais em MERCADO_PAGO_TEST_ACCESS_TOKEN no site e execute Rebuild.',502);
 if(!res.ok)throw error('Mercado Pago não validou a conta de teste.',502);
 const account=await res.json(),collector=String(account.id);
 if(!/^\d{1,20}$/.test(collector)||(requireTestUser&&!(Array.isArray(account.tags)&&account.tags.includes('test_user'))))
  throw error('O Mercado Pago não confirmou um vendedor de teste para esta credencial. Salve o Access Token de NERO PAY → Teste → Credenciais em MERCADO_PAGO_TEST_ACCESS_TOKEN no site e execute Rebuild.',409);
 if(c.collector&&c.collector!==collector)throw error('A conta do Access Token diverge de MERCADO_PAGO_COLLECTOR_ID no NERO Site.',409);
 return collector;
}
async function checkAccount(c,fetcher){
 if(!accountToken(c).startsWith('APP_USR-'))return c;
 const collector=await fetchCollector(c,fetcher,true);
 return {...c,collector,verifiedTestCollector:collector};
}
async function rpc(c,params,fetcher=fetch){
 if(!c.base||!c.key)throw error('Banco do Nero Pay indisponível.',503);
 const base=new URL(c.base);if(base.protocol!=='https:')throw error('Banco do Nero Pay inválido.',503);
 const url=base.origin+base.pathname.replace(/\/rest\/v1\/?$/,'').replace(/\/+$/,'')+'/rest/v1/rpc/'+(params.p_stage?'nero_store_checkpoint':'nero_store_test_action');
 const headers={'Content-Type':'application/json',apikey:c.key};if(!c.key.startsWith('sb_secret_'))headers.Authorization='Bearer '+c.key;
 const r=await fetcher(url,{method:'POST',headers,body:JSON.stringify(params),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw error('Não foi possível concluir a operação da carteira de teste.',503);
 return r.json();
}
async function mp(c,path,options={},fetcher=fetch){
 const token=testToken(c);
 const r=await fetcher('https://api.mercadopago.com/v1/orders'+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...options.headers},redirect:'error',signal:AbortSignal.timeout(15000)});
 console.info('[Nero Pay] homologação Orders',options.method||'GET',r.status);
 if(!r.ok)throw error('Mercado Pago não autorizou o Pix de teste. Verifique as credenciais e a disponibilidade do Pix na conta de teste.',502);
 return r.json();
}
function signedWebhook(req,c,id){
 const signature=String(req.headers['x-signature']||'');const parts=Object.fromEntries(signature.split(',').map(v=>v.trim().split('=')));
 const rid=String(req.headers['x-request-id']||'');
 if(!c.webhook||!rid||!/^\d{1,16}$/.test(parts.ts||'')||!orders.orderId.test(id.toUpperCase())||!/^[0-9a-f]{64}$/i.test(parts.v1||''))return false;
 const manifest='id:'+id.toLowerCase()+';request-id:'+rid+';ts:'+parts.ts+';';
 return same(crypto.createHmac('sha256',c.webhook).update(manifest).digest('hex'),parts.v1.toLowerCase());
}
async function handle({req,res,json,path,c=config(),fetcher=fetch}){
 res.setHeader?.('X-Nero-Store-Version','01.01.27-4');
 try{
  if(!c.enabled||!c.testMode||!snow.test(c.owner))throw error('Nero Pay em homologação indisponível.',503);
  if(req.method!=='POST')throw error('Método não permitido.',405);
  const run=(action,user,params={})=>rpc(c,{p_action:action,p_user:user,...params},fetcher);
  async function verify(order,row,expected){
   if(!row||row.discord_id!==c.owner||row.test_mode===false)throw error('Carteira incompatível.',409);
   let {collector,verifiedTestCollector}=c;
   if(order.live_mode===undefined&&!verifiedTestCollector){
    verifiedTestCollector=await fetchCollector(c,fetcher,true);
    collector=verifiedTestCollector;
   }else if(!collector){
    collector=await fetchCollector(c,fetcher,false);
   }
   if(!/^\d{1,20}$/.test(collector))throw error('Conta recebedora inválida.',409);
   return orders.validate(order,row,expected,collector,verifiedTestCollector);
  }
  async function settle(payment,row){
   if(payment.status==='pending')return row;
   const action=payment.status==='approved'?'payment_credit':'payment_'+payment.status;
   return run(action,c.owner,{p_id:row.id,p_provider:String(payment.id),p_amount:row.amount_cents});
  }
  if(path==='nero-store/webhook/mercadopago'){
   const id=String(req.query?.['data.id']||'');
   if(!signedWebhook(req,c,id))throw error('Assinatura inválida.',401);
   if(req.body?.type&&req.body.type!=='order')return json(res,200,{ok:true});
   if(req.body?.live_mode===true)return json(res,200,{ok:true});
   c=await checkAccount(c,fetcher);
   const payment=await mp(c,'/'+id.toUpperCase(),{},fetcher);
   if(payment.id?.toLowerCase()!==id.toLowerCase()||(req.body?.data?.id&&String(req.body.data.id).toLowerCase()!==id.toLowerCase()))throw error('Order inválida.',409);
   if((payment.live_mode!==undefined&&payment.live_mode!==false)||!uuid.test(String(payment.external_reference||'')))return json(res,200,{ok:true});
   const row=await run('payment_get',c.owner,{p_id:payment.external_reference});
   await settle(await verify(payment,row,payment.id),row);
   return json(res,200,{ok:true});
  }
  if(!same(req.headers['x-nero-store-secret'],c.secret))throw error('Não autorizado.',401);
  const d=req.body||{};if(d.userId!==c.owner||d.testMode!==true)throw error('Loja disponível apenas para o proprietário em modo de teste.',403);
  if(['balance','overview'].includes(d.action))return json(res,200,{pricing,...await run(d.action,d.userId)});
  if(!uuid.test(String(d.id||'')))throw error('Identificador inválido.');
  const params={p_id:d.id};
  if(d.action==='pix_create'){
   if(!Number.isSafeInteger(d.amountCents)||d.amountCents<pricing.minimum||d.amountCents>pricing.maximum)throw error('Informe um valor entre R$ 2,50 e R$ 10.000,00.');
   c=await checkAccount(c,fetcher);
   const row=await run('payment_create',d.userId,{...params,p_amount:d.amountCents});
   if(row.provider_id&&!orders.orderId.test(row.provider_id))throw error('Pix legado indisponível.',409);
   const order=row.provider_id?await mp(c,'/'+row.provider_id,{},fetcher):await mp(c,'',{method:'POST',headers:{'X-Idempotency-Key':row.id},body:JSON.stringify(orders.request(row,c.testPayer))},fetcher);
   const payment=await verify(order,row);
   await run('payment_bind',d.userId,{...params,p_provider:String(payment.id)});
   const settled=await settle(payment,row);
   const info=payment.point_of_interaction?.transaction_data||{};
   return json(res,200,{id:row.id,amountCents:row.amount_cents,status:settled.status,expiresAt:payment.expiresAt,qrCode:typeof info.qr_code==='string'?info.qr_code.slice(0,2048):null,qrImage:typeof info.qr_code_base64==='string'?info.qr_code_base64.slice(0,400000):null});
  }
  if(d.action==='pix_status'){
   c=await checkAccount(c,fetcher);
   const row=await run('payment_get',d.userId,params);
   if(!orders.orderId.test(row.provider_id))throw error('Pix ainda não criado.');
   const payment=await verify(await mp(c,'/'+row.provider_id,{},fetcher),row);
   const settled=await settle(payment,row);
   return json(res,200,{id:row.id,amountCents:row.amount_cents,status:settled.status,qrCode:payment.point_of_interaction.transaction_data.qr_code||null,...await run('balance',d.userId)});
  }
  if(d.action==='checkpoint'){
   const {roleIds,channelIds}=d.resources||{};
   if(!['structure','modules','partial'].includes(d.stage)||![roleIds,channelIds].every(ids=>Array.isArray(ids)&&ids.length<=500&&ids.every(id=>typeof id==='string'&&snow.test(id))))throw error('Inventário inválido.');
   return json(res,200,await rpc(c,{p_user:d.userId,p_id:d.id,p_stage:d.stage,p_resources:{roleIds,channelIds}},fetcher));
  }
  if(d.action==='install_begin'){
   if(!snow.test(d.guildId)||!templates.has(d.template))throw error('Servidor ou modelo inválido.');
   return json(res,200,await run(d.action,d.userId,{...params,p_guild:d.guildId,p_template:d.template}));
  }
  if(['install_complete','install_fail'].includes(d.action))return json(res,200,await run(d.action,d.userId,params));
  throw error('Operação inválida.');
 }catch(e){if(!e.public)console.warn('[Nero Pay] Falha interna:',e.name);return json(res,e.public?e.status:503,{error:e.public?e.message:'Nero Pay temporariamente indisponível.'});}
}
module.exports={handle,config,signedWebhook,testToken};
