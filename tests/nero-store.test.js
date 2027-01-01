'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {handle,config,signedWebhook}=require('../api/_lib/nero-store');
const owner='123456789012345678',id='12345678-1234-4234-a234-123456789abc';
const c={collector:'1234',enabled:true,testMode:true,owner,secret:'internal',token:'TEST-abc',webhook:'webhook',base:'https://example.supabase.co',key:'service'};
const base={id,discord_id:owner,amount_cents:250,provider_id:null,status:'pending'};
const {validate:validatePayment}=require('../api/_lib/nero-orders');
const payment={collector_id:1234,id:'ORD12345678',live_mode:false,currency_id:'BRL',external_reference:id,total_amount:'2.50',total_paid_amount:'2.50',status:'processed',
 transactions:{payments:[{amount:'2.50',status:'processed',status_detail:'accredited',payment_method:{id:'pix',type:'bank_transfer',qr_code:'TEST'}}]}};
async function call(body,options={}){
 let result;const requests=[];
 const req={method:'POST',headers:{'x-nero-store-secret':'internal'},body,...options.req};
 const fetcher=options.fetcher||asyncMock;
 async function asyncMock(url,opts){
  const data=opts.body?JSON.parse(opts.body):null;requests.push({url,data,headers:opts.headers});
  if(url.includes('supabase.co')){
   const action=data.p_action;return {ok:true,json:async()=>action==='balance'?{balanceCents:10000000000}:action==='payment_credit'?{...base,status:'approved'}:action==='payment_create'?base:{...base,provider_id:payment.id}};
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
 const d={action:'pix_create',userId:owner,testMode:true,id,amountCents:250};
 assert.equal((await call(d,{c:{...c,token:'APP_USR-live'}})).status,503);
 assert.equal((await call({...d,amountCents:249})).status,400);
 const r=await call(d);assert.equal(r.status,200);assert.equal(r.data.status,'approved');
 const prov=r.requests.find(x=>x.url.startsWith('https://api.mercadopago.com'));
 assert.equal(prov.data.payer,undefined);
 const configured=await call({...d,email:'ignored@example.com'},{c:{...c,testPayer:'buyer@example.com'}});
 assert.deepEqual(configured.requests.find(x=>x.url.startsWith('https://api.mercadopago.com')).data.payer,{email:'buyer@example.com'});
 assert.equal(prov.url,'https://api.mercadopago.com/v1/orders');assert.equal(r.data.qrCode,'TEST');assert.equal(prov.data.transactions.payments[0].amount,'2.50');assert.equal(prov.headers['X-Idempotency-Key'],id);assert.equal(prov.data.external_reference,id);
 assert.ok(r.requests.some(x=>x.data?.p_action==='payment_credit'));
});
test('pagamentos de outro modo, valor, referência, moeda ou provedor são rejeitados',()=>{
 validatePayment(payment,base);
 for(const p of [{live_mode:true},{live_mode:undefined},{total_amount:'11.00'},{external_reference:'other'},{currency_id:'USD'},{transactions:{payments:[]}}])assert.throws(()=>validatePayment({...payment,...p},base));
 assert.throws(()=>validatePayment(payment,{...base,provider_id:'99'}));
});
test('assinatura webhook HMAC verificada com identificador e request-id',()=>{
 const req={headers:{'x-request-id':'abc','x-signature':'ts=123,v1='+crypto.createHmac('sha256',c.webhook).update('id:ord12345678;request-id:abc;ts:123;').digest('hex')}};
 assert.equal(signedWebhook(req,c,payment.id),true);assert.equal(signedWebhook(req,c,'ORD12345679'),false);assert.equal(signedWebhook(req,{...c,webhook:'wrong'},payment.id),false);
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
for(const [label,change] of Object.entries({
 'sem liquidação':o=>delete o.total_paid_amount,
 'parcial':o=>o.total_paid_amount='2.49',
 'pendente':o=>o.status='action_required',
 'transação cancelada':o=>o.transactions.payments[0].status='cancelled',
 'sem acreditação':o=>delete o.transactions.payments[0].status_detail,
 'valor pago divergente':o=>o.transactions.payments[0].paid_amount='0.00'
}))test('Orders não credita '+label,()=>{
 const o=structuredClone(payment);change(o);assert.equal(validatePayment(o,base).status,label==='transação cancelada'?'cancelled':'pending');
});
for(const [label,change] of Object.entries({
 'dois pagamentos':o=>o.transactions.payments.push({}),
 'cartão':o=>o.transactions.payments[0].payment_method.id='visa',
 'moeda do pagamento':o=>o.transactions.payments[0].currency_id='USD',
 'valor da transação':o=>o.transactions.payments[0].amount='2.49',
 'ID inválido':o=>o.id='../invalid'
}))test('Orders rejeita '+label,()=>{
 const o=structuredClone(payment);change(o);assert.throws(()=>validatePayment(o,base));
});
for(const valid of [true,false])test('webhook Orders, assinatura válida = '+valid,async()=>{
 const sig=crypto.createHmac('sha256',valid?c.webhook:'wrong').update('id:ord12345678;request-id:req;ts:123;').digest('hex');
 const r=await call({type:'order'},{path:'nero-store/webhook/mercadopago',req:{query:{'data.id':payment.id},headers:{'x-request-id':'req','x-signature':'ts=123,v1='+sig}}});
 assert.equal(r.status,valid?200:401);assert.equal(r.requests.filter(x=>x.data?.p_action==='payment_credit').length,Number(valid));
 if(!valid)assert.equal(r.requests.length,0);
});
test('inventário contém apenas identificadores de recursos da instalação',async()=>{
 const r=await call({action:'checkpoint',userId:owner,testMode:true,id,stage:'structure',resources:{roleIds:[owner],channelIds:[owner],extra:'discard'}});
 assert.equal(r.status,200);
 assert.match(r.requests[0].url,/rpc\/nero_store_checkpoint$/);
 assert.deepEqual(r.requests[0].data.p_resources,{roleIds:[owner],channelIds:[owner]});
});
test('etapas, identificadores e acesso ao histórico restritos',async()=>{
 const d={action:'checkpoint',userId:owner,testMode:true,id,stage:'structure',resources:{roleIds:[],channelIds:[]}};
 for(const patch of [{stage:'completed'},{resources:{roleIds:['1'],channelIds:[]}}, {action:'overview',userId:'999999999999999999'}]){
  const r=await call({...d,...patch});assert.ok(r.status>=400);assert.equal(r.requests.length,0);
 }
});
test('conta divergente impede crédito Pix',async()=>{
 const r=await call({action:'pix_status',id,userId:owner,testMode:true},{c:{...c,collector:'7654'}});
 assert.equal(r.status,409);
 assert.ok(!r.requests.some(x=>x.data?.p_action==='payment_credit'));
});
test('identificador divergente na notificação assinada',async()=>{
 const sig=crypto.createHmac('sha256',c.webhook).update('id:ord12345678;request-id:req;ts:123;').digest('hex');
 const r=await call({type:'order',data:{id:'ORD77777777'}},{path:'nero-store/webhook/mercadopago',req:{query:{'data.id':payment.id},headers:{'x-request-id':'req','x-signature':'ts=123,v1='+sig}}});
 assert.equal(r.status,409);assert.equal(r.requests.length,1);
});
for(const amountCents of [0,249,250.5,'250',1000001])test('API rejeita valor inválido '+JSON.stringify(amountCents),async()=>{
 const r=await call({action:'pix_create',id,userId:owner,testMode:true,amountCents});
 assert.equal(r.status,400);assert.equal(r.requests.length,0);
});
test('expiração prevalece sobre transação processada',()=>{
 assert.equal(validatePayment({...payment,status:'expired'},base).status,'expired');
});
test('credencial de produção não é herdada pela homologação',()=>{
 const env={MERCADO_PAGO_ACCESS_TOKEN:'APP_USR-prod'};
 assert.equal(config(env).token,'');
 env.MERCADO_PAGO_TEST_ACCESS_TOKEN=' APP_USR-sandbox ';
 assert.equal(config(env).token,'APP_USR-sandbox');
 assert.equal(config({...env,NERO_STORE_TEST_MODE:'false'}).token,'');
});
for(const [label,account,status] of [
 ['vendedor de teste',{id:1234,tags:['test_user']},200],
 ['conta comum',{id:1234,tags:[]},409],
 ['outro recebedor',{id:2345,tags:['test_user']},409],
 ['token rejeitado',null,502]
])test('APP_USR dedicado • '+label,async()=>{
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push(url);
  if(url.endsWith('/users/me'))return {ok:!!account,status:account?200:401,json:async()=>account};
  if(url.includes('supabase.co'))return {ok:true,json:async()=>base};
  assert.equal(opts.method,'POST');
  return {ok:true,status:201,json:async()=>({...payment,status:'action_required',transactions:{payments:[{amount:'2.50',status:'pending',payment_method:{id:'pix',type:'bank_transfer',qr_code:'payload',qr_code_base64:'aW1hZ2U='}}]}})};
 };
 const r=await call({action:'pix_create',id,userId:owner,testMode:true,amountCents:250},{c:{...c,dedicated:true,token:'APP_USR-sandbox'},fetcher});
 assert.equal(r.status,status);
 assert.equal(calls[0],'https://api.mercadopago.com/users/me');
 if(status!==200)assert.equal(calls.length,1);
 else {assert.equal(r.data.qrCode,'payload');assert.equal(r.data.qrImage,'aW1hZ2U=');assert.equal(r.data.status,'pending');}
});
