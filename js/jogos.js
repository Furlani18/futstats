const LABELS_STATUS_JOGO = { agendado: 'Agendado', ao_vivo: 'Ao vivo', encerrado: 'Encerrado', adiado: 'Adiado' };
const FASES_FILTRO = ['grupos', 'r32', 'r16', 'qf', 'sf', 'terceiro', 'final'];
const TIPOS_GOL = { normal: 'Gol', penalti: 'Pênalti', contra: 'Gol contra' };
const POSICOES_JOGO = [['Goleiro', 'GOL'], ['Defensor', 'DEF'], ['Meio-campo', 'MEI'], ['Meia ofensivo', 'MOF'], ['Atacante', 'ATA']];
const ESTATISTICAS_JOGO = [
  ['posse', 'Posse de bola (%)', 100], ['finalizacoes', 'Finalizações'], ['noAlvo', 'No alvo'],
  ['escanteios', 'Escanteios'], ['faltas', 'Faltas'], ['impedimentos', 'Impedimentos'], ['defesas', 'Defesas do goleiro'],
];
// Formações (sem o goleiro): linhas da defesa ao ataque. "Meia ofensivo" é a linha de trás dos atacantes;
// duas linhas de "Meio-campo" seguidas são o volante e os meias (ex.: o losango 4-1-2-1-2).
const FORMACOES = (() => {
  const D = n => ['Defensor', n], M = n => ['Meio-campo', n], MO = n => ['Meia ofensivo', n], A = n => ['Atacante', n];
  return {
    '4-3-3': [D(4), M(3), A(3)],
    '4-4-2': [D(4), M(4), A(2)],
    '4-2-3-1': [D(4), M(2), MO(3), A(1)],
    '4-1-4-1': [D(4), M(1), MO(4), A(1)],
    '4-3-1-2': [D(4), M(3), MO(1), A(2)],
    '4-4-1-1': [D(4), M(4), MO(1), A(1)],
    '4-3-2-1': [D(4), M(3), MO(2), A(1)],
    '4-2-2-2': [D(4), M(2), MO(2), A(2)],
    '4-1-2-1-2': [D(4), M(1), M(2), MO(1), A(2)],
    '4-1-3-2': [D(4), M(1), M(3), A(2)],
    '4-1-2-3': [D(4), M(1), M(2), A(3)],
    '4-5-1': [D(4), M(5), A(1)],
    '4-2-4': [D(4), M(2), A(4)],
    '3-5-2': [D(3), M(5), A(2)],
    '3-4-3': [D(3), M(4), A(3)],
    '3-4-2-1': [D(3), M(4), MO(2), A(1)],
    '3-4-1-2': [D(3), M(4), MO(1), A(2)],
    '3-5-1-1': [D(3), M(5), MO(1), A(1)],
    '3-1-4-2': [D(3), M(1), M(4), A(2)],
    '5-3-2': [D(5), M(3), A(2)],
    '5-4-1': [D(5), M(4), A(1)],
    '5-2-3': [D(5), M(2), A(3)],
    '5-2-1-2': [D(5), M(2), MO(1), A(2)],
  };
})();
// Apelidos que aparecem no menu.
const APELIDOS_FORMACAO = {
  '4-1-2-1-2': 'losango', '4-3-2-1': 'árvore de Natal', '4-2-2-2': 'quadrado', '4-1-2-3': '4-3-3 com volante',
  '4-2-4': 'ofensivo', '3-4-2-1': 'dois meias', '5-2-3': 'com alas', '4-4-1-1': 'segundo atacante',
};
const TIPOS_CARTAO = { amarelo: 'Amarelo', segundo_amarelo: '2º amarelo', vermelho: 'Vermelho direto' };

AdminUI.registrar('jogos', () => {
  DB.MataMata.sincronizar();
  const comp = DB.Contexto.get();
  const ehCopa = comp.tipo === 'copa_mundo';
  // Fases em que se cadastra jogo à mão (na Copa o mata-mata nasce sozinho).
  const FASES_NOVO = {
    copa_mundo: ['grupos'], liga: ['liga'], champions: ['liga', ...(comp.fases || [])],
    grupos_mata: ['grupos', ...(comp.fases || [])], mata_mata: [...(comp.fases || [])],
  }[comp.tipo];
  const rodadasDaFase = fase => {
    if (fase === 'grupos') return ehCopa ? 3 : 6;
    if (fase === 'liga') return comp.tipo === 'champions' ? (comp.rodadasLiga || 8) : (DB.Times.all().length - 1) * 2;
    return 0;
  };
  const idaEVolta = fase => !['liga', 'grupos'].includes(fase) && !(comp.jogoUnico || []).includes(fase);

  document.getElementById('titulo-jogos').textContent = `Jogos · ${comp.curto} ${comp.temporada}`;

  const esc = DB.Util.escapar;
  const esc_ = esc; // nome alternativo onde `esc` é a escalação
  const filtroFase = document.getElementById('filtro-fase');
  const filtroGrupo = document.getElementById('filtro-grupo');
  const filtroStatus = document.getElementById('filtro-status');

  filtroFase.innerHTML = '<option value="">Todas as fases</option>' +
    (ehCopa ? FASES_FILTRO : FASES_NOVO).map(f => `<option value="${f}">${DB.Util.faseLabel(f)}</option>`).join('');
  filtroFase.hidden = !ehCopa && FASES_NOVO.length < 2;
  filtroGrupo.innerHTML = '<option value="">Todos os grupos</option>' +
    DB.Grupos.letras.map(l => `<option value="${l}">Grupo ${l}</option>`).join('');
  filtroGrupo.hidden = !DB.Grupos.letras.length;

  // Botões e dica conforme o formato do campeonato.
  document.getElementById('btn-importar').hidden = !ehCopa;
  document.getElementById('btn-sincronizar').hidden = !ehCopa;
  const podeGerar = comp.tipo === 'liga' || comp.tipo === 'grupos_mata';
  document.getElementById('btn-gerar').hidden = !podeGerar;
  if (!ehCopa) {
    document.getElementById('dica-jogos').innerHTML = {
      liga: 'Use <strong>Gerar rodadas</strong> para criar o turno e o returno completos (datas semanais aproximadas, editáveis) ou cadastre jogo a jogo em <strong>+ Novo jogo</strong>. Depois, lance placar, gols, assistências, cartões e escalações em <strong>Editar</strong>.',
      champions: 'Cadastre os 8 jogos de cada clube na fase de liga (sorteio da UEFA) e, depois, os confrontos do mata-mata com <strong>ida</strong> e <strong>volta</strong> — o agregado é calculado sozinho.',
      grupos_mata: 'Use <strong>Gerar rodadas</strong> para criar os 6 jogos de cada grupo; o mata-mata (ida e volta) você cadastra em <strong>+ Novo jogo</strong> conforme o sorteio.',
      mata_mata: 'Cadastre cada confronto com o jogo de <strong>ida</strong> e o de <strong>volta</strong>; o agregado e o classificado são calculados sozinhos.',
    }[comp.tipo];
  }

  function nomeTime(id) {
    const t = DB.Times.get(id);
    return t ? t.nome : '—';
  }

  // ---------- Filtro de rodada (liga e fase de grupos) ----------
  const filtroRodada = document.getElementById('filtro-rodada');
  const boxRodada = document.getElementById('filtro-rodada-box');
  const temRodada = j => j.rodada && (j.fase === 'liga' || j.fase === 'grupos');
  let rodadaEscolhida = null;   // null = ainda não escolhida: abre na rodada em andamento

  function montarRodadas() {
    const todos = DB.Jogos.all().filter(temRodada);
    const rodadas = [...new Set(todos.map(j => j.rodada))].sort((a, b) => a - b);
    boxRodada.hidden = !rodadas.length;
    if (!rodadas.length) { rodadaEscolhida = ''; filtroRodada.innerHTML = ''; return; }
    if (rodadaEscolhida === null) {
      // Primeira rodada com jogo não encerrado; tudo encerrado (ou já no mata-mata): todas.
      const pendente = todos.filter(j => j.status !== 'encerrado').sort((a, b) => a.rodada - b.rodada)[0];
      rodadaEscolhida = pendente ? String(pendente.rodada) : '';
    }
    if (rodadaEscolhida && !rodadas.includes(Number(rodadaEscolhida))) rodadaEscolhida = '';
    filtroRodada.innerHTML = '<option value="">Todas as rodadas</option>' + rodadas.map(r => {
      const daRodada = todos.filter(j => j.rodada === r);
      const feitos = daRodada.filter(j => j.status === 'encerrado').length;
      return `<option value="${r}" ${String(r) === rodadaEscolhida ? 'selected' : ''}>${r}ª rodada · ${feitos}/${daRodada.length}${feitos === daRodada.length ? ' ✓' : ''}</option>`;
    }).join('');
    filtroRodada.value = rodadaEscolhida;
    const i = filtroRodada.selectedIndex;
    document.getElementById('rodada-ant').disabled = i <= 1;
    document.getElementById('rodada-prox').disabled = i === 0 || i >= filtroRodada.options.length - 1;
  }

  function cabecalhoRodada(r, jogos) {
    const feitos = jogos.filter(j => j.status === 'encerrado').length;
    return `<tr class="linha-rodada"><td colspan="7">${r ? `${r}ª rodada` : 'Outros jogos'}<span>${feitos}/${jogos.length} encerrados</span></td></tr>`;
  }

  function renderTabela() {
    montarRodadas();
    let jogos = DB.Jogos.all();
    if (filtroFase.value) jogos = jogos.filter(j => j.fase === filtroFase.value);
    if (filtroGrupo.value) jogos = jogos.filter(j => j.grupo === filtroGrupo.value);
    if (filtroStatus.value) jogos = jogos.filter(j => j.status === filtroStatus.value);
    if (rodadaEscolhida) jogos = jogos.filter(j => temRodada(j) && j.rodada === Number(rodadaEscolhida));
    // Em ordem de rodada (jogos adiados ficam na sua rodada) e, dentro dela, de data.
    const ordemRodada = j => (temRodada(j) ? j.rodada : 999);
    jogos = jogos.sort((a, b) => ordemRodada(a) - ordemRodada(b) || new Date(a.data) - new Date(b.data));

    let html = '';
    if (!jogos.length) html = linhaVazia();
    else if (rodadaEscolhida || boxRodada.hidden) html = jogos.map(linha).join('');
    else {
      // "Todas as rodadas": separa a tabela com um cabeçalho por rodada.
      const grupos = new Map();
      jogos.forEach(j => { const r = temRodada(j) ? j.rodada : 0; if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(j); });
      grupos.forEach((lista, r) => { html += cabecalhoRodada(r, lista) + lista.map(linha).join(''); });
    }
    document.getElementById('tbody-jogos').innerHTML = html;
    document.querySelectorAll('[data-editar]').forEach(btn => btn.addEventListener('click', () => abrirFormulario(btn.dataset.editar)));
    document.querySelectorAll('[data-excluir]').forEach(btn => btn.addEventListener('click', () => excluir(btn.dataset.excluir)));
  }

  function linha(jogo) {
    const placar = UI.temPlacar(jogo) ? `${jogo.golsMandante} : ${jogo.golsVisitante}` : '—';
    const lances = (jogo.gols || []).length + (jogo.cartoes || []).length;
    return `<tr>
      <td>${DB.Util.formatarDataHora(jogo.data)}</td>
      <td>${UI.rotuloJogo(jogo)}</td>
      <td>${esc(nomeTime(jogo.mandanteId))} x ${esc(nomeTime(jogo.visitanteId))}</td>
      <td>${placar}</td>
      <td>${lances ? `${(jogo.gols || []).length} ${UI.icone('bola')} · ${(jogo.cartoes || []).length} <span class="card-icon" title="Cartões"></span>` : '—'}</td>
      <td>${AdminUI.badge(jogo.status, LABELS_STATUS_JOGO)}</td>
      <td class="row-actions">
        <button class="btn btn-ghost btn-sm" data-editar="${jogo.id}">Editar</button>
        ${!ehCopa || jogo.fase === 'grupos' ? `<button class="btn btn-danger btn-sm" data-excluir="${jogo.id}">Excluir</button>` : ''}
      </td>
    </tr>`;
  }

  function linhaVazia() {
    const vazio = !DB.Jogos.all().length;
    return `<tr><td colspan="7" style="text-align:center;color:var(--text-dim);padding:24px;">
      ${vazio ? `Nenhum jogo cadastrado ainda. Use <strong>+ Novo jogo</strong>${ehCopa ? ' ou <strong>Importar calendário oficial</strong>' : document.getElementById('btn-gerar').hidden ? '' : ' ou <strong>Gerar rodadas</strong>'}.` : 'Nenhum jogo encontrado com esses filtros.'}
    </td></tr>`;
  }

  // ---------- Formulário (novo jogo / edição) ----------

  // Elenco do time na data do jogo (campo "Data e hora" do formulário). Quem já está no jogo
  // (`manter`) aparece mesmo fora dessa data, para não sumir de uma escalação já salva.
  function dataDoFormulario() {
    return ((document.querySelector('input[name="data"]') || {}).value || '').slice(0, 10);
  }
  // (Cópias com o número que cada um usava naquele dia.)
  function elencoNaData(timeId, manter = []) {
    const dia = dataDoFormulario();
    return DB.Jogadores.all().filter(j => j.timeId === timeId && (DB.Jogadores.naData(j, dia) || manter.includes(j.id)))
      .map(j => DB.Jogadores.naDataComNumero(j, dia));
  }
  const jogadorNaData = id => DB.Jogadores.naDataComNumero(DB.Jogadores.get(id), dataDoFormulario());

  function opcoesJogadores(timeId, selecionado, vazioLabel, manter = []) {
    const elenco = elencoNaData(timeId, [selecionado, ...manter])
      .sort((a, b) => (a.numero ?? 99) - (b.numero ?? 99) || a.nome.localeCompare(b.nome));
    return `<option value="">${vazioLabel}</option>` + elenco.map(j =>
      `<option value="${j.id}" ${j.id === selecionado ? 'selected' : ''}>${j.numero != null ? `${j.numero} · ` : ''}${esc(j.nome)}</option>`).join('');
  }

  function abrirFormulario(id) {
    const existente = id ? DB.Jogos.get(id) : null;
    const novo = !existente;
    const eliminatoria = existente && !['grupos', 'liga'].includes(existente.fase);
    const estado = {
      mandanteId: existente ? existente.mandanteId : '',
      visitanteId: existente ? existente.visitanteId : '',
      gols: existente ? (existente.gols || []).map(g => ({ ...g })) : [],
      cartoes: existente ? (existente.cartoes || []).map(c => ({ ...c })) : [],
      escalacoes: existente ? JSON.parse(JSON.stringify(existente.escalacoes || {})) : {},
      notas: existente ? { ...(existente.notas || {}) } : {},
    };
    // Editor de escalação: vagas de cada time e o que está selecionado no painel.
    const editor = {};
    const ui = { aba: null, vaga: null, sel: null, sub: null, msg: '', colar: false, filtro: '', ultimoMin: '' };
    const SIGLA = Object.fromEntries(POSICOES_JOGO);

    const opcoesStatus = Object.entries(LABELS_STATUS_JOGO).map(([v, l]) =>
      `<option value="${v}" ${(existente ? existente.status : 'agendado') === v ? 'selected' : ''}>${l}</option>`).join('');

    const camposNovo = novo ? `
      <div class="field-row">
        <div class="field" id="campo-fase" ${FASES_NOVO.length < 2 ? 'hidden' : ''}><label>Fase</label>
          <select name="fase" id="f-fase">${FASES_NOVO.map(f => `<option value="${f}">${DB.Util.faseLabel(f)}</option>`).join('')}</select></div>
        <div class="field" id="campo-grupo"><label>Grupo</label>
          <select name="grupo" id="f-grupo">${DB.Grupos.letras.map(l => `<option value="${l}">Grupo ${l}</option>`).join('')}</select></div>
        <div class="field" id="campo-rodada"><label>Rodada</label><select name="rodada" id="f-rodada"></select></div>
        <div class="field" id="campo-perna"><label>Jogo</label>
          <select name="perna" id="f-perna"><option value="1">Ida</option><option value="2">Volta</option></select></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Mandante</label><select name="mandanteId" id="f-mandante" required></select></div>
        <div class="field"><label>Visitante</label><select name="visitanteId" id="f-visitante" required></select></div>
      </div>` : '';

    const totalRodadasEdicao = !novo ? rodadasDaFase(existente.fase) : 0;
    const camposEdicao = totalRodadasEdicao ? `
      <div class="field-row">
        <div class="field"><label>Rodada</label>
          <select name="rodada" id="f-rodada-editar" required>
            ${Array.from({ length: totalRodadasEdicao }, (_, i) => i + 1).map(r =>
              `<option value="${r}" ${r === existente.rodada ? 'selected' : ''}>${r}ª rodada</option>`).join('')}
          </select>
        </div>
      </div>` : '';

    const titulo = novo
      ? `Novo jogo — ${comp.curto}`
      : `${nomeTime(existente.mandanteId)} x ${nomeTime(existente.visitanteId)} — ${UI.rotuloJogo(existente)}`;

    AdminUI.abrirModal({
      titulo,
      largo: true,
      corpoHtml: `
        ${camposNovo}
        ${camposEdicao}
        <div class="field-row">
          <div class="field"><label>Data e hora (Brasília)</label><input type="datetime-local" name="data" value="${existente ? existente.data.slice(0, 16) : `${comp.inicio || '2026-06-11'}T16:00`}" required></div>
          <div class="field"><label>Estádio / cidade</label><input type="text" name="local" value="${esc(existente ? existente.local : '')}" placeholder="Ex.: MetLife Stadium, Nova York/Nova Jersey" required></div>
          <div class="field"><label>Status</label><select name="status" id="f-status" required>${opcoesStatus}</select></div>
        </div>
        <div class="field-row">
          <div class="field"><label id="rot-gm">Gols mandante</label><input type="number" name="golsMandante" id="f-gm" min="0" value="${existente?.golsMandante ?? ''}"></div>
          <div class="field"><label id="rot-gv">Gols visitante</label><input type="number" name="golsVisitante" id="f-gv" min="0" value="${existente?.golsVisitante ?? ''}"></div>
          ${eliminatoria ? `
          <div class="field"><label>Pênaltis mandante</label><input type="number" name="penaltisMandante" min="0" value="${existente.penaltisMandante ?? ''}"></div>
          <div class="field"><label>Pênaltis visitante</label><input type="number" name="penaltisVisitante" min="0" value="${existente.penaltisVisitante ?? ''}"></div>
          <div class="field"><label>Prorrogação</label>
            <select name="prorrogacao"><option value="">Não (90 min)</option><option value="1" ${existente.prorrogacao ? 'selected' : ''}>Sim (120 min)</option></select></div>` : ''}
        </div>
        <div class="field">
          <label for="f-video">${UI.icone('play')} Melhores momentos (link do YouTube)</label>
          <input type="url" name="video" id="f-video" value="${esc(existente?.video || '')}" placeholder="https://www.youtube.com/watch?v=…" inputmode="url">
          <small class="field-hint">Opcional. Aparece na página do jogo. Em cada gol, preencha <b>No vídeo</b> (ex.: 1:42) para quem assiste pular direto para o lance.</small>
        </div>

        <div class="lances-box">
          <div class="lances-head">
            <span>${UI.icone('bola')} Gols e assistências <span class="lances-hint" id="hint-gols"></span></span>
            <span class="acoes">
              <button type="button" class="btn btn-ghost btn-sm" data-add-gol="m">+ Gol mandante</button>
              <button type="button" class="btn btn-ghost btn-sm" data-add-gol="v">+ Gol visitante</button>
            </span>
          </div>
          <div class="lances-lista" id="lista-gols"></div>
        </div>

        <div class="lances-box">
          <div class="lances-head">
            <span><span class="card-icon"></span> Cartões</span>
            <span class="acoes">
              <button type="button" class="btn btn-ghost btn-sm" data-add-cartao="m">+ Cartão mandante</button>
              <button type="button" class="btn btn-ghost btn-sm" data-add-cartao="v">+ Cartão visitante</button>
            </span>
          </div>
          <div class="lances-lista" id="lista-cartoes"></div>
        </div>
        <details class="lances-box" id="box-escalacoes" ${Object.keys(existente?.escalacoes || {}).length ? 'open' : ''}>
          <summary class="lances-head" style="cursor:pointer;">
            <span>${UI.icone('camisa')} Escalações e substituições <span class="lances-hint">(opcional — gera minutos jogados, prêmios e o campinho)</span></span>
          </summary>
          <div class="esc-editor" id="escalacoes"></div>
        </details>
        <details class="lances-box" id="box-estatisticas" ${Object.keys(existente?.estatisticas || {}).length ? 'open' : ''}>
          <summary class="lances-head" style="cursor:pointer;">
            <span>${UI.icone('estatisticas')} Estatísticas da partida <span class="lances-hint">(opcional — aparecem em barras na página do jogo)</span></span>
          </summary>
          <div class="est-form">
            <div class="est-form-linha cab"><span></span><span id="est-rot-m">Mandante</span><span id="est-rot-v">Visitante</span></div>
            ${ESTATISTICAS_JOGO.map(([chave, rotulo, max]) => {
              const par = (existente?.estatisticas || {})[chave] || ['', ''];
              return `<div class="est-form-linha"><span>${rotulo}</span>
                <input type="number" min="0" ${max ? `max="${max}"` : ''} name="est_${chave}_m" data-est="${chave}" data-lado="0" value="${par[0] ?? ''}">
                <input type="number" min="0" ${max ? `max="${max}"` : ''} name="est_${chave}_v" data-est="${chave}" data-lado="1" value="${par[1] ?? ''}"></div>`;
            }).join('')}
          </div>
        </details>
        <details class="lances-box" id="box-notas">
          <summary class="lances-head" style="cursor:pointer;">
            <span>${UI.icone('estrela')} Notas dos jogadores <span class="lances-hint">(opcional — em branco usa a nota automática, mostrada em cinza)</span></span>
          </summary>
          <div class="notas-grid" id="notas-jogadores"></div>
        </details>
        <div class="field-error" id="erro-jogo" style="display:none;"></div>
      `,
      aoSalvar(dados) {
        const erro = validar(dados);
        const caixa = document.getElementById('erro-jogo');
        if (erro) {
          caixa.textContent = erro;
          caixa.style.display = 'block';
          caixa.scrollIntoView({ block: 'nearest' });
          return;
        }
        salvar(dados);
        AdminUI.fecharModal();
        renderTabela();
      },
    });

    const fGm = document.getElementById('f-gm');
    const fGv = document.getElementById('f-gv');

    // ----- Seleção de times (só para jogo novo) -----
    if (novo) {
      const fGrupo = document.getElementById('f-grupo');
      const fFase = document.getElementById('f-fase');
      const fRodada = document.getElementById('f-rodada');
      const fM = document.getElementById('f-mandante');
      const fV = document.getElementById('f-visitante');
      const ajustarFase = () => {
        const fase = fFase.value;
        document.getElementById('campo-grupo').hidden = fase !== 'grupos';
        const n = rodadasDaFase(fase);
        document.getElementById('campo-rodada').hidden = !n;
        fRodada.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}ª rodada</option>`).join('');
        document.getElementById('campo-perna').hidden = !idaEVolta(fase);
        preencherTimes();
      };
      const preencherTimes = () => {
        const times = (fFase.value === 'grupos' ? DB.Grupos.times(fGrupo.value) : DB.Times.all())
          .slice().sort((a, b) => (fFase.value === 'grupos' ? 0 : a.nome.localeCompare(b.nome)));
        const opts = times.map(t => `<option value="${t.id}">${esc(t.nome)}</option>`).join('');
        fM.innerHTML = opts;
        fV.innerHTML = opts;
        fV.selectedIndex = Math.min(1, times.length - 1);
        trocarTimes();
      };
      const trocarTimes = () => {
        const mudou = estado.mandanteId !== fM.value || estado.visitanteId !== fV.value;
        estado.mandanteId = fM.value;
        estado.visitanteId = fV.value;
        // Lances de outro confronto não fazem sentido: começa do zero.
        if (mudou) { estado.gols = []; estado.cartoes = []; estado.escalacoes = {}; estado.notas = {}; Object.keys(editor).forEach(k => delete editor[k]); }
        // Clube: sugere o estádio do mandante (se o campo ainda não foi digitado à mão).
        const campoLocal = document.querySelector('input[name="local"]');
        const mandante = DB.Times.get(fM.value);
        if (campoLocal && mandante && mandante.estadio && (!campoLocal.value || campoLocal.dataset.auto)) {
          campoLocal.value = mandante.estadio;
          campoLocal.dataset.auto = '1';
        }
        atualizarRotulos();
        renderLances();
      };
      fGrupo.addEventListener('change', preencherTimes);
      fFase.addEventListener('change', ajustarFase);
      fM.addEventListener('change', trocarTimes);
      fV.addEventListener('change', trocarTimes);
      document.querySelector('input[name="local"]').addEventListener('input', e => delete e.target.dataset.auto);
      ajustarFase();
    }

    function atualizarRotulos() {
      document.getElementById('rot-gm').textContent = `Gols ${nomeTime(estado.mandanteId)}`;
      document.getElementById('rot-gv').textContent = `Gols ${nomeTime(estado.visitanteId)}`;
      document.getElementById('est-rot-m').textContent = nomeTime(estado.mandanteId);
      document.getElementById('est-rot-v').textContent = nomeTime(estado.visitanteId);
      document.querySelectorAll('[data-add-gol="m"]').forEach(b => { b.textContent = `+ Gol ${nomeTime(estado.mandanteId)}`; });
      document.querySelectorAll('[data-add-gol="v"]').forEach(b => { b.textContent = `+ Gol ${nomeTime(estado.visitanteId)}`; });
      document.querySelectorAll('[data-add-cartao="m"]').forEach(b => { b.textContent = `+ Cartão ${nomeTime(estado.mandanteId)}`; });
      document.querySelectorAll('[data-add-cartao="v"]').forEach(b => { b.textContent = `+ Cartão ${nomeTime(estado.visitanteId)}`; });
    }

    const adversario = timeId => (timeId === estado.mandanteId ? estado.visitanteId : estado.mandanteId);
    const opcaoTime = (sel) => [estado.mandanteId, estado.visitanteId].map(tid =>
      `<option value="${tid}" ${tid === sel ? 'selected' : ''}>${esc(nomeTime(tid))}</option>`).join('');

    // Jogadores do lance: com escalação, "Em campo" (titulares e quem entrou) vem antes do resto do elenco.
    function opcoesJogo(timeId, selecionado, vazioLabel) {
      const esc = estado.escalacoes[timeId];
      const emCampo = esc ? [...esc.titulares, ...esc.substituicoes.map(s => s.entraId).filter(Boolean)] : [];
      if (!emCampo.length) return opcoesJogadores(timeId, selecionado, vazioLabel, usadosNoJogo());
      const elenco = elencoNaData(timeId, [selecionado, ...usadosNoJogo()])
        .sort((a, b) => (a.numero ?? 99) - (b.numero ?? 99) || a.nome.localeCompare(b.nome));
      const op = j => `<option value="${j.id}" ${j.id === selecionado ? 'selected' : ''}>${j.numero != null ? `${j.numero} · ` : ''}${esc_(j.nome)}</option>`;
      return `<option value="">${vazioLabel}</option><optgroup label="Em campo">${elenco.filter(j => emCampo.includes(j.id)).map(op).join('')}</optgroup>
        <optgroup label="Resto do elenco">${elenco.filter(j => !emCampo.includes(j.id)).map(op).join('')}</optgroup>`;
    }

    function linhaGol(g, i) {
      // Gol contra: autor é do time adversário ao que recebe o gol.
      const timeAutor = g.tipo === 'contra' ? adversario(g.timeId) : g.timeId;
      return `<div class="lance" data-i="${i}">
        <select data-campo="timeId" title="Gol a favor de">${opcaoTime(g.timeId)}</select>
        <select data-campo="tipo">${Object.entries(TIPOS_GOL).map(([v, l]) => `<option value="${v}" ${g.tipo === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select data-campo="jogadorId" title="Autor">${opcoesJogo(timeAutor, g.jogadorId, 'Autor do gol…')}</select>
        <select data-campo="assistenciaId" title="Assistência" ${g.tipo === 'contra' ? 'disabled' : ''}>${opcoesJogo(g.timeId, g.assistenciaId, 'Sem assistência')}</select>
        <input data-campo="minuto" value="${esc(g.minuto || '')}" placeholder="Minuto" title="Minuto do lance (ex.: 67 ou 90+2)">
        <input data-campo="video" value="${esc(g.video || '')}" placeholder="No vídeo" title="Quando o gol aparece nos melhores momentos (ex.: 1:42). Opcional.">
        <button type="button" class="btn btn-icon btn-sm" data-remover title="Remover" aria-label="Remover">${UI.icone('fechar')}</button>
      </div>`;
    }

    function linhaCartao(c, i) {
      return `<div class="lance cartao" data-i="${i}">
        <select data-campo="timeId">${opcaoTime(c.timeId)}</select>
        <select data-campo="tipo">${Object.entries(TIPOS_CARTAO).map(([v, l]) => `<option value="${v}" ${c.tipo === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select data-campo="jogadorId">${opcoesJogo(c.timeId, c.jogadorId, 'Jogador…')}</select>
        <input data-campo="minuto" value="${esc(c.minuto || '')}" placeholder="Minuto" title="Minuto do lance (ex.: 67 ou 90+2)">
        <button type="button" class="btn btn-icon btn-sm" data-remover title="Remover" aria-label="Remover">${UI.icone('fechar')}</button>
      </div>`;
    }

    function contarGols() {
      return {
        m: estado.gols.filter(g => g.timeId === estado.mandanteId).length,
        v: estado.gols.filter(g => g.timeId === estado.visitanteId).length,
      };
    }

    // O placar nunca fica menor que o número de gols lançados.
    function ajustarPlacar() {
      const { m, v } = contarGols();
      if (m > Number(fGm.value || 0)) fGm.value = m;
      if (v > Number(fGv.value || 0)) fGv.value = v;
      const hint = document.getElementById('hint-gols');
      const total = Number(fGm.value || 0) + Number(fGv.value || 0);
      hint.textContent = total ? `· ${m + v} de ${total} gols com autor` : '';
    }

    function ligarLista(containerId, lista, render, aoMudarCampo) {
      const box = document.getElementById(containerId);
      box.innerHTML = lista.length ? lista.map(render).join('') : '<div class="lances-vazio">Nenhum lance.</div>';
      box.querySelectorAll('.lance').forEach(el => {
        const item = lista[Number(el.dataset.i)];
        el.querySelectorAll('[data-campo]').forEach(campo => {
          campo.addEventListener('change', () => {
            item[campo.dataset.campo] = campo.value || null;
            if (aoMudarCampo(campo.dataset.campo, item)) renderLances();
            else { ajustarPlacar(); renderEscalacoes(); }   // avisos da escalação dependem dos lances
          });
        });
        el.querySelector('[data-remover]').addEventListener('click', () => {
          lista.splice(Number(el.dataset.i), 1);
          renderLances();
        });
      });
    }

    function renderLances() {
      renderListas();
      renderEscalacoes();
    }

    // Todos os jogadores já citados neste jogo (escalação, gols e cartões).
    function usadosNoJogo() {
      const ids = [];
      Object.values(estado.escalacoes).forEach(e => {
        ids.push(...(e.titulares || []), ...(e.ordem || []));
        (e.substituicoes || []).forEach(s => ids.push(s.saiId, s.entraId));
      });
      estado.gols.forEach(g => ids.push(g.jogadorId, g.assistenciaId));
      estado.cartoes.forEach(c => ids.push(c.jogadorId));
      return ids.filter(Boolean);
    }
    // Mudou a data: o elenco disponível pode ser outro (transferências).
    document.querySelector('input[name="data"]').addEventListener('change', () => { if (estado.mandanteId && estado.visitanteId) renderLances(); });

    function renderListas() {
      ligarLista('lista-gols', estado.gols, linhaGol, (campo, g) => {
        if (campo === 'timeId' || campo === 'tipo') {
          // Mudou o time ou virou gol contra: o autor/assistente anterior pode não valer mais.
          g.jogadorId = null;
          g.assistenciaId = null;
          return true;
        }
        if (campo === 'jogadorId' && g.assistenciaId === g.jogadorId) g.assistenciaId = null;
        return false;
      });
      ligarLista('lista-cartoes', estado.cartoes, linhaCartao, (campo, c) => {
        if (campo === 'timeId') { c.jogadorId = null; return true; }
        return false;
      });
      ajustarPlacar();
    }

    const uid = () => `l_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    document.querySelectorAll('[data-add-gol]').forEach(btn => btn.addEventListener('click', () => {
      if (!estado.mandanteId || !estado.visitanteId) return;
      const timeId = btn.dataset.addGol === 'm' ? estado.mandanteId : estado.visitanteId;
      estado.gols.push({ id: uid(), timeId, jogadorId: null, assistenciaId: null, minuto: '', tipo: 'normal' });
      if (document.getElementById('f-status').value === 'agendado') document.getElementById('f-status').value = 'ao_vivo';
      renderLances();
    }));
    document.querySelectorAll('[data-add-cartao]').forEach(btn => btn.addEventListener('click', () => {
      if (!estado.mandanteId || !estado.visitanteId) return;
      const timeId = btn.dataset.addCartao === 'm' ? estado.mandanteId : estado.visitanteId;
      estado.cartoes.push({ id: uid(), timeId, jogadorId: null, minuto: '', tipo: 'amarelo' });
      renderLances();
    }));
    fGm.addEventListener('input', ajustarPlacar);
    fGv.addEventListener('input', ajustarPlacar);

    // ----- Escalações: formação, campinho clicável, trocas e avisos -----
    // Formato salvo (compatível com o antigo): { titulares, substituicoes, posicoes?, formacao?, ordem?, capitaoId? }.
    // `ordem` guarda quem está em cada vaga da formação; `posicoes`, só quem jogou fora da posição do cadastro.
    function escalacaoDe(timeId) {
      return estado.escalacoes[timeId] || (estado.escalacoes[timeId] = { titulares: [], substituicoes: [] });
    }

    function elencoOrdenado(timeId) {
      const ordem = { Goleiro: 0, Defensor: 1, 'Meio-campo': 2, 'Meia ofensivo': 2, Atacante: 3 };
      return elencoNaData(timeId, usadosNoJogo())
        .sort((a, b) => (ordem[a.posicao] ?? 9) - (ordem[b.posicao] ?? 9) || (a.numero ?? 99) - (b.numero ?? 99));
    }

    function minutoInt(m) { const n = parseInt(String(m || '').split('+')[0], 10); return Number.isFinite(n) ? n : null; }
    function normalizar(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }

    // Vaga aceita o jogador? Exata primeiro; meio-campo e meia ofensivo se cobrem; goleiro só no gol.
    function cabe(jogador, pos, exata = false) {
      const p = jogador.posicao;
      if (pos === 'Goleiro' || p === 'Goleiro') return p === pos;
      if (p === pos) return true;
      if (exata) return false;
      return (pos === 'Meia ofensivo' && p === 'Meio-campo') || (pos === 'Meio-campo' && p === 'Meia ofensivo');
    }

    function linhasDe(formacao) {
      if (FORMACOES[formacao]) return [['Goleiro', 1], ...FORMACOES[formacao]];
      // Formação montada a partir das posições (escalações antigas): "4-2-3-1" etc.
      const partes = String(formacao).split('|');
      return partes.length > 1 ? JSON.parse(partes[1]) : [['Goleiro', 1], ...FORMACOES['4-3-3']];
    }
    function vagasDe(linhas) { return linhas.flatMap(([pos, n]) => Array.from({ length: n }, () => pos)); }
    function nomeFormacao(f) { return FORMACOES[f] ? f : String(f).split('|')[0]; }

    function iniciarEditor(timeId) {
      const esc = escalacaoDe(timeId);
      const posNoJogo = id => (esc.posicoes || {})[id] || (DB.Jogadores.get(id) || {}).posicao;
      let formacao = esc.formacao;
      if (!formacao || !(FORMACOES[formacao] || String(formacao).includes('|'))) {
        if (esc.titulares.length) {
          // Deduz a formação das posições de quem começou jogando.
          const conta = pos => esc.titulares.filter(id => posNoJogo(id) === pos).length;
          const linhas = [['Goleiro', Math.max(1, conta('Goleiro'))], ['Defensor', conta('Defensor')], ['Meio-campo', conta('Meio-campo')], ['Meia ofensivo', conta('Meia ofensivo')], ['Atacante', conta('Atacante')]].filter(([, n]) => n);
          const nome = linhas.slice(1).map(([, n]) => n).join('-');
          const igual = Object.entries(FORMACOES).find(([, l]) => JSON.stringify(l) === JSON.stringify(linhas.slice(1)));
          formacao = igual ? igual[0] : `${nome}|${JSON.stringify(linhas)}`;
        } else formacao = '4-3-3';
      }
      const vagas = vagasDe(linhasDe(formacao));
      let ordem = Array.isArray(esc.ordem) && esc.ordem.length === vagas.length && esc.ordem.filter(Boolean).every(id => esc.titulares.includes(id))
        ? [...esc.ordem] : vagas.map(() => null);
      editor[timeId] = { formacao, vagas, ordem };
      if (!esc.ordem || ordem.filter(Boolean).length !== esc.titulares.length) {
        editor[timeId].ordem = vagas.map(() => null);
        colocar(timeId, esc.titulares, posNoJogo);
      }
      sincronizar(timeId);
    }

    // Põe jogadores nas vagas livres: primeiro a da posição exata, depois uma compatível, depois qualquer de linha.
    function colocar(timeId, ids, posPreferida) {
      const ed = editor[timeId];
      const sobra = [];
      ids.forEach(id => {
        if (ed.ordem.includes(id)) return;
        const j = DB.Jogadores.get(id);
        if (!j) return;
        const alvo = posPreferida ? { ...j, posicao: posPreferida(id) || j.posicao } : j;
        const livre = teste => ed.vagas.findIndex((pos, i) => !ed.ordem[i] && teste(pos));
        let i = livre(pos => cabe(alvo, pos, true));
        if (i < 0) i = livre(pos => cabe(alvo, pos));
        if (i < 0 && alvo.posicao !== 'Goleiro') i = livre(pos => pos !== 'Goleiro');
        if (i < 0) i = livre(() => true);
        if (i < 0) sobra.push(id); else ed.ordem[i] = id;
      });
      return sobra;
    }

    // Leva o que está nas vagas para o formato salvo.
    function sincronizar(timeId) {
      const esc = escalacaoDe(timeId), ed = editor[timeId];
      esc.titulares = ed.ordem.filter(Boolean);
      esc.formacao = ed.formacao;
      esc.ordem = [...ed.ordem];
      esc.linhas = linhasDe(ed.formacao).map(([pos, n]) => [pos, n]);   // desenho do campinho na página do jogo
      const posicoes = {};
      ed.ordem.forEach((id, i) => { const j = id && DB.Jogadores.get(id); if (j && j.posicao !== ed.vagas[i]) posicoes[id] = ed.vagas[i]; });
      if (Object.keys(posicoes).length) esc.posicoes = posicoes; else delete esc.posicoes;
      const emCampo = new Set([...esc.titulares, ...esc.substituicoes.map(s => s.entraId).filter(Boolean)]);
      if (esc.capitaoId && !emCampo.has(esc.capitaoId)) delete esc.capitaoId;
      if (!esc.titulares.length) { delete esc.ordem; delete esc.formacao; }
    }

    function trocarFormacao(timeId, formacao) {
      const ed = editor[timeId];
      const antes = ed.ordem.map((id, i) => [id, ed.vagas[i]]).filter(([id]) => id);
      ed.formacao = formacao;
      ed.vagas = vagasDe(linhasDe(formacao));
      ed.ordem = ed.vagas.map(() => null);
      const posAntes = Object.fromEntries(antes);
      const sobra = colocar(timeId, antes.map(([id]) => id), id => posAntes[id]);
      sincronizar(timeId);
      return sobra;
    }

    // ----- Atalhos para preencher -----
    function ultimaEscalacao(timeId) {
      const dataAtual = (document.querySelector('input[name="data"]') || {}).value || '9999';
      return DB.Jogos.todos()
        .filter(j => j.id !== (existente && existente.id) && j.data < dataAtual && ((j.escalacoes || {})[timeId]?.titulares || []).length)
        .sort((a, b) => b.data.localeCompare(a.data))[0] || null;
    }

    function repetirUltimo(timeId) {
      const jogo = ultimaEscalacao(timeId);
      if (!jogo) return 'Este time ainda não tem escalação em jogo anterior.';
      const anterior = jogo.escalacoes[timeId];
      const esc = escalacaoDe(timeId);
      Object.assign(esc, { titulares: [...anterior.titulares], posicoes: anterior.posicoes ? { ...anterior.posicoes } : undefined, formacao: anterior.formacao, ordem: anterior.ordem ? [...anterior.ordem] : undefined, capitaoId: anterior.capitaoId });
      if (!esc.posicoes) delete esc.posicoes;
      iniciarEditor(timeId);
      const adv = DB.Times.get(jogo.mandanteId === timeId ? jogo.visitanteId : jogo.mandanteId);
      return `Escalação copiada do jogo contra ${adv ? adv.nome : '?'} (${DB.Util.formatarData(jogo.data)}).`;
    }

    // Quem mais começou jogando (e mais minutos) no campeonato; sem histórico, convocação/numeração.
    function escalacaoProvavel(timeId) {
      const peso = {};
      DB.Jogos.todos().filter(j => j.status === 'encerrado' && (j.escalacoes || {})[timeId]).forEach(j => {
        Object.entries(DB.Estatisticas.minutosNoJogo(j)).forEach(([id, p]) => {
          if (p.timeId !== timeId) return;
          peso[id] = (peso[id] || 0) + (p.titular ? 1000 : 0) + p.minutos;
        });
      });
      const elenco = elencoOrdenado(timeId).filter(j => j.status !== 'lesionado' && j.status !== 'suspenso');
      const reserva = j => (j.jogosSelecao != null ? j.jogosSelecao : 99 - Math.min(99, j.numero ?? 99));
      const ranking = [...elenco].sort((a, b) => (peso[b.id] || 0) - (peso[a.id] || 0) || reserva(b) - reserva(a));
      const ed = editor[timeId];
      ed.ordem = ed.vagas.map(() => null);
      const usados = new Set();
      ed.vagas.forEach((pos, i) => {
        const escolha = ranking.find(j => !usados.has(j.id) && cabe(j, pos, true)) || ranking.find(j => !usados.has(j.id) && cabe(j, pos))
          || ranking.find(j => !usados.has(j.id) && j.posicao !== 'Goleiro' && pos !== 'Goleiro');
        if (escolha) { ed.ordem[i] = escolha.id; usados.add(escolha.id); }
      });
      escalacaoDe(timeId).substituicoes = escalacaoDe(timeId).substituicoes.filter(s => !s.saiId || ed.ordem.includes(s.saiId));
      sincronizar(timeId);
      return Object.keys(peso).length ? 'Sugestão pelos jogos anteriores (mais vezes titular e mais minutos).' : 'Sem jogos anteriores: sugestão pela convocação e numeração. Ajuste o que precisar.';
    }

    function marcarPorNumeros(timeId, texto) {
      const elenco = elencoOrdenado(timeId);
      const numeros = (texto.match(/\d+/g) || []).map(Number);
      const ids = [], faltam = [];
      numeros.forEach(n => { const j = elenco.find(x => x.numero === n); if (j) ids.push(j.id); else faltam.push(n); });
      if (!ids.length) return 'Nenhum número do elenco encontrado.';
      editor[timeId].ordem = editor[timeId].vagas.map(() => null);
      const sobra = colocar(timeId, ids);
      sincronizar(timeId);
      return [`${ids.length - sobra.length} titulares marcados.`, faltam.length ? `Sem jogador com o número ${faltam.join(', ')}.` : '', sobra.length ? `${sobra.length} não couberam na formação.` : ''].filter(Boolean).join(' ');
    }

    // Reconhece nomes colados (de uma notícia, por exemplo): "Rangel; Sánchez, Montes - Vásquez…".
    function reconhecerTexto(timeId, texto) {
      const elenco = elencoOrdenado(timeId).map(j => ({ j, n: normalizar(j.nome), partes: normalizar(j.nome).split(' ') }));
      const pedacos = texto.split(/[\n,;()]|\s[-–—]\s|\s\/\s/).map(t => normalizar(t.replace(/^\s*\d+[.)\s-]*/, '').replace(/\b(c|cap|capitao|gk)\b/gi, ''))).filter(t => t.length >= 3);
      const ids = [], naoAchei = [];
      pedacos.forEach(t => {
        const unico = lista => (lista.length === 1 ? lista[0].j : null);
        const j = unico(elenco.filter(x => x.n === t)) || unico(elenco.filter(x => x.n.includes(t)))
          || unico(elenco.filter(x => x.partes.includes(t.split(' ').pop()) && x.partes[x.partes.length - 1] === t.split(' ').pop()))
          || unico(elenco.filter(x => x.partes.includes(t.split(' ').pop())));
        if (j && !ids.includes(j.id)) ids.push(j.id); else if (!j) naoAchei.push(t);
      });
      if (!ids.length) return 'Não reconheci nenhum nome do elenco.';
      editor[timeId].ordem = editor[timeId].vagas.map(() => null);
      const sobra = colocar(timeId, ids.slice(0, 11));
      sincronizar(timeId);
      return [`${ids.slice(0, 11).length - sobra.length} jogadores reconhecidos.`, naoAchei.length ? `Não achei: ${naoAchei.slice(0, 5).join(', ')}${naoAchei.length > 5 ? '…' : ''}.` : ''].filter(Boolean).join(' ');
    }

    // ----- Regras: erros impedem salvar, avisos só alertam -----
    function problemasEscalacao(timeId) {
      const esc = estado.escalacoes[timeId];
      const erros = [], avisos = [], foraDoTime = [];
      if (!esc || (!esc.titulares.length && !esc.substituicoes.length)) return { erros, avisos, foraDoTime };
      const nome = id => (DB.Jogadores.get(id) || {}).nome || '?';
      if (esc.titulares.length > 11) erros.push(`${esc.titulares.length} titulares: o máximo é 11.`);
      else if (esc.titulares.length && esc.titulares.length < 11) avisos.push(`Só ${esc.titulares.length} de 11 titulares.`);
      if (esc.titulares.length && !esc.titulares.some(id => (esc.posicoes || {})[id] === 'Goleiro' || (DB.Jogadores.get(id) || {}).posicao === 'Goleiro' && !(esc.posicoes || {})[id])) avisos.push('Nenhum goleiro entre os titulares.');
      const limite = document.querySelector('select[name="prorrogacao"]')?.value === '1' ? 6 : 5;
      if (esc.substituicoes.length > limite) avisos.push(`${esc.substituicoes.length} trocas: o regulamento permite ${limite}${limite === 6 ? ' (com prorrogação)' : ''}.`);
      const expulsoEm = {};
      estado.cartoes.filter(c => c.timeId === timeId && c.tipo !== 'amarelo' && c.jogadorId).forEach(c => { expulsoEm[c.jogadorId] = minutoInt(c.minuto) ?? 0; });
      // Repassa as trocas em ordem de minuto: quem sai precisa estar em campo; quem entra, nunca ter jogado.
      const emCampo = new Set(esc.titulares), jogou = new Set(esc.titulares);
      [...esc.substituicoes].sort((a, b) => (minutoInt(a.minuto) ?? 999) - (minutoInt(b.minuto) ?? 999)).forEach(s => {
        if (!s.saiId || !s.entraId) { erros.push('Complete quem sai e quem entra em cada troca.'); return; }
        if (!emCampo.has(s.saiId)) erros.push(`${nome(s.saiId)} não estava em campo para sair${s.minuto ? ` aos ${s.minuto}'` : ''}.`);
        if (jogou.has(s.entraId)) erros.push(`${nome(s.entraId)} já tinha jogado e não pode entrar de novo.`);
        if (expulsoEm[s.saiId] != null && (minutoInt(s.minuto) ?? 999) >= expulsoEm[s.saiId]) erros.push(`${nome(s.saiId)} foi expulso aos ${expulsoEm[s.saiId]}' e não pode ser substituído depois.`);
        emCampo.delete(s.saiId); emCampo.add(s.entraId); jogou.add(s.entraId);
      });
      // Quem tem lance (gol, assistência, cartão) precisa ter jogado.
      if (esc.titulares.length) {
        const comLance = new Set([
          ...estado.gols.filter(g => (g.tipo === 'contra' ? adversario(g.timeId) : g.timeId) === timeId).map(g => g.jogadorId),
          ...estado.gols.filter(g => g.timeId === timeId && g.tipo !== 'contra').map(g => g.assistenciaId),
          ...estado.cartoes.filter(c => c.timeId === timeId).map(c => c.jogadorId),
        ].filter(Boolean));
        comLance.forEach(id => { if (!jogou.has(id)) foraDoTime.push(id); });
      }
      return { erros: [...new Set(erros)], avisos, foraDoTime };
    }

    // ----- Desenho -----
    function quemEntrou(esc) { return Object.fromEntries(esc.substituicoes.filter(s => s.entraId).map(s => [s.entraId, s])); }
    function quemSaiu(esc) { return Object.fromEntries(esc.substituicoes.filter(s => s.saiId).map(s => [s.saiId, s])); }

    function marcasJogador(timeId, id) {
      const esc = escalacaoDe(timeId);
      const saiu = quemSaiu(esc)[id], entrou = quemEntrou(esc)[id];
      const vermelho = estado.cartoes.some(c => c.jogadorId === id && c.tipo !== 'amarelo');
      const amarelo = !vermelho && estado.cartoes.some(c => c.jogadorId === id);
      const gols = estado.gols.filter(g => g.jogadorId === id && g.tipo !== 'contra').length;
      return [
        esc.capitaoId === id ? '<span class="mk mk-cap" title="Capitão">C</span>' : '',
        entrou ? `<span class="mk mk-entrou" title="Entrou">↑${esc_(entrou.minuto || '')}'</span>` : '',
        saiu ? `<span class="mk mk-saiu" title="Saiu">↓${esc_(saiu.minuto || '')}'</span>` : '',
        vermelho ? '<span class="mk mk-cartao vermelho" title="Expulso"></span>' : amarelo ? '<span class="mk mk-cartao" title="Amarelo"></span>' : '',
        gols ? `<span class="mk mk-gol" title="${gols} gol(s)">${UI.icone('bola')}${gols > 1 ? gols : ''}</span>` : '',
      ].join('');
    }

    // Quem está em campo depois das trocas já lançadas, e quem já jogou (não pode entrar).
    function situacaoTrocas(esc) {
      const emCampo = new Set(esc.titulares), jogou = new Set(esc.titulares);
      [...esc.substituicoes].sort((a, b) => (minutoInt(a.minuto) ?? 999) - (minutoInt(b.minuto) ?? 999)).forEach(s => {
        if (s.saiId) emCampo.delete(s.saiId);
        if (s.entraId) { emCampo.add(s.entraId); jogou.add(s.entraId); }
      });
      return { emCampo, jogou };
    }

    const MINUTOS_RAPIDOS = ['46', '60', '65', '70', '75', '80', '85', '90'];

    // Bloco de substituições: lista em ordem de minuto + "Nova troca" (sai → entra → minuto) sempre à vista.
    function blocoTrocas(timeId, elenco, limite) {
      const esc = escalacaoDe(timeId);
      const nome = id => DB.Jogadores.get(id) || null;
      const rotulo = j => (j ? `<b>${j.numero ?? ''}</b> ${esc_(UI.nomeCurto(j.nome))}` : '<i>?</i>');
      const ordenadas = esc.substituicoes.map((s, i) => [s, i])
        .sort(([a], [b]) => (minutoInt(a.minuto) ?? 999) - (minutoInt(b.minuto) ?? 999));
      const titulares = new Set(esc.titulares), entrou = quemEntrou(esc);

      const lista = ordenadas.map(([s, i]) => {
        if (s.saiId && s.entraId) {
          return `<div class="sub-linha" data-sub="${i}">
            <button type="button" class="sub-corpo" data-editar-sub title="Editar esta troca">
              <span class="sub-min">${s.minuto ? `${esc_(s.minuto)}'` : '—'}</span>
              <span class="sub-sai">↓ ${rotulo(nome(s.saiId))}</span>
              <span class="sub-entra">↑ ${rotulo(nome(s.entraId))}</span>
            </button>
            <button type="button" class="btn btn-icon btn-sm" data-remover-sub aria-label="Remover troca">${UI.icone('fechar')}</button>
          </div>`;
        }
        // Troca incompleta (de versões antigas): edição pelos menus.
        const opcoes = (l, sel, vazio) => `<option value="">${vazio}</option>` + l.map(j => `<option value="${j.id}" ${j.id === sel ? 'selected' : ''}>${j.numero ?? ''} · ${esc_(j.nome)}</option>`).join('');
        return `<div class="lance sub" data-sub="${i}">
          <select data-campo="saiId" title="Sai" aria-label="Sai">${opcoes(elenco.filter(j => titulares.has(j.id) || entrou[j.id]), s.saiId, 'Sai…')}</select>
          <select data-campo="entraId" title="Entra" aria-label="Entra">${opcoes(elenco.filter(j => !titulares.has(j.id)), s.entraId, 'Entra…')}</select>
          <input data-campo="minuto" value="${esc_(s.minuto || '')}" placeholder="Minuto" aria-label="Minuto">
          <button type="button" class="btn btn-icon btn-sm" data-remover-sub aria-label="Remover troca">${UI.icone('fechar')}</button>
        </div>`;
      }).join('');

      let nova;
      if (!esc.titulares.length) nova = '<div class="lances-vazio">Escale os titulares para lançar as trocas.</div>';
      else {
        const sub = ui.sub || { saiId: null, entraId: null, minuto: ui.ultimoMin };
        const { emCampo, jogou } = situacaoTrocas(esc);
        const sai = nome(sub.saiId);
        const posSai = sai && ((esc.posicoes || {})[sai.id] || sai.posicao);
        const ordemPos = { Goleiro: 0, Defensor: 1, 'Meio-campo': 2, 'Meia ofensivo': 2, Atacante: 3 };
        const podemSair = elenco.filter(j => emCampo.has(j.id) || j.id === sub.saiId)
          .sort((a, b) => (ordemPos[a.posicao] ?? 9) - (ordemPos[b.posicao] ?? 9));
        const podemEntrar = elenco.filter(j => !jogou.has(j.id) || j.id === sub.entraId)
          .sort((a, b) => (posSai ? Number(!cabe(a, posSai)) - Number(!cabe(b, posSai)) : 0) || (ordemPos[a.posicao] ?? 9) - (ordemPos[b.posicao] ?? 9));
        const chip = (j, attr, ativo, fraco) => `<button type="button" class="esc-chip${ativo ? ' ativa' : ''}${fraco ? ' outra-pos' : ''}" data-${attr}="${j.id}"><b>${j.numero ?? ''}</b> ${esc_(UI.nomeCurto(j.nome))} <small>${SIGLA[j.posicao] || ''}</small></button>`;
        const pronto = sub.saiId && sub.entraId;
        nova = `<div class="esc-sub${ui.sub ? ' ativa' : ''}" data-nova-troca>
          <div class="esc-sub-passo"><span class="esc-sub-rot sai">↓ Sai</span>
            <div class="esc-sub-lista">${podemSair.map(j => chip(j, 'sai', sub.saiId === j.id)).join('')}</div></div>
          <div class="esc-sub-passo"><span class="esc-sub-rot entra">↑ Entra</span>
            <div class="esc-sub-lista">${podemEntrar.map(j => chip(j, 'entra', sub.entraId === j.id, posSai && !cabe(j, posSai))).join('') || '<span class="lances-hint">Ninguém no banco.</span>'}</div></div>
          <div class="esc-sub-passo"><span class="esc-sub-rot">Minuto</span>
            <div class="esc-sub-min">${MINUTOS_RAPIDOS.map(m => `<button type="button" class="esc-chip${sub.minuto === m ? ' ativa' : ''}" data-minuto="${m}" ${m === '46' ? 'title="Intervalo"' : ''}>${m}'</button>`).join('')}
              <input type="text" inputmode="numeric" data-minuto-livre value="${esc_(sub.minuto || '')}" placeholder="67 ou 90+2" aria-label="Minuto da troca"></div></div>
          <div class="esc-sub-fim">
            <button type="button" class="btn btn-primary btn-sm" data-acao="confirmar-sub" ${pronto ? '' : 'disabled'}>${UI.icone('check')} ${sub.original ? 'Salvar troca' : 'Registrar troca'}</button>
            ${ui.sub ? '<button type="button" class="btn btn-ghost btn-sm" data-acao="cancelar-sub">Cancelar</button>' : ''}
            <span class="lances-hint">${pronto ? `${esc_(UI.nomeCurto(sai.nome))} ↓ · ${esc_(UI.nomeCurto(nome(sub.entraId).nome))} ↑${sub.minuto ? ` aos ${esc_(sub.minuto)}'` : ''} — Enter confirma` : 'Também dá para tocar no jogador no campinho (sai) e no elenco (entra).'}</span>
          </div>
        </div>
        <div class="esc-rapido">
          <input type="text" data-subs-numeros value="${esc_(ui.subsTexto || '')}" placeholder="Atalho pela camisa: 9>19 60, 10>21 75" aria-label="Lançar trocas pelo número da camisa: sai>entra minuto">
          <button type="button" class="btn btn-ghost btn-sm" data-acao="subs-numeros">Lançar</button>
        </div>`;
      }

      return `<div class="esc-trocas" data-trocas>
        <div class="escalacao-titulo">Substituições <span class="lances-hint ${esc.substituicoes.length > limite ? 'erro' : ''}">${esc.substituicoes.length}/${limite}</span></div>
        ${lista ? `<div class="sub-lista">${lista}</div>` : ''}
        ${nova}
      </div>`;
    }

    // "9>19 60, 10>21 75'" → trocas. Aceita >, x, / ou "por" entre os números; o minuto pode vir antes ou depois.
    function lancarTrocasPorNumero(timeId, texto) {
      const esc = escalacaoDe(timeId);
      const elenco = elencoOrdenado(timeId);
      const porNumero = n => elenco.find(j => j.numero === n);
      const feitas = [], erros = [];
      let minutoAnterior = ui.ultimoMin || '';
      texto.split(/[,;\n]+/).map(t => t.trim()).filter(Boolean).forEach(trecho => {
        const par = trecho.match(/(\d+)\s*(?:>|x|\/|→|por|p\/)\s*(\d+)/i);
        if (!par) { erros.push(`"${trecho}" (use sai>entra)`); return; }
        const resto = trecho.replace(par[0], ' ');
        const min = (resto.match(/\d{1,3}(?:\s*\+\s*\d{1,2})?/) || [])[0];
        const minuto = min ? min.replace(/\s/g, '') : minutoAnterior;
        const sai = porNumero(Number(par[1])), entra = porNumero(Number(par[2]));
        if (!sai || !entra) { erros.push(`sem jogador com o número ${!sai ? par[1] : par[2]}`); return; }
        const { emCampo, jogou } = situacaoTrocas(esc);
        if (!emCampo.has(sai.id)) { erros.push(`${UI.nomeCurto(sai.nome)} não está em campo`); return; }
        if (jogou.has(entra.id)) { erros.push(`${UI.nomeCurto(entra.nome)} já jogou`); return; }
        esc.substituicoes.push({ saiId: sai.id, entraId: entra.id, minuto });
        minutoAnterior = minuto;
        feitas.push(`${sai.numero}>${entra.numero}`);
      });
      if (minutoAnterior) ui.ultimoMin = minutoAnterior;
      ui.subsTexto = erros.length ? texto : '';
      return [feitas.length ? `${feitas.length} troca(s) lançada(s).` : 'Nenhuma troca lançada.', erros.length ? `Não deu: ${erros.join('; ')}.` : ''].filter(Boolean).join(' ');
    }

    function confirmarTroca(esc) {
      if (!ui.sub || !ui.sub.saiId || !ui.sub.entraId) return false;
      const minuto = (ui.sub.minuto || '').trim();
      esc.substituicoes.push({ saiId: ui.sub.saiId, entraId: ui.sub.entraId, minuto });
      ui.ultimoMin = minuto;
      ui.sub = ui.sel = ui.vaga = null;
      return true;
    }

    // Fecha a troca em montagem; se era a edição de uma troca lançada, devolve a original à lista.
    function descartarSub(esc) {
      if (ui.sub && ui.sub.original) esc.substituicoes.push(ui.sub.original);
      ui.sub = null;
    }

    function mostrarNovaTroca() {
      const bloco = document.querySelector('#escalacoes [data-nova-troca]');
      if (bloco) bloco.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    function painelTime(timeId) {
      const esc = escalacaoDe(timeId), ed = editor[timeId];
      const elenco = elencoOrdenado(timeId);
      const titulares = new Set(esc.titulares);
      const entrou = quemEntrou(esc);
      const ultimo = ultimaEscalacao(timeId);
      const advUltimo = ultimo && DB.Times.get(ultimo.mandanteId === timeId ? ultimo.visitanteId : ultimo.mandanteId);
      // Menu agrupado pelo número de defensores; uma formação deduzida de escalação antiga entra no fim.
      const opcao = f => `<option value="${esc_(f)}" ${f === ed.formacao ? 'selected' : ''}>${esc_(nomeFormacao(f))}${APELIDOS_FORMACAO[f] ? ` (${APELIDOS_FORMACAO[f]})` : ''}</option>`;
      const grupo = n => Object.keys(FORMACOES).filter(f => f.startsWith(`${n}-`));
      const opcoesFormacao = [4, 3, 5].map(n => `<optgroup label="${n} defensores">${grupo(n).map(opcao).join('')}</optgroup>`).join('')
        + (FORMACOES[ed.formacao] ? '' : `<optgroup label="Desta escalação">${opcao(ed.formacao)}</optgroup>`);

      // Campinho: ataque em cima, goleiro embaixo; linhas na ordem da formação.
      let i0 = 0;
      const linhas = linhasDe(ed.formacao).map(([pos, n]) => {
        const vagas = Array.from({ length: n }, (_, k) => i0 + k);
        i0 += n;
        return vagas;
      }).reverse();
      const vagaHtml = i => {
        const id = ed.ordem[i], j = id && jogadorNaData(id);
        const sel = ui.vaga === i ? ' selecionada' : '';
        if (!j) return `<button type="button" class="vaga vazia${sel}" data-vaga="${i}" aria-label="Vaga livre de ${SIGLA[ed.vagas[i]]}"><span class="vaga-foto">+</span><span class="vaga-pos">${SIGLA[ed.vagas[i]]}</span></button>`;
        const c = DB.Util.coresTime(DB.Times.get(timeId));
        return `<button type="button" class="vaga${sel}${ui.sel === id ? ' ativa' : ''}" data-vaga="${i}" draggable="true" aria-label="${esc_(`${j.nome}, ${SIGLA[ed.vagas[i]]}`)}">
          <span class="vaga-foto" style="background:${ed.vagas[i] === 'Goleiro' ? '#1f2937' : c.primaria};color:${ed.vagas[i] === 'Goleiro' ? '#fff' : c.texto};box-shadow:0 0 0 2px ${c.secundaria}">${j.numero ?? ''}${marcasJogador(timeId, id)}</span>
          <span class="vaga-nome">${esc_(UI.nomeCurto(j.nome))}</span><span class="vaga-pos">${SIGLA[ed.vagas[i]]}${j.posicao !== ed.vagas[i] ? ' *' : ''}</span></button>`;
      };

      // Ações do jogador selecionado (titular ou quem entrou).
      let acoes = '';
      if (ui.sel && !ui.sub) {
        const j = DB.Jogadores.get(ui.sel);
        acoes = `<div class="esc-acoes"><b>${esc_(j ? j.nome : '')}</b>
          <button type="button" class="btn btn-ghost btn-sm" data-acao="substituir">${UI.icone('trocar')} Substituir</button>
          <button type="button" class="btn btn-ghost btn-sm" data-acao="capitao">${esc.capitaoId === ui.sel ? 'Tirar a braçadeira' : 'Capitão'}</button>
          ${titulares.has(ui.sel) ? '<button type="button" class="btn btn-ghost btn-sm" data-acao="tirar">Tirar do time</button>' : ''}
          <button type="button" class="btn-icon btn-sm" data-acao="fechar-sel" aria-label="Fechar">${UI.icone('fechar')}</button></div>`;
      }

      const filtro = normalizar(ui.filtro);
      const naoTitulares = elenco.filter(j => !titulares.has(j.id) && (!filtro || normalizar(`${j.nome} ${j.numero ?? ''}`).includes(filtro)));
      const grupos = POSICOES_JOGO.filter(([p]) => p !== 'Meia ofensivo').map(([p, s]) => [s, naoTitulares.filter(j => (j.posicao === 'Meia ofensivo' ? 'Meio-campo' : j.posicao) === p)]).filter(([, l]) => l.length);
      const posVaga = ui.vaga != null ? ed.vagas[ui.vaga] : null;
      const { erros, avisos, foraDoTime } = problemasEscalacao(timeId);
      const limite = document.querySelector('select[name="prorrogacao"]')?.value === '1' ? 6 : 5;

      return `
        <div class="esc-barra">
          <label class="esc-form">Formação <select data-formacao>${opcoesFormacao}</select></label>
          <button type="button" class="btn btn-ghost btn-sm" data-acao="repetir" ${ultimo ? '' : 'disabled'} title="${ultimo ? esc_(`Copia os titulares do jogo contra ${advUltimo ? advUltimo.nome : '?'} (${DB.Util.formatarData(ultimo.data)})`) : 'Nenhum jogo anterior com escalação'}">${UI.icone('repetir')} Repetir último jogo</button>
          <button type="button" class="btn btn-ghost btn-sm" data-acao="provavel" title="Os mais vezes titulares; sem histórico, pela convocação/numeração">${UI.icone('estrela')} Escalação provável</button>
          <button type="button" class="btn btn-ghost btn-sm" data-acao="limpar">Limpar</button>
        </div>
        <div class="esc-rapido">
          <input type="text" data-numeros placeholder="Números da camisa: 1 2 4 5 6 8 10 11 7 9 20" aria-label="Números da camisa dos titulares">
          <button type="button" class="btn btn-ghost btn-sm" data-acao="numeros">Marcar</button>
          <button type="button" class="btn btn-ghost btn-sm" data-acao="colar-abrir" aria-expanded="${ui.colar}">Colar escalação…</button>
        </div>
        ${ui.colar ? `<div class="esc-colar"><textarea data-colar rows="3" placeholder="Cole os nomes, separados por vírgula, ponto e vírgula ou linha. Ex.: Rangel; Sánchez, Montes, Vásquez, Gallardo; Álvarez…"></textarea>
          <button type="button" class="btn btn-primary btn-sm" data-acao="colar">Reconhecer nomes</button></div>` : ''}
        ${ui.msg ? `<div class="esc-msg" role="status">${esc_(ui.msg)}</div>` : ''}
        <div class="esc-corpo">
          <div class="esc-campo-caixa">
            <div class="esc-campo" data-campo>
              <span class="ec-area" aria-hidden="true"></span><span class="ec-meio" aria-hidden="true"></span>
              ${linhas.map(vs => `<div class="esc-linha">${vs.map(vagaHtml).join('')}</div>`).join('')}
            </div>
            <div class="esc-contagem ${esc.titulares.length === 11 ? 'ok' : ''}">${esc.titulares.length}/11 titulares · ${nomeFormacao(ed.formacao)}${posVaga ? ` · escolha alguém para a vaga de ${SIGLA[posVaga]}` : ''}</div>
          </div>
          <div class="esc-lado">
            ${acoes}
            <input type="search" class="esc-busca" data-filtro value="${esc_(ui.filtro)}" placeholder="Buscar no elenco (nome ou número)…" aria-label="Buscar no elenco">
            <div class="esc-elenco" data-elenco aria-label="Elenco disponível: clique para escalar ou arraste até uma vaga">
              ${grupos.map(([s, lista]) => `<div class="esc-grupo${posVaga && SIGLA[posVaga] === s ? ' destaque' : ''}"><span>${s}</span>
                ${lista.map(j => `<button type="button" class="esc-jog${ui.sel === j.id ? ' ativa' : ''}" data-jog="${j.id}" draggable="true">
                  <span class="num">${j.numero ?? ''}</span><span class="nm">${esc_(j.nome)}</span>${entrou[j.id] ? `<span class="mk mk-entrou">↑${esc_(entrou[j.id].minuto || '')}'</span>` : ''}${esc.capitaoId === j.id ? '<span class="mk mk-cap">C</span>' : ''}</button>`).join('')}</div>`).join('') || '<div class="lances-vazio">Ninguém encontrado.</div>'}
            </div>
          </div>
        </div>
        ${blocoTrocas(timeId, elenco, limite)}
        ${erros.length || avisos.length || foraDoTime.length ? `<ul class="esc-avisos">
          ${erros.map(e => `<li class="erro">${UI.icone('aviso')} ${esc_(e)}</li>`).join('')}
          ${avisos.map(a => `<li>${UI.icone('aviso')} ${esc_(a)}</li>`).join('')}
          ${foraDoTime.map(id => `<li>${UI.icone('aviso')} ${esc_((DB.Jogadores.get(id) || {}).nome || '?')} tem lance no jogo, mas não está na escalação.
            ${esc.titulares.length < 11 ? `<button type="button" class="btn btn-ghost btn-sm" data-incluir="${id}" data-como="titular">Pôr como titular</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-incluir="${id}" data-como="entrou">Pôr como quem entrou</button></li>`).join('')}
        </ul>` : ''}`;
    }

    function renderEscalacoes() {
      const box = document.getElementById('escalacoes');
      if (!estado.mandanteId || !estado.visitanteId) { box.innerHTML = ''; return; }
      [estado.mandanteId, estado.visitanteId].forEach(t => { if (!editor[t]) iniciarEditor(t); });
      if (![estado.mandanteId, estado.visitanteId].includes(ui.aba)) ui.aba = estado.mandanteId;
      const aba = (t, lado) => {
        const n = escalacaoDe(t).titulares.length;
        const { erros } = problemasEscalacao(t);
        return `<button type="button" role="tab" class="esc-aba${ui.aba === t ? ' ativa' : ''}" aria-selected="${ui.aba === t}" data-aba="${t}">
          ${UI.bandeira ? UI.bandeira(DB.Times.get(t), 'sm') : ''}<span>${esc_(nomeTime(t))}</span><small class="${erros.length ? 'erro' : n === 11 ? 'ok' : ''}"><span class="esc-lado-txt">${lado} · </span>${n}/11</small></button>`;
      };
      const foco = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset : null;
      box.innerHTML = `<div class="esc-abas" role="tablist">${aba(estado.mandanteId, 'Mandante')}${aba(estado.visitanteId, 'Visitante')}</div>
        <div class="esc-painel" role="tabpanel">${painelTime(ui.aba)}</div>`;
      // Devolve o foco ao campo de busca (o painel é redesenhado a cada letra).
      if (foco && foco.filtro !== undefined) { const f = box.querySelector('[data-filtro]'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      if (foco && foco.minutoLivre !== undefined) { const f = box.querySelector('[data-minuto-livre]'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }
    }

    // Mudou a escalação: atualiza o painel e reordena os menus de gol/cartão ("Em campo" primeiro).
    function aposMudar(msg) {
      if (msg !== undefined) ui.msg = msg;
      sincronizar(ui.aba);
      renderListas();
      renderEscalacoes();
    }

    // ----- Eventos (ligados uma vez; o painel é redesenhado a cada mudança) -----
    const boxEsc = document.getElementById('escalacoes');
    boxEsc.addEventListener('click', e => {
      const el = e.target.closest('button, [data-aba]');
      if (!el || !boxEsc.contains(el)) return;
      const timeId = ui.aba, ed = editor[timeId], esc = escalacaoDe(timeId);
      if (el.dataset.aba) { descartarSub(esc); ui.aba = el.dataset.aba; ui.vaga = ui.sel = null; ui.msg = ''; renderEscalacoes(); return; }
      const novaSub = () => (ui.sub || (ui.sub = { saiId: null, entraId: null, minuto: ui.ultimoMin }));
      if (el.dataset.vaga != null) {
        const i = Number(el.dataset.vaga), id = ed.ordem[i];
        // Montando uma troca: tocar em quem está em campo marca quem sai.
        if (ui.sub) { if (id && situacaoTrocas(esc).emCampo.has(id)) { ui.sub.saiId = id; renderEscalacoes(); } return; }
        if (ui.vaga != null && ui.vaga !== i && ed.ordem[ui.vaga] && !ui.sub) {
          // Segunda vaga clicada: troca os dois de lugar.
          [ed.ordem[i], ed.ordem[ui.vaga]] = [ed.ordem[ui.vaga], ed.ordem[i]];
          ui.vaga = ui.sel = null;
          aposMudar('');
          return;
        }
        ui.sub = null;
        ui.vaga = ui.vaga === i ? null : i;
        ui.sel = ui.vaga != null && id ? id : null;
        renderEscalacoes();
        return;
      }
      if (el.dataset.jog) {
        const id = el.dataset.jog;
        if (ui.sub) { if (!situacaoTrocas(esc).jogou.has(id)) { ui.sub.entraId = id; renderEscalacoes(); } return; }
        if (ui.vaga != null) {
          const antigo = ed.ordem[ui.vaga];
          ed.ordem[ui.vaga] = id;
          if (antigo) esc.substituicoes = esc.substituicoes.filter(s => s.saiId !== antigo);
          ui.vaga = ui.sel = null;
          aposMudar('');
        } else if (quemEntrou(esc)[id]) {
          ui.sel = ui.sel === id ? null : id;
          renderEscalacoes();
        } else {
          const sobra = colocar(timeId, [id]);
          aposMudar(sobra.length ? 'Time completo: tire alguém (ou escolha uma vaga) antes de escalar.' : '');
        }
        return;
      }
      if (el.dataset.sai) { const s = novaSub(); s.saiId = s.saiId === el.dataset.sai ? null : el.dataset.sai; renderEscalacoes(); return; }
      if (el.dataset.entra) { const s = novaSub(); s.entraId = s.entraId === el.dataset.entra ? null : el.dataset.entra; renderEscalacoes(); return; }
      if (el.dataset.minuto) { novaSub().minuto = el.dataset.minuto; renderEscalacoes(); return; }
      if (el.dataset.incluir) {
        const id = el.dataset.incluir;
        if (el.dataset.como === 'titular') { colocar(timeId, [id]); aposMudar(''); return; }
        descartarSub(esc);
        ui.sub = { saiId: null, entraId: id, minuto: ui.ultimoMin };
        aposMudar('Escolha quem saiu para ele entrar.');
        mostrarNovaTroca();
        return;
      }
      if (el.hasAttribute('data-editar-sub')) {
        descartarSub(esc);
        const i = Number(el.closest('[data-sub]').dataset.sub);
        const [s] = esc.substituicoes.splice(i, 1);
        ui.sub = { ...s, original: s };
        ui.sel = ui.vaga = null;
        aposMudar('');
        mostrarNovaTroca();
        return;
      }
      if (el.hasAttribute('data-remover-sub')) {
        esc.substituicoes.splice(Number(el.closest('[data-sub]').dataset.sub), 1);
        aposMudar();
        return;
      }
      switch (el.dataset.acao) {
        case 'repetir': aposMudar(repetirUltimo(timeId)); break;
        case 'provavel': aposMudar(escalacaoProvavel(timeId)); break;
        case 'limpar':
          ed.ordem = ed.vagas.map(() => null); esc.substituicoes = []; delete esc.capitaoId;
          ui.vaga = ui.sel = ui.sub = null; aposMudar(''); break;
        case 'numeros': aposMudar(marcarPorNumeros(timeId, boxEsc.querySelector('[data-numeros]').value)); break;
        case 'colar-abrir': ui.colar = !ui.colar; renderEscalacoes(); boxEsc.querySelector('[data-colar]')?.focus(); break;
        case 'colar': ui.colar = false; aposMudar(reconhecerTexto(timeId, boxEsc.querySelector('[data-colar]').value)); break;
        case 'substituir': descartarSub(esc); ui.sub = { saiId: ui.sel, entraId: null, minuto: ui.ultimoMin }; ui.sel = ui.vaga = null; aposMudar(''); mostrarNovaTroca(); break;
        case 'cancelar-sub': descartarSub(esc); aposMudar(''); break;
        case 'confirmar-sub': if (confirmarTroca(esc)) aposMudar('Troca registrada.'); break;
        case 'subs-numeros': {
          const campo = boxEsc.querySelector('[data-subs-numeros]');
          aposMudar(lancarTrocasPorNumero(timeId, campo.value));
          break;
        }
        case 'capitao': esc.capitaoId = esc.capitaoId === ui.sel ? undefined : ui.sel; if (!esc.capitaoId) delete esc.capitaoId; aposMudar(); break;
        case 'tirar': {
          const i = ed.ordem.indexOf(ui.sel);
          if (i >= 0) ed.ordem[i] = null;
          esc.substituicoes = esc.substituicoes.filter(s => s.saiId !== ui.sel);
          ui.sel = ui.vaga = null;
          aposMudar('');
          break;
        }
        case 'fechar-sel': ui.sel = ui.vaga = null; renderEscalacoes(); break;
        default:
      }
    });
    boxEsc.addEventListener('change', e => {
      const esc = escalacaoDe(ui.aba);
      if (e.target.matches('[data-formacao]')) {
        const sobra = trocarFormacao(ui.aba, e.target.value);
        ui.vaga = ui.sel = null;
        aposMudar(sobra.length ? `${sobra.length} jogador(es) ficaram fora: não havia vaga na nova formação.` : '');
        return;
      }
      const linhaSub = e.target.closest('[data-sub]');
      if (linhaSub && e.target.dataset.campo) {
        esc.substituicoes[Number(linhaSub.dataset.sub)][e.target.dataset.campo] = e.target.value || null;
        aposMudar();
      }
    });
    boxEsc.addEventListener('input', e => {
      if (e.target.matches('[data-filtro]')) { ui.filtro = e.target.value; renderEscalacoes(); }
      if (e.target.matches('[data-minuto-livre]')) {
        if (!ui.sub) ui.sub = { saiId: null, entraId: null, minuto: '' };
        ui.sub.minuto = e.target.value.trim();
        renderEscalacoes();
      }
    });
    boxEsc.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      if (e.target.matches('[data-numeros]')) { e.preventDefault(); aposMudar(marcarPorNumeros(ui.aba, e.target.value)); return; }
      if (e.target.matches('[data-subs-numeros]')) { e.preventDefault(); aposMudar(lancarTrocasPorNumero(ui.aba, e.target.value)); return; }
      if (e.target.matches('[data-minuto-livre]')) {
        e.preventDefault();
        if (confirmarTroca(escalacaoDe(ui.aba))) aposMudar('Troca registrada.');
        return;
      }
      if (e.target.matches('[data-filtro]')) e.preventDefault();
    });
    // Arrastar e soltar: do elenco para uma vaga, de uma vaga para outra (troca) ou de volta ao elenco (tira).
    boxEsc.addEventListener('dragstart', e => {
      const vaga = e.target.closest('[data-vaga]'), jog = e.target.closest('[data-jog]');
      if (vaga) e.dataTransfer.setData('text/plain', `vaga:${vaga.dataset.vaga}`);
      else if (jog) e.dataTransfer.setData('text/plain', `jog:${jog.dataset.jog}`);
      e.dataTransfer.effectAllowed = 'move';
    });
    boxEsc.addEventListener('dragover', e => {
      const alvo = e.target.closest('[data-vaga], [data-elenco]');
      if (!alvo) return;
      e.preventDefault();
      boxEsc.querySelectorAll('.sobre').forEach(x => x.classList.remove('sobre'));
      alvo.classList.add('sobre');
    });
    boxEsc.addEventListener('dragleave', e => { e.target.closest?.('.sobre')?.classList.remove('sobre'); });
    boxEsc.addEventListener('drop', e => {
      const alvo = e.target.closest('[data-vaga], [data-elenco]');
      if (!alvo) return;
      e.preventDefault();
      const [tipo, valor] = e.dataTransfer.getData('text/plain').split(':');
      const ed = editor[ui.aba], esc = escalacaoDe(ui.aba);
      if (alvo.dataset.vaga != null) {
        const j = Number(alvo.dataset.vaga);
        if (tipo === 'vaga') { const i = Number(valor); [ed.ordem[i], ed.ordem[j]] = [ed.ordem[j], ed.ordem[i]]; }
        else if (tipo === 'jog' && !ed.ordem.includes(valor)) {
          const antigo = ed.ordem[j];
          ed.ordem[j] = valor;
          if (antigo) esc.substituicoes = esc.substituicoes.filter(s => s.saiId !== antigo);
        }
      } else if (tipo === 'vaga') {
        const i = Number(valor), saiu = ed.ordem[i];
        ed.ordem[i] = null;
        esc.substituicoes = esc.substituicoes.filter(s => s.saiId !== saiu);
      }
      ui.vaga = ui.sel = null;
      aposMudar('');
    });

    document.querySelectorAll('[data-est="posse"]').forEach(campo => campo.addEventListener('input', () => {
      const outro = document.querySelector(`[data-est="posse"][data-lado="${campo.dataset.lado === '0' ? 1 : 0}"]`);
      const v = Number(campo.value);
      if (campo.value !== '' && v >= 0 && v <= 100) outro.value = 100 - v;
    }));

    // ----- Notas: lista quem jogou, com a nota automática como dica -----
    function renderNotas() {
      const box = document.getElementById('notas-jogadores');
      if (!estado.mandanteId || !estado.visitanteId) { box.innerHTML = ''; return; }
      const form = box.closest('form');
      const valor = nome => (form && form.elements[nome] ? form.elements[nome].value : '');
      const numero = v => (v === '' || v == null ? null : Number(v));
      // Jogo "provisório" com o que está no formulário, para calcular a nota automática.
      const provisorio = {
        ...(existente || {}), mandanteId: estado.mandanteId, visitanteId: estado.visitanteId,
        status: valor('status') || 'encerrado', golsMandante: numero(valor('golsMandante')), golsVisitante: numero(valor('golsVisitante')),
        gols: estado.gols, cartoes: estado.cartoes, escalacoes: estado.escalacoes, notas: {},
      };
      if (provisorio.status === 'agendado' || provisorio.status === 'adiado') provisorio.status = 'encerrado';
      const auto = DB.Estatisticas.notasDoJogo(provisorio);
      const colunas = [estado.mandanteId, estado.visitanteId].map(timeId => {
        const esc = estado.escalacoes[timeId] || { titulares: [], substituicoes: [] };
        const ids = [...esc.titulares, ...esc.substituicoes.map(s => s.entraId).filter(Boolean)];
        Object.keys(auto).forEach(id => { const j = DB.Jogadores.get(id); if (j && j.timeId === timeId && !ids.includes(id)) ids.push(id); });
        const linhas = ids.map(jogadorNaData).filter(Boolean).map(j => `<label class="nota-linha"><span class="num">${j.numero ?? ''}</span><span class="nm">${esc_(j.nome)}</span>
          <input type="number" min="1" max="10" step="0.1" data-nota="${j.id}" value="${estado.notas[j.id] ?? ''}" placeholder="${auto[j.id] != null ? auto[j.id].toFixed(1) : '—'}"></label>`).join('');
        return `<div><div class="escalacao-titulo">${esc_(nomeTime(timeId))}</div>${linhas || '<div class="lances-vazio">Marque a escalação ou lance gols/cartões para listar os jogadores.</div>'}</div>`;
      });
      box.innerHTML = colunas.join('');
      box.querySelectorAll('[data-nota]').forEach(campo => campo.addEventListener('change', () => {
        const v = Number(campo.value);
        if (campo.value === '' || !Number.isFinite(v)) delete estado.notas[campo.dataset.nota];
        else estado.notas[campo.dataset.nota] = Math.max(1, Math.min(10, Math.round(v * 10) / 10));
      }));
    }
    document.getElementById('box-notas').addEventListener('toggle', e => { if (e.target.open) renderNotas(); });

    atualizarRotulos();
    renderLances();

    // ----- Validação e gravação -----
    function validar(dados) {
      if (!estado.mandanteId || !estado.visitanteId) return 'Escolha os dois times.';
      if (estado.mandanteId === estado.visitanteId) return 'Mandante e visitante precisam ser times diferentes.';
      if (novo) {
        const fase = dados.get('fase');
        const mesmoPar = j => [j.mandanteId, j.visitanteId].sort().join('|') === [estado.mandanteId, estado.visitanteId].sort().join('|');
        const mesmoMando = j => j.mandanteId === estado.mandanteId && j.visitanteId === estado.visitanteId;
        const daFase = DB.Jogos.all().filter(j => j.fase === fase && (fase !== 'grupos' || j.grupo === dados.get('grupo')));
        // Copa: um jogo por par no grupo. Ligas/grupos de clubes: turno e returno (um jogo por mando).
        // Mata-mata: um jogo por perna.
        if (ehCopa && daFase.some(mesmoPar)) return 'Esse confronto já está cadastrado neste grupo.';
        if (!ehCopa && ['liga', 'grupos'].includes(fase) && daFase.some(mesmoMando)) return 'Esse jogo (com esse mando) já está cadastrado.';
        if (idaEVolta(fase) && daFase.some(j => mesmoPar(j) && String(j.perna) === dados.get('perna'))) return 'Esse jogo do confronto já está cadastrado.';
        if (!idaEVolta(fase) && !['liga', 'grupos'].includes(fase) && daFase.some(mesmoPar)) return 'Esse confronto já está cadastrado.';
      }
      const status = dados.get('status');
      const gm = dados.get('golsMandante'), gv = dados.get('golsVisitante');
      if ((status === 'encerrado' || status === 'ao_vivo') && (gm === '' || gv === '')) return 'Informe o placar dos dois times para jogos ao vivo ou encerrados.';
      const { m, v } = contarGols();
      if (m > Number(gm || 0) || v > Number(gv || 0)) return 'Há mais gols lançados do que o placar informa.';
      if (estado.gols.some(g => !g.jogadorId)) return 'Escolha o autor de cada gol (ou remova a linha).';
      const video = (dados.get('video') || '').trim();
      if (video && !DB.Util.youtubeId(video)) return 'O link dos melhores momentos precisa ser um vídeo do YouTube (youtube.com/watch?v=… ou youtu.be/…).';
      if (estado.gols.some(g => Number.isNaN(DB.Util.tempoVideo(g.video)))) return 'O tempo "No vídeo" dos gols deve ser como 1:42 (minutos:segundos).';
      if (estado.cartoes.some(c => !c.jogadorId)) return 'Escolha o jogador de cada cartão (ou remova a linha).';
      for (const timeId of [estado.mandanteId, estado.visitanteId]) {
        const { erros } = problemasEscalacao(timeId);
        if (erros.length) {
          document.getElementById('box-escalacoes').open = true;
          ui.aba = timeId;
          renderEscalacoes();
          return `Escalação de ${nomeTime(timeId)}: ${erros[0]}`;
        }
      }
      if (eliminatoria && status === 'encerrado' && Number(gm) === Number(gv)) {
        const pm = dados.get('penaltisMandante'), pv = dados.get('penaltisVisitante');
        if (pm === '' || pv === '' || Number(pm) === Number(pv)) return 'Jogo de mata-mata empatado precisa de um vencedor nos pênaltis.';
      }
      return null;
    }

    function salvar(dados) {
      // Troca aberta para edição e não confirmada: volta como estava.
      if (ui.sub && ui.sub.original && ui.aba) descartarSub(escalacaoDe(ui.aba));
      const numero = v => (v === '' || v == null ? null : Number(v));
      const payload = {
        data: dados.get('data'),
        local: dados.get('local').trim(),
        status: dados.get('status'),
        video: (dados.get('video') || '').trim() || null,
        golsMandante: numero(dados.get('golsMandante')),
        golsVisitante: numero(dados.get('golsVisitante')),
        // autorNome/nomes: cópia dos nomes para o aviso de gol do servidor (que não tem os elencos).
        gols: estado.gols.map(g => ({
          ...g,
          assistenciaId: g.tipo === 'contra' ? null : g.assistenciaId,
          autorNome: (DB.Jogadores.get(g.jogadorId) || {}).nome || null,
        })),
        nomes: { [estado.mandanteId]: nomeTime(estado.mandanteId), [estado.visitanteId]: nomeTime(estado.visitanteId) },
        cartoes: estado.cartoes,
        // Guarda só as escalações preenchidas.
        escalacoes: Object.fromEntries(Object.entries(estado.escalacoes)
          .filter(([timeId, esc]) => [estado.mandanteId, estado.visitanteId].includes(timeId) && (esc.titulares.length || esc.substituicoes.length))),
        // Estatísticas: guarda só os pares com algum valor.
        estatisticas: Object.fromEntries(ESTATISTICAS_JOGO.map(([chave]) => [chave, [numero(dados.get(`est_${chave}_m`)), numero(dados.get(`est_${chave}_v`))]])
          .filter(([, par]) => par.some(v => v != null))),
        notas: Object.fromEntries(Object.entries(estado.notas).filter(([id]) => {
          const j = DB.Jogadores.get(id);
          return j && [estado.mandanteId, estado.visitanteId].includes(j.timeId);
        })),
      };
      if (eliminatoria) {
        payload.penaltisMandante = numero(dados.get('penaltisMandante'));
        payload.penaltisVisitante = numero(dados.get('penaltisVisitante'));
        payload.prorrogacao = dados.get('prorrogacao') === '1';
      }
      if (novo) {
        const fase = dados.get('fase');
        const criado = DB.Jogos.criar({
          fase,
          grupo: fase === 'grupos' ? dados.get('grupo') : null,
          rodada: rodadasDaFase(fase) ? Number(dados.get('rodada')) : null,
          perna: idaEVolta(fase) ? Number(dados.get('perna')) : null,
          mandanteId: estado.mandanteId, visitanteId: estado.visitanteId,
          data: payload.data, local: payload.local,
        });
        DB.Jogos.update(criado.id, payload);
        DB.Historico.registrar('criar', criado.id, null, descreverJogo(DB.Jogos.get(criado.id)));
      } else {
        const antes = DB.Jogos.get(existente.id);
        const rodada = dados.get('rodada');
        if (rodada != null && rodadasDaFase(existente.fase)) payload.rodada = Number(rodada);
        DB.Jogos.update(existente.id, payload);
        DB.Historico.registrar('editar', existente.id, antes, descreverMudanca(antes, DB.Jogos.get(existente.id)));
      }
      DB.MataMata.sincronizar();
      renderDesfazer();
    }
  }

  function excluir(id) {
    const jogo = DB.Jogos.get(id);
    if (!jogo) return;
    if (!confirm(`Excluir ${nomeTime(jogo.mandanteId)} x ${nomeTime(jogo.visitanteId)}? Gols e cartões deste jogo também serão apagados.`)) return;
    DB.Jogos.remove(id);
    DB.Historico.registrar('excluir', id, jogo, descreverJogo(jogo));
    DB.MataMata.sincronizar();
    renderTabela();
    renderDesfazer();
  }

  // ---------- Histórico e desfazer ----------
  const placarTexto = j => (UI.temPlacar(j) ? `${j.golsMandante}–${j.golsVisitante}` : 'sem placar');
  function descreverJogo(j) {
    return `${nomeTime(j.mandanteId)} x ${nomeTime(j.visitanteId)} (${placarTexto(j)})`;
  }
  // O que mudou entre duas versões do jogo, em poucas palavras.
  function descreverMudanca(a, b) {
    const partes = [];
    if (placarTexto(a) !== placarTexto(b)) partes.push(`placar ${placarTexto(a)} → ${placarTexto(b)}`);
    if (a.status !== b.status) partes.push(`${LABELS_STATUS_JOGO[a.status] || a.status} → ${LABELS_STATUS_JOGO[b.status] || b.status}`);
    const conta = (j, campo) => (j[campo] || []).length;
    if (conta(a, 'gols') !== conta(b, 'gols')) partes.push(`gols lançados ${conta(a, 'gols')} → ${conta(b, 'gols')}`);
    if (conta(a, 'cartoes') !== conta(b, 'cartoes')) partes.push(`cartões ${conta(a, 'cartoes')} → ${conta(b, 'cartoes')}`);
    if (JSON.stringify(a.escalacoes || {}) !== JSON.stringify(b.escalacoes || {})) partes.push('escalações');
    if (a.data !== b.data || a.local !== b.local) partes.push('data/local');
    if (JSON.stringify(a.estatisticas || {}) !== JSON.stringify(b.estatisticas || {})) partes.push('estatísticas');
    if (JSON.stringify(a.notas || {}) !== JSON.stringify(b.notas || {})) partes.push('notas');
    return `${nomeTime(b.mandanteId)} x ${nomeTime(b.visitanteId)}: ${partes.join(' · ') || 'sem mudança visível'}`;
  }
  const ACOES = { criar: 'Criou', editar: 'Editou', excluir: 'Excluiu' };
  const quando = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  function desfazer(h) {
    const posteriores = DB.Historico.doJogo(h.jogoId).filter(x => x.em > h.em).length;
    const aviso = posteriores ? `

As ${posteriores} mudança(s) feitas depois neste mesmo jogo também serão desfeitas.` : '';
    if (!confirm(`Desfazer: ${ACOES[h.acao].toLowerCase()} — ${h.descricao}?${aviso}`)) return false;
    DB.Historico.desfazer(h.id);
    DB.MataMata.sincronizar();
    renderTabela();
    renderDesfazer();
    return true;
  }

  function renderDesfazer() {
    const ultimo = DB.Historico.recentes()[0];
    const botao = document.getElementById('btn-desfazer');
    botao.disabled = !ultimo;
    botao.title = ultimo ? `Desfazer: ${ACOES[ultimo.acao].toLowerCase()} — ${ultimo.descricao}` : 'Nada para desfazer';
    document.getElementById('btn-historico').disabled = !ultimo;
  }

  function abrirHistorico() {
    const itens = DB.Historico.recentes();
    AdminUI.abrirModal({
      titulo: `Histórico de edições · ${comp.curto}`,
      corpoHtml: itens.length ? `<p class="admin-toolbar-hint" style="margin:0 0 12px;">As últimas mudanças feitas neste navegador. Desfazer volta o jogo a como estava antes daquela mudança.</p>
        <ul class="historico">${itens.map(h => `<li>
          <span class="historico-acao historico-${h.acao}">${ACOES[h.acao]}</span>
          <span class="historico-txt"><b>${esc(h.descricao)}</b><small>${quando(h.em)}${h.usuario ? ` · ${esc(h.usuario)}` : ''}</small></span>
          <button type="button" class="btn btn-ghost btn-sm" data-desfazer="${h.id}">${UI.icone('voltar')} Desfazer</button>
        </li>`).join('')}</ul>` : '<p>Nenhuma edição registrada.</p>',
      aoSalvar: () => AdminUI.fecharModal(),
    });
    document.querySelector('#modal-form .btn-primary').textContent = 'Fechar';
    document.getElementById('modal-cancelar').hidden = true;
    document.querySelectorAll('[data-desfazer]').forEach(b => b.addEventListener('click', () => {
      const h = DB.Historico.recentes().find(x => x.id === b.dataset.desfazer);
      if (h && desfazer(h)) abrirHistorico();
    }));
  }

  document.getElementById('btn-novo').addEventListener('click', () => abrirFormulario(null));
  document.getElementById('btn-desfazer').addEventListener('click', () => {
    const ultimo = DB.Historico.recentes()[0];
    if (ultimo) desfazer(ultimo);
  });
  document.getElementById('btn-historico').addEventListener('click', abrirHistorico);
  document.getElementById('btn-importar').addEventListener('click', () => {
    if (typeof CALENDARIO_GRUPOS_2026 === 'undefined') return;
    if (!confirm('Importar os 72 jogos da fase de grupos com datas, horários e estádios oficiais? Nenhum placar é importado, e confrontos já cadastrados são mantidos.')) return;
    const criados = DB.Jogos.importarCalendario(CALENDARIO_GRUPOS_2026);
    alert(criados ? `${criados} jogos importados.` : 'Todos os confrontos da fase de grupos já estavam cadastrados.');
    renderTabela();
  });
  // Data da 1ª rodada: a do campeonato ou, se ela já passou, o próximo sábado
  // (assim os jogos nascem abertos para o bolão).
  function proximoSabado() {
    const d = new Date();
    d.setDate(d.getDate() + (((6 - d.getDay()) + 7) % 7 || 7));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  document.getElementById('btn-gerar').addEventListener('click', () => {
    const padrao = comp.inicio || (comp.tipo === 'liga' ? '2026-08-15' : '2026-04-07');
    const sugestao = new Date(`${padrao}T16:00`) > new Date() ? padrao : proximoSabado();
    const resposta = prompt(`Data da 1ª rodada (AAAA-MM-DD). As seguintes vêm de 7 em 7 dias, às 16:00, e podem ser editadas depois.${sugestao !== padrao ? `

A data oficial (${DB.Util.formatarData(`${padrao}T12:00`)}) já passou: sugerimos o próximo sábado, para os jogos ficarem abertos no bolão.` : ''}`, sugestao);
    if (resposta == null) return;
    const inicio = resposta.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || Number.isNaN(new Date(`${inicio}T12:00`).getTime())) { alert('Data inválida. Use o formato AAAA-MM-DD, por exemplo 2026-11-07.'); return; }
    const msg = comp.tipo === 'liga'
      ? `Criar o turno e o returno completos (${(DB.Times.all().length - 1) * 2} rodadas) a partir de ${DB.Util.formatarData(`${inicio}T12:00`)}? Jogos já cadastrados são mantidos.`
      : `Criar os 6 jogos de cada grupo (turno e returno) a partir de ${DB.Util.formatarData(`${inicio}T12:00`)}? Jogos já cadastrados são mantidos.`;
    if (!confirm(msg)) return;
    let criados = 0;
    if (comp.tipo === 'liga') {
      criados = DB.Jogos.gerarTurnoReturno({ ids: DB.Times.all().map(t => t.id), fase: 'liga', inicio });
    } else {
      DB.Grupos.letras.forEach(letra => {
        criados += DB.Jogos.gerarTurnoReturno({ ids: DB.Grupos.times(letra).map(t => t.id), fase: 'grupos', grupo: letra, inicio });
      });
    }
    alert(criados ? `${criados} jogos criados.` : 'Todos os jogos já estavam cadastrados.');
    renderTabela();
  });

  document.getElementById('btn-sincronizar').addEventListener('click', () => {
    DB.MataMata.sincronizar();
    renderTabela();
  });
  filtroFase.addEventListener('change', () => {
    // Fase sem rodadas (mata-mata): a rodada escolhida esconderia tudo.
    if (filtroFase.value && !['liga', 'grupos'].includes(filtroFase.value)) rodadaEscolhida = '';
    renderTabela();
  });
  filtroGrupo.addEventListener('change', renderTabela);
  filtroStatus.addEventListener('change', renderTabela);
  filtroRodada.addEventListener('change', () => { rodadaEscolhida = filtroRodada.value; renderTabela(); });
  const passoRodada = d => {
    const i = filtroRodada.selectedIndex + d;
    if (i < 1 || i >= filtroRodada.options.length) return;
    rodadaEscolhida = filtroRodada.options[i].value;
    renderTabela();
  };
  document.getElementById('rodada-ant').addEventListener('click', () => passoRodada(-1));
  document.getElementById('rodada-prox').addEventListener('click', () => passoRodada(1));

  renderTabela();
  renderDesfazer();
});
