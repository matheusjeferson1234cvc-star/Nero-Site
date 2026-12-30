'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const handler=require('../api/index');
const identity=require('../recrutamento/api/identidade');
const {sendPrivate}=require('../recrutamento/lib/private-message');
const {sendMetaDecision}=require('../api/_lib/meta-dm');
const guildId='123456789012345678',userId='234567890123456789',owner='345678901234567890';
const dmId='456789012345678901',id='11111111-1111-1111-1111-111111111111';
const row={id,user_id:userId,display_name:'Membro',day:'2026-02-01',quantity:2,delivery_type:'Patrulha',rp_id:'4827',reviewed_by:owner};
const roles=[{id:'555555555555555555',permissions:'0'}];
const origin={host:'test.invalid',origin:'https://test.invalid'};
Object.assign(process.env,{
 SESSION_SECRET:'secret-session-12345678901234567890',
 DISCORD_BOT_TOKEN:'token-ficticio',BOT_SYNC_SECRET:'bot-secret-ficticio-12345678901234567890',
 SUPABASE_URL:'https://db.invalid',SUPABASE_SECRET_KEY:'sb_secret_example',
 NERO_IDENTITY_SECRET:'identity-123456789012345678901234567890',TURNSTILE_SECRET_KEY:'test',
 NERO_PUBLIC_EXAM_ENABLED:'true'
});
const cookie=()=>{
 const payload=Buffer.from(JSON.stringify({id:owner,name:'Administrador',exp:Date.now()+60000})).toString('base64url');
 const sig=require('node:crypto').createHmac('sha256',process.env.SESSION_SECRET).update(payload).digest('hex');
 return 'ch_session='+payload+'.'+sig;
};
async function post(body,headers={},api=handler,route='metas'){
 const res={status(n){this.statusCode=n;return this},setHeader(){return this},json(x){this.data=x;return this}};
 await api({url:'/api/'+route,method:'POST',headers:{...origin,...headers},query:{guildId},body},res);
 return res;
}
function mockDiscord(t,{status=200,admin=true,alreadyDecided=false,submitter=userId}={}){
 const calls=[],messages=[],recipients=[];
 t.mock.method(global,'fetch',async (url,opts={})=>{
  const path=new URL(url).pathname;
  calls.push([path,opts.method||'GET',String(url)]);
  if(path==='/api/v10/users/@me/channels'){
   recipients.push(JSON.parse(opts.body).recipient_id);
   return Response.json({id:dmId,recipients:[{id:userId,username:'Usuário'}]});
  }
  if(path==='/api/v10/channels/'+dmId+'/messages'){
   messages.push(opts.body);
   return Response.json({}, {status:typeof status==='function'?status(messages.length):status});
  }
  if(path==='/api/v10/guilds/'+guildId)return Response.json({name:'Servidor',owner_id:admin?owner:userId,roles});
  if(path.includes('/members/'))return Response.json({roles:[roles[0].id],user:{id:userId}});
  if(path==='/rest/v1/guild_settings')return Response.json([{meta_config:{},roles:{allowed:[roles[0].id]}}]);
  if(path==='/rest/v1/nero_meta_submissions'&&opts.method!=='PATCH')return Response.json([{user_id:submitter,status:alreadyDecided?'approved':'pending'}]);
  if(path==='/rest/v1/nero_meta_submissions')return Response.json(alreadyDecided||new URL(url).searchParams.get('user_id')==='neq.'+submitter?[]:[row]);
  if(path==='/rest/v1/nero_recruitment_rounds')return Response.json([{id,state:'open',opens_at:new Date(Date.now()-10000),closes_at:new Date(Date.now()+300000)}]);
  if(path==='/rest/v1/nero_recruitment_identity_challenges')return Response.json([]);
  if(path.endsWith('/siteverify'))return Response.json({success:true,hostname:origin.host});
  throw Error('URL inesperada em teste');
 });
 return {calls,messages,recipients};
}
const decision={action:'decision',submissionId:id,reviewerId:owner,status:'rejected',reason:'Dados incompletos'};
const bot={'x-bot-secret':process.env.BOT_SYNC_SECRET};
const challenge={action:'start',captchaToken:'a'.repeat(24),guildId,userId};
async function png(form){
 assert.ok(form instanceof FormData);
 const body=JSON.parse(form.get('payload_json'));
 assert.deepEqual(body.allowed_mentions,{parse:[]});
 const file=form.get('files[0]');
 assert.equal(file.name,body.attachments[0].filename);
 const meta=await sharp(Buffer.from(await file.arrayBuffer())).metadata();
 assert.equal(meta.format,'png');
 assert.ok(meta.height>500);
 return body;
}
for(const source of ['bot','site']){
 test('decisão de meta pelo '+source+' envia um PNG ao titular',async t=>{
  const {recipients,messages,calls}=mockDiscord(t);
  const res=await post(decision,source==='bot'?bot:{cookie:cookie()});
  assert.equal(res.statusCode,200);
  assert.equal(res.data.dmSent,true);
  assert.deepEqual(recipients,[userId]);
  assert.equal(messages.length,1);
  assert.match((await png(messages[0])).attachments[0].description,/Reprovada/);
  assert.ok(calls.some(([,method,url])=>method==='PATCH'&&url.includes('guild_id=eq.'+guildId)&&url.includes('status=eq.pending')));
 });
}
test('não envia mensagem quando outra análise já foi gravada',async t=>{
 const {messages}=mockDiscord(t,{alreadyDecided:true});
 const res=await post(decision,bot);assert.equal(res.statusCode,409);assert.equal(res.data.code,'META_APPROVED');
 assert.equal(messages.length,0);
});
test('PV bloqueado não reenvia nem desfaz a decisão',async t=>{
 const {messages}=mockDiscord(t,{status:403});
 const res=await post(decision,bot);
 assert.equal(res.statusCode,200);
 assert.equal(res.data.dmSent,false);
 assert.equal(messages.length,1);
});
test('recusa de anexo permite alternativa em texto sem menções',async t=>{
 const {messages}=mockDiscord(t,{status:n=>n===1?413:200});
 assert.equal(await sendMetaDecision(guildId,row,'approved',''),true);
 assert.equal(messages.length,2);
 const fallback=JSON.parse(messages[1]);
 assert.match(fallback.embeds[0].title,/Aprovada/);
 assert.deepEqual(fallback.allowed_mentions,{parse:[]});
});
test('falha ao renderizar preserva o texto e não duplica o PV',async t=>{
 const {messages}=mockDiscord(t);
 t.mock.method(require('../recrutamento/lib/dm-image'),'render',async()=>{throw Error('Falha de teste')});
 await sendPrivate({guildId,userId,card:{},fallback:{content:'Aviso'}});
 assert.equal(messages.length,1);
 assert.equal(JSON.parse(messages[0]).content,'Aviso');
});
test('identidade mantém o código copiável fora da ficha',async t=>{
 const {messages}=mockDiscord(t);
 let input;
 const image=require('../recrutamento/lib/dm-image'),render=image.render;
 t.mock.method(image,'render',async options=>{input=options;return render(options)});
 const res=await post(challenge,{},identity);
 assert.equal(res.statusCode,200);
 const payload=await png(messages[0]);
 const code=payload.content.match(/\*\*(\d{8})\*\*/)[1];
 assert.equal(JSON.stringify([payload.attachments,res.data,input.fields]).includes(code),false);
});
test('identidade invalida o desafio se a DM for bloqueada',async t=>{
 const {calls,messages}=mockDiscord(t,{status:403});
 const res=await post(challenge,{},identity);
 assert.equal(res.statusCode,409);
 assert.equal(messages.length,1);
 assert.ok(calls.some(([,method,url])=>method==='DELETE'&&url.includes('code_hash=eq.')));
});
test('sem sessão, segredo errado ou cargo somente leitura não pode decidir',async t=>{
 const {calls}=mockDiscord(t,{admin:false});
 assert.equal((await post(decision,{'x-bot-secret':'errado'})).statusCode,401);
 assert.equal((await post(decision,{cookie:cookie()})).statusCode,403);
 assert.ok(!calls.some(([,method])=>method!=='GET'));
});
test('origem externa impede a decisão do administrador',async t=>{
 const {calls}=mockDiscord(t);
 const res=await post(decision,{cookie:cookie(),origin:'https://externo.invalid'});
 assert.equal(res.statusCode,403);
 assert.ok(!calls.some(([,method])=>method!=='GET'));
});
test('lista explícita limita o privilégio de dono global',async t=>{
 mockDiscord(t,{admin:false});
 process.env.BOT_OWNER_DISCORD_ID=owner;
 process.env.BOT_OWNER_EDIT_GUILDS='555555555555555555';
 t.after(()=>{delete process.env.BOT_OWNER_DISCORD_ID;delete process.env.BOT_OWNER_EDIT_GUILDS});
 assert.equal((await post(decision,{cookie:cookie()})).statusCode,403);
 process.env.BOT_OWNER_EDIT_GUILDS+='; '+guildId;
 assert.equal((await post(decision,{cookie:cookie()})).statusCode,200);
});

for(const source of ['bot','site']){
 test('não aprova a própria meta pelo '+source,async t=>{
  const {messages}=mockDiscord(t,{submitter:owner});
  const request={...decision,status:'approved'};
  if(source==='site')request.reviewerId=userId; // O servidor deve preferir a sessão.
  const res=await post(request,source==='bot'?bot:{cookie:cookie()});
  assert.equal(res.statusCode,409);
  assert.equal(res.data.code,'META_SELF');
  assert.equal(messages.length,0);
 });
}

test('metas valida o limite de doze dígitos antes de gravar',async t=>{
 const writes=[];
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(String(url).includes('guild_settings'))return Response.json([{meta_config:{}}]);
  if(opts.method==='POST'){writes.push(JSON.parse(opts.body));return Response.json([{id}]);}
  return Response.json([]);
 });
 const submit=quantity=>post({action:'submit',userId,displayName:'Ana',rpId:'1',quantity,
  deliveryType:'Materiais',evidenceUrl:'https://example.com/a.png',day:'2026-02-01'},bot);
 for(const value of [0,-1,1.5,true,[2],1e12,'999.99','1e3'])
  assert.equal((await submit(value)).statusCode,400);
 for(const value of [1,100000,999999999999,'999.999.999.999'])
  assert.equal((await submit(value)).statusCode,201);
 assert.deepEqual(writes.map(x=>x.quantity),[1,100000,999999999999,999999999999]);
});

test('bot-settings impede sobrescrita atrasada e mantém configurações de outros módulos',async t=>{
 const writes=[];
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(opts.method==='PATCH'){writes.push(JSON.parse(opts.body));return Response.json([{}]);}
  return Response.json([{bot_config_revision:4,bot_config_applied_revision:4,
   bot_config:{modules:{support:{responsibleRoleIds:[userId]}}}}]);
 });
 const sync=configRevision=>post({guildId,type:'bot-settings',configRevision,
  fullConfig:require('../bot-config-schema').defaults()},bot,handler,'bot-sync');
 assert.equal((await sync(3)).statusCode,409);
 assert.equal(writes.length,0);
 assert.equal((await sync(4)).statusCode,200);
 assert.deepEqual(writes[0].bot_config.modules.support.responsibleRoleIds,[userId]);
});
