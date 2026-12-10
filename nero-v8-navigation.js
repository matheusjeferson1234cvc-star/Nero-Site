/* NERO V8 — organização da navegação sem trocar IDs nem handlers dos módulos. */
(function(){
 'use strict';
 const groups=[
  {label:'VISÃO GERAL',tabs:['inicio','configuracoes','administracao']},
  {label:'SISTEMAS',tabs:['bateponto','recrutamento','provas','metas','boletins','bot-reunioes','bot-atendimento','justificativas','bot-boasvindas']},
  {label:'ACOMPANHAMENTO',tabs:['sistemas','ativos','presenca','ranking','relatorios']},
  {label:'PLATAFORMA',tabs:['servidores','atualizacoes','comunicados']}
 ];
 function organize(){
  const nav=document.querySelector('#sidebar .v4-nav');
  if(!nav||nav.dataset.neroOrganized==='true')return;
  const buttons=new Map([...nav.querySelectorAll('button[data-tab]')].map(button=>[button.dataset.tab,button]));
  const fragment=document.createDocumentFragment();
  for(const group of groups){
   const heading=document.createElement('span');
   heading.className='nav-group';
   heading.textContent=group.label;
   fragment.append(heading);
   for(const key of group.tabs){const button=buttons.get(key);if(button){fragment.append(button);buttons.delete(key);}}
  }
  if(buttons.size){
   const heading=document.createElement('span');heading.className='nav-group';heading.textContent='FERRAMENTAS E HISTÓRICO';fragment.append(heading);
   for(const button of buttons.values())fragment.append(button);
  }
  nav.replaceChildren(fragment);
  nav.dataset.neroOrganized='true';
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',organize,{once:true});
 else organize();
})();
