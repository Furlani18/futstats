document.addEventListener('DOMContentLoaded', () => {
  UI.montarTopbar();
  UI.montarTicker();
  DB.MataMata.sincronizar();

  const comp = DB.Contexto.get();
  // Imprimir a tabela e baixar em planilha (todos os grupos ou a tabela única).
  UI.botoesExportar(document.getElementById('exportar'), () => {
    const cab = ['Pos', 'Time', 'P', 'J', 'V', 'E', 'D', 'GP', 'GC', 'SG'];
    const linha = (l, i) => [l.posicao || i + 1, (DB.Times.get(l.timeId) || {}).nome, l.P, l.J, l.V, l.E, l.D, l.GP, l.GC, l.SG];
    const ehLiga = comp.tipo === 'liga' || comp.tipo === 'champions';
    const linhas = ehLiga ? [cab, ...DB.Classificacao.liga().map(linha)]
      : [['Grupo', ...cab], ...DB.Grupos.letras.flatMap(letra => DB.Classificacao.grupo(letra).map((l, i) => [letra, ...linha(l, i)]))];
    UI.baixarCSV(`futstats-${comp.id}-classificacao.csv`, linhas);
  });
  const texto = (id, valor) => { document.getElementById(id).textContent = valor; };
  if (comp.tipo === 'liga' || comp.tipo === 'champions') {
    // Tabela única: pontos corridos ou fase de liga da Champions.
    texto('migalha', 'Classificação');
    texto('eyebrow', comp.tipo === 'champions' ? 'Fase de liga · 36 clubes · 8 rodadas' : `${DB.Times.all().length} clubes · pontos corridos`);
    texto('titulo', `Classificação · ${comp.curto}`);
    texto('lead', `Desempate: ${(comp.desempate || ['P', 'SG', 'GP']).map(c => ({ P: 'pontos', V: 'vitórias', SG: 'saldo de gols', GP: 'gols marcados' }[c])).join(' → ')}.`);
    document.getElementById('painel-liga').hidden = false;
    document.getElementById('tabela-liga').innerHTML = UI.tabelaLiga({ forma: true });
    document.getElementById('legenda-liga').innerHTML = UI.legendaZonas(comp.zonas);
    document.getElementById('secao-terceiros').hidden = true;
    montarEvolucao(comp);
    UI.montarFooter();
    return;
  }
  if (comp.tipo === 'mata_mata') { window.location.replace('chaveamento.html'); return; }
  if (comp.tipo === 'grupos_mata') {
    texto('eyebrow', 'Fase de grupos');
    texto('titulo', `${DB.Grupos.letras.length} grupos · ${DB.Times.all().length} clubes`);
    texto('lead', 'Os dois primeiros de cada grupo vão às oitavas de final; o terceiro disputa o playoff da Sul-Americana.');
    document.getElementById('secao-terceiros').hidden = true;
  }

  document.getElementById('grid-grupos').innerHTML = DB.Grupos.letras.map(cardGrupo).join('');

  const algumJogo = DB.Jogos.porFase('grupos').some(j => j.status !== 'agendado');
  document.querySelector('#tabela-terceiros tbody').innerHTML = DB.Classificacao.terceiros().map(t => {
    const time = DB.Times.get(t.timeId);
    const classe = !algumJogo ? '' : t.classificado ? 'zona-3' : 'eliminado';
    return `<tr class="${classe}">
      <td class="pos">${t.posicaoGeral}</td><td class="left">${UI.timeLink(time)}</td><td>${t.grupo}</td>
      <td>${t.J}</td><td>${t.V}</td><td>${t.E}</td><td>${t.D}</td><td class="dim">${t.GP}:${t.GC}</td>
      <td>${t.SG > 0 ? '+' : ''}${t.SG}</td><td class="strong">${t.P}</td>
    </tr>`;
  }).join('');

  // Rola até o grupo do link (#grupo-X) depois de montar a página.
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();

  UI.montarFooter();
});

// ---------- Posição de todos os times rodada a rodada ----------
// Todas as linhas em cinza; os times escolhidos (até 4) ganham a cor do clube.
// Faixas de fundo = zonas do campeonato. Passar o dedo/mouse numa linha mostra posição e pontos.
function montarEvolucao(comp) {
  const esc = DB.Util.escapar;
  const encerrados = DB.Jogos.all().filter(j => j.fase === 'liga' && j.status === 'encerrado' && j.rodada && j.golsMandante != null && j.golsVisitante != null);
  const rodadas = [...new Set(encerrados.map(j => j.rodada))].sort((a, b) => a - b);
  if (rodadas.length < 2) return;

  const times = DB.Times.all();
  const n = times.length;
  const hist = Object.fromEntries(times.map(t => [t.id, []]));
  rodadas.forEach(r => {
    DB.Classificacao.liga(encerrados.filter(j => j.rodada <= r))
      .forEach(l => { if (hist[l.timeId]) hist[l.timeId].push({ rodada: r, posicao: l.posicao, P: l.P }); });
  });
  const ultima = id => hist[id][hist[id].length - 1];
  const porPosicao = times.filter(t => hist[t.id].length).sort((a, b) => ultima(a.id).posicao - ultima(b.id).posicao);
  const sigla = t => t.codigo || t.nome.slice(0, 3).toUpperCase();

  // Escolha guardada por campeonato; de início, os três primeiros.
  const CHAVE = `fs_evolucao_${comp.id}`;
  let selecionados = null;
  try { selecionados = JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) { /* ignora */ }
  if (!Array.isArray(selecionados)) selecionados = porPosicao.slice(0, 3).map(t => t.id);

  document.getElementById('painel-evolucao').hidden = false;
  const caixa = document.getElementById('grafico-evolucao');
  const chips = document.getElementById('evo-times');
  let geo = null;   // escala do último desenho, para a dica

  function alternar(id) {
    selecionados = selecionados.includes(id) ? selecionados.filter(x => x !== id) : [...selecionados, id].slice(-4);
    try { localStorage.setItem(CHAVE, JSON.stringify(selecionados)); } catch (e) { /* ignora */ }
    desenhar();
  }

  function desenhar() {
    selecionados = selecionados.filter(id => hist[id] && hist[id].length);
    // Cor do clube; se já houver uma igual ou parecida (vários clubes alvinegros, por exemplo),
    // tenta a outra cor do clube e, por fim, uma cor de reserva ainda livre.
    const cor = {}, usadas = [];
    const rgb = h => { const x = h.replace('#', ''); const c = x.length === 3 ? x.split('').map(d => d + d).join('') : x; return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); };
    const parecida = (a, b) => {
      if (!/^#[0-9a-f]{3,6}$/i.test(a) || !/^#[0-9a-f]{3,6}$/i.test(b)) return a === b;
      const [p, q] = [rgb(a), rgb(b)];
      return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 90;
    };
    const RESERVA = ['var(--gold)', 'var(--blue)', '#22b8c9', '#ff7a45', '#b48cff'];
    selecionados.forEach(id => {
      const t = DB.Times.get(id), principal = UI.corDoTime(t);
      const escolha = [principal, UI.corDoTime(t, principal)].find(c => !usadas.some(u => parecida(u, c)))
        || RESERVA.find(c => !usadas.includes(c));
      cor[id] = escolha; usadas.push(escolha);
    });

    chips.innerHTML = porPosicao.map(t => {
      const ativo = cor[t.id];
      return `<button type="button" class="evo-chip${ativo ? ' ativa' : ''}" data-chip="${t.id}" aria-pressed="${Boolean(ativo)}" title="${esc(t.nome)}"${ativo ? ` style="--evo-cor:${ativo}"` : ''}><i></i>${ultima(t.id).posicao}º ${esc(sigla(t))}</button>`;
    }).join('');

    const L = Math.max(300, caixa.clientWidth - 28);
    const linhaH = n > 24 ? 14 : 22;
    const m = { e: 30, d: 50, t: 8, b: 26 };
    const A = m.t + m.b + linhaH * n;
    const x0 = rodadas[0], x1 = rodadas[rodadas.length - 1];
    const px = r => m.e + ((r - x0) / (x1 - x0)) * (L - m.e - m.d);
    const py = p => m.t + (p - 0.5) * linhaH;
    geo = { L, px, py, m, A };

    const zonas = (comp.zonas || []).map(z => {
      const y = py(z.de) - linhaH / 2, h = (z.ate - z.de + 1) * linhaH;
      return `<rect x="${m.e}" y="${y}" width="${L - m.e - m.d}" height="${h}" fill="var(--zona-${z.cor})" opacity=".08"><title>${esc(z.rotulo)}</title></rect>
        <rect x="${m.e - 4}" y="${y + 1}" width="3" height="${h - 2}" rx="1.5" fill="var(--zona-${z.cor})"/>`;
    }).join('');
    const marcasY = linhaH >= 20 ? Array.from({ length: n }, (_, i) => i + 1) : [1, ...Array.from({ length: Math.floor(n / 5) }, (_, i) => (i + 1) * 5).filter(v => v < n), n];
    const passoX = Math.max(1, Math.ceil(rodadas.length / (L < 500 ? 8 : 14)));
    const eixoY = marcasY.map(p => `<text class="gl-eixo" x="${m.e - 9}" y="${py(p) + 4}" text-anchor="end">${p}º</text>`).join('');
    const eixoX = rodadas.map((r, i) => (i % passoX === 0 || i === rodadas.length - 1) ? `<text class="gl-eixo" x="${px(r)}" y="${A - 7}" text-anchor="middle">${r}ª</text>` : '').join('');

    const linha = t => {
      const pts = hist[t.id], sel = Boolean(cor[t.id]);
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${px(p.rodada).toFixed(1)},${py(p.posicao).toFixed(1)}`).join(' ');
      const fim = pts[pts.length - 1];
      const pontos = sel ? (rodadas.length <= 12 ? pts : [fim]).map(p => `<circle class="evo-ponto" cx="${px(p.rodada)}" cy="${py(p.posicao)}" r="4"/>`).join('') : '';
      return `<g class="evo-linha${sel ? ' sel' : ''}" data-grupo="${t.id}"${sel ? ` style="color:${cor[t.id]}"` : ''}>
        <path class="evo-traco" d="${d}"/>${pontos}
        <text class="evo-rotulo" x="${L - m.d + 9}" y="${py(fim.posicao) + 3.5}" data-time="${t.id}">${esc(sigla(t))}</text>
        <path class="evo-alvo" d="${d}" data-time="${t.id}"/>
      </g>`;
    };
    // Escolhidos por último, para ficarem por cima.
    const ordem = [...porPosicao.filter(t => !cor[t.id]), ...porPosicao.filter(t => cor[t.id])];

    caixa.innerHTML = `<svg class="evo-svg" viewBox="0 0 ${L} ${A}" width="${L}" height="${A}" role="img" aria-label="Posição de cada time na tabela, da ${x0}ª à ${x1}ª rodada">
        ${zonas}${eixoY}${eixoX}
        <line class="evo-cursor" x1="0" x2="0" y1="${m.t}" y2="${A - m.b}" hidden/>
        ${ordem.map(linha).join('')}
      </svg>
      <div class="evo-flutuante" hidden></div>
      <div class="sr-only"><table><caption>Posição por rodada</caption>
        <thead><tr><th scope="col">Time</th>${rodadas.map(r => `<th scope="col">${r}ª</th>`).join('')}</tr></thead>
        <tbody>${porPosicao.map(t => `<tr><th scope="row">${esc(t.nome)}</th>${hist[t.id].map(p => `<td>${p.posicao}º (${p.P} pts)</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (comp.zonas && comp.zonas.length) caixa.insertAdjacentHTML('beforeend', UI.legendaZonas(comp.zonas));
  }

  // Destaca a linha sob o dedo/mouse e mostra posição e pontos na rodada mais próxima.
  function focar(id, e) {
    const svg = caixa.querySelector('svg');
    if (!svg) return;
    svg.querySelectorAll('.em-foco').forEach(g => g.classList.remove('em-foco'));
    const dica = caixa.querySelector('.evo-flutuante'), cursor = svg.querySelector('.evo-cursor');
    if (!id) { dica.hidden = true; cursor.setAttribute('hidden', ''); return; }
    const g = svg.querySelector(`[data-grupo="${id}"]`);
    if (!g) return;
    g.classList.add('em-foco');
    g.parentNode.appendChild(g);
    if (!e) { dica.hidden = true; return; }
    const caixaSvg = svg.getBoundingClientRect(), escala = geo.L / caixaSvg.width;
    const x = (e.clientX - caixaSvg.left) * escala;
    const p = hist[id].reduce((a, b) => (Math.abs(geo.px(b.rodada) - x) < Math.abs(geo.px(a.rodada) - x) ? b : a));
    const t = DB.Times.get(id);
    dica.innerHTML = `<b>${esc(t ? t.nome : '')}</b> · ${p.rodada}ª rodada: <b>${p.posicao}º</b> · ${p.P} pts`;
    const base = caixa.getBoundingClientRect();
    dica.style.left = `${caixaSvg.left - base.left + geo.px(p.rodada) / escala}px`;
    dica.style.top = `${caixaSvg.top - base.top + geo.py(p.posicao) / escala}px`;
    dica.hidden = false;
    cursor.setAttribute('x1', geo.px(p.rodada)); cursor.setAttribute('x2', geo.px(p.rodada));
    cursor.removeAttribute('hidden');
  }

  caixa.addEventListener('pointermove', e => { const alvo = e.target.closest('[data-time]'); focar(alvo ? alvo.dataset.time : null, e); });
  caixa.addEventListener('pointerleave', () => focar(null));
  caixa.addEventListener('click', e => { const alvo = e.target.closest('[data-time]'); if (alvo) alternar(alvo.dataset.time); });
  chips.addEventListener('click', e => { const b = e.target.closest('[data-chip]'); if (b) alternar(b.dataset.chip); });
  chips.addEventListener('pointerover', e => { const b = e.target.closest('[data-chip]'); focar(b ? b.dataset.chip : null); });
  chips.addEventListener('pointerleave', () => focar(null));

  let espera;
  window.addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(desenhar, 150); });
  desenhar();
}

function cardGrupo(letra) {
  const jogos = [...DB.Jogos.porGrupo(letra)].sort((a, b) => new Date(a.data) - new Date(b.data));
  const encerrados = jogos.filter(j => j.status === 'encerrado').length;
  const completo = DB.Grupos.completo(letra);

  const linhasJogos = jogos.map(UI.linhaJogoCompacta).join('');

  return `
    <div class="panel" id="grupo-${letra}">
      <div class="panel-header">
        <span class="group-title"><span class="group-letter">${letra}</span><span class="panel-title">Grupo ${letra}</span></span>
        <span class="group-status${completo ? ' done' : ''}">${completo ? 'Encerrado' : `${encerrados}/${DB.Grupos.jogosPrevistos(letra)} jogos`}</span>
      </div>
      ${UI.tabelaGrupo(letra, { forma: true })}
      ${UI.legendaZonas()}
      <details class="group-games"${jogos.length ? '' : ' hidden'}>
        <summary>Jogos do grupo (${jogos.length})</summary>
        ${linhasJogos}
      </details>
    </div>`;
}
