// Elencos do Brasileirão por data: quem chegou, quem saiu e trocas de número durante a temporada.
const test = require('node:test');
const assert = require('node:assert/strict');
const { novoAmbiente } = require('./ambiente');

const doClube = (DB, slug) => DB.Jogadores.todos().filter(j => j.timeId === `c_${slug}`);

test('elenco na data: quem saiu só aparece antes da saída e quem chegou só depois', () => {
  const { DB } = novoAmbiente({ comp: 'bra2026' });
  const saiu = doClube(DB, 'palmeiras').find(j => j.ate);
  const chegou = doClube(DB, 'palmeiras').find(j => j.desde);
  assert.ok(saiu && chegou, 'o Palmeiras tem saídas e chegadas na temporada');
  assert.equal(DB.Jogadores.naData(saiu, '2026-01-28T16:00'), true);
  assert.equal(DB.Jogadores.naData(saiu, saiu.ate), false, 'no dia da saída já não conta');
  assert.equal(DB.Jogadores.naData(chegou, chegou.desde), true);
  assert.equal(DB.Jogadores.naData(chegou, '2026-01-27'), false);
  assert.equal(DB.Jogadores.saiu(saiu), true);
});

test('cada clube tem um elenco completo no início do campeonato', () => {
  const { DB } = novoAmbiente({ comp: 'bra2026' });
  DB.Times.all().forEach(t => {
    const noInicio = DB.Jogadores.todos().filter(j => j.timeId === t.id && DB.Jogadores.naData(j, '2026-01-28'));
    assert.ok(noInicio.length >= 22, `${t.nome}: ${noInicio.length} jogadores em 28/01`);
    assert.ok(noInicio.some(j => j.posicao === 'Goleiro'), `${t.nome} tem goleiro`);
  });
});

test('número na data segue as trocas registradas', () => {
  const { DB } = novoAmbiente({ comp: 'bra2026' });
  const j = DB.Jogadores.todos().find(x => x.nome === 'Gilberto Moraes');
  assert.equal(j.numero, 2);
  assert.equal(DB.Jogadores.numeroNaData(j, '2026-02-01'), 2);
  assert.equal(DB.Jogadores.numeroNaData(j, '2026-08-01T21:30'), 12);
  assert.equal(DB.Jogadores.naDataComNumero(j, '2026-08-01').numero, 12);
  assert.equal(DB.Jogadores.get(j.id).numero, 2, 'a cópia não altera o cadastro');
});

test('quem já tinha os elencos antigos recebe os jogadores e as datas sem perder edições', () => {
  const novo = novoAmbiente({ comp: 'bra2026' });
  const antes = novo.pegar('NUMEROS_ANTES_TEMPORADA');
  const armazenamento = novo.contexto.localStorage;
  // Simula a versão multi-2: sem datas nem histórico de números, sem quem já tinha saído,
  // e com o número do elenco de outubro.
  const ids = Object.keys(antes);
  const [mudaNumero, editado] = ids;
  const removidos = new Set(novo.DB.Jogadores.todos().filter(j => j.ate && j.ate < '2026-10-01').map(j => j.id));
  const antigos = novo.DB.Jogadores.todos().filter(j => !removidos.has(j.id)).map(j => {
    const { desde, ate, nums, ...resto } = j;
    if (j.id in antes) resto.numero = antes[j.id];
    if (j.id === editado) resto.numero = 99;     // editado no painel
    return resto;
  });
  armazenamento.setItem('fs_jogadores', JSON.stringify(antigos));
  armazenamento.setItem('fs_jogos', JSON.stringify([{ id: 'g1', competicaoId: 'bra2026', mandanteId: 'c_flamengo', visitanteId: 'c_palmeiras', data: '2026-02-01T16:00', status: 'encerrado', golsMandante: 1, golsVisitante: 0 }]));
  armazenamento.setItem('fs_seed_version', 'multi-2');

  const { DB } = novoAmbiente({ comp: 'bra2026', armazenamento });
  assert.equal(armazenamento.getItem('fs_seed_version'), 'multi-3');
  const seed = new Map(novo.DB.Jogadores.todos().map(j => [j.id, j]));
  removidos.forEach(id => assert.ok(DB.Jogadores.get(id), `voltou ${seed.get(id).nome}`));
  assert.equal(DB.Jogadores.get(mudaNumero).numero, seed.get(mudaNumero).numero, 'número do início da temporada');
  assert.equal(DB.Jogadores.get(editado).numero, 99, 'número editado no painel fica');
  assert.equal(DB.Jogos.todos().length, 1, 'jogos ficam');
  // Sem edições, nada precisa ir para o banco.
  const paraEnviar = Array.from(DB.Sincronia.paraEnviar('fs_jogadores'), j => j.id);
  assert.deepEqual(paraEnviar, [editado]);
});
