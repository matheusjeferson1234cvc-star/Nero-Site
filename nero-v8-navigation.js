/* NERO V8 — navegação modular, acessível e compatível com as rotas existentes. */
(function(){
 'use strict';
 const groups=[
  {id:'overview',label:'VISÃO GERAL',items:['inicio','configuracoes','administracao']},
  {id:'systems',label:'SISTEMAS',items:['bot-registro-config','recrutamento','provas','bot-atendimento','bot-boasvindas','bot-reunioes','metas','boletins','bot-hierarquia','bot-competicoes']},
  {id:'point',label:'PONTO E PRESENÇA',items:['bateponto','justificativas','bot-alertas','bot-relatorios']},
  {id:'tracking',label:'ACOMPANHAMENTO',items:['sistemas','bot-logs','ativos','presenca','ranking','relatorios']},
  {id:'platform',label:'PLATAFORMA',items:['servidores','atualizacoes','comunicados']}
 ];
 let lastActiveGroup=null;
 function setOpen(wrap,open){
  const toggle=wrap.querySelector('.nero-nav-toggle'),items=wrap.querySelector('.nero-nav-items');
  if(!toggle||!items)return;
  toggle.setAttribute('aria-expanded',String(open));items.hidden=!open;
 }
 function sync(){
  const nav=document.querySelector('#sidebar .v4-nav');if(!nav)return;
  const sections=[...nav.querySelectorAll('.nero-nav-group')];
  const active=sections.find(wrap=>wrap.querySelector('button[data-tab].active:not([hidden])'));
  const activeId=active?.dataset.group||null;
  for(const wrap of sections){
   const present=!!wrap.querySelector('button[data-tab]:not([hidden])');
   wrap.hidden=!present;
   if(!present)setOpen(wrap,false);
  }
  // Keep an opened group stable during an automatic data refresh.
  if(activeId&&activeId!==lastActiveGroup){
   for(const wrap of sections)setOpen(wrap,wrap===active&&!wrap.hidden);
   lastActiveGroup=activeId;
  }
 }
 function organize(){
  const nav=document.querySelector('#sidebar .v4-nav');
  if(!nav||nav.dataset.neroOrganized==='true')return;
  const buttons=new Map([...nav.querySelectorAll(':scope > button[data-tab]')].map(b=>[b.dataset.tab,b]));
  nav.querySelectorAll(':scope > .nav-group').forEach(n=>n.remove());
  const frag=document.createDocumentFragment();
  const appendEntry=(target,key)=>{
   const button=buttons.get(key);
   if(button){target.append(button);buttons.delete(key);}
  };
  for(const group of groups){
   const wrap=document.createElement('section');wrap.className='nero-nav-group';wrap.dataset.group=group.id;
   const toggle=document.createElement('button');toggle.type='button';toggle.className='nero-nav-toggle';toggle.setAttribute('aria-expanded','false');
   const label=document.createElement('span');label.className='nero-nav-toggle-label';label.textContent=group.label;
   const arrow=document.createElement('span');arrow.className='nero-nav-chevron';arrow.setAttribute('aria-hidden','true');arrow.textContent='⌄';toggle.append(label,arrow);
   const items=document.createElement('div');items.className='nero-nav-items';items.hidden=true;
   group.items.forEach(key=>appendEntry(items,key));
   if(!items.childElementCount)continue;
   toggle.addEventListener('click',()=>setOpen(wrap,toggle.getAttribute('aria-expanded')!=='true'));
   wrap.append(toggle,items);frag.append(wrap);
  }
  if(buttons.size){
   const wrap=document.createElement('section');wrap.className='nero-nav-group';wrap.dataset.group='other';
   const toggle=document.createElement('button');toggle.type='button';toggle.className='nero-nav-toggle';toggle.setAttribute('aria-expanded','false');
   const label=document.createElement('span');label.className='nero-nav-toggle-label';label.textContent='OUTRAS FERRAMENTAS';
   const arrow=document.createElement('span');arrow.className='nero-nav-chevron';arrow.textContent='⌄';arrow.setAttribute('aria-hidden','true');toggle.append(label,arrow);
   const items=document.createElement('div');items.className='nero-nav-items';items.hidden=true;
   [...buttons.keys()].forEach(key=>appendEntry(items,key));

   toggle.onclick=()=>setOpen(wrap,toggle.getAttribute('aria-expanded')!=='true');
   wrap.append(toggle,items);frag.append(wrap);
  }
  nav.replaceChildren(frag);nav.dataset.neroOrganized='true';
  const guild=document.getElementById('managerGuildWrap'),scroll=nav.parentElement;
  if(guild&&scroll&&!guild.dataset.neroMoved){scroll.insertBefore(guild,nav);guild.dataset.neroMoved='true';}
 }
 window.NeroSidebar={sync};
 organize();sync();
})();
