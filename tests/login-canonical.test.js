'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/index.js');
const initial={};
function setup(){
 for(const key of ['DISCORD_CLIENT_ID','DISCORD_CLIENT_SECRET','DISCORD_REDIRECT_URI','SESSION_SECRET'])initial[key]=process.env[key];
 process.env.DISCORD_CLIENT_ID='123456789012345678';
 process.env.DISCORD_CLIENT_SECRET='test-token';
 process.env.DISCORD_REDIRECT_URI='https://nero.example/api/callback';
 process.env.SESSION_SECRET='test-session-secret';
}
function restore(){for(const [k,v] of Object.entries(initial)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
function response(){
 const headers={};
 return {headers,statusCode:200,setHeader(name,value){headers[name.toLowerCase()]=value;return this},status(code){this.statusCode=code;return this},json(v){this.body=v;return this},end(){this.ended=true;return this},redirect(url){this.statusCode=302;this.headers.location=url;this.ended=true;return this}};
}
test('login no domínio público configurado inicia OAuth no Discord e conserva o cookie',async()=>{
 setup();try{
  const res=response();
  await handler({centralRoute:'login',headers:{host:'nero.example'},query:{}},res);
  assert.equal(res.statusCode,302);
  assert.match(res.headers.location,/^https:\/\/discord\.com\/oauth2\/authorize\?/);
  assert.match(res.headers.location,/redirect_uri=https%3A%2F%2Fnero\.example%2Fapi%2Fcallback/);
  assert.match(res.headers['set-cookie'],/^nero_oauth_state=/);
 }finally{restore()}
});
test('host alternativo é encaminhado ao domínio público configurado',async()=>{
 setup();try{
  const res=response();
  await handler({centralRoute:'login',headers:{host:'outro.example'},query:{}},res);
  assert.equal(res.statusCode,302);
  assert.equal(res.headers.location,'https://nero.example/api/login');
  assert.equal(res.headers['set-cookie'],undefined);
 }finally{restore()}
});
test('callback OAuth incorreto é bloqueado',async()=>{
 setup();try{
  process.env.DISCORD_REDIRECT_URI='http://localhost:3000/api/callback';
  const res=response();
  await handler({centralRoute:'login',headers:{host:'nero.example'},query:{}},res);
  assert.equal(res.statusCode,503);
  assert.match(res.body.error,/DISCORD_REDIRECT_URI/);
 }finally{restore()}
});
test('sem variáveis OAuth o login informa configuração ausente sem redirecionar para domínio antigo',async()=>{
 setup();try{
  for(const key of ['DISCORD_CLIENT_ID','DISCORD_CLIENT_SECRET','DISCORD_REDIRECT_URI','SESSION_SECRET'])delete process.env[key];
  const res=response();
  await handler({centralRoute:'login',headers:{host:'nero.example'},query:{}},res);
  assert.equal(res.statusCode,503);
  assert.equal(res.headers.location,undefined);
 }finally{restore()}
});
