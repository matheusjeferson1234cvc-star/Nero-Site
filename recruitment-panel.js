'use strict';
// Painel publicado no Discord; inscrições e gestão acontecem no próprio bot.
const V2_FLAG=1<<15;
const BUTTON_MY_ID='nero:recruit:my-id';
const safe=v=>String(v||'').replace(/@(everyone|here)/gi,'').replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,90)||'Servidor Discord';
function recruitmentPayload(guildId,guildName,options={}){
 if(typeof guildId!=='string'||!/^\d{15,25}$/.test(guildId))throw Error('ID do servidor inválido');
 if(!options||typeof options!=='object'||Array.isArray(options))throw Error('Configuração do painel inválida');
 const duration=Number(options.durationMinutes??30);
 if(!Number.isInteger(duration)||duration<5||duration>180)throw Error('Tempo de prova inválido');
 const gifUrl=String(options.gifUrl||'').trim();let gif=null;
 if(gifUrl){let u;try{u=new URL(gifUrl)}catch{throw Error('Endereço do GIF inválido')}
  if(u.protocol!=='https:'||u.username||u.password||!u.pathname.toLowerCase().endsWith('.gif')||gifUrl.length>500)throw Error('O GIF precisa ser uma URL HTTPS terminada em .gif');
  gif={type:12,items:[{media:{url:u.toString()}}]};
 }
 const emojiId=String(options.animatedEmojiId||'').trim(),emojiName=String(options.animatedEmojiName||'').trim();
 if(emojiId&&!/^\d{15,25}$/.test(emojiId))throw Error('ID do emoji animado inválido');
 if(emojiName&&!/^[a-zA-Z0-9_]{2,32}$/.test(emojiName))throw Error('Nome do emoji animado inválido');
 if(!!emojiId!==!!emojiName)throw Error('Informe nome e ID do emoji animado');
 const emoji=emojiId?{id:emojiId,name:emojiName,animated:true}:null;
 const heading=emoji?'<a:'+emojiName+':'+emojiId+'> **NERO BOT · RECRUTAMENTO**':'📋 **NERO BOT · RECRUTAMENTO**';
 const buttonEmoji=emoji||{name:'📝'};
 const components=[
  {type:10,content:heading+'\n## '+safe(guildName)},
  {type:10,content:'📝 **Formulário de recrutamento** · ⏱️ Duração prevista: **'+duration+' minutos**\n'+
   'Clique em **Iniciar formulário** para preencher seus dados iniciais. Depois, o Nero abrirá um ticket privado com as perguntas.\n'+
   '🔒 Sua candidatura e suas respostas ficam visíveis somente para você e a equipe autorizada.'}
 ];
 components.unshift(gif || {type:12,items:[{media:{url:'attachment://recrutamento.gif'}}]});
 components.push({type:1,components:[
  {type:2,style:3,label:'Iniciar formulário',custom_id:'recruit:apply',emoji:buttonEmoji},
  {type:2,style:2,label:'Configurações',custom_id:'recruit:settings',emoji:{name:'⚙️'}}
 ]});
 return {flags:V2_FLAG,components:[{type:17,accent_color:0xC71E44,components}],allowed_mentions:{parse:[],replied_user:false}};
}
async function recruitmentRequest(payload, token){
 const headers={Authorization:'Bot '+token};
 const media=payload.components[0].components[0].items[0].media.url;
 if(media!=='attachment://recrutamento.gif'){
  return {headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(payload)};
 }
 const filename='recrutamento.gif';
 const bytes=await require('node:fs/promises').readFile(require('node:path').join(__dirname,'assets',filename));
 const body=new FormData();
 body.append('payload_json',JSON.stringify({...payload,attachments:[{id:0,filename}]}));
 body.append('files[0]',new Blob([bytes],{type:'image/gif'}),filename);
 return {headers,body};
}
async function handleMyIdInteraction(interaction){
 if(!interaction||!interaction.isButton?.()||interaction.customId!==BUTTON_MY_ID)return false;
 const userId=String(interaction.user?.id||interaction.member?.user?.id||'');
 if(!/^\d{15,25}$/.test(userId))throw Error('ID Discord indisponível');
 await interaction.reply({content:'🪪 **Seu ID do Discord:** '+userId+'\nCopie este número para o formulário.',flags:64,allowedMentions:{parse:[]}});
 return true;
}
module.exports={recruitmentPayload,recruitmentRequest,handleMyIdInteraction,BUTTON_MY_ID,V2_FLAG};
