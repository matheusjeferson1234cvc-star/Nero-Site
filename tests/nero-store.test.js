'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {handle,config,signedWebhook,testToken}=require('../api/_lib/nero-store');
const owner='123456789012345678',id='12345678-1234-4234-a234-123456789abc';
const c={collector:'1234',enabled:true,testMode:true,owner,secret:'internal',token:'TEST-abc',webhook:'webhook',base:'https://example.supabase.co',key:'service'};
const base={id,discord_id:owner,amount_cents:250,provider_id:null,status:'pending'};
const {validate:validatePayment}=require('../api/_lib/nero-orders');
const payment={collector_id:1234,id:'ORD12345678',live_mode:false,currency_id:'BRL',external_reference:id,total_amount:'2.50',total_paid_amount:'2.50',status:'processed',
 transactions:{payments:[{amount:'2.50',status:'processed',status_detail:'accredited',payment_method:{id:'pix',type:'bank_transfer',qr_code:'TEST'}}]}};
function storeWithCredentials(env){
 return config({
  NERO_STORE_OWNER_ID:owner, NERO_STORE_INTERNAL_SECRET:c.secret,
  SUPABASE_URL:c.base, SUPABASE_SECRET_KEY:c.key,
  MERCADO_PAGO_WEBHOOK_SECRET:c.webhook, MERCADO_PAGO_COLLECTOR_ID:c.collector, ...env
 });
}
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
test('Pix exige credencial de teste, valida o mínimo e envia o cenário de homologação',async()=>{
 const d={action:'pix_create',userId:owner,testMode:true,id,amountCents:250};
 assert.equal((await call(d,{c:{...c,token:'APP_USR-live'}})).status,503);
 assert.equal((await call({...d,amountCents:249})).status,400);
 const r=await call(d);assert.equal(r.status,200);assert.equal(r.data.status,'approved');
 const prov=r.requests.find(x=>x.url.startsWith('https://api.mercadopago.com'));
 assert.deepEqual(prov.data.payer,{email:'test_payer@example.com',first_name:'APRO'});
 const configured=await call({...d,email:'ignored@example.com'},{c:{...c,testPayer:'buyer@example.com'}});
 assert.deepEqual(configured.requests.find(x=>x.url.startsWith('https://api.mercadopago.com')).data.payer,{email:'buyer@example.com',first_name:'APRO'});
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
test('Orders não recebe APP_USR antes da confirmação do vendedor de teste',()=>{
 const env={MERCADO_PAGO_ACCESS_TOKEN:'APP_USR-prod'};
 const general=config(env);
 assert.equal(general.token,'');
 assert.throws(()=>testToken(general),/vendedor de teste confirmado/);
 const paused=config({...env,NERO_STORE_TEST_MODE:'false'});
 assert.equal(paused.accountLookupToken,'');
 assert.throws(()=>testToken(paused),/pausada/);
 env.MERCADO_PAGO_TEST_ACCESS_TOKEN=' APP_USR-sandbox ';
 const dedicated=config(env);
 assert.equal(dedicated.token,'APP_USR-sandbox');
 assert.equal(dedicated.accountLookupToken,'');
 assert.throws(()=>testToken(dedicated),/vendedor de teste confirmado/);
 assert.equal(config({...env,NERO_STORE_TEST_MODE:'false'}).token,'');
});
test('valores copiados com aspas e espaços mantêm a prioridade da credencial de teste',()=>{
 const cfg=config({MERCADO_PAGO_TEST_ACCESS_TOKEN:'  "APP_USR-sandbox" ',MERCADO_PAGO_ACCESS_TOKEN:'TEST-antigo'});
 assert.equal(cfg.token,'APP_USR-sandbox');
 assert.equal(cfg.dedicated,true);
 assert.equal(config({MERCADO_PAGO_ACCESS_TOKEN:"'TEST-antigo'"}).token,'TEST-antigo');
});
test('a recarga explica a configuração local antes de chamar o banco ou o Mercado Pago',async()=>{
 const cases=[
  [{},/não recebeu MERCADO_PAGO_TEST_ACCESS_TOKEN/],
  [{MERCADO_PAGO_ACCESS_TOKEN:'valor-invalido'},/Formato inválido em MERCADO_PAGO_ACCESS_TOKEN/],
  [{MERCADO_PAGO_TEST_ACCESS_TOKEN:'Bearer TEST-exemplo',MERCADO_PAGO_ACCESS_TOKEN:'TEST-antigo'},/Formato inválido/]
 ];
 for(const [env,message] of cases){
  const cfg=config({...env,NERO_STORE_OWNER_ID:owner,NERO_STORE_INTERNAL_SECRET:'internal'});
  const result=await call({action:'pix_create',userId:owner,testMode:true,id,amountCents:250},{c:cfg});
  assert.equal(result.status,503);
  assert.match(result.data.error,message);
  assert.doesNotMatch(result.data.error,/valor-invalido|TEST-exemplo|TEST-antigo/);
  assert.equal(result.requests.length,0);
 }
});
for (const variable of ['MERCADO_PAGO_TEST_ACCESS_TOKEN','MERCADO_PAGO_ACCESS_TOKEN']) {
 for (const [label,account,status] of [
  ['vendedor de teste',{id:1234,tags:['test_user']},200],
  ['conta comum',{id:1234,tags:[]},409],
  ['perfil sem identificação de teste',{id:1234},409],
  ['outro recebedor',{id:2345,tags:['test_user']},409],
  ['credencial recusada',null,502]
 ]) test(variable+' • '+label,async()=>{
  const calls=[];
  const lookup='https://api.mercadopago.com/users/me';
  const cfg=storeWithCredentials({MERCADO_PAGO_ACCESS_TOKEN:'TEST-alternativo',[variable]:'APP_USR-sandbox'});
  const fetcher=async(url,opts)=>{
   calls.push(url);
   if(url===lookup){
    assert.equal(opts.method,'GET');
    assert.equal(opts.headers.Authorization,'Bearer APP_USR-sandbox');
    assert.equal(opts.redirect,'error');
    return {ok:!!account,status:account?200:401,json:async()=>account};
   }
   if(url.includes('supabase.co'))return {ok:true,json:async()=>base};
   assert.equal(url,'https://api.mercadopago.com/v1/orders');
   assert.equal(opts.method,'POST');
   assert.equal(opts.headers.Authorization,'Bearer APP_USR-sandbox');
   return {ok:true,status:201,json:async()=>({...payment,status:'action_required',transactions:{payments:[{amount:'2.50',status:'pending',payment_method:{id:'pix',type:'bank_transfer',qr_code:'payload',qr_code_base64:'aW1hZ2U='}}]}})};
  };
  const r=await call({action:'pix_create',id,userId:owner,testMode:true,amountCents:250},{c:cfg,fetcher});
  assert.equal(r.status,status);
  assert.equal(calls[0],lookup);
  if(status!==200){
   assert.deepEqual(calls,[lookup]);
   assert.doesNotMatch(r.data.error,/APP_USR-sandbox|TEST-alternativo/);
   return;
  }
  assert.equal(r.data.qrCode,'payload');
  assert.equal(r.data.qrImage,'aW1hZ2U=');
  assert.equal(r.data.status,'pending');
 });
}

test('resposta Pix da Orders API com user_id exige vendedor de teste confirmado',async()=>{
 const cfg=storeWithCredentials({MERCADO_PAGO_ACCESS_TOKEN:'APP_USR-sandbox'});
 const order={
  id:payment.id,user_id:'1234',type:'online',external_reference:id,country_code:'BRA',
  total_amount:'2.50',status:'action_required',status_detail:'waiting_transfer',
  transactions:{payments:[{amount:'2.50',status:'action_required',status_detail:'waiting_transfer',
   payment_method:{id:'pix',type:'bank_transfer',qr_code:'exemplo-pix'}}]}
 };
 const requests=[];
 async function fetcher(url,opts){
  if(url.endsWith('/users/me'))return {ok:true,status:200,json:async()=>({id:1234,tags:['test_user']})};
  if(url.includes('supabase.co')){
   const action=JSON.parse(opts.body).p_action;
   requests.push(action);
   if(action==='balance')return {ok:true,json:async()=>({balanceCents:250})};
   if(action==='payment_credit')return {ok:true,json:async()=>({...base,status:'approved'})};
   return {ok:true,json:async()=>({...base,provider_id:action==='payment_create'?null:payment.id})};
  }
  return {ok:true,status:opts.method==='POST'?201:200,json:async()=>order};
 }
 const result=await call({action:'pix_create',userId:owner,testMode:true,id,amountCents:250},{c:cfg,fetcher});
 assert.equal(result.status,200);
 assert.equal(result.data.status,'pending');
 assert.equal(result.data.qrCode,'exemplo-pix');
 assert.deepEqual(requests,['payment_create','payment_bind']);
 assert.throws(()=>validatePayment(order,base,null,'1234'));
 for(const change of [{user_id:'4321'},{collector_id:4321},{user_id:undefined},{live_mode:true},{live_mode:null},{country_code:'ARG'}]){
  assert.throws(()=>validatePayment({...order,...change},base,null,'1234','1234'));
 }
 order.status='processed';
 order.total_paid_amount='2.50';
 Object.assign(order.transactions.payments[0],{status:'processed',status_detail:'accredited',paid_amount:'2.50'});
 const query=await call({action:'pix_status',userId:owner,testMode:true,id},{c:cfg,fetcher});
 assert.equal(query.data.status,'approved');
 requests.length=0;
 const sig=crypto.createHmac('sha256',cfg.webhook).update('id:ord12345678;request-id:req;ts:123;').digest('hex');
 const options={path:'nero-store/webhook/mercadopago',c:cfg,fetcher,req:{query:{'data.id':order.id},headers:{'x-request-id':'req','x-signature':'ts=123,v1='+sig}}};
 const hook=await call({type:'order',data:{id:order.id}},options);
 assert.equal(hook.status,200);
 assert.deepEqual(requests,['payment_get','payment_credit']);
 requests.length=0;
 const live=await call({type:'order',live_mode:true,data:{id:order.id}},options);
 assert.equal(live.status,200);
 assert.deepEqual(requests,[]);
});
