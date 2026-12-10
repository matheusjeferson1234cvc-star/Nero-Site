'use strict';
// Painel público do recrutamento no Discord, com banner GIF opcional e emoji animado.
const V2_FLAG=1<<15;
const BUTTON_MY_ID='nero:recruit:my-id';
function recruitmentUrl(guildId,baseUrl='https://nero-recrutamento.vercel.app/'){
 if(typeof guildId!=='string'||!/^\d{15,25}$/.test(guildId))throw Error('ID do servidor inválido');
 const url=new URL(baseUrl);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Endereço do recrutamento deve usar HTTPS');
 url.search='';url.hash='';url.searchParams.set('guild',guildId);
 return url.toString();
}
function recruitmentPayload(guildId,guildName,baseUrl,options={}){
 const url=recruitmentUrl(guildId,baseUrl);
 const results=new URL(url);results.searchParams.set('tab','aprovados');
 const name=String(guildName||'Servidor Discord').replace(/[\r\n<>@`*_~|]/g,'').trim().slice(0,90)||'Servidor Discord';
 const duration=Number(options.durationMinutes??30);
 if(!Number.isInteger(duration)||duration<5||duration>180)throw Error('Tempo de prova inválido');
 const gifUrl=String(options.gifUrl||'https://nero-recrutamento.vercel.app/nero-loop.gif').trim();
 let gif=null;
 if(gifUrl){
  let parsed;try{parsed=new URL(gifUrl)}catch{throw Error('Endereço do GIF inválido')}
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||!parsed.pathname.toLowerCase().endsWith('.gif'))throw Error('O GIF precisa ser uma URL HTTPS terminada em .gif');
  gif={type:12,items:[{media:{url:gifUrl}}]};
 }
 const emojiId=String(options.animatedEmojiId||'').trim(),emojiName=String(options.animatedEmojiName||'').trim();
 if(emojiId&&!/^\d{15,25}$/.test(emojiId))throw Error('ID do emoji animado inválido');
 if(emojiName&&!/^[a-zA-Z0-9_]{2,32}$/.test(emojiName))throw Error('Nome do emoji animado inválido');
 if(!!emojiId!==!!emojiName)throw Error('Informe nome e ID do emoji animado');
 const animated=emojiId?{id:emojiId,name:emojiName,animated:true}:null;
 const headingEmoji=animated?'<a:'+emojiName+':'+emojiId+'> ':'📋 ';
 const buttonEmoji=(fallback)=>animated?{id:emojiId,name:emojiName,animated:true}:{name:fallback};
 const components=[
  {type:10,content:headingEmoji+'**NERO BOT · RECRUTAMENTO**\n## '+name},
  {type:10,content:'📝 **Prova de regras gerais de RP** · ⏱️ Duração prevista: **'+duration+' minutos**\n'+
   '🔐 O recrutamento só recebe candidaturas quando estiver aberto por um responsável autorizado.\n'+
   '🏆 Os resultados são publicados após a análise da administração.'}
 ];
 if(gif)components.push(gif);
 components.push({type:1,components:[
  {type:2,style:5,label:'Iniciar recrutamento',url,emoji:buttonEmoji('📝')},
  {type:2,style:2,label:'Pegar meu ID',custom_id:BUTTON_MY_ID,emoji:{name:'🪪'}},
  {type:2,style:5,label:'Resultados',url:results.toString(),emoji:{name:'📋'}}
 ]});
 return {flags:V2_FLAG,components:[{type:17,accent_color:0xC71E44,components}],allowed_mentions:{parse:[],replied_user:false}};
}
async function handleMyIdInteraction(interaction){
 if(!interaction||!interaction.isButton?.()||interaction.customId!==BUTTON_MY_ID)return false;
 const userId=String(interaction.user?.id||interaction.member?.user?.id||'');
 if(!/^\d{15,25}$/.test(userId))throw Error('ID Discord indisponível');
 await interaction.reply({content:'🪪 **Seu ID do Discord:** '+userId+'\nCopie este número para o formulário de recrutamento.',flags:64,allowedMentions:{parse:[]}});
 return true;
}
module.exports={recruitmentUrl,recruitmentPayload,handleMyIdInteraction,BUTTON_MY_ID,V2_FLAG};
