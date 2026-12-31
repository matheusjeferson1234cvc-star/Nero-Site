/* NERO — dashboard principal reconstruído a partir da referência visual.
   Usa os dados já carregados pelo painel e mantém a navegação original dos módulos. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const safe=(v)=>String(v??'');
 const dateOf=(c)=>{const raw=c?.created_at||c?.started_at||c?.start_at||c?.date||c?.createdAt||c?.validated_at;const d=raw?new Date(raw):null;return d&&!Number.isNaN(d.getTime())?d:null};
 const icon=(name)=>{
  const paths={
   trophy:'<path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4"/>',
   target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
   file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
   settings:'<circle cx="12" cy="12" r="3"/><path d="m19 13 2 1-2 4-2-1-2 1v2h-5v-2l-2-1-2 1-2-4 2-1v-2l-2-1 2-4 2 1 2-1V4h5v2l2 1 2-1 2 4-2 1z"/>',
   list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01"/>',
   clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
   users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.8M16 3.2a4 4 0 0 1 0 7.6"/>',
   check:'<path d="m5 12 4 4L19 6"/>',
   activity:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
   arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>'
  };
  return '<svg viewBox="0 0 24 24" aria-hidden="true" class="ref-icon" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||paths.file)+'</svg>';
 };
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const action=(ctx,label,tab,ico)=>{const b=el('button','ref-action');b.type='button';b.innerHTML=icon(ico)+'<span>'+label+'</span><b>›</b>';b.addEventListener('click',()=>ctx.openTab(tab));return b};
 const metric=(label,value,delta,ico,color)=>{const card=el('article','ref-metric '+color);const symbol=el('span','ref-metric-icon');symbol.innerHTML=icon(ico);const copy=el('div','ref-metric-copy');copy.append(el('small','',label),el('strong','',safe(value)),el('span','ref-metric-delta',delta));card.append(symbol,copy);return card};
 const cardDateLabel=d=>d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
 function render(ctx){
  const root=$('rows');if(!root)return false;
  const {state,fmt,totaled,cards,inPeriod,requiredHours}=ctx;
  const data=state.data||{},all=cards(),period=all.filter(inPeriod);
  const live=all.filter(c=>c.status==='Ativo');
  const valid=period.filter(c=>c.status==='Validado');
  const pending=(data.justifications||[]).filter(x=>x.status==='pending').length;
  const guild=state.guilds.find(g=>String(g.guild_id)===String(state.guild));
  const snapshot=state.canEdit&&state.moduleReports?.guild===state.guild?state.moduleReports.snapshot:null;
  const meetings=Array.isArray(snapshot?.meetings)?snapshot.meetings.length:null;
  const tickets=Array.isArray(snapshot?.tickets)?snapshot.tickets.filter(t=>!t.closed).length:null;
  const dash=el('div','nero-reference-dashboard');
  const hero=el('section','ref-welcome');
  const copy=el('div','ref-welcome-copy');
  copy.append(el('span','ref-kicker','NERO · PAINEL ADMINISTRATIVO'),el('h2','','Bem-vindo ao Nero!'),el('p','', 'Gerencie os sistemas do seu servidor de forma rápida, segura e organizada. Aqui você tem total controle.'));
  const doc=el('button','ref-doc-button');doc.type='button';doc.innerHTML=icon('file')+'<span>Ver documentação</span>'+icon('arrow');doc.addEventListener('click',()=>ctx.openTab('sistemas'));
  copy.append(doc);hero.append(copy,el('div','ref-hero-brand','NERO'));dash.append(hero);
  const quick=el('section','ref-quick-section');quick.append(el('h3','ref-section-title','⚡ Ações Rápidas'));
  const quickGrid=el('div','ref-quick-grid');
  [['Competições','bot-competicoes','trophy'],['Gerenciar metas','metas','target'],['Registro','bot-registro-config','file'],['Configurar bot','configuracoes','settings'],['Ver Logs','bot-logs','list']].forEach(([l,t,i])=>{if(!ctx.allowedFeature||ctx.allowedFeature(t))quickGrid.append(action(ctx,l,t,i))});
  quick.append(quickGrid);dash.append(quick);
  const stats=el('section','ref-metrics-grid');
  stats.append(metric('Membros Ativos',(data.members||[]).length,'No servidor','users','red'));
  stats.append(metric('Horas Registradas',fmt(totaled(valid)),'No período selecionado','clock','red'));
  stats.append(metric('Competições',meetings===null?'—':meetings,'Registros disponíveis','trophy','purple'));
  stats.append(metric('Provas Ativas',tickets===null?'—':tickets,'Tickets em aberto','check','blue'));
  dash.append(stats);
  const lower=el('section','ref-lower-grid');
  const chart=el('article','ref-panel ref-chart-panel');
  const chartHead=el('div','ref-panel-head');const chartTitle=el('div');chartTitle.append(el('h3','','Visão Geral do Servidor'),el('p','','Registros de ponto · últimos 7 dias'));chartHead.append(chartTitle);
  const select=el('span','ref-period-label','Últimos 7 dias');chartHead.append(select);chart.append(chartHead);
  const now=new Date(),days=[];
  for(let i=6;i>=0;i--){const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-i);days.push(d)}
  const counts=days.map(d=>all.filter(c=>{const cd=dateOf(c);return cd&&cd.toDateString()===d.toDateString()}).length);
  const max=Math.max(4,...counts);
  const chartWrap=el('div','ref-chart-wrap');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 700 230');svg.setAttribute('role','img');svg.setAttribute('aria-label','Quantidade de registros de ponto nos últimos sete dias');
  for(let i=0;i<5;i++){const y=18+i*43;const line=document.createElementNS(svg.namespaceURI,'line');line.setAttribute('x1','42');line.setAttribute('x2','686');line.setAttribute('y1',y);line.setAttribute('y2',y);line.setAttribute('stroke','#29252a');line.setAttribute('stroke-width','1');svg.append(line);const tx=document.createElementNS(svg.namespaceURI,'text');tx.setAttribute('x','8');tx.setAttribute('y',y+4);tx.setAttribute('fill','#8f878d');tx.setAttribute('font-size','11');tx.textContent=String(Math.ceil(max*(4-i)/4));svg.append(tx)}
  const pts=counts.map((v,i)=>[48+i*104,190-(v/max)*158]);const area=document.createElementNS(svg.namespaceURI,'path');area.setAttribute('d','M '+pts[0][0]+' 190 L '+pts.map(p=>p.join(' ')).join(' L ')+' L '+pts[6][0]+' 190 Z');area.setAttribute('fill','url(#refChartFill)');svg.innerHTML='<defs><linearGradient id="refChartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ed173b" stop-opacity=".35"/><stop offset="1" stop-color="#ed173b" stop-opacity="0"/></linearGradient></defs>';svg.append(area);
  const poly=document.createElementNS(svg.namespaceURI,'polyline');poly.setAttribute('points',pts.map(p=>p.join(',')).join(' '));poly.setAttribute('fill','none');poly.setAttribute('stroke','#ed173b');poly.setAttribute('stroke-width','3.5');poly.setAttribute('stroke-linecap','round');poly.setAttribute('stroke-linejoin','round');svg.append(poly);
  pts.forEach((p,i)=>{const c=document.createElementNS(svg.namespaceURI,'circle');c.setAttribute('cx',p[0]);c.setAttribute('cy',p[1]);c.setAttribute('r','5');c.setAttribute('fill','#ed173b');c.setAttribute('stroke','#390b16');c.setAttribute('stroke-width','2');svg.append(c);const t=document.createElementNS(svg.namespaceURI,'text');t.setAttribute('x',p[0]);t.setAttribute('y','218');t.setAttribute('text-anchor','middle');t.setAttribute('fill','#c6bdc1');t.setAttribute('font-size','11');t.textContent=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][days[i].getDay()];svg.append(t)});
  chartWrap.append(svg);chart.append(chartWrap);lower.append(chart);
  const status=el('article','ref-panel ref-status-panel');const statusHead=el('div','ref-panel-head');statusHead.append(el('h3','','● Acesso aos sistemas'));status.append(statusHead);
  const systems=[['Bate-ponto','bateponto','clock'],['Recrutamento','recrutamento','users'],['Provas','provas','file'],['Competições','bot-competicoes','trophy'],['Metas','metas','target']];
  systems.forEach(([label,tab,ico])=>{const row=el('div','ref-status-row');const left=el('span','ref-status-name');left.innerHTML=icon(ico)+'<span>'+label+'</span>';const active=ctx.allowedFeature?ctx.allowedFeature(tab):true;row.append(left,el('span','ref-status-pill '+(active?'is-active':'is-muted'),active?'Acessível':'Restrito'));status.append(row)});
  const allBtn=el('button','ref-panel-button','Ver todos os sistemas →');allBtn.type='button';allBtn.onclick=()=>ctx.openTab('sistemas');status.append(allBtn);lower.append(status);
  const recent=el('article','ref-panel ref-activity-panel');const rh=el('div','ref-panel-head');rh.append(el('h3','','Últimas Atividades'));const more=el('button','ref-see-all','Ver tudo →');more.type='button';more.onclick=()=>ctx.openTab('relatorios');rh.append(more);recent.append(rh);
  const events=[];
  all.slice().sort((a,b)=>(dateOf(b)?.getTime()||0)-(dateOf(a)?.getTime()||0)).slice(0,4).forEach(c=>{const d=dateOf(c);events.push({title:c.status==='Ativo'?'Ponto iniciado':'Registro de ponto atualizado',by:c.display_name||c.member_name||'Membro do servidor',date:d,ico:'clock'})});
  (data.justifications||[]).slice().sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,4).forEach(j=>events.push({title:j.status==='pending'?'Justificativa enviada':'Justificativa analisada',by:j.display_name||'Membro do servidor',date:dateOf(j),ico:'file'}));
  events.sort((a,b)=>(b.date?.getTime()||0)-(a.date?.getTime()||0));
  if(!events.length)recent.append(el('p','ref-empty','As atividades reais do servidor aparecerão aqui conforme os registros forem recebidos.'));
  events.slice(0,5).forEach(e=>{const row=el('div','ref-activity-row');const symbol=el('span','ref-activity-icon');symbol.innerHTML=icon(e.ico);const body=el('div','ref-activity-copy');body.append(el('strong','',e.title),el('small','', 'por '+e.by));row.append(symbol,body,el('time','',e.date?e.date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'—'));recent.append(row)});
  lower.append(recent);dash.append(lower);
  const footer=el('section','ref-footer-banner');footer.append(el('strong','','NERO — O painel mais completo para seu servidor de RP!'),el('span','','Organização · Controle · Performance'));const support=el('a','ref-support','Suporte');support.href='https://discord.gg/SWTnKfXJ8R';support.target='_blank';support.rel='noopener noreferrer';footer.append(support);dash.append(footer);
  root.replaceChildren(dash);return true;
 }
 if(window.NeroV4)window.NeroV4.renderOverview=render;
 else document.addEventListener('DOMContentLoaded',()=>{if(window.NeroV4)window.NeroV4.renderOverview=render},{once:true});
})();
