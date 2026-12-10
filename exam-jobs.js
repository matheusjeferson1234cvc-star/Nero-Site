'use strict';
const need=(v,m)=>{if(!v)throw Error(m);},snow=x=>typeof x==='string'&&/^\d{15,25}$/.test(x),key=x=>typeof x==='string'&&/^[a-f0-9-]{12}$/.test(x);
const str=(v,max)=>{need(typeof v==='string'&&v.length<=max,'Texto inválido ou muito longo.');return v.trim();};
const ids=(v,max)=>{need(Array.isArray(v)&&v.length<=max&&v.every(snow),'IDs inválidos.');return [...new Set(v)];};
function validateJob(action,p){need(p&&typeof p==='object'&&!Array.isArray(p),'Dados inválidos.');
 if(action==='save'){const name=str(p.name,100),description=str(p.description||'',900),questions=Array.isArray(p.questions)?p.questions.map(q=>str(q,500)):str(p.questions,4000).split(/\r?\n/).map(q=>q.trim()).filter(Boolean);const minutes=Number(p.minutes);need(name&&questions.length>=1&&questions.length<=20&&questions.every(q=>q&&q.length<=500)&&questions.join('\n').length<=4000,'Informe nome e 1 a 20 perguntas (até 4.000 caracteres no total).');need(Number.isInteger(minutes)&&minutes>=1&&minutes<=180,'Duração de 1 a 180 minutos.');need(!p.id||key(p.id),'Prova inválida.');return {id:p.id||null,name,description,questions,minutes,roles:ids(p.roles||[],20)};}
 if(action==='toggle'){need(key(p.id)&&typeof p.open==='boolean','Prova inválida.');return {id:p.id,open:p.open};}
 if(action==='assign'){need(key(p.examId)&&snow(p.userId),'Prova ou integrante inválido.');return {examId:p.examId,userId:p.userId};}
 if(action==='publish'){need(key(p.id)&&snow(p.channelId),'Prova ou canal inválido.');return {id:p.id,channelId:p.channelId};}
 if(action==='grade'){const grade=String(p.grade??'').trim().replace(',','.');need(key(p.id)&&['approved','rejected'].includes(p.status)&&/^\d{1,2}(?:\.\d{1,2})?$/.test(grade)&&Number(grade)<=10,'Resultado ou nota inválida (0 a 10).');return {id:p.id,status:p.status,grade:Number(grade),observation:str(p.observation||'',800)};}
 if(action==='config'){const result={};for(const k of ['category','logs','approved','rejected']){need(!p[k]||snow(p[k]),'Canal inválido.');result[k]=p[k]||null;}result.reviewRoles=ids(p.reviewRoles||[],10);const bannerUrl=p.bannerUrl==null||p.bannerUrl===''?null:String(p.bannerUrl);if(bannerUrl){let u;try{u=new URL(bannerUrl)}catch{throw Error('Banner inválido.')}need(u.protocol==='https:'&&!u.username&&!u.password&&bannerUrl.length<=500&&['.png','.jpg','.jpeg','.webp','.gif'].some(ext=>u.pathname.toLowerCase().endsWith(ext)),'Banner precisa ser uma imagem HTTPS válida.');}result.bannerUrl=bannerUrl;return result;}
 throw Error('Ação inválida.');
}
module.exports={validateJob};
