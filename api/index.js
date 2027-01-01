// O editor mantém a configuração completa. O bot recebe apenas as seções
// pendentes, inclusive quando há vários salvamentos antes da confirmação.
const sectionModules={
 'bot-atendimento-config':'support','bot-reunioes-config':'meetings',
 'bot-hierarquia':'hierarchy','bot-competicoes':'competitions',
 'bot-boletins':'boletins','bot-registro-config':'registration'
};
function pendingConfig(row){
 const full=row?.bot_config;
 if(!full)return null;
 const {_siteChanges:changes,...stored}=full;
 if(!changes||changes.revision!==row.bot_config_revision||
    Number(row.bot_config_applied_revision||0)>=changes.revision)return stored;
 const patch={};
 for(const key of changes.keys)if(Object.hasOwn(stored,key))patch[key]=stored[key];
 if(changes.modules.length)patch.modules=Object.fromEntries(changes.modules.map(key=>[key,stored.modules[key]]));
 return patch;
}
function queueSection(row,patch,moduleKey){
 const saved={...(row.bot_config||{}),...patch};
 const revision=Number(row.bot_config_revision||0);
 const waiting=revision>Number(row.bot_config_applied_revision||0);
 const previous=waiting?saved._siteChanges:null;
 // Uma revisão antiga sem mapa de alterações ainda precisa ser entregue inteira.
 if(waiting&&previous?.revision!==revision){delete saved._siteChanges;return saved}
 const keys=new Set(previous?.keys||[]),modules=new Set(previous?.modules||[]);
 if(moduleKey)modules.add(moduleKey);
 else for(const key of Object.keys(patch))keys.add(key);
 saved._siteChanges={revision:revision+1,keys:[...keys],modules:[...modules]};
 return saved;
}
const {sendMetaDecision}=require('./_lib/meta-dm');
const warningDecision=require('../warning-decision');
const botSchema=require('../bot-config-schema');
const moduleConfigSchema=require('../module-config-schema');
const shiftAccess=require('../shift-access');
const recruitment=require('./_lib/recruitment-config');
const recruitmentPanel=require('../recruitment-panel');
const recruitmentReviewAdmin=require('../recruitment-review-admin');
const recruitmentPublish=require('../recruitment-publish');
const neroUpdates=require('../nero-updates');
const crypto=require('node:crypto');
const { reportSiteError }=require('../site-error-monitor');
const cookieValues=(req,key)=>String(req.headers.cookie||'').split(';').map(part=>{const i=part.indexOf('=');return i<0?null:[part.slice(0,i).trim(),part.slice(i+1).trim()]}).filter(pair=>pair&&pair[0]===key).map(pair=>pair[1]);
const cookie=(req,key)=>cookieValues(req,key).at(-1)||'';
const json=(res,status,data)=>{res.status(status).setHeader('Cache-Control','no-store');res.json(data)};
const sign=v=>crypto.createHmac('sha256',process.env.SESSION_SECRET||'').update(v).digest('hex');
const same=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length>0&&x.length===y.length&&crypto.timingSafeEqual(x,y)};
const session=req=>{const raw=cookie(req,'ch_session');if(!raw||!process.env.SESSION_SECRET)return null;const [payload,sig]=raw.split('.');if(!payload||!sig||!same(sign(payload),sig))return null;try{const data=JSON.parse(Buffer.from(payload,'base64url').toString());return data.exp>Date.now()?data:null}catch{return null}};
// Token do usuário protegido com AES-GCM em cookie HttpOnly, nunca retornado ao frontend.
const oauthKey=()=>crypto.createHash('sha256').update(String(process.env.SESSION_SECRET||'')).digest();
const sealOAuth=data=>{
 const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',oauthKey(),iv);
 const encrypted=Buffer.concat([c.update(JSON.stringify(data),'utf8'),c.final()]);
 return [iv.toString('base64url'),c.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');
};
const oauthSession=req=>{
 const u=session(req),raw=cookie(req,'ch_oauth');
 if(!u||!raw||!process.env.SESSION_SECRET)return null;
 try{
  const [iv,tag,encrypted]=raw.split('.');
  if(!iv||!tag||!encrypted)return null;
  const decipher=crypto.createDecipheriv('aes-256-gcm',oauthKey(),Buffer.from(iv,'base64url'));
  decipher.setAuthTag(Buffer.from(tag,'base64url'));
  const result=JSON.parse(Buffer.concat([decipher.update(Buffer.from(encrypted,'base64url')),decipher.final()]).toString('utf8'));
  return result.id===u.id&&result.exp>Date.now()&&typeof result.accessToken==='string'?result:null;
 }catch{return null}
};
const canManageGuild=g=>{
 if(!g||typeof g.id!=='string'||!/^[0-9]{15,25}$/.test(g.id))return false;
 if(g.owner===true)return true;
 try{return (BigInt(g.permissions||'0')&8n)===8n}catch{return false}
};
// Aceita um ou vários IDs Discord na mesma variável, separados por vírgula, espaço ou ponto e vírgula.
const isBotOwner=user=>!!user&&/^[0-9]{15,25}$/.test(String(process.env.BOT_OWNER_DISCORD_ID||'').trim())&&String(user.id)===String(process.env.BOT_OWNER_DISCORD_ID).trim();
const ownDiscordGuilds=async oauth=>{
 const response=await fetch('https://discord.com/api/v10/users/@me/guilds',{headers:{Authorization:'Bearer '+oauth.accessToken},cache:'no-store'});
 if(!response.ok)throw Error('Não foi possível consultar os servidores autorizados no Discord');
 const data=await response.json();
 if(!Array.isArray(data))throw Error('Resposta inválida do Discord');
 return data;
};
// A permissão e a transição de estado são verificadas na mesma gravação.
// Só consulta a causa se a gravação condicional não alterou nenhuma linha.
async function metaConflict(filter,id,decision,reviewer){
 const [entry]=await db('nero_meta_submissions',{query:filter+'&id=eq.'+id+'&select=status,user_id&limit=1'});
 if(!entry)return {code:'META_MISSING',error:'Meta não encontrada neste servidor.'};
 if(entry.status==='approved')return {code:'META_APPROVED',error:'Esta meta já foi aprovada.'};
 if(entry.status==='rejected')return {code:'META_REJECTED',error:'Esta meta já foi reprovada.'};
 if(entry.status==='pending'&&decision==='approved'&&String(entry.user_id)===String(reviewer))
  return {code:'META_SELF',error:'Você não pode aprovar sua própria meta. Peça a outro avaliador.'};
 return {code:'META_CHANGED',error:'Não foi possível registrar a decisão. Confira o estado atual da meta.'};
}
function decideMeta(metaFilter,submissionId,status,reviewerId,reason){
 const approvalGuard=status==='approved'?'&user_id=neq.'+reviewerId:'';
 return db('nero_meta_submissions',{
  method:'PATCH',query:metaFilter+'&id=eq.'+submissionId+'&status=eq.pending'+approvalGuard,
  body:{status,reviewed_by:reviewerId,reviewed_at:new Date().toISOString(),rejection_reason:status==='rejected'?reason:null}
 });
}
const db=async(table,options={})=>{
 const rawUrl=String(process.env.SUPABASE_URL||'').trim(),key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!rawUrl||!key)throw Error('Supabase não configurado');
 // Aceita a URL raiz do projeto e também URLs coladas incorretamente com /rest/v1.
 let base;
 try{base=new URL(rawUrl)}catch{throw Error('SUPABASE_URL inválida. Use somente a URL raiz do projeto Supabase.')}
 if(!/^https?:$/.test(base.protocol))throw Error('SUPABASE_URL deve usar HTTPS');
 const basePath=base.pathname.replace(/\/rest\/v1\/?$/i,'').replace(/\/+$/,'');
 const tableName=String(table||'').trim();
 if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName))throw Error('Nome de tabela inválido na requisição ao Supabase');
 const endpoint=`${base.origin}${basePath}/rest/v1/${tableName}${options.query||''}`;
 const headers={apikey:key,'Content-Type':'application/json',Prefer:options.prefer||'resolution=merge-duplicates,return=representation'};
 // Chaves sb_secret_ não são JWT e não devem ser enviadas como Bearer.
 if(!key.startsWith('sb_secret_'))headers.Authorization=`Bearer ${key}`;
 const method=options.method||'GET',retryable=['GET','PATCH','DELETE','HEAD'].includes(method);
 let response,lastError;
 for(let attempt=0;attempt<3;attempt++){
  try{
   response=await fetch(endpoint,{method,headers,body:options.body?JSON.stringify(options.body):undefined,cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(response.ok)return response.json();
   const detail=(await response.text()).slice(0,180);
   if(!retryable||![429,502,503,504].includes(response.status)||attempt===2)throw Error(`Supabase ${response.status}: ${detail}`);
   lastError=Error(`Supabase ${response.status}`);
  }catch(error){
   lastError=error;
   if(attempt===2||!retryable||/^Supabase (?!429|502|503|504)/.test(error.message))throw error;
  }
  await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
 }
 throw lastError||Error('Supabase indisponível após 3 tentativas');
};
const missingSchema=e=>/PGRST205|PGRST204|42P01|42703|could not find the table|schema cache|does not exist|column .* does not exist/i.test(String(e?.message||e));
const supplemental=async(table,query,missing)=>{try{return await db(table,{query})}catch(e){if(!missingSchema(e))throw e;missing.push(table);return []}};
const discord=async(path,token)=>{const r=await fetch(`https://discord.com/api/v10${path}`,{headers:{Authorization:`Bot ${token||process.env.DISCORD_BOT_TOKEN}`}});if(!r.ok)throw Error(`Discord ${r.status}`);return r.json()};
// Diagnóstico da integração, sem expor segredos aos usuários.
const editorDbError=(res,e)=>{
 if(missingSchema(e))return json(res,409,{code:'BOT_CONFIG_SCHEMA_MISSING',error:'O Supabase está sem colunas da configuração do bot. Execute a atualização SQL v5.8 (bot_config e revisões) no projeto certo.'});
 console.error('Configurações do bot / Supabase:',e);
 return json(res,503,{code:'BOT_CONFIG_DATABASE_UNAVAILABLE',error:'Não foi possível ler as configurações no Supabase. Confira SUPABASE_URL e SUPABASE_SECRET_KEY nas variáveis do site na Discloud e os logs da aplicação.'});
};
const editorDiscordError=(res,e)=>{
 const status=Number(String(e?.message||'').match(/Discord (\d{3})/)?.[1]||0);
 if(status===401)return json(res,503,{code:'DISCORD_BOT_TOKEN_INVALID',error:'O Discord rejeitou o token do bot (401). Atualize DISCORD_BOT_TOKEN nas variáveis do site na Discloud com o token do Nero Bot e reinicie a aplicação.'});
 if(status===403||status===404)return json(res,503,{code:'DISCORD_BOT_NO_GUILD_ACCESS',error:'O bot não conseguiu acessar os cargos e canais deste servidor no Discord. Confira se o bot correto está no servidor selecionado.'});
 if(status===429)return json(res,503,{code:'DISCORD_RATE_LIMIT',error:'O Discord limitou temporariamente a consulta. Aguarde um pouco e tente novamente.'});
 console.error('Configurações do bot / Discord:',e);
 return json(res,503,{code:'DISCORD_API_UNAVAILABLE',error:'Não foi possível consultar cargos e canais no Discord. Confira DISCORD_BOT_TOKEN e a conexão do site na Discloud.'});
};
function safeServiceRole(role,guildId){
 // Administrator, ManageGuild e ManageRoles nunca são temporários de ponto.
 const forbidden=8n|32n|(1n<<28n);
 return Boolean(role&&role.id!==guildId&&!role.managed&&/^\d+$/.test(String(role.permissions))&&
  (BigInt(role.permissions)&forbidden)===0n);
}
function auditPrivate(c,gid){
 if(c?.type!==0)return false;
 const rule=c.permission_overwrites?.find(o=>o.id===gid);
 return !!rule && !!(BigInt(rule.deny||0)&1024n) && !(BigInt(rule.allow||0)&1024n);
}
const editorDiscordResources=async(gid)=>Promise.all([discord(`/guilds/${gid}/roles`),discord(`/guilds/${gid}/channels`)]);
const validDate=v=>typeof v==='string'&&!Number.isNaN(Date.parse(v));
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const SHIFT=['manha','tarde','noite','madrugada','all'];
const stableValue=value=>Array.isArray(value)?value.map(stableValue):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stableValue(value[key])])):value;
const sameJson=(a,b)=>JSON.stringify(stableValue(a))===JSON.stringify(stableValue(b));
const safeTimeOff=input=>{
 if(!input||typeof input!=='object')throw Error('Folgas inválidas');
 const weekly={};for(const shift of SHIFT){const days=input.weekly?.[shift]||[];
  if(!Array.isArray(days)||days.length>7||!days.every(d=>Number.isInteger(d)&&d>=0&&d<=6))throw Error('Dias semanais inválidos');
  weekly[shift]=[...new Set(days)];}
 const dates=input.dates||[];if(!Array.isArray(dates)||dates.length>150||dates.some(d=>!d||!validDay(d.date)||!SHIFT.includes(d.shift)))throw Error('Datas de folga inválidas');
 return {weekly,dates:[...new Map(dates.map(d=>[d.date+':'+d.shift,{date:d.date,shift:d.shift}])).values()]};
};
const authorized=async(guild,user,req=null)=>{
 const globalOwner=isBotOwner(user);
 // Confirma Administrador pelo OAuth do próprio usuário, sem depender do endpoint de membros do bot.
 const oauth=req?oauthSession(req):null;
 if(oauth){
  try{
   if(!req._neroOAuthGuildsPromise)req._neroOAuthGuildsPromise=ownDiscordGuilds(oauth).catch(()=>[]);
   const userGuilds=await req._neroOAuthGuildsPromise;
   const current=userGuilds.find(g=>String(g.id)===String(guild));
   if(current&&canManageGuild(current))return {view:true,edit:true,scope:'full',accessReason:'discord-administrator-oauth'};
  }catch{}
 }
 const editGuilds=process.env.BOT_OWNER_EDIT_GUILDS;
 const ownerCanEdit=globalOwner&&(editGuilds===undefined||editGuilds.split(/[,;\s]+/).includes(guild));
 // O dono global pode consultar sem token; ele não recebe edição irrestrita.
 if(globalOwner&&!process.env.DISCORD_BOT_TOKEN)return {view:true,edit:false,accessReason:'discord-bot-not-configured'};
 let info;
 try{info=await discord(`/guilds/${guild}`)}catch(e){if(globalOwner)return {view:true,edit:false,accessReason:'discord-unavailable'};throw e}
 if(info.owner_id===user.id)return {view:true,edit:true,accessReason:'guild-owner'};
 // Discord: permissão ADMINISTRATOR = bit 0x8. Não confiar em nome de cargo,
 // dados do navegador nem em claims enviados na sessão OAuth.
 // O bot consulta diretamente os cargos reais do membro e as permissões reais.
 try{
  const [member,guildRoles]=await Promise.all([
   discord(`/guilds/${guild}/members/${user.id}`),
   Array.isArray(info.roles)?Promise.resolve(info.roles):discord(`/guilds/${guild}/roles`)
  ]);
  const owned=new Set([guild,...(member.roles||[])]); // inclui @everyone
  const assigned=guildRoles.filter(r=>r.id!==guild&&owned.has(r.id));
  const assignedAdminRoles=assigned.filter(r=>{
   try{return (BigInt(r.permissions||'0')&8n)!==0n}catch{return false}
  });
  // Apenas os nomes dos cargos atribuídos ao próprio usuário.
  // Nunca confia em cargos declarados pelo navegador para autorizar ações.
  const permissionDetails={
   assignedRoleNames:assigned.map(r=>String(r.name||'Cargo sem nome')).slice(0,25),
   adminRoleNames:assignedAdminRoles.map(r=>String(r.name||'Cargo sem nome')).slice(0,25)
  };
  if(assignedAdminRoles.length)return {view:true,edit:true,scope:'full',accessReason:'discord-administrator',permissionDetails};
  if(globalOwner)return {view:true,edit:ownerCanEdit,scope:'full',accessReason:ownerCanEdit?'bot-owner-authorized':'bot-owner-readonly',permissionDetails};
  const cfg=await db('guild_settings',{query:`?guild_id=eq.${encodeURIComponent(guild)}&select=roles,bot_config`});
  // O responsável de turno pode consultar o site, mas SOMENTE seu turno.
  // A atribuição vem dos cargos atuais do Discord, nunca de parâmetros do navegador.
  const supervised=shiftAccess.forSupervisor(cfg[0]?.bot_config,member.roles||[]);
  if(supervised.length)return {view:true,edit:false,scope:'shift',allowedShifts:supervised,accessReason:'shift-supervisor',permissionDetails};
  const allowed=cfg[0]?.roles?.allowed||[];
  const explicit=Array.isArray(allowed)&&allowed.some(id=>owned.has(id));
  return {view:explicit,edit:false,scope:'full',accessReason:explicit?'member-readonly':'not-authorized',permissionDetails};
 }catch(e){
  // Continua permitindo acesso de teste explicitamente autorizado ao dono global.
  if(globalOwner)return {view:true,edit:ownerCanEdit,accessReason:ownerCanEdit?'bot-owner-authorized':'bot-owner-readonly'};
  throw e;
 }
};
const checkRecruitmentPublicReady=async()=>({ready:false,mode:'discord-only',missing:['As inscrições e as perguntas são realizadas no Discord pelo comando /painelrecrutamento.']});

const yesterdayBR=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(Date.now()-86400000));return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value+'-'+parts.find(p=>p.type==='day').value};
module.exports=async(req,res)=>{
 try{
  const path=req.centralRoute||req.query?.centralRoute||(req.url||'').split('?')[0].replace(/^\/api\/?/,'');
  if(path==='nero-manager')return require('../nero-plugin-api').handle({req,res,json,db,session,oauthSession,ownDiscordGuilds,canManageGuild,cookie,discord});
  if(typeof req.body==='string'){try{req.body=JSON.parse(req.body)}catch{return json(res,400,{error:'JSON inválido'})}}
  if(path==='nero-store'||path==='nero-store/webhook/mercadopago')return require('./_lib/nero-store').handle({req,res,json,path});
  if(path==='exams'){
   const guildId=String(req.query?.guildId||'');
   if(!/^\d{15,25}$/.test(guildId))return json(res,400,{error:'Servidor inválido.'});
   const bot=!!process.env.BOT_SYNC_SECRET&&same(req.headers['x-bot-secret'],process.env.BOT_SYNC_SECRET);
   const filter='?guild_id=eq.'+guildId;
   if(bot){
    if(req.method==='GET'){
     const jobs=await db('nero_exam_jobs',{query:filter+'&status=eq.pending&order=created_at.asc&limit=20&select=id,actor,action,payload'});
     return json(res,200,{jobs});
    }
    if(req.method!=='POST')return json(res,405,{error:'Método não permitido.'});
    const d=req.body||{};
    if(d.type==='snapshot'){
     if(!d.snapshot||typeof d.snapshot!=='object'||Array.isArray(d.snapshot)||!Array.isArray(d.snapshot.exams)||!Array.isArray(d.snapshot.attempts)||!Array.isArray(d.snapshot.active)||JSON.stringify(d.snapshot).length>3500000)return json(res,400,{error:'Dados de provas inválidos.'});
     await db('nero_exam_snapshots',{method:'POST',body:{guild_id:guildId,snapshot:d.snapshot,updated_at:new Date().toISOString()}});
     return json(res,200,{ok:true});
    }
    if(d.type==='ack'){
     if(!/^[0-9a-f-]{36}$/i.test(String(d.id))||typeof d.ok!=='boolean')return json(res,400,{error:'Confirmação inválida.'});
     await db('nero_exam_jobs',{method:'PATCH',query:filter+'&id=eq.'+d.id+'&status=eq.pending',body:{status:d.ok?'done':'error',error:d.ok?null:String(d.error||'Erro no bot').slice(0,300),finished_at:new Date().toISOString()}});
     return json(res,200,{ok:true});
    }
    return json(res,400,{error:'Ação do bot inválida.'});
   }
   const user=session(req);
   if(!user)return json(res,401,{error:'Entre com o Discord.'});
   const permission=await authorized(guildId,user,req);
   if(!permission.edit||permission.scope==='shift')return json(res,403,{error:'Apenas administradores autorizados podem acessar as provas.'});
   if(req.method==='GET'&&req.query?.resources==='1'){
    try{
     const [roles,channels]=await editorDiscordResources(guildId);
     return json(res,200,{roles:roles.filter(r=>r.id!==guildId&&!r.managed).map(r=>({id:r.id,name:r.name,position:r.position,color:r.color})).sort((a,b)=>b.position-a.position),channels:channels.filter(c=>[0,4].includes(c.type)).map(c=>({id:c.id,name:c.name,type:c.type,parentId:c.parent_id||null,position:c.position})).sort((a,b)=>a.position-b.position)});
    }catch(e){return editorDiscordError(res,e);}
   }
   if(req.method==='GET'){
    const [snap,jobs]=await Promise.all([db('nero_exam_snapshots',{query:filter+'&select=snapshot,updated_at'}),db('nero_exam_jobs',{query:filter+'&order=created_at.desc&limit=20&select=id,action,status,error,created_at,finished_at'})]);
    const jobId=String(req.query?.jobId||'');
    if(jobId&&!/^[0-9a-f-]{36}$/i.test(jobId))return json(res,400,{error:'Operação inválida.'});
    const tracked=jobId?await db('nero_exam_jobs',{query:filter+'&id=eq.'+jobId+'&select=id,action,status,error,created_at,finished_at'}):[];
    return json(res,200,{snapshot:snap[0]?.snapshot||null,updatedAt:snap[0]?.updated_at||null,jobs,trackedJob:tracked[0]||null});
   }
   if(req.method!=='POST')return json(res,405,{error:'Método não permitido.'});
   if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return json(res,415,{error:'Envie JSON.'});
   if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Origem inválida.'});}catch{return json(res,403,{error:'Origem inválida.'});}}
   const {action,payload}=req.body||{};
   const validate=require('../exam-jobs').validateJob;
   let data;try{data=validate(action,payload);}catch(e){return json(res,400,{error:e.message});}
   const pending=await db('nero_exam_jobs',{query:filter+'&status=eq.pending&limit=20&select=id'});
   if(pending.length>=20)return json(res,409,{error:'Há muitas operações pendentes. Aguarde o bot sincronizar.'});
   const queued=await db('nero_exam_jobs',{method:'POST',body:{guild_id:guildId,actor:user.id,action,payload:data}});
   return json(res,202,{queued:true,id:queued[0]?.id});
  }
  if(path==='health'){
   const configured={supabase:!!(process.env.SUPABASE_URL&&(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY)),discordOAuth:!!(process.env.DISCORD_CLIENT_ID&&process.env.DISCORD_CLIENT_SECRET&&process.env.DISCORD_REDIRECT_URI&&process.env.SESSION_SECRET),discordBot:!!process.env.DISCORD_BOT_TOKEN,botSync:!!process.env.BOT_SYNC_SECRET};
   const result={ok:true,version:'6.7.0',configured};
   if(req.query?.check==='database'){
    if(!configured.supabase)return json(res,200,{...result,database:{ready:false,message:'Configurar SUPABASE_URL e SUPABASE_SECRET_KEY nas variáveis do site na Discloud'}});
    const names=['guild_settings','guild_members','shift_cards','attendance_days','absence_justifications','attendance_warnings',
     'nero_registration_settings','nero_registration_records','nero_meta_submissions','nero_exam_jobs','nero_exam_snapshots','nero_module_snapshots',
     'nero_update_settings','nero_update_posts','nero_recruitment_templates','nero_recruitment_rounds',
     'nero_recruitment_identity_challenges','nero_recruitment_attempts','nero_recruitment_approvals',
     'nero_recruitment_publications','nero_recruitment_permissions','nero_manager_credentials'];
    const checks=await Promise.all(names.map(async name=>{try{await db(name,{query:'?select=*&limit=0'});return [name,true]}catch(e){return [name,false]}}));
    let botConfigReady=false;
    try{await db('guild_settings',{query:'?select=bot_config,bot_config_revision,bot_config_applied_revision,bot_config_applied_at,meta_config,recruitment_v2_config,recruitment_v2_updated_at&limit=0'});botConfigReady=true}catch{}
    const tables=Object.fromEntries(checks);
    result.database={ready:checks.every(x=>x[1])&&botConfigReady,tables,botConfigReady,
     integrations:{metas:tables.nero_meta_submissions&&tables.guild_settings,provas:tables.nero_exam_jobs&&tables.nero_exam_snapshots,reunioesAtendimento:tables.nero_module_snapshots,recrutamento:tables.nero_recruitment_rounds&&tables.nero_recruitment_attempts&&tables.nero_recruitment_approvals}};
   }
   return json(res,200,result);
  }
  if(path==='bot-config'&&req.query?.scope!=='editor'){
   if(req.method!=='GET')return json(res,405,{error:'Método não permitido'});
   if(!process.env.BOT_SYNC_SECRET||!same(req.headers['x-bot-secret'],process.env.BOT_SYNC_SECRET))return json(res,401,{error:'Não autorizado'});
   const guildId=String(req.query?.guildId||'');if(!/^\d{15,25}$/.test(guildId))return json(res,400,{error:'Servidor inválido'});
   const rows=await db('guild_settings',{query:`?guild_id=eq.${guildId}&select=time_off,point_mode,bot_config,bot_config_revision,bot_config_applied_revision`});
   let recruitmentRow=null;try{const extra=await db('guild_settings',{query:`?guild_id=eq.${guildId}&select=recruitment_v2_config,recruitment_v2_updated_at`});recruitmentRow=extra[0]||null}catch(e){if(!missingSchema(e))throw e}
   const [days,justifications,warnings]=await Promise.all([
    db('attendance_days',{query:`?guild_id=eq.${guildId}&select=day,user_id,shift,status&order=day.desc&limit=4000`}),
    db('absence_justifications',{query:`?guild_id=eq.${guildId}&select=day,user_id,shift,status&order=day.desc&limit=2000`}),
    db('attendance_warnings',{query:`?guild_id=eq.${guildId}&select=day,user_id,level&order=day.desc&limit=2000`})
   ]);
   const timeOff=rows[0]?.time_off||{weekly:{all:[0]},dates:[]};
   const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   return json(res,200,{timeOff,pointMode:rows[0]?.point_mode||'team',botConfig:pendingConfig(rows[0]),configRevision:rows[0]?.bot_config_revision||0,recruitmentV2:recruitmentRow?.recruitment_v2_config||null,recruitmentV2UpdatedAt:recruitmentRow?.recruitment_v2_updated_at||null,warningApprovals:warningDecision.evaluate({days,justifications,warnings,timeOff,today})});
  }
  if(path==='bot-sync'){
   if(req.method!=='POST')return json(res,405,{error:'Método não permitido'});
   if(!process.env.BOT_SYNC_SECRET||!same(req.headers['x-bot-secret'],process.env.BOT_SYNC_SECRET))return json(res,401,{error:'Não autorizado'});
   const d=req.body||{};
   if(!/^\d{15,25}$/.test(String(d.guildId||'')))return json(res,400,{error:'guildId inválido'});
   const gid=d.guildId;
   if(d.type==='recruitment-v2-settings'){
    const c=d.config||{},updatedAt=String(d.updatedAt||'');
    if(typeof c.open!=='boolean'||!Array.isArray(c.questions)||c.questions.length>30||!Number.isFinite(Date.parse(updatedAt)))return json(res,400,{error:'Configuração V2 inválida'});
    const validId=x=>x===null||x===undefined||x===''||/^[0-9]{15,25}$/.test(String(x));
    if(!validId(c.categoryId)||!validId(c.reportChannelId)||!validId(c.announcementChannelId)||!validId(c.recruiterRoleId)||!Array.isArray(c.approvedRoleIds)||!Array.isArray(c.removeRoleIds)||c.approvedRoleIds.length>20||c.removeRoleIds.length>20||![c.approvedRoleIds,c.removeRoleIds].flat().every(validId)||typeof c.requireImage!=='boolean'||!c.questions.every(q=>typeof q==='string'&&q.trim().length>=5&&q.length<=900))return json(res,400,{error:'Campos do recrutamento inválidos'});
    const current=await db('guild_settings',{query:`?guild_id=eq.${gid}&select=recruitment_v2_updated_at`});
    if(!current.length)return json(res,404,{error:'Servidor ainda não sincronizado'});
    const existing=Date.parse(current[0].recruitment_v2_updated_at||'')||0;
    if(Date.parse(updatedAt)>existing)await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}`,body:{recruitment_v2_config:c,recruitment_v2_updated_at:updatedAt}});
    return json(res,200,{ok:true,applied:Date.parse(updatedAt)>existing});
   }
   if(d.type==='modules-v43'){
    const snapshot=d.snapshot;
    if(!snapshot||!Array.isArray(snapshot.meetings)||!Array.isArray(snapshot.courses)||!Array.isArray(snapshot.tickets)||JSON.stringify(snapshot).length>700000)return json(res,400,{error:'Relatório inválido'});
    await db('nero_module_snapshots',{method:'POST',body:{guild_id:gid,snapshot,updated_at:new Date().toISOString()}});
    return json(res,200,{ok:true});
   }
   if(d.type==='config-ack'){
    const revision=Number(d.revision);
    if(!Number.isInteger(revision)||revision<0)return json(res,400,{error:'Revisão inválida'});
    // O bot só pode confirmar a revisão que está armazenada. Nunca criar
    // uma confirmação para uma configuração que não foi salva pelo site.
    const current=await db('guild_settings',{query:`?guild_id=eq.${gid}&select=bot_config_revision,bot_config_applied_revision`});
    if(!current.length||current[0].bot_config_revision!==revision)return json(res,409,{error:'Revisão desatualizada'});
    if((current[0].bot_config_applied_revision||0)<=revision){
     await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}&bot_config_revision=eq.${revision}`,body:{bot_config_applied_revision:revision,bot_config_applied_at:new Date().toISOString()}});
    }
    return json(res,200,{ok:true});
   }
   if(d.type==='bot-settings'){
    const old=await db('guild_settings',{query:`?guild_id=eq.${gid}&select=*`});
    // Mudanças do site prevalecem até a confirmação; depois, o bot pode
    // atualizar a tela do site com configurações editadas diretamente no Discord.
    const syncPatch={shift_roles:d.shiftRoles||{},shift_hours:d.shiftHours||{},updated_at:new Date().toISOString()};
    const incomingMode=d.pointMode==='individual'?'individual':'team';
    let expected;
    if(old.length){
     const current=old[0];
     const pending=(Number(current.bot_config_revision)||0)>(Number(current.bot_config_applied_revision)||0);
     if(pending)return json(res,200,{ok:true,pending:true});
     // Uma entrega atrasada pode chegar depois da confirmação de uma revisão nova.
     if(d.configRevision!==undefined && d.configRevision!==Number(current.bot_config_revision||0))
      return json(res,409,{error:'Revisão desatualizada. Recarregue as configurações.'});
     syncPatch.point_mode=incomingMode;
     if(d.fullConfig){
      try{syncPatch.bot_config=botSchema.normalize({...current.bot_config,...d.fullConfig,modules:{...current.bot_config?.modules,...d.fullConfig.modules}})}
      catch(e){console.warn('Configuração do bot ignorada:',e.message)}
     }
     expected=syncPatch.bot_config;
     await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}&bot_config_revision=eq.${current.bot_config_revision||0}`,body:syncPatch});
    }else{
     const first={guild_id:gid,name:'',...syncPatch,point_mode:incomingMode};
     if(d.fullConfig)try{first.bot_config=botSchema.normalize(d.fullConfig)}catch(e){console.warn('Configuração inicial ignorada:',e.message)}
     expected=first.bot_config;
     await db('guild_settings',{method:'POST',body:first});
    }
    if(d.verifyStore===true){
     if(!expected)return json(res,422,{error:'Configuração de instalação incompatível.'});
     const [stored]=await db('guild_settings',{query:'?guild_id=eq.'+gid+'&select=bot_config'});
     if(!require('node:util').isDeepStrictEqual(JSON.parse(JSON.stringify(expected)),stored?.bot_config))
      return json(res,409,{error:'Configuração ainda não confirmada.'});
     return json(res,200,{ok:true,verified:true});
    }
    return json(res,200,{ok:true});
   }
   if(d.type==='registration-records'){
    if(!Array.isArray(d.records)||d.records.length>50)return json(res,400,{error:'Lote de registros inválido'});
    const rows=d.records.filter(x=>/^[0-9a-f-]{36}$/i.test(String(x.id||''))&&/^[0-9]{15,25}$/.test(String(x.userId||''))&&['pending','approved','rejected'].includes(x.status)&&x.cityName&&x.playerId&&x.whatsapp&&/^https:\/\//i.test(String(x.evidenceUrl||''))).map(x=>({id:x.id,guild_id:gid,user_id:x.userId,city_name:String(x.cityName).slice(0,90),player_id:String(x.playerId).slice(0,32),whatsapp:String(x.whatsapp).slice(0,24),evidence_url:x.evidenceUrl,status:x.status,submitted_at:new Date(x.submittedAt).toISOString(),reviewed_by:x.reviewedBy||null,reviewed_at:x.reviewedAt?new Date(x.reviewedAt).toISOString():null,rejection_reason:x.rejectionReason||null,applied_tag:x.appliedTag||null,nickname_before:x.nicknameBefore||null,nickname_after:x.nicknameAfter||null,discord_message_id:x.messageId||null,log_channel_id:x.logChannelId||null}));
    if(rows.length)await db('nero_registration_records',{method:'POST',query:'?on_conflict=id',body:rows});
    return json(res,200,{ok:true,count:rows.length});
   }
   if(d.type==='members'){
    if(!Array.isArray(d.members)||d.members.length>50)return json(res,400,{error:'Lote inválido'});
    const rows=d.members.filter(m=>/^\d{15,25}$/.test(String(m.userId))).map(m=>({guild_id:gid,user_id:m.userId,display_name:String(m.displayName||'').slice(0,100),avatar_url:m.avatarUrl||null,role_ids:Array.isArray(m.roleIds)?m.roleIds:[]}));
    if(rows.length)await db('guild_members',{method:'POST',body:rows});
    return json(res,200,{ok:true,count:rows.length});
   }
   if(d.type==='cards'){
    if(!Array.isArray(d.cards)||d.cards.length>50)return json(res,400,{error:'Lote inválido'});
    const rows=d.cards.filter(c=>/^\d{15,25}$/.test(String(c.userId))&&c.cardId&&['Normal','Extra'].includes(c.kind)&&['Ativo','Validado','Cancelado'].includes(c.status)&&['Manhã','Tarde','Noite','Madrugada'].includes(c.shift)&&validDate(c.startedAt)&&(!c.endedAt||validDate(c.endedAt))).map(c=>({guild_id:gid,card_id:String(c.cardId).slice(0,100),user_id:c.userId,shift:c.shift,origin_shift:c.originShift||null,kind:c.kind,status:c.status,started_at:c.startedAt,ended_at:c.endedAt||null,duration_minutes:c.status==='Cancelado'?0:Math.max(0,Math.floor(Number(c.durationMinutes)||0)),cancellation_reason:c.cancellationReason||null}));
    if(rows.length)await db('shift_cards',{method:'POST',body:rows});
    return json(res,200,{ok:true,count:rows.length});
   }
   if(d.type==='attendance'){
    if(!Array.isArray(d.days)||d.days.length>50)return json(res,400,{error:'Lote inválido'});
    const rows=d.days.filter(x=>/^\d{15,25}$/.test(String(x.userId))&&validDay(x.date)&&['manha','tarde','noite','madrugada'].includes(x.shift)&&['cumpriu','incompleta','falta','folga','justificada','pendente'].includes(x.status)).map(x=>({guild_id:gid,day:x.date,user_id:x.userId,shift:x.shift,status:x.status,minutes:Math.max(0,Math.floor(Number(x.minutes)||0))}));
    if(rows.length)await db('attendance_days',{method:'POST',body:rows});return json(res,200,{ok:true,count:rows.length});
   }
   if(d.type==='justifications'){
    if(!Array.isArray(d.justifications)||d.justifications.length>50)return json(res,400,{error:'Lote inválido'});
    const rows=d.justifications.filter(x=>/^\d{15,25}$/.test(String(x.userId))&&validDay(x.date)&&['manha','tarde','noite','madrugada'].includes(x.shift)&&['pending','approved','rejected'].includes(x.status)&&x.id).map(x=>({guild_id:gid,id:String(x.id).slice(0,40),user_id:x.userId,shift:x.shift,day:x.date,reason:String(x.reason).slice(0,600),status:x.status,created_at:new Date(x.at).toISOString(),decided_at:x.decidedAt?new Date(x.decidedAt).toISOString():null,reviewer_id:x.reviewerId||null}));
    if(rows.length)await db('absence_justifications',{method:'POST',body:rows});return json(res,200,{ok:true,count:rows.length});
   }
   if(d.type==='warnings'){
    if(!Array.isArray(d.warnings)||d.warnings.length>50)return json(res,400,{error:'Lote inválido'});
    const rows=d.warnings.filter(x=>/^\d{15,25}$/.test(String(x.userId))&&validDay(x.date)&&['manha','tarde','noite','madrugada'].includes(x.shift)&&['active','revoked'].includes(x.status)&&Number.isInteger(x.level)&&x.level>=1&&x.level<=3&&x.id).map(x=>({guild_id:gid,id:String(x.id).slice(0,40),user_id:x.userId,shift:x.shift,day:x.date,level:x.level,status:x.status,reason:String(x.reason||'').slice(0,500),created_at:new Date(x.at).toISOString(),revoked_at:x.revokedAt?new Date(x.revokedAt).toISOString():null,revoked_by:x.revokedBy||null}));
    if(rows.length)await db('attendance_warnings',{method:'POST',body:rows});return json(res,200,{ok:true,count:rows.length});
   }
   if(d.type==='guild'){
    const old=await db('guild_settings',{query:`?guild_id=eq.${gid}&select=guild_id`});
    if(old.length)await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}`,body:{name:String(d.name||'').slice(0,120)}});
    else await db('guild_settings',{method:'POST',body:{guild_id:gid,name:String(d.name||'').slice(0,120)}});
   }
   else if(d.type==='member'){
    if(!/^\d{15,25}$/.test(String(d.userId||'')))return json(res,400,{error:'userId inválido'});
    await db('guild_members',{method:'POST',body:{guild_id:gid,user_id:d.userId,display_name:String(d.displayName||'').slice(0,100),avatar_url:d.avatarUrl||null,role_ids:Array.isArray(d.roleIds)?d.roleIds:[]}});
   }else if(d.type==='card'){
    if(!/^\d{15,25}$/.test(String(d.userId||''))||!d.cardId)return json(res,400,{error:'Cartão inválido'});
    if(!['Normal','Extra'].includes(d.kind)||!['Ativo','Validado','Cancelado'].includes(d.status)||!['Manhã','Tarde','Noite','Madrugada'].includes(d.shift)||!validDate(d.startedAt)||(d.endedAt&&!validDate(d.endedAt)))return json(res,400,{error:'Estado ou data inválidos'});
    await db('shift_cards',{method:'POST',body:{guild_id:gid,card_id:String(d.cardId).slice(0,100),user_id:d.userId,shift:d.shift,origin_shift:d.originShift||null,kind:d.kind,status:d.status,started_at:d.startedAt,ended_at:d.endedAt||null,duration_minutes:d.status==='Validado'?Math.max(0,Math.floor(Number(d.durationMinutes)||0)):0,cancellation_reason:d.cancellationReason||null}});
   }else return json(res,400,{error:'Evento desconhecido'});
   return json(res,200,{ok:true});
  }
  if(path==='invite'){
   if(req.method!=='GET')return json(res,405,{error:'Método não permitido'});
   // ID público da aplicação: o token do bot nunca vai para o navegador.
   const appId=String(process.env.DISCORD_BOT_CLIENT_ID||process.env.DISCORD_CLIENT_ID||'').trim();
   if(!/^\d{15,25}$/.test(appId))return json(res,503,{error:'Convite indisponível. Configure DISCORD_BOT_CLIENT_ID ou DISCORD_CLIENT_ID nas variáveis do site na Discloud.'});
   // Manage Roles, View Channel, Send Messages, Manage Messages, Embed Links,
   // Attach Files e Read Message History; sem exigir Administrator.
   const requested=String(process.env.DISCORD_BOT_INVITE_PERMISSIONS||'268561408');
   const permissions=/^\d{1,20}$/.test(requested)?requested:'268561408';
   const link=new URL('https://discord.com/oauth2/authorize');
   const params=new URLSearchParams({client_id:appId,scope:'bot applications.commands',permissions,integration_type:'0'});
   if(req.query?.guildId!==undefined){
    const selected=String(req.query.guildId||'');
    if(!/^[0-9]{15,25}$/.test(selected))return json(res,400,{error:'Servidor inválido'});
    const oauth=oauthSession(req);
    if(!oauth)return json(res,401,{error:'Conecte sua conta Discord novamente para selecionar um servidor'});
    try{
     const allowed=(await ownDiscordGuilds(oauth)).some(g=>g.id===selected&&canManageGuild(g));
     if(!allowed)return json(res,403,{error:'Você precisa ser dono ou ter permissão Administrador neste servidor'});
    }catch(e){return json(res,503,{error:'Não foi possível verificar suas permissões no Discord'})}
    params.set('guild_id',selected);
    params.set('disable_guild_select','true');
   }
   link.search=params.toString();
   res.statusCode=302;
   res.setHeader('Cache-Control','no-store');
   res.setHeader('Location',link.toString());
   return res.end();
  }
  if(path==='login'){
   // O login OAuth usa exclusivamente o domínio público configurado em DISCORD_REDIRECT_URI.
   if(!process.env.DISCORD_CLIENT_ID||!process.env.DISCORD_CLIENT_SECRET||!process.env.DISCORD_REDIRECT_URI||!process.env.SESSION_SECRET)return json(res,503,{error:'OAuth não configurado'});
   // OAuth exige mesmo domínio na ida e na volta: se a pessoa usar um link
   // diferente do domínio do callback, redirecionar para o domínio oficial configurado para conservar o cookie de estado.
   let callbackUrl;
   try{
    callbackUrl=new URL(process.env.DISCORD_REDIRECT_URI);
    if(callbackUrl.protocol!=='https:'||callbackUrl.username||callbackUrl.password||callbackUrl.pathname!=='/api/callback'||callbackUrl.search||callbackUrl.hash)throw Error('callback');
   }catch{return json(res,503,{error:'DISCORD_REDIRECT_URI inválida. Configure a URL HTTPS pública do site na Discloud terminada em /api/callback e cadastre a mesma URL no Discord Developer Portal.'})}
   const requestHost=String(req.headers.host||'').toLowerCase();
   if(requestHost&&requestHost!==callbackUrl.host.toLowerCase()){
    res.statusCode=302;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Location',callbackUrl.origin+'/api/login');
    return res.end();
   }
   const nonce=crypto.randomBytes(20).toString('hex');
   res.setHeader('Set-Cookie',`nero_oauth_state=${nonce}.${sign(nonce)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`);
   return res.redirect(`https://discord.com/oauth2/authorize?${new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID,redirect_uri:process.env.DISCORD_REDIRECT_URI,response_type:'code',scope:'identify guilds',state:nonce})}`);
  }
  if(path==='callback'){
   const state=String(req.query?.state||'');
   // Accept the new isolated cookie name and the previous name during rollout.
   // Check every duplicate cookie: browsers do not guarantee their ordering.
   const stateCookies=[...cookieValues(req,'nero_oauth_state'),...cookieValues(req,'ch_state')];
   const validState=!!state&&stateCookies.some(raw=>{
    const separator=raw.indexOf('.');
    if(separator<=0)return false;
    const nonce=raw.slice(0,separator),sig=raw.slice(separator+1);
    return nonce===state&&same(sign(nonce),sig);
   });
   if(!validState){
    console.warn('Nero OAuth state validation failed',{statePresent:!!state,cookiePresent:stateCookies.length>0,cookieCount:stateCookies.length});
    return json(res,403,{error:'Estado OAuth inválido',detail:!state?'state_ausente':stateCookies.length===0?'cookie_nao_recebido':'cookie_nao_corresponde'});
   }
   if(typeof req.query?.code!=='string'||!req.query.code)return json(res,400,{error:'Código OAuth ausente'});
   const r=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID,client_secret:process.env.DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code:req.query.code,redirect_uri:process.env.DISCORD_REDIRECT_URI})});
   if(!r.ok){
    // O Discord devolve um código OAuth seguro (não o token nem a chave).
    // Nunca registrar a resposta bruta: ela pode incluir informações privadas.
    let discordCode='unknown';
    try{
     const failure=await r.json();
     const code=String(failure?.error||'');
     if(['invalid_client','invalid_grant','invalid_request','unauthorized_client','unsupported_grant_type','invalid_scope','server_error','temporarily_unavailable'].includes(code))discordCode=code;
    }catch{}
    console.warn('Nero Discord OAuth token exchange failed',{status:r.status,errorCode:discordCode});
    const issue=r.status===429?'rate_limited':discordCode;
    res.statusCode=302;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Location','/?oauth_error='+encodeURIComponent(issue));
    return res.end();
   }
   const token=await r.json();
   if(!token.access_token){
    console.warn('Nero Discord OAuth token missing');
    res.statusCode=302;res.setHeader('Cache-Control','no-store');res.setHeader('Location','/?oauth_error=missing_token');return res.end();
   }const profile=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:`Bearer ${token.access_token}`}});if(!profile.ok)return json(res,401,{error:'Não foi possível verificar o usuário Discord'});const u=await profile.json();if(!/^\d{15,25}$/.test(String(u.id||'')))return json(res,401,{error:'Identidade Discord inválida'});
   const payload=Buffer.from(JSON.stringify({id:u.id,name:u.global_name||u.username,avatar:typeof u.avatar==='string'&&/^(a_)?[a-f0-9]{32}$/i.test(u.avatar)?u.avatar:null,exp:Date.now()+86400000})).toString('base64url');
   const oauthLifetime=Math.max(60,Math.min(86400,Math.floor(Number(token.expires_in)||3600)));
   const oauthCookie=sealOAuth({id:u.id,accessToken:token.access_token,exp:Date.now()+oauthLifetime*1000});
   res.setHeader('Set-Cookie',[
    `ch_session=${payload}.${sign(payload)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=86400`,
    `ch_oauth=${oauthCookie}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${oauthLifetime}`,
    'ch_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
   ]);
   return res.redirect(cookie(req,'nero_manager_resume')?'/nero/oauth/resume':'/');
  }
  if(path==='me'){const user=session(req);return json(res,200,{user,isBotOwner:isBotOwner(user)});}
  if(path==='logout'){if(req.method!=='POST')return json(res,405,{error:'Método não permitido'});res.setHeader('Set-Cookie',['ch_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0','ch_oauth=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0']);return json(res,200,{ok:true})}
  const user=session(req);if(!user&&!['metas','image-upload'].includes(path))return json(res,401,{error:'Faça login pelo Discord'});
  if(path==='guilds'){
   // Lista principal: servidores administrados pelo usuário, inclusive sem bot.
   // A API de gerenciamento dos registros segue verificando os cargos via token do BOT.
   const rows=await db('guild_settings',{query:'?select=guild_id,name'});
   const permitted=[];
   for(const g of rows){try{if((await authorized(g.guild_id,user,req)).view)permitted.push(g)}catch{}}
   const oauth=oauthSession(req);
   let managedGuilds=[],reauthRequired=!oauth;
   if(oauth){
    try{
     const connected=new Set(rows.map(g=>String(g.guild_id)));
     const guilds=await ownDiscordGuilds(oauth);
     const iconById=new Map(guilds.map(g=>[String(g.id),typeof g.icon==='string'&&/^(a_)?[a-f0-9]{32}$/i.test(g.icon)?g.icon:null]));
     for(const g of permitted)g.icon=iconById.get(String(g.guild_id))||null;
     managedGuilds=guilds.filter(canManageGuild).map(g=>({
      guild_id:g.id,name:String(g.name||'Servidor').slice(0,100),
      owner:g.owner===true,installed:connected.has(g.id),icon:typeof g.icon==='string'&&/^(a_)?[a-f0-9]{32}$/i.test(g.icon)?g.icon:null
     })).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    }catch{reauthRequired=true}
   }
   return json(res,200,{guilds:permitted,managedGuilds,reauthRequired});
  }
  const gid=String(req.query.guildId||'');
  if(!/^\d{15,25}$/.test(gid))return json(res,400,{error:'Servidor inválido'});


  if(path==='image-upload'){
   if(req.method!=='POST')return json(res,405,{error:'Método não permitido'});
   const user=session(req);
   const botRequest=!!process.env.BOT_SYNC_SECRET&&same(req.headers['x-bot-secret'],process.env.BOT_SYNC_SECRET);
   if(!user&&!botRequest)return json(res,401,{error:'Entre com o Discord'});
   if(user){const rights=await authorized(gid,user,req);if(!rights.edit||rights.scope==='shift')return json(res,403,{error:'Somente administradores deste servidor podem enviar imagens'});}
   if(!botRequest){
    if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
    try{const origin=new URL(req.headers.origin);if(origin.protocol!=='https:'||origin.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'})}catch{return json(res,403,{error:'Origem inválida'})}
   }
   const d=req.body||{},mime=String(d.mimeType||'').toLowerCase(),name=String(d.fileName||'').slice(0,120),encoded=String(d.data||'');
   const extensions={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'};
   if(!extensions[mime]||!encoded||encoded.length>8500000)return json(res,400,{error:'Imagem inválida. Use PNG, JPG, WEBP ou GIF de até 6 MB.'});
   let bytes;try{bytes=Buffer.from(encoded,'base64')}catch{return json(res,400,{error:'Arquivo de imagem inválido'})}
   if(!bytes.length||bytes.length>6*1024*1024)return json(res,400,{error:'A imagem deve ter até 6 MB'});
   const signature=bytes.subarray(0,12);
   const valid=(mime==='image/png'&&signature.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||
    (mime==='image/jpeg'&&signature[0]===255&&signature[1]===216&&signature[2]===255)||
    (mime==='image/gif'&&['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString()))||
    (mime==='image/webp'&&signature.subarray(0,4).toString()==='RIFF'&&signature.subarray(8,12).toString()==='WEBP');
   if(!valid)return json(res,400,{error:'O conteúdo do arquivo não corresponde ao formato da imagem'});
   const purpose=String(d.purpose||'general').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40)||'general';
   const objectPath=gid+'/'+purpose+'/'+Date.now().toString(36)+'-'+crypto.randomBytes(8).toString('hex')+'.'+extensions[mime];
   let base;
   try{
    const storageBase=new URL(String(process.env.SUPABASE_URL||'').trim());
    storageBase.pathname=storageBase.pathname.replace(/\/rest\/v1\/?$/i,'').replace(/\/+$/,'');
    storageBase.search='';storageBase.hash='';
    base=storageBase.origin+storageBase.pathname;
   }catch{return json(res,503,{error:'SUPABASE_URL inválida para o armazenamento de imagens'});}
   const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
   if(!base||!key)return json(res,503,{error:'Armazenamento de imagens não está configurado'});
   const uploadUrl=base+'/storage/v1/object/nero-guild-assets/'+objectPath.split('/').map(encodeURIComponent).join('/');
   let response;try{response=await fetch(uploadUrl,{method:'POST',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),'Content-Type':mime,'x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(30000)})}catch{return json(res,503,{error:'Não foi possível enviar a imagem ao armazenamento'})}
   if(!response.ok){const detail=(await response.text()).slice(0,180);console.error('Nero Storage upload:',response.status,detail);return json(res,502,{error:'O armazenamento recusou a imagem. Tente novamente.'})}
   const publicUrl=base+'/storage/v1/object/public/nero-guild-assets/'+objectPath.split('/').map(encodeURIComponent).join('/');
   return json(res,201,{ok:true,guildId:gid,path:objectPath,url:publicUrl,fileName:name,mimeType:mime,size:bytes.length});
  }
  if(path==='metas'){
   const botRequest=!!process.env.BOT_SYNC_SECRET&&same(req.headers['x-bot-secret'],process.env.BOT_SYNC_SECRET);
   const metaFilter='?guild_id=eq.'+encodeURIComponent(gid);
   if(botRequest){
    if(req.method==='GET'){
     const settings=await db('guild_settings',{query:metaFilter+'&select=meta_config&limit=1'});
     const fromDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()-31*86400000));
     const submissions=await db('nero_meta_submissions',{query:metaFilter+'&day=gte.'+fromDay+'&select=id,user_id,day,status,display_name,rp_id,quantity,delivery_type,description,evidence_url,submitted_at&order=submitted_at.desc&limit=2000'});
     return json(res,200,{config:settings[0]?.meta_config||{},submissions});
    }
    if(req.method!=='POST')return json(res,405,{error:'Método não permitido'});
    const d=req.body||{},action=String(d.action||'');
    const settings=await db('guild_settings',{query:metaFilter+'&select=meta_config,updated_at&limit=1'});
    if(!settings.length)return json(res,404,{error:'Servidor ainda não foi sincronizado pelo Nero'});
    const current=settings[0].meta_config||{};
    if(action==='clear-resource'){
     const result=require('../meta-resource-cleanup').clearResource(current,d);
     if(result.invalid)return json(res,400,{error:'Referência de configuração inválida'});
     if(!result.changed)return json(res,200,{ok:true,cleared:false,config:current});
     // Compare the version read before making the patch; do not overwrite a
     // concurrent administrator change or any other metadata.
     const updatedAt=settings[0].updated_at;
     const lease=updatedAt?'&updated_at=eq.'+encodeURIComponent(updatedAt):'&updated_at=is.null';
     const saved=await db('guild_settings',{method:'PATCH',query:metaFilter+lease,body:{meta_config:result.config,updated_at:new Date().toISOString()}});
     if(!saved.length)return json(res,409,{error:'Configuração alterada simultaneamente. Tente sincronizar novamente.'});
     return json(res,200,{ok:true,cleared:true,config:saved[0].meta_config});
    }
    if(action==='settings'||action==='panel'||action==='closed'){
     let next={...current};
     if(action==='settings')next={...current,...d.config};
     if(action==='panel')next={...current,panel:{channelId:String(d.channelId||''),messageId:String(d.messageId||'')}};
     if(action==='closed'){
      const closedDay=String(d.day||'');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(closedDay))return json(res,400,{error:'Data de fechamento inválida'});
      if(d.stage==='autolog')next={...current,lastClosedLogDay:closedDay};
      else if(d.stage==='report')next={...current,lastClosedReportDay:closedDay};
      else if(!d.stage||d.stage==='complete')next={...current,lastClosedDay:closedDay};
      else return json(res,400,{error:'Etapa de fechamento inválida'});
     }
     await db('guild_settings',{method:'PATCH',query:metaFilter,body:{meta_config:next,updated_at:new Date().toISOString()}});
     return json(res,200,{ok:true,config:next});
    }
    if(action==='review-message'){
     const submissionId=String(d.submissionId||''),channelId=String(d.channelId||''),messageId=String(d.messageId||'');
     if(!/^[0-9a-f-]{36}$/i.test(submissionId)||!/^[0-9]{15,25}$/.test(channelId)||!/^[0-9]{15,25}$/.test(messageId))return json(res,400,{error:'Referência da análise inválida'});
     await db('nero_meta_submissions',{method:'PATCH',query:metaFilter+'&id=eq.'+submissionId,body:{review_channel_id:channelId,review_message_id:messageId}});
     return json(res,200,{ok:true});
    }
    if(action==='submit'){
     const userId=String(d.userId||''),displayName=String(d.displayName||'').trim(),rpId=String(d.rpId||'').trim(),quantity=typeof d.quantity==='number'?d.quantity:
      (typeof d.quantity==='string'&&/^(?:[0-9]{1,12}|[0-9]{1,3}(?:\.[0-9]{3}){1,3})$/.test(d.quantity)?Number(d.quantity.replaceAll('.','')):NaN),deliveryType=String(d.deliveryType||'').trim(),evidenceUrl=String(d.evidenceUrl||''),day=String(d.day||'');
     const allowedTypes=Array.isArray(current.deliveryTypes)?current.deliveryTypes:['Dinheiro sujo','Materiais','Outras entregas'];
     if(!/^[0-9]{15,25}$/.test(userId)||!displayName||displayName.length>90||!rpId||rpId.length>80||!Number.isInteger(quantity)||quantity<1||quantity>999999999999||!allowedTypes.includes(deliveryType)||!/^https:\/\//i.test(evidenceUrl)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day))return json(res,400,{error:'Dados da meta, tipo de entrega ou comprovante inválidos'});
     const duplicate=await db('nero_meta_submissions',{query:metaFilter+'&user_id=eq.'+userId+'&day=eq.'+day+'&delivery_type=eq.'+encodeURIComponent(deliveryType)+'&select=id&limit=1'});
     if(duplicate.length)return json(res,409,{error:'Você já registrou este tipo de entrega neste dia'});
     const created=await db('nero_meta_submissions',{method:'POST',body:{guild_id:gid,user_id:userId,display_name:displayName,rp_id:rpId,quantity,description:deliveryType,delivery_type:deliveryType,evidence_url:evidenceUrl,day}});
     return json(res,201,{ok:true,id:created[0]?.id});
    }
    if(action==='decision'){
     const submissionId=String(d.submissionId||''),status=String(d.status||''),reviewerId=String(d.reviewerId||''),reason=String(d.reason||'').trim();
     if(!/^[0-9a-f-]{36}$/i.test(submissionId)||!['approved','rejected'].includes(status)||!/^[0-9]{15,25}$/.test(reviewerId)||(status==='rejected'&&reason.length<3))return json(res,400,{error:'Decisão inválida'});
     const changed=await decideMeta(metaFilter,submissionId,status,reviewerId,reason);
     if(!changed.length)return json(res,409,await metaConflict(metaFilter,submissionId,status,reviewerId));
     const dmSent=await sendMetaDecision(gid,changed[0],status,reason);
     return json(res,200,{ok:true,userId:changed[0].user_id,status,dmSent});
    }
    return json(res,400,{error:'Ação de Metas inválida'});
   }
   const user=session(req);if(!user)return json(res,401,{error:'Entre com o Discord'});
   const rights=await authorized(gid,user,req);if(!rights.edit)return json(res,403,{error:'Somente o dono ou Administrador do servidor pode gerenciar as Metas'});
   if(req.method==='GET'){
    const [settings,submissions,roles,channels]=await Promise.all([
     db('guild_settings',{query:metaFilter+'&select=meta_config&limit=1'}),
     db('nero_meta_submissions',{query:metaFilter+'&select=id,user_id,display_name,rp_id,quantity,delivery_type,description,evidence_url,day,submitted_at,status,reviewed_by,reviewed_at,rejection_reason&order=submitted_at.desc&limit=500'}),
     discord('/guilds/'+gid+'/roles'),discord('/guilds/'+gid+'/channels')
    ]);
    return json(res,200,{guildId:gid,config:settings[0]?.meta_config||{},submissions,
     roles:roles.filter(r=>r.id!==gid&&!r.managed).map(r=>({id:r.id,name:r.name})),
     channels:channels.filter(c=>[0,4,5].includes(c.type)).map(c=>({id:c.id,name:c.name,type:c.type}))});
   }
   if(req.method!=='POST')return json(res,405,{error:'Método não permitido'});
   if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
   try{const o=new URL(req.headers.origin);if(o.protocol!=='https:'||o.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'})}catch{return json(res,403,{error:'Origem inválida'})}
   const d=req.body||{},action=String(d.action||'');
   if(action==='settings'){
    const c=d.config||{},participantRoles=c.participantRoles,reviewerRoles=c.reviewerRoles;
    if(!Array.isArray(participantRoles)||!participantRoles.length||participantRoles.length>30||!participantRoles.every(x=>/^[0-9]{15,25}$/.test(String(x)))||!Array.isArray(reviewerRoles)||reviewerRoles.length>30||!reviewerRoles.every(x=>/^[0-9]{15,25}$/.test(String(x))))return json(res,400,{error:'Selecione cargos válidos'});
    const deliveryTypes=Array.isArray(c.deliveryTypes)?c.deliveryTypes.map(x=>String(x||'').trim()).filter(Boolean):[];
    if(deliveryTypes.length<3||deliveryTypes.length>5||deliveryTypes.some(x=>x.length>40)||new Set(deliveryTypes.map(x=>x.toLocaleLowerCase('pt-BR'))).size!==deliveryTypes.length)return json(res,400,{error:'Configure de 3 a 5 tipos de entrega diferentes (até 40 caracteres cada)'});
    if(!/^[0-9]{15,25}$/.test(String(c.autoLogChannelId||''))||!/^[0-9]{15,25}$/.test(String(c.resultChannelId||''))||!/^[0-9]{15,25}$/.test(String(c.reviewChannelId||''))||new Set([c.autoLogChannelId,c.resultChannelId,c.reviewChannelId]).size!==3|| (c.responsibleUserId&&!/^[0-9]{15,25}$/.test(String(c.responsibleUserId))))return json(res,400,{error:'Selecione três canais diferentes: autolog, resultado e análise'});
    if(c.bannerUrl&&(!/^https:\/\//i.test(c.bannerUrl)||String(c.bannerUrl).length>600))return json(res,400,{error:'Banner HTTPS inválido'});
    if(c.gifUrl&&(!/^https:\/\//i.test(c.gifUrl)||String(c.gifUrl).length>600))return json(res,400,{error:'GIF HTTPS inválido'});
    const [guildRoles,guildChannels]=await Promise.all([discord('/guilds/'+gid+'/roles'),discord('/guilds/'+gid+'/channels')]);
    const validRoles=new Set(guildRoles.filter(r=>r.id!==gid&&!r.managed).map(r=>r.id)),validChannels=new Set(guildChannels.filter(ch=>[0,5].includes(ch.type)).map(ch=>ch.id));
    if([...participantRoles,...reviewerRoles].some(x=>!validRoles.has(x))||!validChannels.has(c.autoLogChannelId)||!validChannels.has(c.resultChannelId)||!validChannels.has(c.reviewChannelId))return json(res,400,{error:'Cargo ou canal não pertence a este servidor'});
    const rows=await db('guild_settings',{query:metaFilter+'&select=meta_config&limit=1'}),config={...(rows[0]?.meta_config||{}),participantRoles,reviewerRoles,autoLogChannelId:c.autoLogChannelId,resultChannelId:c.resultChannelId,reviewChannelId:c.reviewChannelId,responsibleUserId:String(c.responsibleUserId||''),bannerUrl:String(c.bannerUrl||''),gifUrl:String(c.gifUrl||''),deliveryTypes};
    const saved=await db('guild_settings',{method:'PATCH',query:metaFilter,body:{meta_config:config,updated_at:new Date().toISOString()}});
    if(!saved.length||String(saved[0].guild_id)!==String(gid)||!sameJson(saved[0].meta_config,config))return json(res,502,{code:'METAS_SAVE_UNCONFIRMED',error:'O banco não confirmou a gravação das configurações de Metas.'});
    return json(res,200,{ok:true,guildId:gid,config:saved[0].meta_config,updatedAt:saved[0].updated_at});
   }
   if(action==='boletins-settings'){
    const c=d.config||{},ids=['prisonChannelId','vehicleChannelId','prisonRoleId','vehicleRoleId'];
    for(const key of ids){const value=c[key];if(value!==null&&value!==undefined&&value!==''&&!/^[0-9]{15,25}$/.test(String(value)))return json(res,400,{error:'Identificador inválido em '+key});}
    const [guildRoles,guildChannels]=await Promise.all([discord('/guilds/'+gid+'/roles'),discord('/guilds/'+gid+'/channels')]);
    const validRoles=new Set(guildRoles.filter(r=>r.id!==gid&&!r.managed).map(r=>r.id));
    const validChannels=new Set(guildChannels.filter(ch=>ch.type===0).map(ch=>ch.id));
    if([c.prisonRoleId,c.vehicleRoleId].filter(Boolean).some(x=>!validRoles.has(x))||[c.prisonChannelId,c.vehicleChannelId].filter(Boolean).some(x=>!validChannels.has(x)))return json(res,400,{error:'Cargo ou canal não pertence a este servidor'});
    const rows=await db('guild_settings',{query:metaFilter+'&select=meta_config&limit=1'});
    const current=rows[0]?.meta_config||{};
    const next={...current,boletins:{...(current.boletins||{}),prisonChannelId:c.prisonChannelId||null,vehicleChannelId:c.vehicleChannelId||null,prisonRoleId:c.prisonRoleId||null,vehicleRoleId:c.vehicleRoleId||null}};
    await db('guild_settings',{method:'PATCH',query:metaFilter,body:{meta_config:next,updated_at:new Date().toISOString()}});
    return json(res,200,{ok:true,config:next.boletins});
   }
   if(action==='decision'){
    const submissionId=String(d.submissionId||''),status=String(d.status||''),reason=String(d.reason||'').trim();
    if(!/^[0-9a-f-]{36}$/i.test(submissionId)||!['approved','rejected'].includes(status)||(status==='rejected'&&reason.length<3))return json(res,400,{error:'Decisão inválida'});
    const changed=await decideMeta(metaFilter,submissionId,status,user.id,reason);
     if(!changed.length)return json(res,409,await metaConflict(metaFilter,submissionId,status,user.id));
    const row=changed[0];let dmSent=false,logUpdated=false;
    try{
     if(process.env.DISCORD_BOT_TOKEN){
      dmSent=await sendMetaDecision(gid,row,status,reason);
      if(row.review_channel_id&&row.review_message_id){
       const url='https://discord.com/api/v10/channels/'+row.review_channel_id+'/messages/'+row.review_message_id;
       const old=await fetch(url,{headers:{Authorization:'Bot '+process.env.DISCORD_BOT_TOKEN}});
       if(old.ok){const message=await old.json(),embed=message.embeds?.[0]||{};
        embed.title=status==='approved'?'✅ META APROVADA':'❌ META REPROVADA';
        embed.color=status==='approved'?0x22c55e:0xef4444;
        if(status==='rejected')embed.footer={text:'Motivo: '+reason.slice(0,180)};
        const edited=await fetch(url,{method:'PATCH',headers:{Authorization:'Bot '+process.env.DISCORD_BOT_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({embeds:[embed],components:[]})});logUpdated=edited.ok;}
      }
     }
    }catch{}
    return json(res,200,{ok:true,userId:row.user_id,dmSent,logUpdated});
   }
   return json(res,400,{error:'Ação inválida'});
  }

  if(path==='recruitment-v2-config'){
   if(!['GET','POST'].includes(req.method))return json(res,405,{error:'Método não permitido'});
   const rights=await authorized(gid,user,req);if(!rights.edit)return json(res,403,{error:'Somente o dono ou Administrador deste servidor pode consultar as configurações do recrutamento'});
   let stored;try{stored=await db('guild_settings',{query:`?guild_id=eq.${gid}&select=recruitment_v2_config,recruitment_v2_updated_at`})}catch(e){if(missingSchema(e))return json(res,409,{code:'RECRUITMENT_V2_SCHEMA_MISSING',error:'A tabela de configurações ainda precisa receber a migração do Recrutamento V2.'});throw e}
   if(!stored.length)return json(res,404,{error:'Servidor ainda não sincronizado pelo Nero Bot'});
   if(req.method==='GET'){
    let roles,channels;try{[roles,channels]=await editorDiscordResources(gid)}catch(e){return editorDiscordError(res,e)}
    return json(res,200,{guildId:gid,config:stored[0].recruitment_v2_config||null,updatedAt:stored[0].recruitment_v2_updated_at||null,roles:roles.filter(r=>r.id!==gid&&!r.managed).map(r=>({id:r.id,name:r.name,position:r.position})).sort((a,b)=>b.position-a.position),channels:channels.filter(c=>[0,4,5].includes(c.type)).map(c=>({id:c.id,name:c.name,type:c.type,parentId:c.parent_id||null}))});
   }
   if(req.method==='POST'){
    if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
    try{const origin=new URL(req.headers.origin);if(origin.protocol!=='https:'||origin.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'});}catch{return json(res,403,{error:'Origem inválida'});}
   }
   const d=req.body||{},c=d.config||{};
   const validId=x=>x===null||x===undefined||x===''||/^[0-9]{15,25}$/.test(String(x));
   if(typeof c.open!=='boolean'||typeof c.requireImage!=='boolean'||!validId(c.categoryId)||!validId(c.reportChannelId)||!validId(c.announcementChannelId)||!validId(c.recruiterRoleId)||!Array.isArray(c.approvedRoleIds)||!Array.isArray(c.removeRoleIds)||c.approvedRoleIds.length>20||c.removeRoleIds.length>20||![c.approvedRoleIds,c.removeRoleIds].flat().every(x=>/^[0-9]{15,25}$/.test(String(x)))||!Array.isArray(c.questions)||c.questions.length>30||!c.questions.every(q=>typeof q==='string'&&q.trim().length>=5&&q.length<=900))return json(res,400,{error:'Revise os campos: são aceitas de 1 a 30 perguntas com pelo menos 5 caracteres.'});
   if(c.bannerUrl!=null&&c.bannerUrl!==''){try{const u=new URL(String(c.bannerUrl));if(u.protocol!=='https:'||u.username||u.password||String(c.bannerUrl).length>500||!['.png','.jpg','.jpeg','.webp','.gif'].some(ext=>u.pathname.toLowerCase().endsWith(ext)))throw Error();}catch{return json(res,400,{error:'O banner do recrutamento precisa ser uma imagem HTTPS válida.'});}}
   if(c.recruiterRoleId&&c.removeRoleIds.includes(c.recruiterRoleId)||c.approvedRoleIds.some(x=>c.removeRoleIds.includes(x)))return json(res,400,{error:'Um cargo não pode ser aprovado e removido ao mesmo tempo.'});
   let roles,channels;try{[roles,channels]=await editorDiscordResources(gid)}catch(e){return editorDiscordError(res,e)}
   const roleSet=new Set(roles.filter(r=>r.id!==gid&&!r.managed).map(r=>r.id)),channelMap=new Map(channels.map(ch=>[ch.id,ch]));
   const roleIds=[...c.approvedRoleIds,...c.removeRoleIds,...(c.recruiterRoleId?[c.recruiterRoleId]:[])];
   if(roleIds.some(id=>!roleSet.has(id)))return json(res,400,{error:'Um dos cargos selecionados não pertence a este servidor ou não pode ser gerenciado.'});
   if(c.categoryId&&channelMap.get(c.categoryId)?.type!==4)return json(res,400,{error:'Selecione uma categoria válida do servidor.'});
   if(c.reportChannelId&&![0,5].includes(channelMap.get(c.reportChannelId)?.type))return json(res,400,{error:'Canal de relatórios inválido.'});
   if(c.announcementChannelId&&![0,5].includes(channelMap.get(c.announcementChannelId)?.type))return json(res,400,{error:'Canal de anúncios inválido.'});
   const expected=d.updatedAt||null,currentAt=stored[0].recruitment_v2_updated_at||null;
   if(expected!==currentAt)return json(res,409,{error:'As configurações foram alteradas em outro lugar. Recarregue antes de salvar.'});
   const updatedAt=new Date().toISOString();
   const filter=currentAt?`&recruitment_v2_updated_at=eq.${encodeURIComponent(currentAt)}`:'&recruitment_v2_updated_at=is.null';
   const changed=await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}`+filter,body:{recruitment_v2_config:{open:c.open,categoryId:c.categoryId||null,reportChannelId:c.reportChannelId||null,announcementChannelId:c.announcementChannelId||null,approvedRoleIds:c.approvedRoleIds,removeRoleIds:c.removeRoleIds,recruiterRoleId:c.recruiterRoleId||null,requireImage:c.requireImage,bannerUrl:c.bannerUrl||null,questions:c.questions.map(q=>q.trim())},recruitment_v2_updated_at:updatedAt}});
   if(!changed.length)return json(res,409,{error:'O recrutamento foi atualizado em outra sessão. Recarregue as configurações.'});
   return json(res,200,{ok:true,config:changed[0].recruitment_v2_config,updatedAt:changed[0].recruitment_v2_updated_at,message:'Configurações salvas. O Nero Bot receberá a atualização na próxima sincronização.'});
  }
  // Correção e publicação são rotas administrativas. Acesso verificado em cargos reais Discord.
  if(['recruitment-review','recruitment-settings','recruitment-publish'].includes(path)){
   if(!['GET','POST'].includes(req.method))return json(res,405,{error:'Método não permitido'});
   if(req.method==='POST'){
    if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
    try{const o=new URL(req.headers.origin);if(o.protocol!=='https:'||o.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'})}
    catch{return json(res,403,{error:'Origem inválida'})}
   }
   const rights=await authorized(gid,user,req),admin=rights.edit===true;
   let recruiter=false;
   if(!admin){
    const rows=await db('nero_recruitment_permissions',{query:'?guild_id=eq.'+gid+'&select=recruiter_role_id&limit=1'});
    const roleId=String(rows[0]?.recruiter_role_id||'');
    if(/^\d{15,25}$/.test(roleId)){
     const member=await discord('/guilds/'+gid+'/members/'+user.id);
     recruiter=Array.isArray(member.roles)&&member.roles.includes(roleId);
    }
   }
   if(!admin&&!recruiter)return json(res,403,{error:'Sem permissão para revisar recrutamentos'});
   if(path==='recruitment-review')return recruitmentReviewAdmin({req,res,gid,user,db,json});
   if(path==='recruitment-settings')return recruitmentPublish.settings({req,res,gid,user,admin,db,discord,json});
   return recruitmentPublish.publish({req,res,gid,user,db,json});
  }

  // Administração de recrutamentos: autenticação Discord e papéis reais no backend.
  if(path==='recruitment-access'||path==='recruitment-round'){
   if(!['GET','POST'].includes(req.method))return json(res,405,{error:'Método não permitido'});
   const rights=await authorized(gid,user,req);
   const admin=rights.edit===true;
   let roleId=null;
   try{
    const permissionRows=await db('nero_recruitment_permissions',{query:'?guild_id=eq.'+gid+'&select=recruiter_role_id&limit=1'});
    roleId=permissionRows[0]?.recruiter_role_id||null;
   }catch(e){
    if(!missingSchema(e))throw e;
    return json(res,409,{error:'Banco do recrutamento não preparado. Aplique a migração de recrutamento no Supabase.'});
   }
   let recruiter=false;
   if(!admin&&roleId&&/^\d{15,25}$/.test(roleId)){
    try{
     const member=await discord('/guilds/'+gid+'/members/'+user.id);
     recruiter=Array.isArray(member.roles)&&member.roles.includes(roleId);
    }catch(e){return editorDiscordError(res,e)}
   }
   if(path==='recruitment-access'){
    if(!admin)return json(res,403,{error:'Somente administradores podem configurar o cargo de recrutador'});
    if(req.method==='GET'){
     const roles=await discord('/guilds/'+gid+'/roles');
     return json(res,200,{guildId:gid,roleId,roles:roles.filter(r=>r.id!==gid&&r.managed!==true).map(r=>({id:r.id,name:r.name})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))});
    }
    if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
    try{const o=new URL(req.headers.origin);if(o.protocol!=='https:'||o.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'})}
    catch{return json(res,403,{error:'Origem inválida'})}
    const requested=req.body?.roleId===null?'':String(req.body?.roleId||'');
    if(requested&&!/^\d{15,25}$/.test(requested))return json(res,400,{error:'Cargo inválido'});
    if(requested){
     const roles=await discord('/guilds/'+gid+'/roles');
     if(!roles.some(r=>r.id===requested&&r.managed!==true))return json(res,400,{error:'Cargo não encontrado neste servidor'});
    }
    await db('nero_recruitment_permissions',{method:'POST',body:{guild_id:gid,recruiter_role_id:requested||null,updated_by:user.id,updated_at:new Date().toISOString()}});
    return json(res,200,{ok:true,roleId:requested||null});
   }
   if(!admin&&!recruiter)return json(res,403,{error:'Somente o administrador ou o cargo de recrutador configurado pode controlar as provas'});
   const list=await db('nero_recruitment_rounds',{query:'?guild_id=eq.'+gid+'&select=id,kind,state,opens_at,closes_at,duration_minutes,opened_by,closed_by,closed_at,auto_enabled&order=created_at.desc&limit=12'});
   const now=Date.now(),live=list.find(r=>r.state==='open'&&Date.parse(r.opens_at)<=now&&Date.parse(r.closes_at)>now);
   const readiness=await checkRecruitmentPublicReady();
   if(req.method==='GET'){
    const roundIds=new Set(list.map(r=>r.id));
    const allAttempts=await db('nero_recruitment_attempts',{query:'?guild_id=eq.'+gid+
     '&select=round_id,user_id,rp_name,rp_id,state,final_score,submitted_at&order=started_at.desc&limit=2000'});
    const attempts=allAttempts.filter(a=>roundIds.has(a.round_id));
    const summary={total:attempts.length,inProgress:0,approved:0,rejected:0,pending:0};
    for(const a of attempts){
     if(a.state==='approved')summary.approved++;
     else if(a.state==='rejected')summary.rejected++;
     else if(a.state==='in_progress')summary.inProgress++;
     else summary.pending++;
    }
    return json(res,200,{
     guildId:gid,admin,recruiter,enabled:readiness.ready,missing:readiness.missing,
     liveRound:live||null,summary,
     recent:attempts.slice(0,20).map(a=>({userId:a.user_id,rpName:a.rp_name,rpId:a.rp_id,
      state:a.state,score:a.final_score,submittedAt:a.submitted_at})),
     rounds:list.map(r=>({...r,effectiveState:r.state==='open'&&Date.parse(r.closes_at)<=now?'review':r.state}))
    });
   }
   if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
   try{const o=new URL(req.headers.origin);if(o.protocol!=='https:'||o.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'})}
   catch{return json(res,403,{error:'Origem inválida'})}
   const action=String(req.body?.action||'');
   if(action==='close'){
    const current=list.find(r=>r.state==='open');
    if(!current)return json(res,409,{error:'Nenhuma prova aberta neste servidor'});
    const changed=await db('nero_recruitment_rounds',{method:'PATCH',
     query:'?guild_id=eq.'+gid+'&id=eq.'+current.id+'&state=eq.open',
     body:{state:'review',closed_at:new Date().toISOString(),closed_by:user.id}});
    return json(res,200,{ok:true,closed:true,roundId:current.id,applicationsOpen:false,changed:changed.length});
   }
   if(action!=='open')return json(res,400,{error:'Ação inválida'});
   if(!readiness.ready)
    return json(res,503,{error:'Não é possível abrir a prova: '+(readiness.missing.join(', ')||'integração pública indisponível')});
   const kind=String(req.body?.kind||'');
   const windowMinutes=Number(req.body?.windowMinutes||120);
   if(!recruitment.kinds.includes(kind))return json(res,400,{error:'Categoria da prova inválida'});
   if(!Number.isInteger(windowMinutes)||windowMinutes<15||windowMinutes>1440)return json(res,400,{error:'Período de inscrições deve ser entre 15 e 1440 minutos'});
   if(live)return json(res,409,{error:'Já existe uma prova aberta neste servidor'});
   // Finalizar rodadas cujo prazo acabou antes de abrir uma nova.
   const expired=list.filter(r=>r.state==='open'&&Date.parse(r.closes_at)<=now);
   for(const r of expired)await db('nero_recruitment_rounds',{method:'PATCH',
    query:'?guild_id=eq.'+gid+'&id=eq.'+r.id+'&state=eq.open',
    body:{state:'review',closed_at:new Date().toISOString(),closed_by:user.id}});
   const templates=await db('nero_recruitment_templates',{query:'?guild_id=eq.'+gid+'&kind=eq.'+kind+'&select=config&limit=1'});
   if(!templates.length)return json(res,409,{error:'Salve as perguntas desta categoria antes de abrir a prova'});
   let cfg;try{cfg=recruitment.normalize(templates[0].config)}catch(e){return json(res,400,{error:'Configuração de prova inválida: '+e.message})}
   const opensAt=new Date(),closesAt=new Date(opensAt.getTime()+windowMinutes*60000);
   let created;
   try{created=await db('nero_recruitment_rounds',{method:'POST',
    body:{guild_id:gid,kind,state:'open',opens_at:opensAt.toISOString(),closes_at:closesAt.toISOString(),duration_minutes:cfg.durationMinutes,config_snapshot:recruitment.shuffleOptions(cfg),opened_by:user.id,auto_enabled:true}
   })}catch(e){
    if(/409|23505|duplicate/i.test(String(e.message)))return json(res,409,{error:'Um recrutamento já está aberto neste servidor'});
    throw e;
   }
   return json(res,201,{ok:true,applicationsOpen:true,roundId:created[0]?.id,kind,opensAt:opensAt.toISOString(),closesAt:closesAt.toISOString(),durationMinutes:cfg.durationMinutes});
  }

  const rights=await authorized(gid,user,req);if(!rights.view)return json(res,403,{error:'Sem acesso'});
  if(path==='recruitment-config'){
   // Apenas o dono ou administrador real do servidor acessa os gabaritos.
   if(!rights.edit)return json(res,403,{error:'Somente administradores podem configurar provas'});
   if(!['GET','POST'].includes(req.method))return json(res,405,{error:'Método não permitido'});
   const kind=String(req.query?.kind||'');
   if(!recruitment.kinds.includes(kind))return json(res,400,{error:'Tipo de prova inválido'});
   if(req.method==='GET'){
    const found=await db('nero_recruitment_templates',{query:'?guild_id=eq.'+gid+'&kind=eq.'+kind+'&select=config,updated_at&limit=1'});
    return json(res,200,{guildId:gid,kind,config:found.length?{...recruitment.starting(kind),...found[0].config}:recruitment.starting(kind),saved:!!found.length,updatedAt:found[0]?.updated_at||null,applicationsOpen:false});
   }
   if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
   try{const origin=new URL(req.headers.origin);if(origin.protocol!=='https:'||origin.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'});}
   catch{return json(res,403,{error:'Origem inválida'})}
   let config;try{config=recruitment.normalize(req.body||{});}catch(e){return json(res,400,{error:e.message});}
   await db('nero_recruitment_templates',{method:'POST',body:{guild_id:gid,kind,config,updated_at:new Date().toISOString()}});
   return json(res,200,{ok:true,guildId:gid,kind,questionCount:config.questions.length,applicationsOpen:false});
  }
  if(path==='recruitment-panel'&&req.method==='POST'){
   if(!rights.edit)return json(res,403,{error:'Somente donos e Administradores podem publicar o painel de recrutamento'});
   if(!process.env.DISCORD_BOT_TOKEN)return json(res,503,{error:'Nero Bot não está configurado nas variáveis do site na Discloud'});
   if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem não identificada'});
   try{
    const origin=new URL(req.headers.origin);
    if(origin.protocol!=='https:'||origin.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'});
   }catch{return json(res,403,{error:'Origem inválida'})}
   const channelId=String(req.body?.channelId||'');
   if(!/^\d{15,25}$/.test(channelId))return json(res,400,{error:'Escolha um canal do Discord'});
   let channels;
   try{channels=await discord('/guilds/'+gid+'/channels')}catch(e){return editorDiscordError(res,e)}
   if(!channels.some(c=>String(c.id)===channelId&&(c.type===0||c.type===5)))
    return json(res,400,{error:'Canal não pertence ao servidor selecionado'});
   const rows=await db('guild_settings',{query:'?guild_id=eq.'+gid+'&select=name&limit=1'});
   if(!rows.length)return json(res,404,{error:'Servidor não cadastrado'});
   let payload;
   try{
    const kind=recruitment.kinds.includes(String(req.body?.kind||''))?String(req.body.kind):'policia';
    const selected=await db('nero_recruitment_templates',{query:'?guild_id=eq.'+gid+'&kind=eq.'+kind+'&select=config&limit=1'});
    const cfg=selected[0]?.config||recruitment.starting(kind);
    payload=recruitmentPanel.recruitmentPayload(gid,rows[0].name,cfg);
   }catch{return json(res,503,{error:'Configuração do painel de recrutamento inválida'})}
   payload.nonce=crypto.randomBytes(12).toString('hex');
   let response;
   try{response=await fetch('https://discord.com/api/v10/channels/'+channelId+'/messages',{
    method:'POST',...await recruitmentPanel.recruitmentRequest(payload,process.env.DISCORD_BOT_TOKEN)
   })}catch(e){console.error('Painel de recrutamento / Discord:',e?.message);return json(res,503,{error:'Não foi possível acessar o Discord'})}
   if(!response.ok){
    if(response.status===403)return json(res,403,{error:'O Nero precisa de Ver canal, Enviar mensagens e Incorporar links'});
    if(response.status===401)return json(res,503,{error:'Discord rejeitou o token do Nero Bot'});
    if(response.status===429)return json(res,429,{error:'Discord limitou temporariamente o envio'});
    return json(res,502,{error:'Discord recusou o painel (HTTP '+response.status+')'});
   }
   const sent=await response.json();
   if(!/^\d{15,25}$/.test(String(sent?.id||'')))return json(res,502,{error:'Discord não confirmou a mensagem'});
   return json(res,200,{ok:true,channelId,messageId:String(sent.id),
    url:'https://discord.com/channels/'+gid+'/'+channelId+'/'+sent.id,applicationsOpen:false});
  }
  if(path==='nero-updates'){
   if(!rights.edit)return json(res,403,{error:'Somente donos e Administradores podem gerenciar atualizações permanentes'});
   try{return await neroUpdates({req,res,gid,user,db,json,discord})}
   catch(e){console.error('Atualizações Nero:',String(e.message||e).slice(0,140));return json(res,503,{error:'Não foi possível carregar ou publicar atualizações. Confira o bot e o banco.'})}
  }
  if(path==='announce-channels'&&req.method==='GET'){
   if(!rights.edit)return json(res,403,{error:'Somente donos e Administradores podem publicar comunicados'});
   if(!process.env.DISCORD_BOT_TOKEN)return json(res,503,{error:'Nero Bot não está configurado nas variáveis do site na Discloud'});
   let channels;
   try{channels=await discord('/guilds/'+gid+'/channels')}catch(e){return editorDiscordError(res,e)}
   return json(res,200,{channels:channels.filter(c=>(c.type===0||c.type===5)&&/^\d{15,25}$/.test(String(c.id||'')))
    .map(c=>({id:String(c.id),name:String(c.name||'canal').slice(0,100),kind:c.type===5?'anúncios':'texto'}))
    .sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))});
  }
  if(path==='announce-message'&&req.method==='GET'){
   if(!rights.edit)return json(res,403,{error:'Somente donos e Administradores podem carregar mensagens'});
   if(!process.env.DISCORD_BOT_TOKEN)return json(res,503,{error:'Nero Bot não está configurado nas variáveis do site na Discloud'});
   const channelId=String(req.query?.channelId||''),messageId=String(req.query?.messageId||'');
   if(!/^\d{15,25}$/.test(channelId)||!/^\d{15,25}$/.test(messageId))return json(res,400,{error:'Canal ou ID da mensagem inválido'});
   let channels;try{channels=await discord('/guilds/'+gid+'/channels')}catch(e){return editorDiscordError(res,e)}
   if(!channels.some(c=>String(c.id)===channelId&&(c.type===0||c.type===5)))return json(res,400,{error:'O canal selecionado não pertence a este servidor'});
   let response;try{response=await fetch('https://discord.com/api/v10/channels/'+channelId+'/messages/'+messageId,{headers:{Authorization:'Bot '+process.env.DISCORD_BOT_TOKEN}})}catch(e){return json(res,503,{error:'Não foi possível conectar ao Discord'})}
   if(!response.ok){if(response.status===404)return json(res,404,{error:'Mensagem não encontrada neste canal'});if(response.status===403)return json(res,403,{error:'O Nero Bot não tem acesso a esta mensagem'});return json(res,502,{error:'Discord não conseguiu carregar a mensagem (HTTP '+response.status+')'})}
   const msg=await response.json();let title='',message='',buttonLabel='',buttonUrl='',format='classic';
   if(Array.isArray(msg.embeds)&&msg.embeds[0]){title=String(msg.embeds[0].title||'');message=String(msg.embeds[0].description||'')}
   const texts=[],buttons=[];
   const walk=items=>{for(const item of Array.isArray(items)?items:[]){if(item.type===10&&typeof item.content==='string')texts.push(item.content);if(item.type===2&&item.style===5&&item.url)buttons.push(item);if(Array.isArray(item.components))walk(item.components)}};
   walk(msg.components);
   if(texts.length){format='v2';title=(texts.find(x=>x.startsWith('## '))||'').replace(/^##\s*/,'');message=texts.find(x=>!x.startsWith('## ')&&!x.startsWith('-# '))||''}
   if(buttons[0]){buttonLabel=String(buttons[0].label||'');buttonUrl=String(buttons[0].url||'')}
   if(!title&&!message)return json(res,400,{error:'Esta mensagem não contém um formato editável por este construtor. Mensagens antigas podem ser reescritas no editor.'});
   return json(res,200,{ok:true,title,message,format,buttonLabel,buttonUrl,messageId:String(msg.id)});
  }
  if(path==='announce'&&req.method==='POST'){
   if(!rights.edit)return json(res,403,{error:'Somente donos e Administradores podem editar e publicar comunicados'});
   if(!process.env.DISCORD_BOT_TOKEN)return json(res,503,{error:'Nero Bot não está configurado nas variáveis do site na Discloud'});
   if(!req.headers.origin||!req.headers.host)return json(res,403,{error:'Origem de envio não identificada'});
   try{const origin=new URL(req.headers.origin);if(origin.protocol!=='https:'||origin.host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'});}catch{return json(res,403,{error:'Origem inválida'})}
   const body=req.body||{},channelId=String(body.channelId||''),messageId=String(body.messageId||'');
   const title=typeof body.title==='string'?body.title.trim():'';
   const message=typeof body.message==='string'?body.message.trim():'';
   const format=body.format==='v2'?'v2':'classic';
   const buttonLabel=typeof body.buttonLabel==='string'?body.buttonLabel.trim():'';
   const buttonUrl=typeof body.buttonUrl==='string'?body.buttonUrl.trim():'';
   if(!/^\d{15,25}$/.test(channelId))return json(res,400,{error:'Selecione um canal válido'});
   if(messageId&&!/^\d{15,25}$/.test(messageId))return json(res,400,{error:'ID da mensagem inválido'});
   if(!title||title.length>180)return json(res,400,{error:'Título deve ter entre 1 e 180 caracteres'});
   if(!message||message.length>3500)return json(res,400,{error:'Mensagem deve ter entre 1 e 3500 caracteres'});
   if(buttonLabel||buttonUrl){if(!buttonLabel||buttonLabel.length>80||!buttonUrl||buttonUrl.length>500)return json(res,400,{error:'Preencha o texto e o link do botão'});try{const u=new URL(buttonUrl);if(u.protocol!=='https:')throw Error()}catch{return json(res,400,{error:'O botão exige um link HTTPS válido'})}}
   let channels;try{channels=await discord('/guilds/'+gid+'/channels')}catch(e){return editorDiscordError(res,e)}
   if(!channels.some(c=>String(c.id)===channelId&&(c.type===0||c.type===5)))return json(res,400,{error:'Este canal não pertence ao servidor ou não aceita comunicados'});
   let payload;
   if(format==='v2'){
    const inner=[{type:10,content:'## '+title},{type:14,divider:true,spacing:1},{type:10,content:message}];
    if(buttonLabel&&buttonUrl)inner.push({type:1,components:[{type:2,style:5,label:buttonLabel,url:buttonUrl}]});
    inner.push({type:14,divider:true,spacing:1},{type:10,content:'-# NERO BOT · Plataforma de Sistemas'});
    payload={flags:32768,components:[{type:17,accent_color:0xE32D4D,components:inner}],allowed_mentions:{parse:[],replied_user:false}};
   }else{
    payload={embeds:[{title,description:message,color:0xE32D4D,footer:{text:'NERO BOT · Plataforma de Sistemas'}}],allowed_mentions:{parse:[],replied_user:false}};
   }
   let response;
   try{response=await fetch('https://discord.com/api/v10/channels/'+channelId+'/messages'+(messageId?'/'+messageId:''),{method:messageId?'PATCH':'POST',headers:{Authorization:'Bot '+process.env.DISCORD_BOT_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(payload)});}
   catch(e){console.error('Publicação Nero Bot / Discord:',e?.message);return json(res,503,{error:'Não foi possível conectar ao Discord'})}
   if(!response.ok){
    if(response.status===403)return json(res,403,{error:'O bot precisa de Ver canal, Enviar mensagens e Incorporar links neste canal'});
    if(response.status===404&&messageId)return json(res,404,{error:'Mensagem não encontrada neste canal. Confira o ID e se ela foi enviada pelo Nero Bot.'});
    if(response.status===429)return json(res,429,{error:'Limite temporário do Discord. Tente mais tarde'});
    if(response.status===401)return json(res,503,{error:'Token do Nero Bot rejeitado pelo Discord'});
    return json(res,502,{error:'Discord recusou a operação (HTTP '+response.status+')'});
   }
   const sent=await response.json();
   if(!/^\d{15,25}$/.test(String(sent?.id||'')))return json(res,502,{error:'O Discord não confirmou a publicação'});
   return json(res,200,{ok:true,edited:!!messageId,url:'https://discord.com/channels/'+gid+'/'+channelId+'/'+sent.id,channelId,messageId:String(sent.id)});
  }
  if(path==='data'&&req.method==='GET'){
   const missing=[];
   const [members,cards,settings,attendance,justifications,warnings,registrationRecords]=await Promise.all([
    db('guild_members',{query:`?guild_id=eq.${gid}&select=*&limit=2000`}),
    db('shift_cards',{query:`?guild_id=eq.${gid}&select=*&order=started_at.desc&limit=3000`}),
    db('guild_settings',{query:`?guild_id=eq.${gid}&select=*`}),
    supplemental('attendance_days',`?guild_id=eq.${gid}&select=*&order=day.desc&limit=3000`,missing),
    supplemental('absence_justifications',`?guild_id=eq.${gid}&select=*&order=created_at.desc&limit=800`,missing),
    supplemental('attendance_warnings',`?guild_id=eq.${gid}&select=*&order=created_at.desc&limit=800`,missing),
    rights.edit&&rights.scope!=='shift'?supplemental('nero_registration_records',`?guild_id=eq.${gid}&select=*&order=submitted_at.desc&limit=1000`,missing):[]
   ]);
   const oldSettings=settings[0]||null;
   if(oldSettings&&(!('time_off' in oldSettings)||!('point_mode' in oldSettings)))missing.push('guild_settings: folgas e modo');
   const payload={members,cards,settings:oldSettings,attendance,justifications,warnings,registrationRecords,missingSchema:missing,canEdit:rights.edit,accessReason:rights.accessReason||'unknown',isBotOwner:isBotOwner(user),viewScope:rights.scope||'full',allowedShifts:rights.allowedShifts||[],permissionDetails:rights.permissionDetails||null};
   const visible=rights.edit&&rights.scope!=='shift'?payload:shiftAccess.readOnlyData(payload);
   return json(res,200,rights.scope==='shift'?shiftAccess.scopeData(visible,rights.allowedShifts):visible);
  }
  if(path==='warnings-preview'&&req.method==='GET'){
   if(!isBotOwner(user)&&!rights.edit)return json(res,403,{error:'Somente o dono ou Administrador do Discord pode simular a avaliação'});
   const [settings,days,justifications,warnings]=await Promise.all([
    db('guild_settings',{query:`?guild_id=eq.${gid}&select=time_off`}),
    db('attendance_days',{query:`?guild_id=eq.${gid}&select=day,user_id,shift,status&order=day.desc&limit=4000`}),
    db('absence_justifications',{query:`?guild_id=eq.${gid}&select=day,user_id,shift,status&order=day.desc&limit=2000`}),
    db('attendance_warnings',{query:`?guild_id=eq.${gid}&select=day,user_id,level&order=day.desc&limit=2000`})
   ]);
   const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const approvals=warningDecision.evaluate({days,justifications,warnings,timeOff:settings[0]?.time_off||{},today});
   return json(res,200,{ok:true,dryRun:true,approvals,scanned:days.length,warning:'Esta simulação não altera cargos, registros nem envia avisos.'});
  }
  if(path==='bot-config'&&req.query?.scope==='editor'){
   if(!rights.edit)return json(res,403,{error:'Somente o dono ou Administrador do Discord pode consultar ou editar configurações gerais do bot'});
   let stored;
   try{stored=await db('guild_settings',{query:`?guild_id=eq.${gid}&select=bot_config,bot_config_revision,bot_config_applied_revision,bot_config_applied_at`})}
   catch(e){return editorDbError(res,e)}
   if(!stored.length)return json(res,404,{code:'GUILD_NOT_SYNCED',error:'Servidor ainda não sincronizado pelo bot. Confira se BOT_SYNC_SECRET é igual nas variáveis do bot e do site na Discloud.'});
   const config=stored[0];
   if(req.method==='GET'&&req.query?.modules==='1'){
    const result=await db('nero_module_snapshots',{query:`?guild_id=eq.${gid}&select=snapshot,updated_at`});
    return json(res,200,{snapshot:result[0]?.snapshot||null,updatedAt:result[0]?.updated_at||null});
   }
   if(!process.env.DISCORD_BOT_TOKEN)return json(res,503,{code:'DISCORD_BOT_TOKEN_MISSING',error:'Falta DISCORD_BOT_TOKEN nas variáveis do site na Discloud. Configure o token e reinicie a aplicação.'});
   if(req.method==='GET'){
    let roles,channels;
    try{[roles,channels]=await editorDiscordResources(gid)}catch(e){return editorDiscordError(res,e)}
    return json(res,200,{guildId:gid,config:botSchema.mergeStored(config.bot_config),configInitialized:!!config.bot_config,canEdit:rights.edit,revision:Number.isInteger(config.bot_config_revision)?config.bot_config_revision:0,appliedRevision:config.bot_config_applied_revision||0,appliedAt:config.bot_config_applied_at||null,
     roles:roles.filter(r=>r.id!==gid&&!r.managed).map(r=>({id:r.id,name:r.name,position:r.position,serviceRoleAllowed:safeServiceRole(r,gid)})).sort((a,b)=>b.position-a.position),
     channels:channels.filter(c=>[0,4,5].includes(c.type)).map(c=>({id:c.id,name:c.name,type:c.type,auditPrivate:auditPrivate(c,gid)}))});
   }
   if(req.method!=='POST')return json(res,405,{error:'Método não permitido'});
   if(req.headers.origin&&req.headers.host){try{if(new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Origem não autorizada'})}catch{return json(res,403,{error:'Origem inválida'})}}
   const payload=req.body||{};
   if(!Number.isInteger(payload.revision)||payload.revision!==(config.bot_config_revision||0))return json(res,409,{error:'Configurações alteradas em outra sessão. Recarregue antes de salvar.'});
   let normalized;
   try{normalized=botSchema.normalize(payload.config)}catch(e){return json(res,400,{error:e.message})}
   let roles,channels;
    try{[roles,channels]=await editorDiscordResources(gid)}catch(e){return editorDiscordError(res,e)}
   const saveAudit=payload.section==='bot-boasvindas'&&payload.saveAudit===true;
   if(saveAudit&&normalized.guildAudit.channelId){
    const dest=channels.find(c=>c.id===normalized.guildAudit.channelId&&c.type===0);
    if(!auditPrivate(dest,gid))return json(res,400,{error:'Selecione um canal de texto privado com Ver canal negado a @everyone.'});
   }
   const changesServiceRole=payload.section==='bot-canais'&&normalized.serviceRoleId!==config.bot_config?.serviceRoleId;
   if(changesServiceRole&&normalized.serviceRoleId&&!safeServiceRole(roles.find(r=>r.id===normalized.serviceRoleId),gid)){
    return json(res,400,{code:'UNSAFE_SERVICE_ROLE',error:'Escolha um cargo de serviço sem Administrador, Gerenciar Servidor ou Gerenciar Cargos.'});
   }
   let patch;
    const revisionFilter=payload.revision===0?'&or=(bot_config_revision.eq.0,bot_config_revision.is.null)':`&bot_config_revision=eq.${payload.revision}`;
    const firstSection=String(payload.section||'');
    const sectionConfigParts={
     'bot-geral':{pointMode:normalized.pointMode,timezone:normalized.timezone,requiredHours:normalized.requiredHours,minMembers:normalized.minMembers,maxMembers:normalized.maxMembers,inviteMinutes:normalized.inviteMinutes},
     'bot-turnos':{shifts:normalized.shifts},
     'bot-canais':{serviceRoleId:normalized.serviceRoleId,auditChannelId:normalized.auditChannelId,presenceChannelId:normalized.presenceChannelId},
     'bot-painel':{panel:normalized.panel},
     'bot-justificativas':{justifications:normalized.justifications},
     'bot-boasvindas':{...(payload.saveWelcome!==false?{welcome:normalized.welcome}:{}),...(saveAudit?{guildAudit:normalized.guildAudit}:{})},
     'bot-alertas':{notifications:normalized.notifications},
     'bot-atendimento-config':{modules:{...(config.bot_config?.modules||{}),support:normalized.modules.support}},
     'bot-reunioes-config':{modules:{...(config.bot_config?.modules||{}),meetings:normalized.modules.meetings}},
     'bot-hierarquia':{modules:{...(config.bot_config?.modules||{}),hierarchy:normalized.modules.hierarchy}},
     'bot-competicoes':{modules:{...(config.bot_config?.modules||{}),competitions:normalized.modules.competitions}},
     'bot-boletins':{modules:{...(config.bot_config?.modules||{}),boletins:normalized.modules.boletins}},
     'bot-registro-config':{modules:{...(config.bot_config?.modules||{}),registration:moduleConfigSchema.mergeRegistrationPatch(config.bot_config?.modules?.registration||{},normalized.modules.registration||{},payload.changedFields)}},
     'bot-relatorios':{presenceLogChannelId:normalized.presenceLogChannelId,presenceReportsEnabled:normalized.presenceReportsEnabled}
    };
    // Nunca confirmar silenciosamente uma aba sem mapeamento: isso gravava
    // a seção de justificativas mesmo quando o usuário editava outro módulo.
    if(!Object.hasOwn(sectionConfigParts,firstSection))return json(res,400,{code:'UNKNOWN_CONFIG_SECTION',error:'A seção de configuração enviada não é reconhecida. Recarregue o painel e tente novamente.'});
    // Na primeira edição, persistir apenas a seção aberta evita que padrões
    // do editor sobrescrevam configurações locais ainda não sincronizadas.
    const sectionPatch=sectionConfigParts[firstSection];
    const moduleKey=sectionModules[firstSection];
    if(moduleKey&&!normalized.modules[moduleKey])return json(res,400,{error:'Faltam dados deste painel.'});
    // Valide o que será gravado, nunca as referências de outros sistemas.
    if(firstSection==='bot-canais'&&!changesServiceRole)delete sectionPatch.serviceRoleId;
    const check=moduleKey?{modules:{[moduleKey]:sectionPatch.modules[moduleKey]}}:sectionPatch;
    try{botSchema.assertResources({...botSchema.defaults(),...check},roles,channels,gid)}
    catch(e){return json(res,400,{error:'Confira os canais e cargos deste painel. '+e.message})}
    const configToSave=queueSection(config,sectionPatch,moduleKey);
    try{patch=await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}${revisionFilter}`,body:{bot_config:configToSave,bot_config_revision:payload.revision+1,updated_at:new Date().toISOString()}})}
    catch(e){return editorDbError(res,e)}
    if(!patch.length)return json(res,409,{code:'BOT_CONFIG_REVISION_CONFLICT',error:'Este servidor mudou enquanto você editava. Recarregue as configurações deste servidor e tente novamente.'});
    const saved=patch[0];
    if(String(saved.guild_id)!==String(gid)||Number(saved.bot_config_revision)!==payload.revision+1)
     return json(res,502,{code:'BOT_CONFIG_SAVE_UNCONFIRMED',error:'O banco não confirmou a gravação para o servidor selecionado. Nada foi marcado como salvo.'});
    return json(res,200,{ok:true,guildId:gid,revision:payload.revision+1,applied:false,message:'Configurações gravadas para este servidor. O bot aplicará após a próxima sincronização.'});
   }
   if(path==='roles'&&req.method==='GET'){
   if(!rights.edit)return json(res,403,{error:'Somente o dono ou Administrador do Discord pode escolher cargos'});
   const roles=await discord(`/guilds/${gid}/roles`);
   return json(res,200,{roles:roles.filter(r=>r.id!==gid&&!r.managed).sort((a,b)=>b.position-a.position).map(r=>({id:r.id,name:r.name}))});
  }
  if(path==='time-off'&&req.method==='POST'){
   if(!rights.edit)return json(res,403,{error:'Somente o dono ou Administrador do Discord pode configurar folgas'});
   const timeOff=safeTimeOff(req.body||{});
   // PATCH is intentional: do not overwrite bot settings, roles or guild name.
   const saved=await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}`,body:{time_off:timeOff,updated_at:new Date().toISOString()}});
   if(!saved.length)return json(res,404,{code:'GUILD_NOT_SYNCED',error:'O servidor ainda não possui registro no banco. Sincronize o Nero Bot antes de salvar as folgas.'});
   if(String(saved[0].guild_id)!==String(gid)||!sameJson(saved[0].time_off,timeOff))return json(res,502,{code:'TIME_OFF_SAVE_UNCONFIRMED',error:'O banco não confirmou a gravação das folgas para este servidor.'});
   return json(res,200,{ok:true,guildId:gid,timeOff:saved[0].time_off,updatedAt:saved[0].updated_at});
  }
  if(path==='settings'&&req.method==='POST'){
   if(!rights.edit)return json(res,403,{error:'Somente o dono ou Administrador do Discord pode configurar'});
   const d=req.body||{};
   if(!Array.isArray(d.allowedRoles)||d.allowedRoles.length>100||!d.allowedRoles.every(r=>/^\d{15,25}$/.test(String(r))))return json(res,400,{error:'Cargos inválidos'});
   const guildRoles=await discord(`/guilds/${gid}/roles`);
   const allowed=new Set(guildRoles.filter(r=>!r.managed&&r.id!==gid).map(r=>r.id));
   if(d.allowedRoles.some(r=>!allowed.has(r)))return json(res,400,{error:'Um cargo não pertence a este servidor'});
   const settings=await db('guild_settings',{query:`?guild_id=eq.${gid}&select=*`});
   if(!settings.length)return json(res,404,{error:'Servidor ainda não foi sincronizado'});
   const saved=await db('guild_settings',{method:'PATCH',query:`?guild_id=eq.${gid}`,body:{roles:{...(settings[0].roles||{}),allowed:d.allowedRoles},updated_at:new Date().toISOString()}});
   if(!saved.length||String(saved[0].guild_id)!==String(gid))return json(res,502,{code:'SETTINGS_SAVE_UNCONFIRMED',error:'O banco não confirmou a gravação das permissões para este servidor.'});
   return json(res,200,{ok:true,guildId:gid,updatedAt:saved[0].updated_at});
  }
  return json(res,404,{error:'Rota não encontrada'});
 }catch(e){console.error('[Nero Site API] Falha na rota '+String(req.centralRoute||req.query?.centralRoute||'desconhecida')+':',e);reportSiteError(e,{route:'/api/'+String(req.centralRoute||req.query?.centralRoute||'desconhecida'),method:req.method}).catch(()=>{});return json(res,500,{error:'Falha na integração; confira as configurações do servidor'})}
};
