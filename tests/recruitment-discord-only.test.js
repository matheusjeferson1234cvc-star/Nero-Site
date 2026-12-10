'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
test('bloqueia a antiga área pública e APIs do recrutamento separado',()=>{
 assert.match(server,/url\.pathname === '\/recrutamento' \|\| url\.pathname\.startsWith\('\/recrutamento\/'\)/);
 assert.match(server,/pathname === '\/recrutamento' \|\| pathname\.startsWith\('\/recrutamento\/'\)/);
 assert.match(server,/sendError\(res, 410, RECRUITMENT_DISABLED_MESSAGE\)/);
 assert.match(server,/\/painelrecrutamento/);
});
