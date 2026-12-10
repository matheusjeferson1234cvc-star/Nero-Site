'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const schema=require('../bot-config-schema');

test('formato canônico converte minutos e canal de presença para o editor',()=>{
 const raw={...schema.defaults(),mandatoryMinutes:240,presenceLogChannelId:'123456789012345678'};
 delete raw.requiredHours;
 delete raw.presenceChannelId;
 const editor=schema.mergeStored(raw);
 assert.equal(editor.requiredHours,4);
 assert.equal(editor.presenceChannelId,'123456789012345678');
});

test('editor envia minutos e canal com os nomes esperados pelo bot',()=>{
 const editor=schema.defaults();
 editor.requiredHours=2.5;
 editor.presenceChannelId='234567890123456789';
 const canonical=schema.toBotConfig(editor);
 assert.equal(canonical.mandatoryMinutes,150);
 assert.equal(canonical.presenceLogChannelId,'234567890123456789');
 assert.equal(Object.hasOwn(canonical,'requiredHours'),false);
 assert.equal(Object.hasOwn(canonical,'presenceChannelId'),false);
 const roundTrip=schema.mergeStored(canonical);
 assert.equal(roundTrip.requiredHours,2.5);
 assert.equal(roundTrip.presenceChannelId,'234567890123456789');
});

test('API grava e devolve o contrato canônico ao bot',()=>{
 const api=fs.readFileSync('api/index.js','utf8');
 assert.match(api,/botSchema\.toBotConfig\(\{\.\.\.current\.bot_config,\.\.\.d\.fullConfig\}\)/);
 assert.match(api,/mandatoryMinutes:normalized\.requiredHours\*60/);
 assert.match(api,/presenceLogChannelId:normalized\.presenceChannelId/);
});

test('migração prepara as tabelas e revisões usadas pela sincronização',()=>{
 const sql=fs.readFileSync('supabase/migrations/20261210050000_nero_unified_config_sync.sql','utf8');
 assert.match(sql,/bot_config_revision/);
 assert.match(sql,/bot_config_applied_revision/);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS public\.nero_module_configs/);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS public\.nero_module_snapshots/);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS public\.nero_exam_jobs/);
});

test('site expõe contato, sucesso e falha da última sincronização',()=>{
 const api=fs.readFileSync('api/index.js','utf8');
 const real=fs.readFileSync('real.js','utf8');
 assert.match(api,/d\.type==='sync-status'/);
 assert.match(api,/bot_sync_last_success_at/);
 assert.match(api,/syncStatus:\{lastSeenAt:config\.bot_last_seen_at/);
 assert.match(real,/cache\.syncStatus/);
});
