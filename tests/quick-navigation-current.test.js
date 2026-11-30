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
