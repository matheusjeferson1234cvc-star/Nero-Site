'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {recruitmentPayload,handleMyIdInteraction,BUTTON_MY_ID,V2_FLAG}=require('../recruitment-panel');
const guild='123456789012345678';
test('painel Discord-only usa Components V2 e botões internos do Nero',()=>{
 const payload=recruitmentPayload(guild,'Servidor @everyone\nTeste',{durationMinutes:45});
 assert.equal(payload.flags,V2_FLAG);assert.equal(payload.embeds,undefined);assert.equal(payload.content,undefined);assert.equal(payload.components[0].type,17);
 const elements=payload.components[0].components;assert.match(elements.find(x=>x.type===10).content,/Servidor Teste/);assert.match(elements.find(x=>x.type===10&&x.content.includes('Duração')).content,/45 minutos/);
 const buttons=elements.find(x=>x.type===1).components;assert.equal(buttons.length,2);assert.equal(buttons[0].custom_id,'recruit:apply');assert.equal(buttons[1].custom_id,'recruit:settings');
 assert.ok(buttons.every(x=>!x.url));assert.deepEqual(payload.allowed_mentions.parse,[]);assert.doesNotMatch(JSON.stringify(payload),/@everyone/);
});
test('GIF é opcional e emoji animado só aparece com nome e ID válidos',()=>{
 const opts={durationMinutes:60,animatedEmojiId:'234567890123456789',animatedEmojiName:'nero',gifUrl:'https://images.example.com/recruit.gif'};
 const p=recruitmentPayload(guild,'Teste',opts),els=p.components[0].components;
 assert.equal(els.find(x=>x.type===12).items[0].media.url,opts.gifUrl);assert.match(els[0].content,/<a:nero:234567890123456789>/);
 const buttons=els.find(x=>x.type===1).components;assert.equal(buttons[0].emoji.animated,true);
 assert.equal(recruitmentPayload(guild,'Teste',{}).components[0].components.some(x=>x.type===12),false);
 assert.throws(()=>recruitmentPayload(guild,'Teste',{gifUrl:'http://test.test/foo.gif'}),/HTTPS/);
 assert.throws(()=>recruitmentPayload(guild,'Teste',{animatedEmojiId:'erro',animatedEmojiName:'nero'}),/emoji/);
});
test('ID do Discord continua disponível em resposta privada',async()=>{
 let reply=null;const response=await handleMyIdInteraction({isButton:()=>true,customId:BUTTON_MY_ID,user:{id:'234567890123456789'},reply:async data=>{reply=data}});
 assert.equal(response,true);assert.equal(reply.flags,64);assert.match(reply.content,/234567890123456789/);assert.deepEqual(reply.allowedMentions.parse,[]);
 assert.equal(await handleMyIdInteraction({isButton:()=>true,customId:'outro'}),false);
});
