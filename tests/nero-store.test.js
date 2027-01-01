'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {handle,config,validatePayment,signedWebhook}=require('../api/_lib/nero-store');
const owner='123456789012345678',id='12345678-1234-4234-a234-123456789abc';
const c={enabled:true,testMode:true,owner,secret:'internal',token:'TEST-abc',webhook:'webhook',base:'https://example.supabase.co',key:'service'};
const base={id,discord_id:owner,amount_cents:1000,provider_id:null,status:'pending'};
const payment={id:12345,live_mode:false,payment_method_id:'pix',currency_id:'BRL',external_reference:id,transaction_amount:10,status:'approved',point_of_interaction:{transaction_data:{qr_code:'TEST'}}};
async function call(body,options={}){
 let result;const requests=[];
 const req={method:'POST',headers:{'x-nero-store-secret':'internal'},body,...options.req};
 const fetcher=options.fetcher||asyncMock;
 async function asyncMock(url,opts){
  const data=opts.body?JSON.parse(opts.body):null;requests.push({url,data,headers:opts.headers});
  if(url.includes('supabase.co')){
   const action=data.p_action;return {ok:true,json:async()=>action==='balance'?{balanceCents:10000000000}:action==='payment_create'?base:{...base,provider_id:'12345'}};
  }
  return {ok:true,json:async()=>payment};
 }
 await handle({req,res:{},path:options.path||'nero-store',c:options.c||c,fetcher,json:(_r,status,data)=>{result={status,data}}});return {...result,requests};
}
test('loja recusa usuários, modos e credenciais não autorizados antes de consultar banco',async()=>{
 for(const options of [{req:{headers:{}}},{c:{...c,testMode:false}},{c:{...c,enabled:false}}]){
  const r=await call({action:'balance',userId:owner,testMode:true},options);assert.ok(r.status>=400);assert.equal(r.requests.length,0);
 }
 for(const body of [{userId:'123456789012345679',testMode:true},{userId:owner,testMode:false}]){
  const r=await call({action:'balance',...body});assert.equal(r.status,403);assert.equal(r.requests.length,0);
 }
});
test('Pix teste exige token TEST e valida mínimo sem chamar provedor',async()=>{
 const d={action:'pix_create',userId:owner,testMode:true,id,amountCents:1000,email:'test@example.com'};
 assert.equal((await call(d,{c:{...c,token:'APP_USR-live'}})).status,503);
 assert.equal((await call({...d,amountCents:999})).status,400);
 const r=await call(d);assert.equal(r.status,200);assert.equal(r.data.status,'approved');
 const prov=r.requests.find(x=>x.url.startsWith('https://api.mercadopago.com'));
 assert.equal(prov.headers['X-Idempotency-Key'],id);assert.equal(prov.data.external_reference,id);
 assert.ok(r.requests.some(x=>x.data?.p_action==='payment_credit'));
});
test('pagamentos de outro modo, valor, referência, moeda ou provedor são rejeitados',()=>{
 validatePayment(payment,base);
 for(const p of [{live_mode:true},{live_mode:undefined},{transaction_amount:11},{external_reference:'other'},{currency_id:'USD'},{payment_method_id:'credit_card'}])assert.throws(()=>validatePayment({...payment,...p},base));
 assert.throws(()=>validatePayment(payment,{...base,provider_id:'99'}));
});
test('assinatura webhook HMAC verificada com identificador e request-id',()=>{
 const req={headers:{'x-request-id':'abc','x-signature':'ts=123,v1='+crypto.createHmac('sha256',c.webhook).update('id:12345;request-id:abc;ts:123;').digest('hex')}};
 assert.equal(signedWebhook(req,c,'12345'),true);assert.equal(signedWebhook(req,c,'12346'),false);assert.equal(signedWebhook(req,{...c,webhook:'wrong'},'12345'),false);
});

test('homologação sem flag é permitida somente com proprietário e segredo; pausas continuam bloqueadas',async()=>{
 const env={NERO_STORE_OWNER_ID:owner,NERO_STORE_INTERNAL_SECRET:'internal'};
 const cfg=config(env);assert.equal(cfg.enabled,true);assert.equal(cfg.testMode,true);
 const body={action:'balance',userId:owner,testMode:true};
 const ready=await call(body,{c:{...c,...cfg,base:c.base,key:c.key}});
 assert.equal(ready.status,200);
 for(const flag of ['false','0','off','false ' ,'desconhecido']) {
  assert.equal(config({...env,NERO_STORE_ENABLED:flag}).enabled,false);
  assert.equal(config({...env,NERO_STORE_TEST_MODE:flag}).testMode,false);
 }
 assert.equal((await call(body,{c:{...c,...config({})}})).status,503);
 assert.equal((await call(body,{c:{...c,...config({NERO_STORE_OWNER_ID:owner})}})).status,401);
});
