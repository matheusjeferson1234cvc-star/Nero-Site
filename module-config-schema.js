'use strict';
const sid=/^\d{15,25}$/;
const obj=(v,n)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error(n+' inválido');return v;};
const id=(v,n)=>{if(v===null||v===undefined||v==='')return null;if(typeof v!=='string'||!sid.test(v))throw Error(n+' inválido');return v;};
const ids=(v,max,n)=>{if(!Array.isArray(v)||v.length>max||v.some(x=>typeof x!=='string'||!sid.test(x))||new Set(v).size!==v.length)throw Error(n+' inválidos');return [...v];};
const bool=(v,d,n)=>{if(v===undefined)return d;if(typeof v!=='boolean')throw Error(n+' inválido');return v;};
const str=(v,d,max,n)=>{if(v===undefined)return d;if(typeof v!=='string'||v.length>max)throw Error(n+' inválido');return v;};
const url=(v,n)=>{if(v==null||v==='')return null;try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||v.length>500)throw Error();return u.toString();}catch{throw Error(n+' precisa ser uma URL HTTPS válida');}};
function normalize(input={}){
 obj(input,'Configurações dos módulos');const out={};
 if(input.support!==undefined){const x=obj(input.support,'Atendimento'),opts=x.options;
  if(opts!==undefined&&(!Array.isArray(opts)||opts.length<1||opts.length>25))throw Error('Opções de atendimento inválidas');
  const v={title:str(x.title,'Central de Atendimento',100,'Título'),description:str(x.description,'Olá! Seja bem-vindo(a) à nossa central de atendimento.',1000,'Descrição'),rules:str(x.rules,'',1000,'Regras'),footer:str(x.footer,'Nero Bot • Sistema de Atendimento',100,'Rodapé'),color:str(x.color,'#DC2626',7,'Cor'),iconUrl:url(x.iconUrl,'Ícone'),categoryId:id(x.categoryId,'Categoria'),logChannelId:id(x.logChannelId,'Canal de logs'),roleIds:ids(x.roleIds||[],10,'Cargos'),limit:x.limit===undefined?1:Number(x.limit),deleteDelay:x.deleteDelay===undefined?5:Number(x.deleteDelay),mentionStaff:bool(x.mentionStaff,false,'Menção'),allowClaim:bool(x.allowClaim,true,'Assumir'),allowOwnerClose:bool(x.allowOwnerClose,false,'Fechamento'),allowTransfer:bool(x.allowTransfer,true,'Transferência'),requestRating:bool(x.requestRating,false,'Avaliação'),opening:str(x.opening,'Seu atendimento foi aberto. Aguarde nossa equipe.',1000,'Mensagem inicial'),inactivity:x.inactivity===undefined?0:Number(x.inactivity)};
  if(!/^#[0-9a-f]{6}$/i.test(v.color)||!Number.isInteger(v.limit)||v.limit<1||v.limit>10||![0,5,10,30].includes(v.deleteDelay)||!Number.isInteger(v.inactivity)||v.inactivity<0||v.inactivity>720)throw Error('Limites, cor ou tempos do atendimento inválidos');
  if(opts&&new Set(opts.map(o=>String(o?.value||''))).size!==opts.length)throw Error('Identificadores das opções de atendimento devem ser únicos');
  if(opts!==undefined)v.options=opts.map((o,i)=>{obj(o,'Opção '+(i+1));const label=str(o.label,'',80,'Nome da opção'),value=str(o.value,'',40,'Identificador');if(!label.trim()||!/^[-a-z0-9_]+$/.test(value))throw Error('Nome ou identificador da opção inválido');return {label:label.trim(),value,emoji:str(o.emoji||'','',64,'Emoji'),description:str(o.description||'','',100,'Descrição'),roleIds:ids(o.roleIds||[],10,'Cargos da opção'),categoryId:id(o.categoryId,'Categoria da opção')}});out.support=v;
 }
 if(input.meetings!==undefined){const x=obj(input.meetings,'Reuniões');out.meetings={noticeChannelId:id(x.noticeChannelId,'Canal de avisos'),categoryId:id(x.categoryId,'Categoria'),reportChannelId:id(x.reportChannelId,'Canal de relatórios')};}
 if(input.hierarchy!==undefined){const x=obj(input.hierarchy,'Hierarquia');const titleStyle=x.titleStyle||'upper',order=x.order||'discord';if(!['upper','normal'].includes(titleStyle)||!['discord','manual'].includes(order))throw Error('Estilo ou ordem da hierarquia inválida');out.hierarchy={managerRoles:ids(x.managerRoles||[],25,'Cargos gestores'),rankRoles:ids(x.rankRoles||[],25,'Cargos hierárquicos'),showEmpty:bool(x.showEmpty,false,'Cargos vazios'),count:bool(x.count,true,'Contagem'),titleStyle,order,banner:bool(x.banner,true,'Banner'),channelId:id(x.channelId,'Canal do efetivo')};}
 if(x.warnings!==undefined){const w=obj(x.warnings,'Advertências'),raw=Array.isArray(w.roleIds)?w.roleIds:[];if(raw.length>3)throw Error('Configure no máximo três cargos de advertência');const roleIds=[...raw.map((v,i)=>id(v,'Cargo da '+(i+1)+'ª advertência')),null,null,null].slice(0,3),active=roleIds.filter(Boolean);if(new Set(active).size!==active.length)throw Error('Os três cargos de advertência devem ser diferentes');out.hierarchy.warnings={enabled:bool(w.enabled,false,'Sistema de advertências'),managerRoles:ids(w.managerRoles||[],25,'Cargos gestores de advertências'),roleIds,publicationChannelId:id(w.publicationChannelId,'Canal de publicação das advertências')};}
 if(input.competitions!==undefined){const x=obj(input.competitions,'Competições');out.competitions={announce:id(x.announce,'Canal de anúncios'),logs:id(x.logs,'Canal de registros'),winners:id(x.winners,'Canal de vencedores'),roleIds:ids(x.roleIds||[],10,'Cargos autorizados'),dm:bool(x.dm,true,'Mensagens privadas'),warn:bool(x.warn,true,'Avisos'),bannerUrl:url(x.bannerUrl,'Banner')};}
 if(input.exams!==undefined){const x=obj(input.exams,'Provas');out.exams={category:id(x.category,'Categoria'),logs:id(x.logs,'Canal de logs'),approved:id(x.approved,'Canal de aprovações'),rejected:id(x.rejected,'Canal de reprovações'),reviewRoles:ids(x.reviewRoles||[],10,'Cargos avaliadores')};}
 if(input.boletins!==undefined){const x=obj(input.boletins,'Boletins');out.boletins={prisonChannelId:id(x.prisonChannelId,'Canal de prisão'),vehicleChannelId:id(x.vehicleChannelId,'Canal de apreensão'),prisonRoleId:id(x.prisonRoleId,'Cargo de prisão'),vehicleRoleId:id(x.vehicleRoleId,'Cargo de apreensão')};}
 return out;
}
function assertResources(config,roles,channels,guildId){
 const roleSet=new Set(roles.filter(r=>r.id!==guildId&&!r.managed).map(r=>r.id)),channelMap=new Map(channels.map(c=>[c.id,c.type]));
 const checkR=xs=>{if(xs.some(x=>!roleSet.has(x)))throw Error('Há um cargo inválido, gerenciado ou de outro servidor nos módulos');};
 const checkC=xs=>{if(xs.some(([x,t])=>x&&!t.includes(channelMap.get(x))))throw Error('Há um canal ou categoria inválida em um dos módulos');};
 const text=[0,5],cat=[4];
 if(config.support){checkR(config.support.roleIds);for(const o of config.support.options||[])checkR(o.roleIds);checkC([[config.support.categoryId,cat],[config.support.logChannelId,text],...(config.support.options||[]).map(o=>[o.categoryId,cat])]);}
 if(config.meetings)checkC([[config.meetings.noticeChannelId,text],[config.meetings.reportChannelId,text],[config.meetings.categoryId,cat]]);
 if(config.hierarchy){checkR(config.hierarchy.managerRoles);checkR(config.hierarchy.rankRoles);checkC([[config.hierarchy.channelId,text]]);if(config.hierarchy.warnings){checkR(config.hierarchy.warnings.managerRoles);checkR(config.hierarchy.warnings.roleIds.filter(Boolean));checkC([[config.hierarchy.warnings.publicationChannelId,text]]);}}
 if(config.competitions){checkR(config.competitions.roleIds);checkC([[config.competitions.announce,text],[config.competitions.logs,text],[config.competitions.winners,text]]);}
 if(config.exams){checkR(config.exams.reviewRoles);checkC([[config.exams.category,cat],[config.exams.logs,text],[config.exams.approved,text],[config.exams.rejected,text]]);}
 if(config.boletins){checkR([config.boletins.prisonRoleId,config.boletins.vehicleRoleId].filter(Boolean));checkC([[config.boletins.prisonChannelId,text],[config.boletins.vehicleChannelId,text]]);}
}
module.exports={normalize,assertResources};
