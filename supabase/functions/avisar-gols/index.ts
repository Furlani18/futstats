// Edge Function "avisar-gols": chamada por um Database Webhook a cada mudança na
// tabela registros. Quando um jogo ganha gols novos, manda Web Push para quem segue
// um dos dois times. Passo a passo em SUPABASE.md ("Avisos de gol").
//
// Segredos (supabase secrets set …):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY  — par gerado com `npx web-push generate-vapid-keys`
//   VAPID_SUBJECT                        — mailto: de contato (ex.: mailto:voce@exemplo.com)
//   WEBHOOK_SEGREDO                      — texto qualquer; o webhook manda no cabeçalho x-webhook-segredo
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem em toda Edge Function.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const JANELA_MS = 4 * 3600 * 1000;   // só avisa gols de jogos que começaram há pouco
const MAX_GOLS_POR_CHAMADA = 3;

// As chaves são conferidas dentro do handler: sem elas, a função responde um erro claro
// (nos Logs) em vez de falhar ao iniciar.
let vapidPronto = false;
function prepararVapid(): string | null {
  if (vapidPronto) return null;
  const publica = Deno.env.get('VAPID_PUBLIC_KEY'), privada = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!publica || !privada) return 'Faltam os segredos VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY (supabase secrets set …).';
  try {
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', publica, privada);
  } catch (e) {
    return `Chaves VAPID inválidas: ${(e as Error).message}`;
  }
  vapidPronto = true;
  return null;
}
const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

type Gol = { id: string; timeId: string; tipo?: string; minuto?: string | null; autorNome?: string | null };
type Jogo = {
  id: string; data: string; mandanteId: string; visitanteId: string;
  golsMandante?: number | null; golsVisitante?: number | null; gols?: Gol[]; nomes?: Record<string, string>;
};

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const segredo = Deno.env.get('WEBHOOK_SEGREDO');
  if (!segredo || req.headers.get('x-webhook-segredo') !== segredo) return resposta({ erro: 'não autorizado' }, 401);

  const { type, record, old_record } = await req.json();
  if (!['INSERT', 'UPDATE'].includes(type) || record?.colecao !== 'jogos' || !record.dados) return resposta({ ignorado: true });

  const jogo = record.dados as Jogo;
  const antes = (old_record?.dados ?? {}) as Partial<Jogo>;
  const inicio = new Date(`${String(jogo.data).slice(0, 16)}:00-03:00`).getTime();
  const atraso = Date.now() - inicio;
  if (!Number.isFinite(atraso) || atraso < -15 * 60000 || atraso > JANELA_MS) return resposta({ ignorado: 'fora da janela do jogo' });

  const vistos = new Set((antes.gols ?? []).map((g) => g.id));
  const novos = (jogo.gols ?? []).filter((g) => g && g.id && !vistos.has(g.id)).slice(0, MAX_GOLS_POR_CHAMADA);
  if (!novos.length) return resposta({ ignorado: 'sem gol novo' });

  const erroVapid = prepararVapid();
  if (erroVapid) { console.error(erroVapid); return resposta({ erro: erroVapid }, 500); }

  const { data: inscricoes, error } = await supabase.from('push_inscricoes')
    .select('endpoint, p256dh, auth').overlaps('times', [jogo.mandanteId, jogo.visitanteId]);
  if (error) return resposta({ erro: error.message }, 500);

  const nome = (id: string) => jogo.nomes?.[id] ?? 'Time';
  const mensagens = novos.map((g) => {
    const extra = g.tipo === 'contra' ? ' (contra)' : g.tipo === 'penalti' ? ' (pênalti)' : '';
    const autor = g.autorNome ? ` · ${g.autorNome}${extra}${g.minuto ? ` ${g.minuto}'` : ''}` : '';
    return JSON.stringify({
      titulo: `⚽ GOL — ${nome(g.timeId)}!`,
      corpo: `${nome(jogo.mandanteId)} ${jogo.golsMandante ?? ''} x ${jogo.golsVisitante ?? ''} ${nome(jogo.visitanteId)}${autor}`,
      tag: `gol-${g.id}`,   // a mesma tag do aviso feito pela página aberta: não duplica
      url: `jogo.html?id=${encodeURIComponent(jogo.id)}`,
    });
  });

  let enviados = 0;
  const vencidas: string[] = [];
  await Promise.all((inscricoes ?? []).map(async (s) => {
    for (const msg of mensagens) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 3600 });
        enviados++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) { vencidas.push(s.endpoint); return; }   // navegador cancelou
        console.error(`Falha ao enviar (${status ?? 'sem status'}): ${(e as Error).message}`);
      }
    }
  }));
  if (vencidas.length) await supabase.from('push_inscricoes').delete().in('endpoint', vencidas);

  return resposta({ gols: novos.length, inscricoes: inscricoes?.length ?? 0, enviados, removidas: vencidas.length });
});
