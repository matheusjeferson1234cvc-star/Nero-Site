'use strict';
// Banco-base de regras gerais de Roleplay (RP), igual para polícias e organizações.
// Cada servidor recebe uma cópia independente e pode editar seu próprio banco.
const choice=(title,options,correct)=>({type:'choice',title,options,correct});
const written=(title,rubric)=>({type:'written',title,rubric});
const RP_QUESTION_BANK=[
  {
    "type": "choice",
    "title": "O que significa interpretar um personagem no RP?",
    "options": [
      "Agir como o personagem dentro da narrativa",
      "Usar informações externas no jogo",
      "Ignorar a história",
      "Buscar vencer todas as cenas"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que significa IC?",
    "options": [
      "Fora do personagem",
      "Dentro do personagem",
      "Mensagem administrativa",
      "Informação do Discord"
    ],
    "correct": 1
  },
  {
    "type": "choice",
    "title": "O que significa OOC?",
    "options": [
      "Ação dentro da cena",
      "Nome do personagem",
      "Fora do personagem",
      "Regra de veículo"
    ],
    "correct": 2
  },
  {
    "type": "choice",
    "title": "O que é metagaming?",
    "options": [
      "Usar informação externa ao RP para beneficiar o personagem",
      "Criar uma história",
      "Conversar com outro personagem",
      "Seguir as regras"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que é powergaming?",
    "options": [
      "Respeitar limites",
      "Forçar ações impossíveis ou retirar a reação de outro jogador",
      "Interpretar uma profissão",
      "Encerrar uma cena"
    ],
    "correct": 1
  },
  {
    "type": "choice",
    "title": "O que é RDM?",
    "options": [
      "Atacar sem contexto válido de RP",
      "Participar de evento",
      "Fazer uma abordagem permitida",
      "Registrar uma ocorrência"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que é VDM?",
    "options": [
      "Usar veículo de forma abusiva para atingir alguém sem contexto válido",
      "Estacionar corretamente",
      "Comprar um veículo",
      "Participar de corrida autorizada"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que é combat logging?",
    "options": [
      "Sair do jogo para evitar consequências de uma situação de RP",
      "Desconectar após encerrar a sessão",
      "Trocar de personagem",
      "Registrar uma ação"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que significa valorizar a vida do personagem?",
    "options": [
      "Agir com coerência diante dos riscos e regras do servidor",
      "Ignorar qualquer risco",
      "Forçar vantagem em toda cena",
      "Impedir a ação de outros"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Como agir quando uma cena não termina como você esperava?",
    "options": [
      "Respeitar o resultado e continuar o RP adequadamente",
      "Abandonar a cena para evitar consequências",
      "Usar informação OOC",
      "Discutir para mudar o resultado"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que fazer ao presenciar uma possível quebra de regra?",
    "options": [
      "Usar os canais adequados de denúncia e evitar atrapalhar a cena",
      "Revidar imediatamente",
      "Divulgar dados pessoais",
      "Incentivar a infração"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Por que não se deve misturar IC e OOC?",
    "options": [
      "Para separar ações do personagem de conversas fora do jogo",
      "Para obter vantagens",
      "Para ignorar as regras",
      "Para impedir diálogos"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que é anti-RP?",
    "options": [
      "Uma atitude que prejudica a interpretação e desrespeita as regras",
      "Uma cena colaborativa",
      "Uma conversa comum",
      "Uma missão oficial"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Como deve ser tratada a interpretação de outro jogador?",
    "options": [
      "Com respeito e espaço para participação",
      "Impedindo qualquer reação",
      "Forçando sempre o próprio resultado",
      "Ignorando o contexto"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que fazer se não entender uma regra do servidor?",
    "options": [
      "Consultar as regras ou pedir orientação à equipe responsável",
      "Inventar uma interpretação conveniente",
      "Ignorar a regra",
      "Seguir boatos"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que é uma ação de RP?",
    "options": [
      "Uma interação interpretada dentro do contexto do personagem",
      "Uma conversa privada fora do jogo",
      "Uma configuração do Discord",
      "Uma punição automática"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que significa seguir o contexto de uma cena?",
    "options": [
      "Manter coerência com os acontecimentos e informações do personagem",
      "Mudar os fatos para obter vantagem",
      "Usar informações externas",
      "Ignorar os demais participantes"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "É correto usar informações vistas em transmissão ou conversa externa no RP?",
    "options": [
      "Não, isso pode caracterizar metagaming",
      "Sim, sempre",
      "Somente para ganhar vantagem",
      "Sim, se ninguém perceber"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Como agir diante de uma falha técnica durante uma cena?",
    "options": [
      "Comunicar de forma adequada e seguir a orientação da moderação",
      "Aproveitar a falha para obter vantagem",
      "Forçar o encerramento da cena",
      "Punir outros jogadores"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que caracteriza uma interpretação coerente?",
    "options": [
      "Ações compatíveis com a história, personalidade e situação do personagem",
      "Fazer qualquer ação para vencer",
      "Ignorar consequências",
      "Mudar de personalidade a cada cena"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que fazer se outro jogador pedir para pausar uma cena por problema técnico?",
    "options": [
      "Avaliar a situação e seguir os procedimentos definidos pelo servidor",
      "Continuar a qualquer custo",
      "Usar a pausa para obter vantagem",
      "Encerrar a conta do jogador"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Qual é a finalidade das regras gerais de RP?",
    "options": [
      "Manter uma experiência justa, coerente e respeitosa",
      "Garantir que alguém sempre vença",
      "Impedir toda interação",
      "Substituir a interpretação"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que é fail RP?",
    "options": [
      "Uma ação sem coerência com a situação ou que desrespeita regras do servidor",
      "Uma cena bem interpretada",
      "Uma conversa fora do jogo",
      "Uma troca de roupa"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Como deve ser usado o chat fora do personagem?",
    "options": [
      "Somente conforme as regras e canais definidos pelo servidor",
      "Para obter informações secretas do RP",
      "Para interromper qualquer cena",
      "Para pressionar participantes"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que fazer ao receber uma informação que seu personagem não presenciou?",
    "options": [
      "Não usar essa informação no personagem sem uma forma válida de descobri-la no RP",
      "Agir imediatamente com base nela",
      "Compartilhar com todos os personagens",
      "Usar para evitar consequências"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que significa respeitar o tempo e a participação dos outros jogadores?",
    "options": [
      "Permitir que todos contribuam para a narrativa sem impor resultados",
      "Decidir todas as ações sozinho",
      "Acelerar cenas à força",
      "Ignorar respostas"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Quando uma ação pode ser considerada forçada?",
    "options": [
      "Quando determina o resultado ou reação de outro personagem sem dar espaço adequado",
      "Quando descreve uma ação própria permitida",
      "Quando segue o contexto",
      "Quando respeita as regras"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Como agir se discordar de uma decisão da moderação?",
    "options": [
      "Usar o canal de recurso previsto e manter o respeito",
      "Iniciar discussão durante a cena",
      "Desrespeitar a equipe",
      "Criar vantagem dentro do RP"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "O que é bunny hop no contexto de regras de RP?",
    "options": [
      "Usar saltos repetidos para obter vantagem de movimentação, quando proibido",
      "Interpretar um animal",
      "Pular um diálogo",
      "Trocar de personagem"
    ],
    "correct": 0
  },
  {
    "type": "choice",
    "title": "Qual deve ser a prioridade durante uma interação de RP?",
    "options": [
      "Coerência, respeito às regras e diversão compartilhada",
      "Vencer a qualquer custo",
      "Impedir a participação alheia",
      "Usar informações externas"
    ],
    "correct": 0
  }
];
const DEFAULTS={
 policia:RP_QUESTION_BANK.map(q=>({...q,options:[...q.options]})),
 organizacao:RP_QUESTION_BANK.map(q=>({...q,options:[...q.options]}))
};
const kinds=Object.keys(DEFAULTS);
const clone=v=>JSON.parse(JSON.stringify(v));
const starting=kind=>{
 if(!kinds.includes(kind))throw Error('Tipo de prova inválido');
 return {passPercent:70,durationMinutes:30,gifUrl:'',animatedEmojiId:'',animatedEmojiName:'',questions:clone(DEFAULTS[kind])};
};
const cleanString=(v,max,label)=>{
 if(typeof v!=='string'||v.trim().length<2||v.length>max)throw Error(label+' inválido');
 return v.trim();
};
function normalize(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Configuração inválida');
 const passPercent=Number(input.passPercent);
 if(!Number.isInteger(passPercent)||passPercent<1||passPercent>100)throw Error('Nota mínima deve ser de 1 a 100%');
 const durationMinutes=Number(input.durationMinutes===undefined?30:input.durationMinutes);
 if(!Number.isInteger(durationMinutes)||durationMinutes<5||durationMinutes>180)throw Error('Duração da prova deve ser entre 5 e 180 minutos');
 const gifUrl=String(input.gifUrl||'').trim();
 if(gifUrl){
  if(gifUrl.length>400)throw Error('Endereço do GIF muito longo');
  let url;try{url=new URL(gifUrl)}catch{throw Error('Endereço do GIF inválido')}
  if(url.protocol!=='https:'||url.username||url.password||!url.pathname.toLowerCase().endsWith('.gif'))throw Error('O GIF precisa ser uma URL HTTPS terminada em .gif');
 }
 const animatedEmojiId=String(input.animatedEmojiId||'').trim(),animatedEmojiName=String(input.animatedEmojiName||'').trim();
 if(animatedEmojiId&&!/^\d{15,25}$/.test(animatedEmojiId))throw Error('ID do emoji animado inválido');
 if(animatedEmojiName&&!/^[a-zA-Z0-9_]{2,32}$/.test(animatedEmojiName))throw Error('Nome do emoji animado inválido');
 if(!!animatedEmojiId!==!!animatedEmojiName)throw Error('Informe nome e ID do emoji animado');
 if(!Array.isArray(input.questions)||input.questions.length<1||input.questions.length>30)throw Error('O banco deve ter de 1 a 30 questões');
 const questions=input.questions.map((q,i)=>{
  if(!q||typeof q!=='object')throw Error('Questão '+(i+1)+' inválida');
  const title=cleanString(q.title,250,'Enunciado da questão '+(i+1));
  if(q.type==='choice'){
   if(!Array.isArray(q.options)||q.options.length!==4)throw Error('Questão '+(i+1)+': informe quatro alternativas');
   const options=q.options.map((s,j)=>cleanString(s,180,'Alternativa '+(j+1)));
   if(!Number.isInteger(q.correct)||q.correct<0||q.correct>3)throw Error('Questão '+(i+1)+': gabarito inválido');
   return choice(title,options,q.correct);
  }
  if(q.type==='written')return written(title,cleanString(q.rubric,800,'Critério de correção'));
  throw Error('Questão '+(i+1)+': tipo inválido');
 });
 return {passPercent,durationMinutes,gifUrl,animatedEmojiId,animatedEmojiName,questions};
}
module.exports={DEFAULTS,RP_QUESTION_BANK,starting,normalize,kinds};

module.exports.shuffleOptions = function shuffleOptions(config) {
 const {randomInt} = require('node:crypto');
 const questions = config.questions.map(question => {
  if (question.type !== 'choice') return question;
  const order = question.options.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i--) {
   const j = randomInt(i + 1);
   [order[i], order[j]] = [order[j], order[i]];
  }
  return {...question, options:order.map(index => question.options[index]), correct:order.indexOf(question.correct)};
 });
 return {...config, questions};
};
