'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('atalhos contextuais do Nero apontam apenas para abas existentes',()=>{
 const html=read('index.html');
 const js=read('nero-system-navigation.js');
 const tabs=new Set([...html.matchAll(/data-tab="([^"]+)"/g)].map(m=>m[1]));
 const targets=[...js.matchAll(/\['[^']+','([^']+)'\]/g)].map(m=>m[1]);
 assert.ok(targets.length>=25,'catálogo contextual deve cobrir os sistemas principais');
 for(const target of targets)assert.ok(tabs.has(target),'aba inexistente no atalho: '+target);
 assert.doesNotMatch(js,/'bot-provas'/,'não pode apontar para uma aba de configuração inexistente');
});

test('camada visual V10 mantém regras de tema claro, escuro e telas menores',()=>{
 const css=read('nero-v10-reference.css');
 assert.match(css,/data-manager-theme="dark"/);
 assert.match(css,/data-manager-theme="light"/);
 assert.match(css,/@media\s*\(max-width:\s*900px\)/);
 assert.match(css,/@media\s*\(max-width:\s*640px\)/);
 let depth=0;
 for(const ch of css){if(ch==='{')depth++;if(ch==='}')depth--;assert.ok(depth>=0,'bloco CSS fechou antes da hora');}
 assert.equal(depth,0,'há bloco CSS sem fechamento');
});
