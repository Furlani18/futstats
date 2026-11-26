// Galeria "Gols da rodada": os melhores momentos dos jogos, agrupados por rodada (ou fase no mata-mata).
document.addEventListener('DOMContentLoaded', () => {
  UI.montarTopbar();
  DB.MataMata.sincronizar();
  UI.ativarVideos();

  const comp = DB.Contexto.get();
  const esc = DB.Util.escapar;
  document.getElementById('lead-videos').textContent =
    `Os melhores momentos de ${comp.nome}, com atalhos para ir direto aos gols.`;

  // Rodada (liga/grupos) ou fase (mata-mata): cada uma vira um filtro.
  const chaveDo = j => ((j.fase === 'liga' || j.fase === 'grupos') && j.rodada ? `r${j.rodada}` : `f${j.fase}`);
  const rotuloDo = j => ((j.fase === 'liga' || j.fase === 'grupos') && j.rodada ? `${j.rodada}ª rodada` : DB.Util.faseLabel(j.fase));

  const comVideo = DB.Jogos.all()
    .filter(j => DB.Util.youtubeId(j.video))
    .sort((a, b) => new Date(a.data) - new Date(b.data));

  const blocos = [];
  comVideo.forEach(j => {
    const chave = chaveDo(j);
    let bloco = blocos.find(b => b.chave === chave);
    if (!bloco) blocos.push(bloco = { chave, rotulo: rotuloDo(j), jogos: [] });
    bloco.jogos.push(j);
  });

  // Começa na rodada mais recente com vídeo.
  const filtro = { bloco: blocos.length ? blocos[blocos.length - 1].chave : '', meusTimes: false };
  const favoritos = UI.Favoritos.lista();

  function chips() {
    const opcoes = [...blocos.map(b => [b.chave, `${b.rotulo} <span class="chip-qtd">${b.jogos.length}</span>`]), ['', 'Todos']];
    const mount = document.getElementById('filtro-bloco');
    mount.innerHTML = opcoes.map(([valor, label]) =>
      `<button type="button" class="chip${filtro.bloco === valor ? ' active' : ''}" data-valor="${valor}">${label}</button>`).join('');
    mount.querySelectorAll('.chip').forEach(btn => btn.addEventListener('click', () => { filtro.bloco = btn.dataset.valor; render(); }));

    const extra = document.getElementById('filtro-extra');
    extra.innerHTML = favoritos.length
      ? `<button type="button" class="chip${filtro.meusTimes ? ' active' : ''}" id="chip-meus">${UI.icone('estrela')} Só os times que eu sigo</button>`
      : '';
    document.getElementById('chip-meus')?.addEventListener('click', () => { filtro.meusTimes = !filtro.meusTimes; render(); });
  }

  function render() {
    chips();
    let jogos = filtro.bloco ? (blocos.find(b => b.chave === filtro.bloco)?.jogos || []) : comVideo;
    if (filtro.meusTimes) jogos = jogos.filter(j => favoritos.includes(j.mandanteId) || favoritos.includes(j.visitanteId));
    // Mais recente primeiro.
    jogos = [...jogos].reverse();

    const totalGols = jogos.reduce((s, j) => s + UI.golsNoVideo(j).length, 0);
    document.getElementById('resumo-videos').innerHTML = jogos.length
      ? `<b>${jogos.length}</b> ${jogos.length === 1 ? 'vídeo' : 'vídeos'}${totalGols ? ` · <b>${totalGols}</b> ${totalGols === 1 ? 'gol' : 'gols'} com atalho` : ''}`
      : '';

    document.getElementById('galeria').innerHTML = jogos.length
      ? jogos.map(j => `<article class="panel galeria-item">${UI.blocoVideo(j, { linkJogo: true })}</article>`).join('')
      : UI.vazio(
        comVideo.length ? 'Nenhum vídeo com esse filtro' : 'Ainda não há melhores momentos',
        comVideo.length ? 'Tente outra rodada.' : `Os vídeos de ${esc(comp.curto)} aparecem aqui quando forem adicionados no painel.`);
  }

  render();
  UI.montarFooter();
});
