/* NERO — editor visual de painéis com prévia imediata por sistema. */
(function(){
 'use strict';
 const groups={
  bateponto:{name:'Bate-ponto',title:'CENTRAL DE HORAS',desc:'Registre sua entrada, pausa e saída.',buttons:['Bater ponto','Minha equipe','Meu histórico'],kind:'attendance'},
  recrutamento:{name:'Recrutamento',title:'NERO | RECRUTAMENTO',desc:'Faça sua inscrição para entrar na equipe.',buttons:['Iniciar formulário'],kind:'single'},
  provas:{name:'Provas da Academia',title:'CENTRAL DE PROVAS',desc:'Acesse suas avaliações e acompanhe seus resultados.',buttons:['Minhas provas','Consultar resultado'],kind:'exams'},
  metas:{name:'Metas diárias',title:'CENTRAL DE METAS',desc:'Registre e acompanhe suas metas diárias.',buttons:['Registrar meta','Configurações'],kind:'pair'},
  boletins:{name:'Boletins',title:'CENTRAL DE BOLETINS',desc:'Selecione o tipo de boletim que deseja registrar.',buttons:['Boletim normal','Apreensão de veículo'],kind:'pair'},
  reunioes:{name:'Reuniões',title:'CENTRAL DE REUNIÕES',desc:'Consulte as reuniões e confirme sua presença.',buttons:['Próximas reuniões','Criar reunião'],kind:'pair'},
  atendimento:{name:'Atendimento',title:'CENTRAL DE ATENDIMENTO',desc:'Abra um atendimento com a equipe responsável.',buttons:['Abrir atendimento'],kind:'single'},
  justificativas:{name:'Justificativas',title:'JUSTIFICATIVAS',desc:'Envie uma solicitação para análise da administração.',buttons:['Enviar justificativa'],kind:'single'},
  boasvindas:{name:'Boas-vindas e saída',title:'BEM-VINDO AO SERVIDOR',desc:'Confira as informações e orientações do servidor.',buttons:['Ver informações'],kind:'single'},
  hierarquia:{name:'Hierarquia',title:'HIERARQUIA DO SERVIDOR',desc:'Consulte cargos, funções e responsáveis.',buttons:['Consultar hierarquia'],kind:'single'},
  competicoes:{name:'Competições',title:'COMPETIÇÕES',desc:'Acompanhe as competições e o ranking.',buttons:['Ver ranking','Competições abertas'],kind:'pair'}
 };
 const parent=t=>({ 'bot-geral':'bateponto','bot-turnos':'bateponto','bot-canais':'bateponto','bot-painel':'bateponto','recruitment-review':'recrutamento','bot-provas':'provas','bot-boletins':'boletins','bot-reunioes-config':'reunioes','bot-atendimento-config':'atendimento','bot-justificativas':'justificativas','bot-boasvindas':'boasvindas','bot-hierarquia':'hierarquia','bot-competicoes':'competicoes'})[t]||t;
 const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const current=()=>{const b=document.querySelector('#sidebar .v4-nav button.active[data-tab]');return parent(b?.dataset.tab||'')};
 const root=()=>document.getElementById('content');
 let modal=null,objectUrl='';
 function openEditor(key){
  const base=groups[key];if(!base)return;
  const saved=(()=>{try{return JSON.parse(localStorage.getItem('nero-panel-draft:'+key)||'{}')}catch{return {}}})();
  const state={title:saved.title||base.title,desc:saved.desc||base.desc,banner:saved.banner||'',buttons:[...(saved.buttons||base.buttons)]};
  if(modal)modal.remove();
  modal=document.createElement('div');modal.className='nero-editor-backdrop';
  modal.innerHTML='<section class="nero-editor" role="dialog" aria-modal="true" aria-label="Editor visual do painel"><header><div><small>EDITOR VISUAL · '+esc(base.name.toUpperCase())+'</small><h2>Personalizar painel</h2><p>Edite os campos e acompanhe a prévia em tempo real.</p></div><button type="button" class="nero-editor-close" aria-label="Fechar">×</button></header><div class="nero-editor-grid"><div class="nero-editor-fields"><label>Título do painel<input data-field="title" maxlength="90"></label><label>Descrição<textarea data-field="desc" rows="3" maxlength="500"></textarea></label><label>Banner ou GIF no topo<input data-field="bannerFile" type="file" accept="image/png,image/jpeg,image/gif,image/webp"></label><div class="nero-editor-help">Envie PNG, JPG, WEBP ou GIF diretamente do aparelho. A imagem aparece no topo da prévia.</div><div class="nero-editor-buttons"><strong>Botões deste painel</strong><div class="nero-editor-button-fields"></div></div><button type="button" class="nero-editor-save">Salvar rascunho neste navegador</button><p class="nero-editor-status" aria-live="polite">A prévia atualiza enquanto você digita.</p></div><div class="nero-editor-preview-wrap"><div class="nero-editor-preview-label">PRÉVIA DO DISCORD · '+esc(base.name.toUpperCase())+'</div><div class="nero-discord-preview"><div class="nero-discord-banner"></div><div class="nero-discord-content"><div class="nero-discord-title"></div><div class="nero-discord-desc"></div><div class="nero-discord-actions"></div><small>Prévia visual do painel · Nero Bot</small></div></div><p class="nero-editor-note">A prévia é atualizada aqui. Salvar rascunho guarda suas edições neste navegador; publicar no Discord exige a integração de publicação do bot.</p></div></div></section>';
  document.body.append(modal);
  const $=s=>modal.querySelector(s),title=$('[data-field="title"]'),desc=$('[data-field="desc"]'),banner=$('.nero-discord-banner'),titleOut=$('.nero-discord-title'),descOut=$('.nero-discord-desc'),actions=$('.nero-discord-actions'),status=$('.nero-editor-status');
  title.value=state.title;desc.value=state.desc;
  const render=()=>{titleOut.textContent=title.value||base.title;descOut.textContent=desc.value||base.desc;actions.replaceChildren();state.buttons.forEach((label,i)=>{const b=document.createElement('button');b.type='button';b.textContent=label||'Botão '+(i+1);b.className='nero-discord-button '+(base.kind==='pair'&&i===1?'secondary':'');actions.append(b)});};
  const buttonFields=$('.nero-editor-button-fields');
  state.buttons.forEach((label,i)=>{const input=document.createElement('input');input.maxLength=80;input.value=label;input.setAttribute('aria-label','Texto do botão '+(i+1));input.addEventListener('input',()=>{state.buttons[i]=input.value;render()});buttonFields.append(input)});
  title.addEventListener('input',render);desc.addEventListener('input',render);
  $('[data-field="bannerFile"]').addEventListener('change',e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>8*1024*1024){status.textContent='Arquivo acima de 8 MB. Escolha uma imagem menor.';e.target.value='';return}if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(file);banner.style.backgroundImage='url("'+objectUrl+'")';banner.classList.add('has-image');state.bannerFileName=file.name;});
  if(state.banner){banner.style.backgroundImage='url("'+state.banner.replace(/["\\]/g,'')+'")';banner.classList.add('has-image')}
  $('.nero-editor-save').addEventListener('click',()=>{const draft={title:title.value,desc:desc.value,buttons:state.buttons,banner:state.banner||'',bannerFileName:state.bannerFileName||''};localStorage.setItem('nero-panel-draft:'+key,JSON.stringify(draft));status.textContent='Rascunho salvo neste navegador. O banner enviado permanece apenas nesta sessão até a integração de armazenamento.';});
  $('.nero-editor-close').addEventListener('click',close);modal.addEventListener('click',e=>{if(e.target===modal)close()});render();
 }
 function close(){if(modal){modal.remove();modal=null}if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=''}}
 function attach(){
  const nav=root()?.querySelector('.nero-system-nav');if(!nav||nav.querySelector('.nero-open-editor'))return;
  const key=current();if(!groups[key])return;
  const b=document.createElement('button');b.type='button';b.className='nero-open-editor';b.textContent='✎ Editar prévia do painel';b.addEventListener('click',()=>openEditor(key));nav.append(b);
 }
 function boot(){attach();document.addEventListener('click',e=>{if(e.target.closest('#sidebar button[data-tab]'))requestAnimationFrame(attach)});const r=root();if(r)new MutationObserver(()=>requestAnimationFrame(attach)).observe(r,{childList:true,subtree:true});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();