'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {starting,normalize,RP_QUESTION_BANK}=require('../api/_lib/recruitment-config');
test('banco-base possui 30 perguntas gerais de RP para polícias e organizações',()=>{
 for(const kind of ['policia','organizacao']){
  const data=normalize(starting(kind));
  assert.equal(data.questions.length,30);
  assert.ok(data.questions.every(q=>q.type==='choice'&&q.options.length===4));
 }
 assert.equal(RP_QUESTION_BANK.length,30);
 assert.deepEqual(starting('policia').questions,starting('organizacao').questions);
});
test('banco-base não contém perguntas exclusivas de polícia ou códigos operacionais',()=>{
 const titles=starting('policia').questions.map(q=>q.title);
 assert.ok(titles.every(title=>!/^O que significa Código /.test(title)));
 assert.ok(titles.some(title=>/metagaming/i.test(title)));
 assert.ok(titles.some(title=>/powergaming/i.test(title)));
 assert.ok(titles.some(title=>/RDM/i.test(title)));
 assert.ok(titles.some(title=>/VDM/i.test(title)));
});
test('permite banco editável de até 30 perguntas e rejeita 31',()=>{
 const base=starting('organizacao');
 assert.equal(normalize(base).questions.length,30);
 assert.throws(()=>normalize({...base,questions:[...base.questions,base.questions[0]]}),/30/);
});
test('rejeita gabarito inválido e alternativas incompletas',()=>{
 const q=starting('policia');q.questions[0].correct=7;assert.throws(()=>normalize(q));
 const broken=starting('policia');broken.questions[0].options.pop();assert.throws(()=>normalize(broken));
});
test('duração configurável de 5 a 180 minutos, padrão de 30',()=>{
 const base=starting('policia');assert.equal(base.durationMinutes,30);
 base.durationMinutes=45;assert.equal(normalize(base).durationMinutes,45);
 for(const durationMinutes of [0,4,181,30.5])assert.throws(()=>normalize({...base,durationMinutes}),/Duração/);
});
test('GIF e emoji animado são validados por servidor',()=>{
 const base=starting('organizacao');base.gifUrl='https://example.com/nero.gif';
 base.animatedEmojiName='Nero';base.animatedEmojiId='123456789012345678';
 assert.equal(normalize(base).gifUrl,base.gifUrl);
 assert.throws(()=>normalize({...base,gifUrl:'http://example.com/nero.gif'}),/GIF/);
 assert.throws(()=>normalize({...base,animatedEmojiId:'erro'}),/emoji/);
});
test('cada rodada preserva o gabarito depois de embaralhar as alternativas',()=>{
 const {shuffleOptions}=require('../api/_lib/recruitment-config');
 const base=starting('policia'),round=shuffleOptions(base);
 assert.equal(round.passPercent,70);
 round.questions.forEach((q,i)=>{
  const original=base.questions[i];
  assert.equal(q.options[q.correct],original.options[original.correct]);
  assert.deepEqual([...q.options].sort(),[...original.options].sort());
 });
});
