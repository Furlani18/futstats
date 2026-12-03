const LABELS_STATUS_JOGADOR = { ativo: 'Ativo', lesionado: 'Lesionado', suspenso: 'Suspenso' };
const POSICOES_JOGADOR = ['Goleiro', 'Defensor', 'Meio-campo', 'Atacante'];

AdminUI.registrar('jogadores', () => {

  const esc = DB.Util.escapar;
  const filtroTime = document.getElementById('filtro-time');
  const busca = document.getElementById('busca');

  filtroTime.innerHTML = '<option value="">Todos os times</option>' +
    DB.Times.all().map(t => `<option value="${t.id}">${esc(t.nome)}</option>`).join('');

  // Com 1.248 jogadores, a lista completa só aparece filtrada.
  const LIMITE_SEM_FILTRO = 100;

  function renderTabela() {
    let lista = DB.Jogadores.all();
    if (filtroTime.value) lista = lista.filter(j => j.timeId === filtroTime.value);
    const termo = busca.value.trim().toLowerCase();
    if (termo) lista = lista.filter(j => j.nome.toLowerCase().includes(termo) || (j.clube || '').toLowerCase().includes(termo));
    lista.sort((a, b) => a.timeId.localeCompare(b.timeId, undefined, { numeric: true }) || (a.numero ?? 99) - (b.numero ?? 99));
    const total = lista.length;
    const cortada = !filtroTime.value && !termo && total > LIMITE_SEM_FILTRO;
    if (cortada) lista = lista.slice(0, LIMITE_SEM_FILTRO);

    document.getElementById('tbody-jogadores').innerHTML = (lista.length ? lista.map(linha).join('') : linhaVazia())
      + (cortada ? `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:16px;">Mostrando ${LIMITE_SEM_FILTRO} de ${total}. Filtre por time ou busque um nome.</td></tr>` : '');
    document.querySelectorAll('[data-editar]').forEach(btn => btn.addEventListener('click', () => abrirFormulario(btn.dataset.editar)));
    document.querySelectorAll('[data-excluir]').forEach(btn => btn.addEventListener('click', () => excluir(btn.dataset.excluir)));
    document.querySelectorAll('[data-transferir]').forEach(btn => btn.addEventListener('click', () => transferir(btn.dataset.transferir)));
  }

  function linha(j) {
    const time = DB.Times.get(j.timeId);
    return `<tr>
      <td>${j.numero ?? '—'}</td>
      <td>${esc(j.nome)}${j.capitao ? ' <strong title="Capitão">(C)</strong>' : ''}</td>
      <td>${time ? esc(time.nome) : '—'}</td>
      <td>${esc(j.posicao)}</td>
      <td>${esc(j.clube || '—')}</td>
      <td>${j.idade ?? '—'}</td>
      <td>${AdminUI.badge(j.status, LABELS_STATUS_JOGADOR)}${periodo(j)}</td>
      <td class="row-actions">
        <button class="btn btn-ghost btn-sm" data-editar="${j.id}">Editar</button>
        ${j.timeId.startsWith('c_') && !j.ate ? `<button class="btn btn-ghost btn-sm" data-transferir="${j.id}">Transferir</button>` : ''}
        <button class="btn btn-danger btn-sm" data-excluir="${j.id}">Excluir</button>
      </td>
    </tr>`;
  }

  const dataBr = d => d.split('-').reverse().join('/');
  function periodo(j) {
    const partes = [j.desde ? `desde ${dataBr(j.desde)}` : '', j.ate ? `saiu em ${dataBr(j.ate)}` : ''].filter(Boolean);
    return partes.length ? `<div style="font-size:12px;color:var(--text-dim);margin-top:2px;">${partes.join(' · ')}</div>` : '';
  }

  function linhaVazia() {
    return '<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:24px;">Nenhum jogador encontrado.</td></tr>';
  }

  function opcoesTimes(selecionadoId) {
    return DB.Times.all().map(t => `<option value="${t.id}" ${t.id === selecionadoId ? 'selected' : ''}>${esc(t.nome)}</option>`).join('');
  }

  function idadeNaCopa(nascimento) {
    if (!nascimento) return null;
    const [ay, am, ad] = nascimento.split('-').map(Number);
    return 2026 - ay - ((6 < am || (6 === am && 11 < ad)) ? 1 : 0);
  }

  function abrirFormulario(id) {
    const j = id ? DB.Jogadores.get(id) : null;
    AdminUI.abrirModal({
      titulo: j ? 'Editar jogador' : 'Novo jogador',
      corpoHtml: `
        <div class="field"><label>Nome</label><input type="text" name="nome" value="${esc(j?.nome ?? '')}" required></div>
        <div class="field"><label>Time</label><select name="timeId" required>${opcoesTimes(j?.timeId ?? filtroTime.value)}</select></div>
        <div class="field"><label>Número${j?.nums ? ' (no início da passagem)' : ''}</label><input type="number" name="numero" min="1" max="99" value="${j?.numero ?? ''}">${j?.nums ? `<small style="color:var(--text-dim);">Trocas na temporada: ${j.nums.map(([d, n]) => `${n} a partir de ${d.split('-').reverse().join('/')}`).join('; ')}</small>` : ''}</div>
        <div class="field"><label>Posição</label>
          <select name="posicao" required>
            ${POSICOES_JOGADOR.map(p => `<option value="${p}" ${j?.posicao === p ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Data de nascimento</label><input type="date" name="nascimento" value="${j?.nascimento ?? ''}"></div>
        <div class="field"><label>Clube</label><input type="text" name="clube" value="${esc(j?.clube ?? '')}"></div>
        <div class="field"><label>Capitão</label>
          <select name="capitao"><option value="">Não</option><option value="1" ${j?.capitao ? 'selected' : ''}>Sim</option></select>
        </div>
        <div class="field"><label>Status</label>
          <select name="status" required>
            ${Object.entries(LABELS_STATUS_JOGADOR).map(([v, l]) => `<option value="${v}" ${(j?.status ?? 'ativo') === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>No time desde</label><input type="date" name="desde" value="${j?.desde ?? ''}" title="Vazio: desde o início da temporada"></div>
        <div class="field"><label>Saiu em</label><input type="date" name="ate" value="${j?.ate ?? ''}" title="Vazio: continua no time. Nos jogos a partir desse dia ele já não aparece no elenco."></div>
      `,
      aoSalvar(dados) {
        const numero = dados.get('numero');
        const nascimento = dados.get('nascimento') || null;
        const payload = {
          nome: dados.get('nome').trim(),
          timeId: dados.get('timeId'),
          numero: numero === '' ? null : Number(numero),
          posicao: dados.get('posicao'),
          nascimento,
          idade: idadeNaCopa(nascimento),
          clube: dados.get('clube').trim(),
          capitao: dados.get('capitao') === '1',
          status: dados.get('status'),
          desde: dados.get('desde') || null,
          ate: dados.get('ate') || null,
        };
        if (payload.desde && payload.ate && payload.ate <= payload.desde) { alert('A saída precisa ser depois da chegada.'); return; }
        // Sem as datas, o campo nem é gravado (igual aos elencos do arquivo, que não ocupam o banco).
        if (!payload.desde) delete payload.desde;
        if (!payload.ate) delete payload.ate;
        if (j) {
          const limpo = { ...j, ...payload };
          if (!payload.desde) delete limpo.desde;
          if (!payload.ate) delete limpo.ate;
          DB.Jogadores.substituir(j.id, limpo);
        } else DB.Jogadores.create(payload);
        AdminUI.fecharModal();
        renderTabela();
      },
    });
  }

  // Transferência: o jogador sai do time na data e um novo cadastro começa no destino.
  // Os números de cada passagem ficam separados (cada clube tem seu cadastro).
  function transferir(id) {
    const j = DB.Jogadores.get(id);
    if (!j) return;
    const clubes = DB.Times.todos().filter(t => t.tipo === 'clube' && t.id !== j.timeId).sort((a, b) => a.nome.localeCompare(b.nome));
    const hoje = new Date().toISOString().slice(0, 10);
    AdminUI.abrirModal({
      titulo: `Transferir ${j.nome}`,
      corpoHtml: `
        <div class="field"><label>Data da transferência</label><input type="date" name="data" value="${hoje}" required></div>
        <div class="field"><label>Para</label><select name="destino">
          <option value="">Fora dos campeonatos do site (só registra a saída)</option>
          ${clubes.map(t => `<option value="${t.id}">${esc(t.nome)}</option>`).join('')}
        </select></div>
        <div class="field"><label>Número no novo clube</label><input type="number" name="numero" min="1" max="99"></div>
        <p style="font-size:13px;color:var(--text-dim);margin:0;">Nos jogos até a véspera ele continua no elenco de ${esc((DB.Times.get(j.timeId) || {}).nome || 'origem')}; a partir da data, só no novo clube.</p>
      `,
      aoSalvar(dados) {
        const data = dados.get('data');
        if (!data) return;
        if (j.desde && data <= j.desde) { alert('A data precisa ser depois da chegada dele ao time atual.'); return; }
        DB.Jogadores.update(j.id, { ate: data });
        const destino = dados.get('destino');
        if (destino) {
          const numero = dados.get('numero');
          DB.Jogadores.create({
            nome: j.nome, timeId: destino, numero: numero === '' ? null : Number(numero), posicao: j.posicao,
            nacionalidade: j.nacionalidade || null, nascimento: j.nascimento || null, idade: j.idade ?? null,
            capitao: false, status: 'ativo', desde: data, origemId: j.id,
          });
        }
        AdminUI.fecharModal();
        renderTabela();
      },
    });
  }

  function excluir(id) {
    if (confirm('Excluir este jogador? Gols, assistências e cartões dele deixam de contar nas estatísticas.')) {
      DB.Jogadores.remove(id);
      renderTabela();
    }
  }

  document.getElementById('btn-novo').addEventListener('click', () => abrirFormulario(null));
  filtroTime.addEventListener('change', renderTabela);
  busca.addEventListener('input', renderTabela);

  renderTabela();
});
