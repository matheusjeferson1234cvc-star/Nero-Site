'use strict';

const crypto = require('node:crypto');
const MAX_PER_MINUTE = 6, DEDUPE_MS = 300000;
const recent = new Map(); let windowStart = 0, windowCount = 0;
function sanitize(value, limit = 900) {
 return String(value ?? 'Erro sem detalhes')
  .replace(/(Bot\s+)[A-Za-z0-9._-]{20,}/gi, '$1[REDACTED]')
  .replace(/(token|password|secret|service_role|apikey|api_key)(\s*[:=]\s*)[^\s,;]+/gi, '$1$2[REDACTED]')
  .replace(/([?&](?:token|key|secret|password)=)[^&\s]+/gi, '$1[REDACTED]')
  .slice(0, limit);
}
async function reportSiteError(error, context = {}) {
 const token = String(process.env.DISCORD_BOT_TOKEN || '').trim();
 const channelId = String(process.env.NERO_ERROR_LOG_CHANNEL_ID || '').trim();
 if (!token || !/^\d{17,20}$/.test(channelId)) return false;
 const message = sanitize(error?.message || error, 900);
 const stack = sanitize(error?.stack || message, 900);
 const route = sanitize(context.route || 'rota não identificada', 180);
 const method = sanitize(context.method || 'método desconhecido', 16);
 const key = crypto.createHash('sha256').update(route + '|' + message + '|' + stack).digest('hex');
 const now = Date.now();
 for (const [id, at] of recent) if (now - at > DEDUPE_MS) recent.delete(id);
 if (recent.has(key)) return false;
 if (now - windowStart >= 60000) { windowStart = now; windowCount = 0; }
 if (windowCount >= MAX_PER_MINUTE) return false;
 recent.set(key, now); windowCount++;
 const base = 'https://discord.com/api/v10';
 try {
  const check = await fetch(base + '/channels/' + channelId, {
   headers: { Authorization: 'Bot ' + token },
   signal: AbortSignal.timeout(5000), cache: 'no-store'
  });
  if (!check.ok) throw new Error('Discord channel lookup HTTP ' + check.status);
  const channel = await check.json();
  if (!channel.guild_id || ![0, 5].includes(channel.type)) throw new Error('Canal de logs inválido ou não é canal de texto.');
  const fence = String.fromCharCode(96).repeat(3);
  const clean = s => String(s).replaceAll(fence, "'''");
  const payload = {
   allowed_mentions: { parse: [] },
   embeds: [{
    color: 0xef4444,
    title: '🚨 ALERTA DE ERRO • NERO SITE',
    description: 'Falha interna detectada no servidor do site e encaminhada automaticamente.',
    fields: [
     { name: 'Sistema afetado', value: 'NERO SITE', inline: true },
     { name: 'Origem técnica', value: route, inline: true },
     { name: 'Método', value: method, inline: true },
     { name: 'Encaminhado por', value: 'Nero Site • Monitoramento automático', inline: false },
     { name: 'Horário', value: new Date(now).toISOString(), inline: false },
     { name: 'Mensagem', value: fence + '\n' + clean(message) + '\n' + fence, inline: false },
     { name: 'Detalhes técnicos', value: fence + '\n' + clean(stack) + '\n' + fence, inline: false }
    ],
    footer: { text: 'NERO • Central de monitoramento' }
   }]
  };
  const sent = await fetch(base + '/channels/' + channelId + '/messages', {
   method: 'POST',
   headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json' },
   body: JSON.stringify(payload),
   signal: AbortSignal.timeout(7000), cache: 'no-store'
  });
  if (!sent.ok) throw new Error('Discord message HTTP ' + sent.status);
  return true;
 } catch (e) {
  console.error('[Nero Site Error Monitor] Falha ao encaminhar alerta:', sanitize(e.message, 240));
  return false;
 }
}
module.exports = { sanitize, reportSiteError };
