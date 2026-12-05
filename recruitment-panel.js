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
 const name=String(guildName||'Servidor Discord').replace(/[\\r\\n<>@\x60*_~|]/g,'').trim().slice(0,90)||'Servidor Discord';
 const duration=Number(options.durationMinutes??30);
 if(!Number.isInteger(duration)||duration<5||duration>180)throw Error('Tempo de prova inválido');
 return {
  flags:V2_FLAG,
  components:[{
   type:17,accent_color:0xC71E44,
   components:[
    {type:10,content:'📋 **NERO BOT · RECRUTAMENTO**\n## '+name},
    {type:10,content:'📝 **Prova de regras gerais de RP** · ⏱️ Duração prevista: **'+duration+' minutos**\n'+
      '🔐 O recrutamento só recebe candidaturas quando estiver aberto por um responsável autorizado.\n'+
      '🏆 Os resultados são publicados após a análise da administração.'},
    {type:1,components:[
      {type:2,style:5,label:'Iniciar recrutamento',url,emoji:{name:'📝'}},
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
