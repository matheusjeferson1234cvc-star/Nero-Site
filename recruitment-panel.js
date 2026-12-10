'use strict';
// Painel público do recrutamento no Discord. Sem GIF, conforme padrão solicitado.
const V2_FLAG=1<<15;
const BUTTON_MY_ID='nero:recruit:my-id';
function recruitmentUrl(guildId,baseUrl='https://nero-recrutamento.vercel.app/'){
 if(typeof guildId!=='string'||!/^[0-9]{15,25}$/.test(guildId))throw Error('ID do servidor inválido');
 const url=new URL(baseUrl);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Endereço do recrutamento deve usar HTTPS');
 url.search='';url.hash='';url.searchParams.set('guild',guildId);
 return url.toString();
}
function recruitmentPayload(guildId,guildName,baseUrl,options={}){
 const url=recruitmentUrl(guildId,baseUrl);
 const results=new URL(url);results.searchParams.set('tab','aprovados');
 const name=String(guildName||'Servidor Discord').replace(/[\r\n<>@\x60*_~|]/g,'').trim().slice(0,90)||'Servidor Discord';
 const duration=Number(options.durationMinutes??30);
 if(!Number.isInteger(duration)||duration<5||duration>180)throw Error('Tempo de prova inválido');
 const gifUrl=String(options.gifUrl||new URL('/nero-loop.gif',url).toString()).trim();
 let gif;try{gif=new URL(gifUrl)}catch{throw Error('Endereço do GIF inválido')}
 if(gif.protocol!=='https:'||gif.username||gif.password||!gif.pathname.toLowerCase().endsWith('.gif'))throw Error('O GIF precisa ser uma URL HTTPS terminada em .gif');
 const emojiId=String(options.animatedEmojiId||'').trim(),emojiName=String(options.animatedEmojiName||'').trim();
 if(emojiId&&!/^\d{15,25}$/.test(emojiId))throw Error('ID do emoji animado inválido');
 if(emojiName&&!/^[a-zA-Z0-9_]{2,32}$/.test(emojiName))throw Error('Nome do emoji animado inválido');
 if(!!emojiId!==!!emojiName)throw Error('Informe nome e ID do emoji animado');
 const animated=!!emojiId,emoji=animated?{id:emojiId,name:emojiName,animated:true}:{name:'📝'};
 const prefix=animated?' <a:'+emojiName+':'+emojiId+'>':'';
 return {
  flags:V2_FLAG,
  components:[{
   type:17,accent_color:0xC71E44,
   components:[
    {type:10,content:'📋 **NERO BOT · RECRUTAMENTO**'+prefix+'\n## '+name},
    {type:12,items:[{media:{url:gif.toString()}}]},
    {type:10,content:'📝 **Prova de regras gerais de RP** · ⏱️ Duração prevista: **'+duration+' minutos**\n'+
      '🔐 O recrutamento só recebe candidaturas quando estiver aberto por um responsável autorizado.\n'+
      '🏆 Os resultados são publicados após a análise da administração.'},
    {type:1,components:[
      {type:2,style:5,label:'Iniciar recrutamento',url,emoji},
      {type:2,style:2,label:'Pegar meu ID',custom_id:BUTTON_MY_ID,emoji:{name:'🪪'}},
      {type:2,style:5,label:'Resultados',url:results.toString(),emoji:{name:'📋'}}
    ]}
   ]
  }],
  allowed_mentions:{parse:[],replied_user:false}
 };
}
async function handleMyIdInteraction(interaction){
 if(!interaction||!interaction.isButton?.()||interaction.customId!==BUTTON_MY_ID)return false;
 const userId=String(interaction.user?.id||interaction.member?.user?.id||'');
 if(!/^[0-9]{15,25}$/.test(userId))throw Error('ID Discord indisponível');
 await interaction.reply({content:'🪪 **Seu ID do Discord:** '+userId+'\nCopie este número para o formulário de recrutamento.',flags:64,allowedMentions:{parse:[]}});
 return true;
}
module.exports={recruitmentUrl,recruitmentPayload,handleMyIdInteraction,BUTTON_MY_ID,V2_FLAG};
