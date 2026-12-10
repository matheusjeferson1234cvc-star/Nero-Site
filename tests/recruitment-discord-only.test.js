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

test('recrutamento do site informa o fluxo Discord-only e bloqueia editores antigos',()=>{
 const api=fs.readFileSync(path.join(__dirname,'..','api','index.js'),'utf8');
 const ui=fs.readFileSync(path.join(__dirname,'..','real.js'),'utf8');
 assert.match(api,/RECRUITMENT_V1_DISABLED/);
 assert.match(api,/recruitment-v2-config/);
 assert.match(api,/Recrutamento é Discord-only/);
 assert.match(ui,/renderRecruitmentModule\(rows\)/);
 assert.match(ui,/Candidaturas, perguntas, tickets privados, anexos, correção e aprovação são executados diretamente no Discord/);
 assert.doesNotMatch(ui,/function renderRecruitmentRelease/);
 assert.doesNotMatch(ui,/function renderNeroReview/);
 assert.doesNotMatch(ui,/cache\.config\.questions/);
 assert.doesNotMatch(ui,/cfg\.bannerUrl/);
});
