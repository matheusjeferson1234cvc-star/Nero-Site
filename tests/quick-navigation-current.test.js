'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('busca rápida usa catálogo autorizado, não páginas antigas ou módulos em preparação',()=>{
 const real=read('real.js'),quick=read('quick-navigation-v6.js');
 assert.match(real,/catalog\(\).*allowedFeature\(tab\).*comingSoon/);
 assert.match(quick,/window\.NeroQuickNavigation\?\.catalog/);
 assert.doesNotMatch(quick,/const destinations=\[/);
 assert.match(quick,/if\(!catalog\(\)\.some/);
});
test('histórico local separado por servidor e limitado a cinco páginas',()=>{
 const quick=read('quick-navigation-v6.js');
 const handlers={},stored=new Map();
 const document={readyState:'loading',addEventListener(){}};
 const window={addEventListener:(n,fn)=>handlers[n]=fn};
 vm.runInNewContext(quick,{window,document,localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}});
 for(let i=0;i<7;i++)handlers['nero:page-opened']({detail:{guild:'a',tab:'p'+i}});
 handlers['nero:page-opened']({detail:{guild:'b',tab:'ranking'}});
 handlers['nero:page-opened']({detail:{guild:'a',tab:'p4'}});
 assert.deepEqual(JSON.parse(stored.get('nero:quick-nav:recent:v1:a')),['p4','p6','p5','p3','p2']);
 assert.deepEqual(JSON.parse(stored.get('nero:quick-nav:recent:v1:b')),['ranking']);
});
test('Enter abre apenas a primeira configuração encontrada e não o filtro de revisão',()=>{
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.hidden=false;this.dataset={};this.value='';this.className='';this.classList={contains:name=>this.className.split(' ').includes(name)}}
  append(...children){this.children.push(...children)}
  get childElementCount(){return this.children.length}
  setAttribute(k,v){this.attrs[k]=v}
  getAttribute(k){return this.attrs[k]}
  all(){return [this,...this.children.flatMap(n=>n.all())]}
  querySelector(selector){return this.all().slice(1).find(n=>selector==='button:not([hidden])'?n.tag==='button'&&!n.hidden:selector.startsWith('.')?n.className.split(' ').includes(selector.slice(1)):n.tag===selector)}
  click(){this.onclick?.()}
 }
 const rows=new Node('div'),window={},opened=[];
 const document={createElement:tag=>new Node(tag),getElementById:id=>id==='rows'?rows:null};
 vm.runInNewContext(read('nero-system-navigation.js'),{window,document,svgIcon:()=>new Node('svg')});
 window.NeroSettings([['bot-atendimento-config','Atendimento','Tickets','ticket'],['bot-canais','Canais','Canais de ponto','clock']],()=>true,id=>opened.push(id));
 const search=rows.querySelector('input'),filter=rows.querySelector('.nx-filter');
 filter.hidden=false;
 search.value='ticket';search.oninput();search.onkeydown({key:'Enter',preventDefault(){}});
 assert.deepEqual(opened,['bot-atendimento-config']);
 assert.equal(filter.getAttribute('aria-pressed'),'false');
 search.value='inexistente';search.oninput();search.onkeydown({key:'Enter',preventDefault(){}});
 assert.deepEqual(opened,['bot-atendimento-config']);
});
test('categorias compactas, pesquisa e acesso mostram somente ajustes permitidos',()=>{
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.hidden=false;this.dataset={};this.value='';this.className='';this.classList={contains:name=>this.className.split(' ').includes(name)}}
  append(...children){this.children.push(...children)}
  get childElementCount(){return this.children.length}
  setAttribute(k,v){this.attrs[k]=v}
  getAttribute(k){return this.attrs[k]}
  all(){return [this,...this.children.flatMap(n=>n.all())]}
  querySelector(selector){return this.all().slice(1).find(n=>selector==='button:not([hidden])'?n.tag==='button'&&!n.hidden:selector.startsWith('.')?n.className.split(' ').includes(selector.slice(1)):n.tag===selector)}
  click(){this.onclick?.()}
 }
 const rows=new Node('div'),window={},opened=[];
 const document={createElement:tag=>new Node(tag),getElementById:id=>id==='rows'?rows:null};
 vm.runInNewContext(read('nero-system-navigation.js'),{window,document,svgIcon:()=>new Node('svg')});
 window.NeroSettings([['bot-atendimento-config','Atendimento','Tickets','ticket'],['bot-canais','Canais','Canais de ponto','clock'],['permissoes','Permissões','Cargos','lock']],id=>id!=='permissoes',id=>opened.push(id),{serverName:'Servidor de teste',canEdit:false});
 assert.equal(rows.querySelector('.nx-server').textContent,'Servidor de teste');
 assert.equal(rows.querySelector('.nx-access-badge').textContent,'Somente consulta');
 const cards=rows.all().filter(n=>n.className==='nx-card');
 assert.deepEqual(cards.map(n=>n.dataset.target),['bot-atendimento-config','bot-canais']);
 const filters=rows.querySelector('.nx-categories').children;
 assert.deepEqual(filters.map(n=>n.textContent),['Todos · 2','Sistemas · 1','Ponto e presença · 1']);
 filters[2].click();assert.equal(cards[0].hidden,true);assert.equal(cards[1].hidden,false);
 const search=rows.querySelector('input');search.value='ticket';search.oninput();assert(cards.every(n=>n.hidden));
 filters[0].click();assert.equal(cards[0].hidden,false);assert.equal(cards[1].hidden,true);
 assert.equal(rows.querySelector('.nx-results').textContent,'1 de 2 ajustes disponíveis');
 search.onkeydown({key:'Enter',preventDefault(){}});assert.deepEqual(opened,['bot-atendimento-config']);
});
test('grupos do menu compactam a navegação sem ocultar a página ativa nem expor itens sem acesso',()=>{
 const window={}, make=(id,active,visible=true)=>{
  const toggle={expanded:'true',setAttribute(k,v){this.expanded=v}},items={hidden:false};
  return {dataset:{group:id},hidden:false,active,visible,toggle,items,querySelector(s){if(s==='.nero-nav-toggle')return toggle;if(s==='.nero-nav-items')return items;if(s.includes('.active'))return this.active&&this.visible?{}:null;return this.visible?{}:null}};
 };
 const groups=[make('overview',true),make('systems',false),make('blocked',false,false)];
 const nav={dataset:{neroOrganized:'true'},querySelectorAll:()=>groups};
 vm.runInNewContext(read('nero-v8-navigation.js'),{document:{querySelector:()=>nav},window});
 assert.equal(groups[0].items.hidden,false);assert.equal(groups[1].items.hidden,true);assert.equal(groups[2].hidden,true);
 groups[1].items.hidden=false;window.NeroSidebar.sync();assert.equal(groups[1].items.hidden,false,'refresh não deve fechar grupo aberto');
 groups[0].active=false;groups[1].active=true;window.NeroSidebar.sync();assert.equal(groups[0].items.hidden,true);assert.equal(groups[1].items.hidden,false);
});
test('páginas internas mantêm destacado o sistema de origem na barra lateral',()=>{
 const tabButtons=['inicio','configuracoes','administracao','bateponto','relatorios','bot-boasvindas'].map(tab=>({dataset:{tab},active:false,attrs:{},classList:{toggle(k,v){this.owner.active=v}},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}}));
 for(const b of tabButtons)b.classList.owner=b;
 const window={},document={getElementById:id=>id==='sidebar'?{querySelectorAll:()=>tabButtons}:null};
 vm.runInNewContext(read('nero-v4.js'),{window,document});
 for(const [tab,parent] of [['permissoes','configuracoes'],['laboratorio','configuracoes'],['folgas','administracao'],['turno','bateponto'],['mensal','relatorios'],['boasvindas','bot-boasvindas']]){
  window.NeroV4.onRenderNav({tab});
  assert.deepEqual(tabButtons.filter(b=>b.active).map(b=>b.dataset.tab),[parent]);
  assert.equal(tabButtons.find(b=>b.dataset.tab===parent).attrs['aria-current'],'page');
 }
});
