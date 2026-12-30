'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const schema=require('../bot-config-schema');
const moduleConfig=require('../module-config-schema');
const role='123456789012345678',channel='223456789012345678',category='323456789012345678';
test('mergeStored mantém módulos já salvos ao carregar o editor',()=>{
 const base=schema.defaults(),saved={...base,modules:{meetings:{noticeChannelId:channel,categoryId:category,reportChannelId:null}}};
 const merged=schema.mergeStored(saved);assert.equal(merged.modules.meetings.noticeChannelId,channel);
});
test('valida cargos, canais e categorias por servidor antes de salvar',()=>{
 const cfg=schema.mergeStored({modules:{support:{title:'Atendimento',categoryId:category,logChannelId:channel,roleIds:[role]},meetings:{noticeChannelId:channel,categoryId:category,reportChannelId:null}}});
 assert.doesNotThrow(()=>schema.assertResources(cfg,[{id:role,managed:false}], [{id:channel,type:0},{id:category,type:4}], '999999999999999999'));
 assert.throws(()=>schema.assertResources(cfg,[],[{id:channel,type:0},{id:category,type:4}],'999999999999999999'),/cargo inválido/);
 assert.throws(()=>schema.assertResources(cfg,[{id:role,managed:false}],[{id:channel,type:0}],'999999999999999999'),/canal ou categoria inválida/);
});
test('rejeita opção de ticket com identificador inválido',()=>{
 const cfg=schema.defaults();cfg.modules={support:{options:[{label:'Ajuda',value:'ID inválido'}]}};
 assert.throws(()=>schema.normalize(cfg),/identificador/);
});

test('rejeita identificadores duplicados nas opções do Atendimento',()=>{
 const cfg=schema.defaults();cfg.modules={support:{options:[{label:'Ajuda',value:'ajuda'},{label:'Suporte',value:'ajuda'}]}};
 assert.throws(()=>schema.normalize(cfg),/devem ser únicos/);
});

test('valida três cargos exclusivos de advertência e canal de publicação',()=>{
 const r1='423456789012345678',r2='523456789012345678',r3='623456789012345678';
 const cfg=schema.mergeStored({modules:{hierarchy:{managerRoles:[],rankRoles:[],warnings:{enabled:true,managerRoles:[role],roleIds:[r1,r2,r3],publicationChannelId:channel}}}});
 assert.deepEqual(cfg.modules.hierarchy.warnings.roleIds,[r1,r2,r3]);
 assert.doesNotThrow(()=>schema.assertResources(cfg,[{id:role,managed:false},{id:r1,managed:false},{id:r2,managed:false},{id:r3,managed:false}],[{id:channel,type:0}],'999999999999999999'));
 assert.throws(()=>schema.normalize({...schema.defaults(),modules:{hierarchy:{warnings:{roleIds:[r1,r1,r3]}}}}),/diferentes/);
});

test('preserva e valida canal e ativação dos relatórios automáticos',()=>{
 const cfg=schema.mergeStored({presenceLogChannelId:channel,presenceReportsEnabled:false});
 assert.equal(cfg.presenceLogChannelId,channel);assert.equal(cfg.presenceReportsEnabled,false);
 assert.doesNotThrow(()=>schema.assertResources(cfg,[],[{id:channel,type:0}],'999999999999999999'));
 assert.throws(()=>schema.assertResources(cfg,[],[],'999999999999999999'),/canal inválido/);
});

test('aceita banner HTTPS da Central de Boletins',()=>{
 const cfg=schema.mergeStored({modules:{boletins:{bannerUrl:'https://cdn.example.com/boletim.png'}}});
 assert.equal(cfg.modules.boletins.bannerUrl,'https://cdn.example.com/boletim.png');
 assert.throws(()=>schema.normalize({...schema.defaults(),modules:{boletins:{bannerUrl:'http://cdn.example.com/boletim.png'}}}),/HTTPS/);
});

test('reuniões aceitam solicitação de publicação identificada e não repetem o comando',()=>{
 const request='nero-publish-20261210-abc123';
 const cfg=schema.mergeStored({modules:{meetings:{noticeChannelId:channel,categoryId:category,reportChannelId:channel,publishRequestId:request}}});
 assert.equal(cfg.modules.meetings.publishRequestId,request);
 assert.throws(()=>schema.normalize({...schema.defaults(),modules:{meetings:{publishRequestId:'x'}}}),/Identificador de publicação inválido/);
});

test('mantém um banner independente por painel e servidor no contrato do site',()=>{
 const images={
  support:'https://assets.example.com/atendimento.png',
  meetings:'https://assets.example.com/reunioes.webp',
  hierarchy:'https://assets.example.com/hierarquia.jpg',
  competitions:'https://assets.example.com/competicoes.gif',
  boletins:'https://assets.example.com/boletins.png'
 };
 const cfg=schema.mergeStored({modules:{
  support:{bannerUrl:images.support},
  meetings:{bannerUrl:images.meetings},
  hierarchy:{bannerUrl:images.hierarchy},
  competitions:{bannerUrl:images.competitions},
  boletins:{bannerUrl:images.boletins}
 }});
 for(const key of Object.keys(images))assert.equal(cfg.modules[key].bannerUrl,images[key]);
 assert.throws(()=>schema.normalize({...schema.defaults(),modules:{meetings:{bannerUrl:'http://assets.example.com/banner.png'}}}),/HTTPS/);
});
test('painéis de ponto, justificativas e boas-vindas aceitam imagem estática anexada',()=>{
 const cfg=schema.mergeStored({
  panel:{customGif:'https://assets.example.com/ponto.png'},
  justifications:{panelVisual:{customGif:'https://assets.example.com/justificativa.webp'}},
  welcome:{join:{gif:'https://assets.example.com/entrada.jpg'},leave:{gif:'https://assets.example.com/saida.gif'}}
 });
 assert.equal(cfg.panel.customGif,'https://assets.example.com/ponto.png');
 assert.equal(cfg.justifications.panelVisual.customGif,'https://assets.example.com/justificativa.webp');
 assert.equal(cfg.welcome.join.gif,'https://assets.example.com/entrada.jpg');
 assert.equal(cfg.welcome.leave.gif,'https://assets.example.com/saida.gif');
});

test('cargo automático de entrada é editável e validado no servidor selecionado',()=>{
 const cfg=schema.mergeStored({welcome:{join:{enabled:true,channelId:channel,roleId:role},leave:{enabled:false,channelId:null}}});
 assert.equal(cfg.welcome.join.roleId,role);
 assert.doesNotThrow(()=>schema.assertResources(cfg,[{id:role,managed:false}],[{id:channel,type:0}],'999999999999999999'));
 assert.throws(()=>schema.assertResources(cfg,[],[{id:channel,type:0}],'999999999999999999'),/cargo inválido/);
 assert.throws(()=>schema.normalize({...schema.defaults(),welcome:{join:{roleId:'not-a-role'}}}),/Cargo de entrada inválido/);
});


test('salvar LOG ou TAG não apaga cargos e outras configurações de Registro',()=>{
 const current={enabled:true,logChannelId:null,approvedRoleIds:[role],removeRoleIds:[channel],reviewerRoleIds:[category],nicknameTag:'ANTIGO',nicknameTemplate:'『{tag}』 {name} {id}',bannerUrl:null,panelTitle:'Central',panelDescription:'Descrição'};
 const logOnly=moduleConfig.mergeRegistrationPatch(current,{...current,logChannelId:channel,approvedRoleIds:[],removeRoleIds:[],reviewerRoleIds:[],nicknameTag:''},['logChannelId']);
 assert.equal(logOnly.logChannelId,channel);
 assert.deepEqual(logOnly.approvedRoleIds,[role]);
 assert.deepEqual(logOnly.removeRoleIds,[channel]);
 assert.deepEqual(logOnly.reviewerRoleIds,[category]);
 assert.equal(logOnly.nicknameTag,'ANTIGO');
 const tagOnly=moduleConfig.mergeRegistrationPatch(logOnly,{...logOnly,nicknameTag:'BOPE',logChannelId:null,approvedRoleIds:[],removeRoleIds:[],reviewerRoleIds:[]},['nicknameTag','nicknameTemplate']);
 assert.equal(tagOnly.nicknameTag,'BOPE');
 assert.equal(tagOnly.logChannelId,channel);
 assert.deepEqual(tagOnly.approvedRoleIds,[role]);
 assert.deepEqual(tagOnly.removeRoleIds,[channel]);
 assert.deepEqual(tagOnly.reviewerRoleIds,[category]);
});
test('a remoção intencional de todos os cargos é preservada como alteração explícita',()=>{
 const current={approvedRoleIds:[role],approvedRoleId:role};
 const cleared=moduleConfig.mergeRegistrationPatch(current,{approvedRoleIds:[]},['approvedRoleIds']);
 assert.deepEqual(cleared.approvedRoleIds,[]);
 assert.equal(Object.hasOwn(cleared,'approvedRoleId'),false);
});
test('registro usa TAG, nome e ID sem barra ou ponto',()=>{
 const cfg=schema.mergeStored({modules:{registration:{nicknameTag:'BOPE',nicknameTemplate:'[{tag}] {name} | {id}'}}});
 assert.equal(cfg.modules.registration.nicknameTemplate,'『{tag}』 {name} {id}');
 assert.equal(cfg.modules.registration.nicknameTemplate.includes('{id}'),true);
});

test('valida cargos removidos do Registro e mantém módulo de Provas configurável',()=>{
 const cfg=schema.mergeStored({modules:{
  registration:{approvedRoleIds:[],removeRoleIds:[role],reviewerRoleIds:[]},
  exams:{category,logs:channel,approved:channel,rejected:channel,reviewRoles:[role],bannerUrl:'https://cdn.example.com/provas.gif'}
 }});
 assert.equal(cfg.modules.exams.category,category);
 assert.equal(cfg.modules.exams.bannerUrl,'https://cdn.example.com/provas.gif');
 assert.doesNotThrow(()=>schema.assertResources(cfg,[{id:role,managed:false}],[{id:channel,type:0},{id:category,type:4}],'999999999999999999'));
 assert.throws(()=>schema.assertResources(cfg,[],[{id:channel,type:0},{id:category,type:4}],'999999999999999999'),/cargo inválido/);
});
