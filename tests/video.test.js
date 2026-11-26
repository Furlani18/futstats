const test = require('node:test');
const assert = require('node:assert');
const { novoAmbiente } = require('./ambiente');

test('youtubeId reconhece os formatos de link do YouTube', () => {
  const { DB } = novoAmbiente();
  const id = 'dQw4w9WgXcQ';
  [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&t=95s`,
    `https://m.youtube.com/watch?feature=share&v=${id}`,
    `https://youtu.be/${id}`,
    `https://youtu.be/${id}?si=abc123&t=12`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}?start=10`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://www.youtube.com/live/${id}`,
    `youtube.com/watch?v=${id}`,
    `  ${id}  `,
  ].forEach(url => assert.strictEqual(DB.Util.youtubeId(url), id, url));
});

test('youtubeId recusa o que não é vídeo do YouTube', () => {
  const { DB } = novoAmbiente();
  ['', null, undefined, 'https://vimeo.com/123456', 'https://www.youtube.com/@canal',
    'https://www.youtube.com/watch?v=curto', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'texto qualquer']
    .forEach(url => assert.strictEqual(DB.Util.youtubeId(url), null, String(url)));
});

test('tempoVideo converte os formatos de tempo em segundos', () => {
  const { DB } = novoAmbiente();
  assert.strictEqual(DB.Util.tempoVideo('1:42'), 102);
  assert.strictEqual(DB.Util.tempoVideo('0:05'), 5);
  assert.strictEqual(DB.Util.tempoVideo('1:02:03'), 3723);
  assert.strictEqual(DB.Util.tempoVideo('95'), 95);
  assert.strictEqual(DB.Util.tempoVideo('1m42s'), 102);
  assert.strictEqual(DB.Util.tempoVideo('95s'), 95);
  assert.strictEqual(DB.Util.tempoVideo(''), null);
  assert.strictEqual(DB.Util.tempoVideo(null), null);
  assert.ok(Number.isNaN(DB.Util.tempoVideo('1:75')));
  assert.ok(Number.isNaN(DB.Util.tempoVideo('abc')));
  assert.strictEqual(DB.Util.formatarTempoVideo(102), '1:42');
  assert.strictEqual(DB.Util.formatarTempoVideo(3723), '1:02:03');
});
