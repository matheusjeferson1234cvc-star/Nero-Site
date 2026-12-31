'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync(require.resolve('../real.js'),'utf8');
function el(tag,textContent,cls=''){
 return {tag,textContent,cls,children:[],style:{},classList:{toggle(){},add(){}},setAttribute(){},removeAttribute(){},
  append(...children){this.children.push(...children)},get lastElementChild(){return this.children.at(-1)},
  all(){return [this,...this.children.flatMap(node=>node.all?.()||[])]},
  querySelector(selector){return this.querySelectorAll(selector)[0]},
  querySelectorAll(selector){return this.all().filter(n=>n.cls.split(' ').includes(selector.slice(1)))}
 };
}
test('Boas-vindas abre as cinco abas e salva o Log Geral sem sobrescrever os banners',async()=>{
 const config=require('../bot-config-schema').defaults(),channelId='222222222222222222';
 const state={guild:'test',botEditorGuild:'test',botEditor:{config,revision:1,roles:[],channels:[{id:channelId,type:0,name:'logs',auditPrivate:true},{id:'444444444444444444',type:0,name:'publico',auditPrivate:false}]},botDraft:structuredClone(config),canEdit:true,tab:'bot-boasvindas'};
 const rows=el('div');
 let saved;
 const context={el,state,window:{},$:id=>id==='rows'?rows:el('div'),option:label=>el('option',label),imageUploadField(){},botUrl(){},load(){},
  api:async(url,opts)=>{saved=JSON.parse(opts.body);return {revision:2}},
  render(){rows.children=[];context.botConfigPage()}};
 vm.runInNewContext(src.slice(src.indexOf('function botConfigPage(){'),src.indexOf('function render(){if(!state.data')),context);
 context.render();
 for(const n of [1,2,3,0,4]){
  const tabs=rows.querySelector('.welcome-tabs');
  assert.equal(tabs.children.length,5);
  tabs.children[n].onclick();
  assert.match(rows.querySelector('.welcome-tabs').children[n].cls,/active/);
 }
 const controls=rows.all(),cb=controls.filter(n=>n.type==='checkbox');
 assert.equal(cb.length,9);
 const channel=controls.find(n=>n.tag==='select');
 assert.equal(channel.children.length,2);assert.equal(rows.querySelector('.audit-total').textContent,'9 de 9 categorias');
 channel.value=channelId;channel.onchange();
 cb[0].checked=false;cb[0].onchange();
 assert.equal(rows.querySelector('.audit-total').textContent,'8 de 9 categorias');
 await controls.find(n=>n.textContent==='Salvar alterações').onclick();
 assert.equal(saved.saveAudit,true);assert.equal(saved.saveWelcome,false);
 assert.equal(saved.config.guildAudit.events.length,8);
 assert.equal(saved.config.guildAudit.channelId,channelId);
});
