'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const handler=require('../api/index.js');
const originalFetch=global.fetch;
const guildId='123456789012345678';
process.env.SUPABASE_URL='https://mock.supabase.co';
process.env.SUPABASE_SECRET_KEY='sb_secret_TEST_SECRET_NAO_REAL';
process.env.BOT_SYNC_SECRET='segredo-teste-repetido-suficientemente-forte';

function config(){
 const shift={start:'08:00',end:'16:00',roleIds:[],supervisorRoles:[],logChannelId:null};
 return {
  pointMode:'individual',timezone:'America/Sao_Paulo',mandatoryMinutes:240,
  minMembers:2,maxMembers:4,inviteMinutes:15,serviceRoleId:null,auditChannelId:null,
  presenceLogChannelId:'987654321098765432',presenceReportsEnabled:true,
  notifications:{pointDm:true},
  shifts:{manha:{...shift},tarde:{...shift},noite:{...shift},madrugada:{...shift}},
  justifications:{reviewChannelId:null,logChannelId:null,warningChannelId:null,warningRoles:[null,null,null],autoWarnings:false},
  panel:{title:'Central de Horas',description:'Registro de jornada',customGif:null}
 };
}
function request(){
 const res={statusCode:200,status(n){this.statusCode=n;return this;},setHeader(){return this;},json(data){this.data=data;return this;}};
 const req={url:'/api/bot-sync',method:'POST',query:{},headers:{'x-bot-secret':process.env.BOT_SYNC_SECRET},body:{type:'bot-settings',guildId,name:'Servidor',pointMode:'individual',shiftRoles:{},shiftHours:{},fullConfig:config()}};
 return handler(req,res).then(()=>res);
}
test('sincronização converte os campos internos do bot ao atualizar servidor existente',async()=>{
 let saved;
 global.fetch=async(url,options={})=>{
  if(url.includes('/rest/v1/guild_settings')&&(!options.method||options.method==='GET'))
   return {ok:true,json:async()=>[{guild_id:guildId,bot_config:{requiredHours:2,presenceChannelId:null},bot_config_revision:0,bot_config_applied_revision:0}]};
  if(url.includes('/rest/v1/guild_settings')&&options.method==='PATCH'){
   saved=JSON.parse(options.body);return {ok:true,json:async()=>[{}]};
  }
  throw Error('Fetch inesperado: '+url);
 };
 try{
  const result=await request();
  assert.equal(result.statusCode,200);
  assert.equal(saved.bot_config.requiredHours,4);
  assert.equal(saved.bot_config.presenceChannelId,'987654321098765432');
 }finally{global.fetch=originalFetch;}
});
test('primeira sincronização também grava meta e canal no formato do site',async()=>{
 let saved;
 global.fetch=async(url,options={})=>{
  if(url.includes('/rest/v1/guild_settings')&&(!options.method||options.method==='GET'))return {ok:true,json:async()=>[]};
  if(url.includes('/rest/v1/guild_settings')&&options.method==='POST'){
   saved=JSON.parse(options.body);return {ok:true,json:async()=>[{}]};
  }
  throw Error('Fetch inesperado: '+url);
 };
 try{
  const result=await request();
  assert.equal(result.statusCode,200);
  assert.equal(saved.bot_config.requiredHours,4);
  assert.equal(saved.bot_config.presenceChannelId,'987654321098765432');
 }finally{global.fetch=originalFetch;}
});
