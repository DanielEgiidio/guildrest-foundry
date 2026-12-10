// Testes das regras puras do módulo (sem Foundry): node --test tests/*.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
	assinaturaDe,
	classificarResposta,
	donoExplicito,
	ehPersonagemDeJogador,
	emLotes,
	escolherRetrato,
	migracaoDaChave,
	souQuemEnvia,
	tamanhoDecodificado,
	tiposDePersonagem
} from '../scripts/regras.js';

const mestre = { id: 'mestre0000000001', name: 'Mestre', isGM: true };
const ana = { id: 'ana0000000000001', name: 'Ana', isGM: false };
const bruno = { id: 'bruno00000000001', name: 'Bruno', isGM: false };
const usuarios = [mestre, ana, bruno];

test('migração da chave da 1.0.0: move, apaga do mundo e pede chave nova', () => {
	assert.equal(migracaoDaChave({ ehMestre: false, antiga: 'gr_antiga', local: '' }), null, 'jogador não migra');
	assert.equal(migracaoDaChave({ ehMestre: true, antiga: '', local: 'gr_local' }), null, 'sem chave antiga, nada');
	assert.deepEqual(migracaoDaChave({ ehMestre: true, antiga: 'gr_antiga', local: '' }), { novaLocal: 'gr_antiga', apagarDoMundo: true, pedirChaveNova: true });
	assert.equal(migracaoDaChave({ ehMestre: true, antiga: 'gr_antiga', local: 'gr_nova' }).novaLocal, 'gr_nova', 'a local já colada fica');
});

test('só o mestre ativo envia', () => {
	assert.equal(souQuemEnvia(ana, mestre), false);
	assert.equal(souQuemEnvia(mestre, mestre), true);
	assert.equal(souQuemEnvia(mestre, null), true, 'sem mestre ativo escolhido, qualquer mestre');
	assert.equal(souQuemEnvia({ ...mestre, id: 'outroMestre00001' }, mestre), false, 'o outro mestre não repete');
	assert.equal(souQuemEnvia(undefined, mestre), false);
});

test('dono só por permissão explícita, nunca pela padrão', () => {
	assert.equal(donoExplicito({ ownership: { default: 3 } }, usuarios), undefined, 'aberto a todos não é de ninguém');
	assert.equal(donoExplicito({ ownership: { default: 0, [mestre.id]: 3 } }, usuarios), undefined, 'o mestre não conta');
	assert.equal(donoExplicito({ ownership: { [ana.id]: 2 } }, usuarios), undefined, 'observador não é dono');
	assert.deepEqual(donoExplicito({ ownership: { default: 3, [bruno.id]: 3 } }, usuarios), { id: bruno.id, nome: 'Bruno' });
});

test('filtro de atores: personagem de jogador por sistema', () => {
	const personagem = { id: 'lyra000000000001', type: 'character', ownership: { [ana.id]: 3 } };
	assert.equal(ehPersonagemDeJogador(personagem, usuarios, 'dnd5e'), true);
	assert.equal(ehPersonagemDeJogador({ ...personagem, type: 'npc' }, usuarios, 'dnd5e'), false, 'npc do jogador não vai');
	assert.equal(ehPersonagemDeJogador({ ...personagem, type: 'familiar' }, usuarios, 'pf2e'), false);
	assert.equal(ehPersonagemDeJogador({ ...personagem, ownership: { default: 3 } }, usuarios, 'pf2e'), false, 'só a padrão');
	assert.equal(ehPersonagemDeJogador({ ...personagem, id: 'id com espaço' }, usuarios, 'dnd5e'), false);
	// outro sistema: os nomes comuns que ele tiver; sem nenhum, vale qualquer tipo com dono explícito
	assert.deepEqual(tiposDePersonagem('outro', ['pc', 'npc']), ['pc']);
	assert.equal(ehPersonagemDeJogador({ ...personagem, type: 'pc' }, usuarios, 'outro', ['pc', 'npc']), true);
	assert.equal(ehPersonagemDeJogador({ ...personagem, type: 'npc' }, usuarios, 'outro', ['pc', 'npc']), false);
	assert.equal(tiposDePersonagem('outro', ['heroi', 'ameaca']), null);
	assert.equal(ehPersonagemDeJogador({ ...personagem, type: 'heroi' }, usuarios, 'outro', ['heroi', 'ameaca']), true);
});

test('lotes de até 40 e do teto de bytes; mais de 60 atores viram lotes, sem cortar ninguém', () => {
	const setenta = Array.from({ length: 70 }, (_, indice) => ({ ator_id: `ator${indice}`, nome: 'Figurante' }));
	const lotes = emLotes(setenta);
	assert.deepEqual(lotes.map((lote) => lote.length), [40, 30]);
	assert.equal(lotes.flat().length, 70);
	const pesados = Array.from({ length: 5 }, (_, indice) => ({ ator_id: `p${indice}`, retrato: 'x'.repeat(1000) }));
	assert.deepEqual(emLotes(pesados, 40, 2500).map((lote) => lote.length), [2, 2, 1]);
	assert.deepEqual(emLotes([]), []);
});

test('respostas da API e assinatura', () => {
	assert.equal(classificarResposta(200), 'ok');
	assert.equal(classificarResposta(401), 'chave');
	assert.equal(classificarResposta(422), 'recusado');
	assert.equal(classificarResposta(503), 'servidor');
	assert.equal(classificarResposta(null), 'rede');
	assert.equal(assinaturaDe({ ator_id: 'a', retrato: 'data:abc' }), assinaturaDe({ ator_id: 'a', retrato: 'data:xyz' }), 'o retrato conta pelo tamanho');
	assert.notEqual(assinaturaDe({ ator_id: 'a', nome: 'X' }), assinaturaDe({ ator_id: 'a', nome: 'Y' }));
});

test('retrato: webp que cabe; Safari devolve PNG sem laço inútil; senão jpeg', () => {
	const dataURL = (tipo, bytes) => `data:${tipo};base64,${Buffer.alloc(bytes).toString('base64')}`;
	assert.equal(tamanhoDecodificado(dataURL('image/png', 1000)), 1000);

	const chamadas = [];
	const webp = escolherRetrato((tipo, qualidade) => {
		chamadas.push([tipo, qualidade]);
		return dataURL('image/webp', qualidade > 0.8 ? 300_000 : 100_000);
	});
	assert.ok(webp.startsWith('data:image/webp'));
	assert.equal(chamadas.length, 2);

	const doSafari = [];
	const png = escolherRetrato((tipo) => {
		doSafari.push(tipo);
		return dataURL('image/png', 50_000);
	});
	assert.ok(png.startsWith('data:image/png'));
	assert.deepEqual(doSafari, ['image/webp'], 'o PNG que cabe vem na primeira');

	const grande = escolherRetrato((tipo, qualidade) => (tipo === 'image/webp' ? dataURL('image/png', 900_000) : dataURL('image/jpeg', qualidade < 0.8 ? 80_000 : 400_000)));
	assert.ok(grande.startsWith('data:image/jpeg'));
	assert.equal(escolherRetrato(() => dataURL('image/webp', 900_000)), null);
});
