'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const schema=require('../bot-config-schema');

function config(){
 const shift={start:'08:00',end:'12:00',roleIds:[],supervisorRoles:[],logChannelId:null};
 return {
  pointMode:'individual',timezone:'America/Sao_Paulo',requiredHours:2,
  minMembers:2,maxMembers:4,inviteMinutes:15,
  serviceRoleId:null,auditChannelId:null,presenceChannelId:null,
  notifications:{pointDm:true},
  shifts:{manha:{...shift},tarde:{...shift},noite:{...shift},madrugada:{...shift}},
  justifications:{
   reviewChannelId:'123456789012345678',
   logChannelId:'234567890123456789',
   warningChannelId:null,warningRoles:[null,null,null],autoWarnings:false,
   panelVisual:{title:'Justificativas',description:'Informe os dias e o motivo.',customGif:null}
  },
  panel:{title:'Central de Horas',description:'Painel de ponto',customGif:null}
 };
}

test('campos antigos de advertência não bloqueiam o salvamento das justificativas',()=>{
 const input=config();
 input.justifications.warningChannelId='999999999999999999';
 input.justifications.warningRoles=['888888888888888888','777777777777777777','666666666666666666'];
 input.justifications.autoWarnings=true;
 const normalized=schema.normalize(input);
 assert.equal(normalized.justifications.warningChannelId,null);
 assert.deepEqual(normalized.justifications.warningRoles,[null,null,null]);
 assert.equal(normalized.justifications.autoWarnings,false);
 assert.doesNotThrow(()=>schema.assertResources(normalized,[],[
  {id:'123456789012345678',type:0},
  {id:'234567890123456789',type:0}
 ],'555555555555555555'));
});

test('canal de análise, logs e visual permanecem no objeto salvo',()=>{
 const normalized=schema.normalize(config());
 assert.equal(normalized.justifications.reviewChannelId,'123456789012345678');
 assert.equal(normalized.justifications.logChannelId,'234567890123456789');
 assert.equal(normalized.justifications.panelVisual.title,'Justificativas');
 assert.equal(normalized.justifications.panelVisual.description,'Informe os dias e o motivo.');
});

test('editor identifica a configuração pelo servidor selecionado e usa uma tela única',()=>{
 const real=fs.readFileSync('real.js','utf8');
 const api=fs.readFileSync('api/index.js','utf8');
 assert.doesNotThrow(()=>new vm.Script(real));
 assert.doesNotThrow(()=>new vm.Script(api));
 assert.match(real,/botUrl=\(guildId=state\.guild\)/);
 assert.match(real,/api\(botUrl\(forGuild\)/);
 assert.match(real,/state\.botEditorGuild=forGuild/);
 assert.match(real,/bot-justificativas/);
 assert.doesNotMatch(real,/bot-painel-just/);
 assert.match(api,/guildId:gid/);
 assert.match(api,/saved\.guild_id/);
 assert.match(api,/guildId:gid/);
 assert.match(api,/bot_config_revision\.is\.null/);
 assert.match(real,/response\.guildId/);
});

test('servidor sem bot_config recebe editor inicial sem canais e preserva os demais padrões',()=>{
 const initial=schema.defaults();
 assert.equal(initial.justifications.reviewChannelId,null);
 assert.equal(initial.justifications.logChannelId,null);
 assert.equal(initial.pointMode,'team');
 const stored=schema.mergeStored({justifications:{reviewChannelId:'123456789012345678',logChannelId:'234567890123456789'}});
 assert.equal(stored.justifications.reviewChannelId,'123456789012345678');
 assert.equal(stored.justifications.logChannelId,'234567890123456789');
 assert.equal(stored.panel.title,'Central de Horas');
 assert.deepEqual(stored.shifts.manha.roleIds,[]);
});

test('API salva somente a seção editada e preserva as demais configurações',()=>{
 const api=fs.readFileSync('api/index.js','utf8');
 const real=fs.readFileSync('real.js','utf8');
 assert.match(api,/sectionConfigParts\[firstSection\]/);
 assert.match(api,/'bot-alertas':\{notifications:normalized\.notifications\}/);
 assert.match(api,/'bot-justificativas':\{justifications:normalized\.justifications\}/);
 // Exercise the deployed queue helpers instead of asserting an obsolete inline expression.
 const helper=vm.runInNewContext(api.slice(0,api.indexOf('const {sendMetaDecision}'))+';({queueSection,pendingConfig})');
 const old={bot_config_revision:4,bot_config_applied_revision:4,bot_config:{panel:{title:'Personalizado'},notifications:{pointDm:true},modules:{meetings:{noticeChannelId:'old'}}}};
 const first=helper.queueSection(old,{notifications:{pointDm:false}});
 const next=helper.queueSection({...old,bot_config_revision:5,bot_config:first},{justifications:{reviewChannelId:'new'}});
 assert.equal(next.panel.title,'Personalizado');
 assert.equal(next.modules.meetings.noticeChannelId,'old');
 assert.equal(next.notifications.pointDm,false);
 const pending=helper.pendingConfig({...old,bot_config_revision:6,bot_config:next});
 assert.deepEqual(JSON.parse(JSON.stringify(pending)),{notifications:{pointDm:false},justifications:{reviewChannelId:'new'}});
 assert.match(api,/queueSection\(config,sectionPatch,moduleKey\)/);
 assert.match(real,/section:state\.tab==='bot-reunioes-painel'\?'bot-reunioes-config':state\.tab,config:draft/);
 assert.match(api,/config:botSchema\.mergeStored\(config\.bot_config\)/);
 assert.match(api,/configInitialized:!!config\.bot_config/);
});

test('editor oferece acesso direto pelo histórico e identifica o canal de decisões',()=>{
 const real=fs.readFileSync('real.js','utf8');
 assert.match(real,/Configurar painel de justificativas pelo site/);
 assert.match(real,/Canal de logs de aprovação e reprovação/);
});
