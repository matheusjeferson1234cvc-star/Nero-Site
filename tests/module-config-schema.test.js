'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const schema=require('../bot-config-schema');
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
