'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const crypto=require('node:crypto');
const handler=require('./api/index.js');
const savedFetch=global.fetch;
function request(path,options={}){const res={statusCode:200,headers:{},status(n){this.statusCode=n;return this},setHeader(k,v){this.headers[k]=v;return this},json(x){this.data=x;return this},redirect(u){this.location=u;return this}};const req={url:'/api/'+path,method:options.method||'GET',query:options.query||{},headers:options.headers||{},body:options.body};return handler(req,res).then(()=>res)}
function signedCookie(id){const payload=Buffer.from(JSON.stringify({id,name:'Usuário de testes',exp:Date.now()+3600000})).toString('base64url');const sig=crypto.createHmac('sha256',process.env.SESSION_SECRET).update(payload).digest('hex');return 'ch_session='+payload+'.'+sig}
process.env.SESSION_SECRET='teste-segredo-com-pelo-menos-32-caracteres';
process.env.SUPABASE_URL='https://mock.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_TEST_SECRET_NAO_REAL';process.env.BOT_SYNC_SECRET='segredo-teste-repetido-suficientemente-forte';
process.env.DISCORD_BOT_TOKEN='token-ficticio';process.env.DISCORD_CLIENT_ID='123456789012345678';process.env.DISCORD_CLIENT_SECRET='oauth-ficticio';process.env.DISCORD_REDIRECT_URI='https://nero.example/api/callback';
test('health informa dependências sem expor valores privados',async()=>{const r=await request('health');assert.equal(r.statusCode,200);assert.equal(r.data.configured.discordOAuth,true);assert.equal(JSON.stringify(r.data).includes('sb_secret_'),false)});
test('API exige login antes de listar servidores',async()=>{const r=await request('guilds');assert.equal(r.statusCode,401)});
test('sincronização rejeita segredo ausente ou errado',async()=>{const r=await request('bot-sync',{method:'POST',headers:{'x-bot-secret':'errado'},body:{type:'guild',guildId:'123456789012345678'}});assert.equal(r.statusCode,401)});
test('bot normaliza SUPABASE_URL com /rest/v1 e usa sb_secret_ só como apikey',async()=>{let seen;const originalUrl=process.env.SUPABASE_URL;process.env.SUPABASE_URL='https://mock.supabase.co/rest/v1/';global.fetch=async(url,options)=>{seen={url,options};return {ok:true,json:async()=>[{}]}};try{const r=await request('bot-sync',{method:'POST',headers:{'x-bot-secret':process.env.BOT_SYNC_SECRET},body:{type:'guild',guildId:'123456789012345678',name:'Servidor RP'}});assert.equal(r.statusCode,200);assert.match(seen.url,/^https:\/\/mock\.supabase\.co\/rest\/v1\/guild_settings/);assert.doesNotMatch(seen.url,/rest\/v1\/rest\/v1/);assert.equal(seen.options.headers.apikey,process.env.SUPABASE_SECRET_KEY);assert.equal('Authorization' in seen.options.headers,false)}finally{global.fetch=savedFetch;process.env.SUPABASE_URL=originalUrl}});
test('login inclui state assinado, redirect de OAuth e cookie HttpOnly',async()=>{const r=await request('login');assert.match(r.location,/discord.com\/oauth2\/authorize/);assert.match(r.headers['Set-Cookie'],/HttpOnly; Secure/);assert.match(r.location,/scope=identify/)});
test('dono do servidor acessa dados e configura apenas cargos permitidos',async()=>{
 const seen=[];global.fetch=async(url,options={})=>{seen.push({url,options});let value=[];
 if(url.includes('discord.com/api/v10/guilds/123456789012345678/roles'))value=[{id:'123456789012345678',name:'@everyone',position:0},{id:'222222222222222222',name:'Supervisão',position:2,managed:false}];
 else if(url.includes('discord.com/api/v10/guilds/123456789012345678'))value={owner_id:'111111111111111111'};
 else if(url.includes('guild_settings')&&(!options.method||options.method==='GET'))value=[{guild_id:'123456789012345678',name:'Servidor RP',roles:{allowed:[]},shift_roles:{Noite:['222222222222222222']},shift_hours:{Noite:['18:00','00:00']}}];
 else if(url.includes('guild_settings'))value=[{guild_id:'123456789012345678'}];else value=[];
 return {ok:true,json:async()=>value}
 };try{
 const headers={cookie:signedCookie('111111111111111111')};
 const roles=await request('roles',{query:{guildId:'123456789012345678'},headers});assert.equal(roles.statusCode,200);assert.equal(roles.data.roles.length,1);
 const update=await request('settings',{method:'POST',query:{guildId:'123456789012345678'},headers,body:{allowedRoles:['222222222222222222']}});assert.equal(update.statusCode,200);
 const dbPatch=seen.find(x=>x.url.includes('guild_settings')&&x.options.method==='PATCH');const saved=JSON.parse(dbPatch.options.body);assert.deepEqual(saved.roles.allowed,['222222222222222222']);assert.equal('shift_hours' in saved,false);
 }finally{global.fetch=savedFetch}
});
test('API de folgas não confirma gravação quando o banco não atualiza nenhuma linha',async()=>{
 const original=global.fetch;global.fetch=async(url,options={})=>{
  if(url.includes('discord.com/api/v10/guilds/123456789012345678'))return {ok:true,json:async()=>({owner_id:'111111111111111111'})};
  if(url.includes('/rest/v1/guild_settings'))return {ok:true,json:async()=>[]};
  return {ok:true,json:async()=>[]};
 };
 try{
  const r=await request('time-off',{method:'POST',query:{guildId:'123456789012345678'},headers:{cookie:signedCookie('111111111111111111')},body:{weekly:{manha:[],tarde:[],noite:[],madrugada:[],all:[0]},dates:[]}});
  assert.equal(r.statusCode,404);assert.equal(r.data.code,'GUILD_NOT_SYNCED');
 }finally{global.fetch=original}
});

test('cargo de serviço rejeita permissões administrativas e permite corrigir legado sem bloquear outras abas',async t=>{
 const guildId='123456789012345678',userId='111111111111111111';
 const roles=['8','32','268435456',null,'1024'].map((permissions,i)=>({id:String(i+1).repeat(18),permissions}));
 const headers={cookie:signedCookie(userId),origin:'https://test.invalid',host:'test.invalid'};
 const query={guildId,scope:'editor'};
 const patches=[];
 let stored=roles[0].id;
 t.mock.method(global,'fetch',async(url,options={})=>{
  if(url.endsWith('/roles'))return Response.json(roles);
  if(url.endsWith('/channels'))return Response.json([]);
  if(url.includes('/guilds/'))return Response.json({owner_id:userId});
  if(options.method==='PATCH'){
   patches.push(JSON.parse(options.body).bot_config);
   return Response.json([{guild_id:guildId,bot_config_revision:2}]);
  }
  return Response.json([{bot_config_revision:1,bot_config:{serviceRoleId:stored}}]);
 });
 const get=await request('bot-config',{query,headers});
 assert.deepEqual(get.data.roles.map(r=>r.serviceRoleAllowed),[false,false,false,false,true]);
 async function save(serviceRoleId,section='bot-canais'){
  const config={...require('./bot-config-schema').defaults(),serviceRoleId};
  return request('bot-config',{method:'POST',query,headers,body:{config,section,revision:1}});
 }
 assert.equal((await save(stored,'bot-alertas')).statusCode,200);
 assert.equal((await save(stored)).statusCode,200);
 stored='777777777777777777';
 assert.equal((await save(stored,'bot-geral')).statusCode,200);
 assert.equal((await save(roles[0].id,'bot-alertas')).statusCode,200);
 assert.equal(patches.at(-1).serviceRoleId,stored);
 for(const role of roles.slice(0,4)){
  const result=await save(role.id);
  assert.equal(result.statusCode,400);
  assert.equal(result.data.code,'UNSAFE_SERVICE_ROLE');
 }
 assert.equal(patches.length,4);
 assert.equal((await save(roles[4].id)).statusCode,200);
 assert.equal((await save(null)).statusCode,200);
});

test('logs gerais aceitam só canal privado do servidor e preservam a seleção',async t=>{
 const guildId='123456789123456789',id='334455667788990011',user='211111111111111111';
 let saved,deny='0';
 t.mock.method(global,'fetch',async(url,opts={})=>{
  if(url.endsWith('/roles'))return Response.json([]);
  if(url.endsWith('/channels'))return Response.json([{id,type:0,permission_overwrites:[{id:guildId,deny}]}]);
  if(url.includes('/guilds/'))return Response.json({owner_id:user});
  if(opts.method==='PATCH'){
   saved=JSON.parse(opts.body).bot_config;
   return Response.json([{guild_id:guildId,bot_config_revision:2}]);
  }
  return Response.json([{bot_config_revision:1,bot_config:{}}]);
 });
 const config=require('./bot-config-schema').defaults();
 assert.equal(config.guildAudit.channelId,null);
 const save=()=>request('bot-config',{method:'POST',query:{scope:'editor',guildId},headers:{cookie:signedCookie(user)},body:{section:'bot-boasvindas',saveAudit:true,saveWelcome:false,revision:1,config}});
 config.guildAudit={channelId:id,events:['apelidos','voz']};
 assert.equal((await save()).statusCode,400);
 const getAudit=()=>request('bot-config',{query:{scope:'editor',guildId},headers:{cookie:signedCookie(user)}});
 assert.equal((await getAudit()).data.channels[0].auditPrivate,false);
 deny='1024';
 assert.equal((await getAudit()).data.channels[0].auditPrivate,true);
 assert.equal((await save()).statusCode,200);
 assert.deepEqual(saved.guildAudit,config.guildAudit);
 assert.equal(saved.welcome,undefined);
 config.guildAudit.channelId='444444444444444444';
 assert.equal((await save()).statusCode,400);
 config.guildAudit={channelId:id,events:['entrada']};
 assert.equal((await save()).statusCode,400);
});

test('publicação de reuniões preserva outras configurações e confirma a revisão',async t=>{
 const guildId='123456789123456789',user='211111111111111111',id='334455667788990011';
 let saved;
 t.mock.method(global,'fetch',async(url,opts={})=>{
  if(url.endsWith('/roles'))return Response.json([]);
  if(url.endsWith('/channels'))return Response.json([{id,type:0}]);
  if(url.includes('/guilds/'))return Response.json({owner_id:user});
  if(opts.method==='PATCH'){
   saved=JSON.parse(opts.body).bot_config;
   return Response.json([{guild_id:guildId,bot_config_revision:2}]);
  }
  return Response.json([{bot_config_revision:1,bot_config:{modules:{registration:{enabled:true}}}}]);
 });
 const config=require('./bot-config-schema').defaults();
 config.modules.meetings={noticeChannelId:id,publishRequestId:'publish-test-1',bannerUrl:'https://example.com/banner.gif'};
 const result=await request('bot-config',{method:'POST',query:{scope:'editor',guildId},headers:{cookie:signedCookie(user)},body:{section:'bot-reunioes-config',revision:1,config}});
 assert.equal(result.statusCode,200);
 assert.equal(result.data.revision,2);
 assert.equal(result.data.applied,false);
 assert.equal(saved.modules.meetings.publishRequestId,'publish-test-1');
 assert.equal(saved.modules.meetings.bannerUrl,config.modules.meetings.bannerUrl);
 assert.deepEqual(saved.modules.registration,{enabled:true});
});

test('referências antigas não bloqueiam outros painéis e duas gravações chegam ao bot',async t=>{
 const guildId='123456789123456789',user='211111111111111111',gone='334455667788990011';
 const row={guild_id:guildId,bot_config_revision:6,bot_config_applied_revision:6,
  bot_config:{serviceRoleId:gone,auditChannelId:gone,modules:{meetings:{noticeChannelId:gone}}}};
 t.mock.method(global,'fetch',async(url,opts={})=>{
  if(url.endsWith('/roles')||url.endsWith('/channels'))return Response.json([]);
  if(url.includes('/guilds/'))return Response.json({owner_id:user});
  if(!url.includes('guild_settings'))return Response.json([]);
  if(opts.method==='PATCH')Object.assign(row,JSON.parse(opts.body));
  return Response.json([row]);
 });
 const config=require('./bot-config-schema').mergeStored(row.bot_config);
 const save=section=>request('bot-config',{method:'POST',query:{scope:'editor',guildId},headers:{cookie:signedCookie(user)},body:{section,revision:row.bot_config_revision,config}});
 const pull=()=>request('bot-config',{query:{guildId},headers:{'x-bot-secret':process.env.BOT_SYNC_SECRET}});
 assert.equal((await save('bot-reunioes-config')).statusCode,400);
 assert.equal((await save('bot-canais')).statusCode,400);
 config.notifications.pointDm=false;
 assert.equal((await save('bot-alertas')).statusCode,200);
 config.modules.support={title:'Equipe'};
 assert.equal((await save('bot-atendimento-config')).statusCode,200);
 const {data}=await pull();
 assert.equal(data.configRevision,8);
 assert.equal(data.botConfig.notifications.pointDm,false);
 assert.equal(data.botConfig.modules.support.title,'Equipe');
 assert.deepEqual(Object.keys(data.botConfig.modules),['support']);
 assert.equal(data.botConfig.serviceRoleId,undefined);
 assert.equal(data.botConfig.auditChannelId,undefined);
 assert.equal(row.bot_config.modules.meetings.noticeChannelId,gone);
 assert.equal(row.bot_config.auditChannelId,gone);
 row.bot_config_applied_revision=8;
 assert.equal((await save('bot-painel')).statusCode,200);
 assert.deepEqual(Object.keys((await pull()).data.botConfig),['panel']);
});

test('Metas limpa referência com segredo do bot e controle de concorrência',async t=>{
 const gid='123456789012345678',channel='223456789012345678',other='323456789012345678';
 const current={autoLogChannelId:channel,resultChannelId:other,lastClosedDay:'2026-12-30'};
 const updated='2026-12-31T00:00:00.000Z';let patch,conflict=false;
 t.mock.method(global,'fetch',async(url,options={})=>{
  if(options.method==='PATCH'){patch={url,body:JSON.parse(options.body)};return Response.json(conflict?[]:[{meta_config:patch.body.meta_config}]);}
  return Response.json([{meta_config:current,updated_at:updated}]);
 });
 const options={method:'POST',query:{guildId:gid},headers:{'x-bot-secret':process.env.BOT_SYNC_SECRET},body:{action:'clear-resource',field:'autoLogChannelId',resourceId:channel}};
 const result=await request('metas',options);assert.equal(result.statusCode,200);assert.equal(result.data.cleared,true);
 assert.deepEqual(patch.body.meta_config,{...current,autoLogChannelId:null});
 assert.ok(decodeURIComponent(patch.url).includes('updated_at=eq.'+updated));
 conflict=true;assert.equal((await request('metas',options)).statusCode,409);
 patch=null;assert.equal((await request('metas',{...options,body:{...options.body,resourceId:other}})).data.cleared,false);assert.equal(patch,null);
});
