-- =====================================================================
-- FUTSTATS · banco de dados no Supabase
-- Rode este arquivo inteiro no SQL Editor do projeto (pode rodar de novo:
-- tudo é criado só se ainda não existir). Passo a passo em SUPABASE.md.
--
-- Segurança: o site usa só a chave pública (anon). Quem pode ler e gravar
-- cada tabela é decidido aqui, pelas regras de RLS (row level security).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Administradores: contas que podem editar jogos, times e jogadores.
-- Para tornar alguém administrador (depois de a pessoa criar a conta):
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'seu@email.com';
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.admins enable row level security;
drop policy if exists "admin ve a propria linha" on public.admins;
create policy "admin ve a propria linha" on public.admins for select using (user_id = auth.uid());

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Carimbo de hora do servidor em toda gravação (o relógio do navegador não vale).
create or replace function public.carimbar() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Dados do painel: times, jogadores e jogos, no mesmo formato JSON do site.
-- dados = null marca um item apagado (os visitantes também apagam).
-- ---------------------------------------------------------------------
create table if not exists public.registros (
  colecao text not null check (colecao in ('times', 'jogadores', 'jogos')),
  id text not null,
  dados jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (colecao, id)
);
create index if not exists registros_atualizado_em on public.registros (atualizado_em);
alter table public.registros enable row level security;
drop policy if exists "todos leem os registros" on public.registros;
create policy "todos leem os registros" on public.registros for select using (true);
drop policy if exists "admin cria registros" on public.registros;
create policy "admin cria registros" on public.registros for insert with check (public.eh_admin());
drop policy if exists "admin altera registros" on public.registros;
create policy "admin altera registros" on public.registros for update using (public.eh_admin()) with check (public.eh_admin());
drop trigger if exists registros_carimbo on public.registros;
create trigger registros_carimbo before insert or update on public.registros
  for each row execute function public.carimbar();

-- ---------------------------------------------------------------------
-- Perfis: o nome que aparece nos rankings.
-- ---------------------------------------------------------------------
create table if not exists public.perfis (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 24),
  atualizado_em timestamptz not null default now()
);
alter table public.perfis enable row level security;
drop policy if exists "todos leem perfis" on public.perfis;
create policy "todos leem perfis" on public.perfis for select using (true);
drop policy if exists "cada um cria o seu perfil" on public.perfis;
create policy "cada um cria o seu perfil" on public.perfis for insert with check (user_id = auth.uid());
drop policy if exists "cada um altera o seu perfil" on public.perfis;
create policy "cada um altera o seu perfil" on public.perfis for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists perfis_carimbo on public.perfis;
create trigger perfis_carimbo before insert or update on public.perfis
  for each row execute function public.carimbar();

-- ---------------------------------------------------------------------
-- Dados pessoais sincronizados entre aparelhos (favoritos, quiz, meu time,
-- bolão). Só o dono lê e grava.
-- ---------------------------------------------------------------------
create table if not exists public.dados_usuario (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chave text not null check (chave in ('fs_favoritos', 'fs_favoritos_jogadores', 'fs_quiz', 'fs_meu_time', 'fs_bolao', 'fs_bolao_nome')),
  valor jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, chave)
);
alter table public.dados_usuario enable row level security;
drop policy if exists "dono le os seus dados" on public.dados_usuario;
create policy "dono le os seus dados" on public.dados_usuario for select using (user_id = auth.uid());
drop policy if exists "dono cria os seus dados" on public.dados_usuario;
create policy "dono cria os seus dados" on public.dados_usuario for insert with check (user_id = auth.uid());
drop policy if exists "dono altera os seus dados" on public.dados_usuario;
create policy "dono altera os seus dados" on public.dados_usuario for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists dados_usuario_carimbo on public.dados_usuario;
create trigger dados_usuario_carimbo before insert or update on public.dados_usuario
  for each row execute function public.carimbar();

-- ---------------------------------------------------------------------
-- Bolão online. O palpite só pode ser feito/alterado com o jogo ainda
-- agendado e antes do horário de início; o dos outros só fica visível
-- depois que o jogo começa (ninguém copia).
-- As datas do site estão no horário de Brasília (UTC−3).
-- ---------------------------------------------------------------------
create or replace function public.jogo_aberto(p_jogo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.registros r
    where r.colecao = 'jogos' and r.id = p_jogo and r.dados is not null
      and r.dados ->> 'status' = 'agendado'
      and (left(r.dados ->> 'data', 16) || ':00-03:00')::timestamptz > now()
  );
$$;

create table if not exists public.bolao_palpites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  competicao_id text not null,
  jogo_id text not null,
  gm smallint not null check (gm between 0 and 20),
  gv smallint not null check (gv between 0 and 20),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, jogo_id)
);
create index if not exists bolao_palpites_comp on public.bolao_palpites (competicao_id);
alter table public.bolao_palpites enable row level security;
drop policy if exists "palpite visivel" on public.bolao_palpites;
create policy "palpite visivel" on public.bolao_palpites for select
  using (user_id = auth.uid() or not public.jogo_aberto(jogo_id));
drop policy if exists "palpitar jogo aberto" on public.bolao_palpites;
create policy "palpitar jogo aberto" on public.bolao_palpites for insert
  with check (user_id = auth.uid() and public.jogo_aberto(jogo_id));
drop policy if exists "mudar palpite de jogo aberto" on public.bolao_palpites;
create policy "mudar palpite de jogo aberto" on public.bolao_palpites for update
  using (user_id = auth.uid() and public.jogo_aberto(jogo_id))
  with check (user_id = auth.uid() and public.jogo_aberto(jogo_id));
drop policy if exists "apagar palpite de jogo aberto" on public.bolao_palpites;
create policy "apagar palpite de jogo aberto" on public.bolao_palpites for delete
  using (user_id = auth.uid() and public.jogo_aberto(jogo_id));
drop trigger if exists bolao_palpites_carimbo on public.bolao_palpites;
create trigger bolao_palpites_carimbo before insert or update on public.bolao_palpites
  for each row execute function public.carimbar();

-- Ranking do bolão (mesma pontuação do site: exato 10 · saldo 7 · resultado 5).
create or replace function public.ranking_bolao(p_comp text)
returns table (user_id uuid, nome text, pontos int, exatos int, acertos int, palpites int)
language sql stable security definer set search_path = public as $$
  with participantes as (
    select b.user_id, count(*)::int as palpites
    from public.bolao_palpites b where b.competicao_id = p_comp group by b.user_id
  ),
  avaliados as (
    select b.user_id,
      case
        when b.gm = (r.dados ->> 'golsMandante')::int and b.gv = (r.dados ->> 'golsVisitante')::int then 10
        when sign(b.gm - b.gv) <> sign((r.dados ->> 'golsMandante')::int - (r.dados ->> 'golsVisitante')::int) then 0
        when b.gm - b.gv = (r.dados ->> 'golsMandante')::int - (r.dados ->> 'golsVisitante')::int then 7
        else 5
      end as pts
    from public.bolao_palpites b
    join public.registros r on r.colecao = 'jogos' and r.id = b.jogo_id
    where b.competicao_id = p_comp and r.dados ->> 'status' = 'encerrado'
      and r.dados ->> 'golsMandante' is not null and r.dados ->> 'golsVisitante' is not null
  )
  select p.user_id, coalesce(pf.nome, 'Anônimo'),
    coalesce(sum(a.pts), 0)::int,
    count(*) filter (where a.pts = 10)::int,
    count(*) filter (where a.pts > 0)::int,
    p.palpites
  from participantes p
  left join avaliados a on a.user_id = p.user_id
  left join public.perfis pf on pf.user_id = p.user_id
  group by p.user_id, pf.nome, p.palpites
  order by 3 desc, 4 desc, 5 desc, 2
  limit 100;
$$;

-- ---------------------------------------------------------------------
-- Ranking do quiz: um resultado por pessoa, campeonato e dia (sem refazer).
-- ---------------------------------------------------------------------
create table if not exists public.quiz_resultados (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  competicao_id text not null,
  dia date not null,
  tentativas smallint not null check (tentativas between 1 and 6),
  acertou boolean not null,
  criado_em timestamptz not null default now(),
  primary key (user_id, competicao_id, dia)
);
alter table public.quiz_resultados enable row level security;
drop policy if exists "todos veem resultados do quiz" on public.quiz_resultados;
create policy "todos veem resultados do quiz" on public.quiz_resultados for select using (true);
-- O dia do navegador pode estar um dia antes/depois do servidor (fuso).
drop policy if exists "registrar o proprio resultado" on public.quiz_resultados;
create policy "registrar o proprio resultado" on public.quiz_resultados for insert
  with check (user_id = auth.uid() and dia between current_date - 1 and current_date + 1);

create or replace function public.ranking_quiz(p_comp text, p_dia date)
returns table (user_id uuid, nome text, acertos int, jogados int, sequencia int, melhor int, tentativas_hoje int, acertou_hoje boolean)
language sql stable security definer set search_path = public as $$
  with r as (
    select * from public.quiz_resultados where competicao_id = p_comp
  ),
  ilhas as (   -- dias seguidos com acerto viram um mesmo grupo
    select user_id, dia, dia - (row_number() over (partition by user_id order by dia))::int as grupo
    from r where acertou
  ),
  seq as (
    select user_id, count(*)::int as n, max(dia) as fim from ilhas group by user_id, grupo
  ),
  agg as (
    select user_id, count(*)::int as jogados, count(*) filter (where acertou)::int as acertos,
      max(tentativas) filter (where dia = p_dia)::int as tentativas_hoje,
      bool_or(acertou) filter (where dia = p_dia) as acertou_hoje
    from r group by user_id
  )
  select a.user_id, coalesce(pf.nome, 'Anônimo'), a.acertos, a.jogados,
    coalesce((select max(s.n) from seq s where s.user_id = a.user_id and s.fim >= p_dia - 1), 0)::int,
    coalesce((select max(s.n) from seq s where s.user_id = a.user_id), 0)::int,
    a.tentativas_hoje, a.acertou_hoje
  from agg a left join public.perfis pf on pf.user_id = a.user_id
  order by 5 desc, 3 desc, 2
  limit 100;
$$;

-- Funções que o site chama (a chave pública pode executar).
grant execute on function public.eh_admin() to anon, authenticated;
grant execute on function public.ranking_bolao(text) to anon, authenticated;
grant execute on function public.ranking_quiz(text, date) to anon, authenticated;

-- Tempo real: o site recebe na hora os placares que o painel grava.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'registros') then
    alter publication supabase_realtime add table public.registros;
  end if;
end $$;

-- =====================================================================
-- Quiz à prova de fraude (versão 2). O jogador do dia fica só aqui no
-- banco: o navegador recebe as dicas uma a uma e manda cada palpite para
-- a função quiz_tentar, que confere e grava o resultado no ranking.
-- Os desafios dos próximos dias são preparados pelo painel (administrador).
-- =====================================================================
create table if not exists public.quiz_desafios (
  competicao_id text not null,
  dia date not null,
  jogador_id text not null,
  atributos jsonb not null,   -- { timeId, posicao, idade, numero }: para comparar os palpites
  dicas jsonb not null,       -- lista de dicas, da mais vaga à quase entregue
  resposta jsonb not null,    -- { id, nome, timeId, posicao }: mostrada no fim
  primary key (competicao_id, dia)
);
alter table public.quiz_desafios enable row level security;
-- Sem regra de leitura para visitantes: só as funções abaixo (e o administrador) enxergam.
drop policy if exists "admin le desafios" on public.quiz_desafios;
create policy "admin le desafios" on public.quiz_desafios for select using (public.eh_admin());
drop policy if exists "admin cria desafios" on public.quiz_desafios;
create policy "admin cria desafios" on public.quiz_desafios for insert with check (public.eh_admin());
drop policy if exists "admin altera desafios" on public.quiz_desafios;
create policy "admin altera desafios" on public.quiz_desafios for update using (public.eh_admin()) with check (public.eh_admin());

-- Palpites de cada pessoa no desafio do dia (cada item: id do jogador + comparação).
create table if not exists public.quiz_tentativas (
  user_id uuid not null references auth.users (id) on delete cascade,
  competicao_id text not null,
  dia date not null,
  jogadas jsonb not null default '[]'::jsonb,
  acertou boolean not null default false,
  primary key (user_id, competicao_id, dia)
);
alter table public.quiz_tentativas enable row level security;
drop policy if exists "dono ve as suas tentativas" on public.quiz_tentativas;
create policy "dono ve as suas tentativas" on public.quiz_tentativas for select using (user_id = auth.uid());

-- O ranking passa a ser preenchido só pela função quiz_tentar.
drop policy if exists "registrar o proprio resultado" on public.quiz_resultados;

-- Estado do desafio para quem está jogando: dicas liberadas, palpites e, no fim, a resposta.
-- Devolve null quando o dia não tem desafio preparado.
create or replace function public.quiz_estado(p_comp text, p_dia date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d public.quiz_desafios;
  t public.quiz_tentativas;
  n int;
  fim boolean;
begin
  select * into d from public.quiz_desafios where competicao_id = p_comp and dia = p_dia;
  if not found then return null; end if;
  select * into t from public.quiz_tentativas where user_id = auth.uid() and competicao_id = p_comp and dia = p_dia;
  n := coalesce(jsonb_array_length(t.jogadas), 0);
  fim := coalesce(t.acertou, false) or n >= 6;
  return jsonb_build_object(
    'dicas', (select coalesce(jsonb_agg(x.v order by x.i), '[]'::jsonb)
              from jsonb_array_elements(d.dicas) with ordinality as x(v, i) where fim or x.i <= n + 1),
    'totalDicas', jsonb_array_length(d.dicas),
    'jogadas', coalesce(t.jogadas, '[]'::jsonb),
    'acertou', coalesce(t.acertou, false),
    'fim', fim,
    'resposta', case when fim then d.resposta end
  );
end $$;

-- Um palpite (p_jogador null = pular). p_atributos: { timeId, posicao, idade, numero } do palpite,
-- para responder o que ele tem em comum com o jogador certo.
create or replace function public.quiz_tentar(p_comp text, p_dia date, p_jogador text, p_atributos jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d public.quiz_desafios;
  t public.quiz_tentativas;
  n int;
  certo boolean;
  jogada jsonb;
begin
  if auth.uid() is null then raise exception 'Entre com uma conta para jogar valendo ranking.'; end if;
  if p_dia not between current_date - 1 and current_date + 1 then raise exception 'Este desafio já fechou.'; end if;
  select * into d from public.quiz_desafios where competicao_id = p_comp and dia = p_dia;
  if not found then raise exception 'Não há desafio preparado para hoje.'; end if;
  insert into public.quiz_tentativas (user_id, competicao_id, dia) values (auth.uid(), p_comp, p_dia) on conflict do nothing;
  select * into t from public.quiz_tentativas where user_id = auth.uid() and competicao_id = p_comp and dia = p_dia for update;
  n := jsonb_array_length(t.jogadas);
  if t.acertou or n >= 6 then return public.quiz_estado(p_comp, p_dia); end if;

  certo := p_jogador is not null and p_jogador = d.jogador_id;
  jogada := case when p_jogador is null then jsonb_build_object('id', null)
    else jsonb_build_object(
      'id', p_jogador,
      'certo', certo,
      'time', (p_atributos ->> 'timeId') = (d.atributos ->> 'timeId'),
      'posicao', (p_atributos ->> 'posicao') = (d.atributos ->> 'posicao'),
      -- 1: o jogador certo é mais velho / tem número maior; -1: menor; 0: igual
      'idade', sign((d.atributos ->> 'idade')::int - (p_atributos ->> 'idade')::int),
      'numero', sign((d.atributos ->> 'numero')::int - (p_atributos ->> 'numero')::int))
    end;
  update public.quiz_tentativas set jogadas = jogadas || jsonb_build_array(jogada), acertou = certo
    where user_id = auth.uid() and competicao_id = p_comp and dia = p_dia;
  if certo or n + 1 >= 6 then
    insert into public.quiz_resultados (user_id, competicao_id, dia, tentativas, acertou)
    values (auth.uid(), p_comp, p_dia, n + 1, certo) on conflict do nothing;
  end if;
  return public.quiz_estado(p_comp, p_dia);
end $$;

grant execute on function public.quiz_estado(text, date) to anon, authenticated;
grant execute on function public.quiz_tentar(text, date, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- Voz da torcida: "quem vence?" antes do jogo e craque da partida depois.
--   vencedor: 'm' (mandante), 'e' (empate) ou 'v' (visitante); vale até o
--             horário de início (mesma regra do bolão).
--   craque:   id do jogador; vale depois do apito final, por 7 dias.
-- Cada pessoa vê só o próprio voto; a contagem sai pela função votos_jogo.
-- ---------------------------------------------------------------------
create or replace function public.jogo_votavel_craque(p_jogo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.registros r
    where r.colecao = 'jogos' and r.id = p_jogo and r.dados is not null
      and r.dados ->> 'status' = 'encerrado'
      and (left(r.dados ->> 'data', 16) || ':00-03:00')::timestamptz > now() - interval '7 days'
  );
$$;

create table if not exists public.votos_jogo (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  jogo_id text not null,
  tipo text not null check (tipo in ('vencedor', 'craque')),
  escolha text not null check (escolha ~ '^[A-Za-z0-9_-]{1,80}$'),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, jogo_id, tipo),
  check (tipo <> 'vencedor' or escolha in ('m', 'e', 'v'))
);
create index if not exists votos_jogo_jogo on public.votos_jogo (jogo_id);
alter table public.votos_jogo enable row level security;
drop policy if exists "ve o proprio voto" on public.votos_jogo;
create policy "ve o proprio voto" on public.votos_jogo for select using (user_id = auth.uid());
drop policy if exists "vota no periodo" on public.votos_jogo;
create policy "vota no periodo" on public.votos_jogo for insert with check (
  user_id = auth.uid() and (
    (tipo = 'vencedor' and public.jogo_aberto(jogo_id)) or
    (tipo = 'craque' and public.jogo_votavel_craque(jogo_id))));
drop policy if exists "muda o voto no periodo" on public.votos_jogo;
create policy "muda o voto no periodo" on public.votos_jogo for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid() and (
      (tipo = 'vencedor' and public.jogo_aberto(jogo_id)) or
      (tipo = 'craque' and public.jogo_votavel_craque(jogo_id))));
drop trigger if exists votos_jogo_carimbo on public.votos_jogo;
create trigger votos_jogo_carimbo before insert or update on public.votos_jogo
  for each row execute function public.carimbar();

-- Contagem dos votos de um jogo (qualquer visitante pode ver).
create or replace function public.votos_do_jogo(p_jogo text)
returns table (tipo text, escolha text, votos int)
language sql stable security definer set search_path = public as $$
  select v.tipo, v.escolha, count(*)::int
  from public.votos_jogo v where v.jogo_id = p_jogo
  group by v.tipo, v.escolha;
$$;
grant execute on function public.votos_do_jogo(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Avisos de gol (Web Push). Cada navegador que liga os avisos guarda aqui
-- o endereço de entrega e os times que segue. Ninguém lê a tabela pelo
-- site: só a Edge Function avisar-gols (com a chave de serviço).
-- ---------------------------------------------------------------------
create table if not exists public.push_inscricoes (
  -- Só os serviços de push dos navegadores (Chrome/Edge/Opera, Firefox, Safari, Windows):
  -- o servidor manda POST para este endereço, então nada de URL qualquer.
  endpoint text primary key check (
    endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
    and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  times text[] not null default '{}' check (cardinality(times) <= 200),
  atualizado_em timestamptz not null default now()
);
create index if not exists push_inscricoes_times on public.push_inscricoes using gin (times);
alter table public.push_inscricoes enable row level security;
-- (sem políticas: o site só entra pelas funções abaixo)

-- Teto de inscrições: protege a tabela (e o envio a cada gol) de cadastro em massa.
create or replace function public.inscrever_push(p_endpoint text, p_p256dh text, p_auth text, p_times text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.push_inscricoes where endpoint = p_endpoint)
     and (select count(*) from public.push_inscricoes) >= 20000 then
    raise exception 'Limite de inscrições para avisos atingido.';
  end if;
  insert into public.push_inscricoes (endpoint, p256dh, auth, times)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_times, '{}'))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, times = excluded.times, atualizado_em = now();
end $$;
create or replace function public.cancelar_push(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_inscricoes where endpoint = p_endpoint;
$$;
grant execute on function public.inscrever_push(text, text, text, text[]) to anon, authenticated;
grant execute on function public.cancelar_push(text) to anon, authenticated;
