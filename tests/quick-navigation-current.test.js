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
