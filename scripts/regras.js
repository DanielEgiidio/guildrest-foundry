// Guildrest · Mesa: as regras puras do módulo (sem Foundry, sem DOM), testadas em Node (`node --test tests/*.test.js`).
// O guildrest-mesa.js passa o que o Foundry sabe (usuários, ator, sistema) e decide só o efeito.

export const MAX_POR_LOTE = 40;
export const MAX_BYTES_POR_LOTE = 3 * 1024 * 1024;
export const MAX_RETRATO_BYTES = 256 * 1024;
export const PADRAO_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** O nível OWNER do Foundry (CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER). */
export const NIVEL_DONO = 3;

/** Os tipos de ator que são personagem de jogador: dnd5e e pf2e têm "character"; nos outros, os nomes comuns. */
const TIPOS_DE_PERSONAGEM = {
	dnd5e: ['character'],
	pf2e: ['character'],
	outro: ['character', 'pc', 'player', 'hero', 'personagem']
};

/**
 * Os tipos de ator que contam como personagem neste sistema. Num sistema que não tem nenhum dos nomes comuns
 * (tiposDoSistema é game.documentTypes.Actor), devolve null: vale qualquer tipo com dono jogador explícito.
 */
export function tiposDePersonagem(sistema, tiposDoSistema = []) {
	const conhecidos = TIPOS_DE_PERSONAGEM[sistema] ?? TIPOS_DE_PERSONAGEM.outro;
	if (sistema === 'dnd5e' || sistema === 'pf2e') return conhecidos;
	const existentes = conhecidos.filter((tipo) => tiposDoSistema.includes(tipo));
	return existentes.length ? existentes : null;
}

/**
 * O primeiro jogador (não mestre) que é dono do ator por permissão EXPLÍCITA (ownership[usuario] = OWNER). A
 * permissão padrão (ownership.default) nunca escolhe dono: um ator aberto a todos não é de ninguém.
 */
export function donoExplicito(ator, usuarios) {
	const permissoes = ator?.ownership ?? {};
	for (const usuario of usuarios ?? []) {
		if (usuario.isGM || !PADRAO_ID.test(usuario.id ?? '')) continue;
		if ((permissoes[usuario.id] ?? 0) >= NIVEL_DONO) {
			return { id: usuario.id, nome: (usuario.name || usuario.id).slice(0, 120) };
		}
	}
	return undefined;
}

/** O ator vai à Guildrest: tipo de personagem do sistema e um jogador dono por permissão explícita. */
export function ehPersonagemDeJogador(ator, usuarios, sistema, tiposDoSistema) {
	if (!PADRAO_ID.test(ator?.id ?? '')) return false;
	const tipos = tiposDePersonagem(sistema, tiposDoSistema);
	if (tipos && !tipos.includes(ator.type)) return false;
	return !!donoExplicito(ator, usuarios);
}

/** Só um aparelho envia: o do mestre ativo (ou qualquer mestre, se o Foundry ainda não escolheu um ativo). */
export function souQuemEnvia(usuario, mestreAtivo) {
	return !!usuario?.isGM && (!mestreAtivo || mestreAtivo.id === usuario.id);
}

/**
 * A migração da chave da 1.0.0 (configuração de mundo, que todo jogador recebia). Só o mestre migra. A chave
 * antiga continua valendo (a Guildrest não a recusa, para não quebrar quem usa), mas pode ter vazado: o aviso
 * pede uma nova. Devolve null quando não há nada a fazer.
 */
export function migracaoDaChave({ ehMestre, antiga, local }) {
	if (!ehMestre || !antiga) return null;
	return { novaLocal: local || antiga, apagarDoMundo: true, pedirChaveNova: true };
}

/** O que fazer com a resposta da API. A notificação de falha sai uma vez por sessão (quem chama guarda). */
export function classificarResposta(status) {
	if (status === null || status === undefined) return 'rede';
	if (status >= 200 && status < 300) return 'ok';
	if (status === 401) return 'chave';
	if (status === 422) return 'recusado';
	if (status === 429) return 'limite';
	if (status >= 500) return 'servidor';
	return 'outro';
}

/** A assinatura do que foi mandado de um personagem (o retrato pelo tamanho): não repete o que não mudou. */
export function assinaturaDe(personagem) {
	const { retrato, ...resto } = personagem;
	return JSON.stringify({ ...resto, retrato: retrato ? retrato.length : 0 });
}

/** Lotes de até 40 personagens e ~3 MB (a API aceita até 4 MiB por chamada). */
export function emLotes(lista, maxPorLote = MAX_POR_LOTE, maxBytes = MAX_BYTES_POR_LOTE) {
	const lotes = [];
	let atual = [];
	let bytes = 0;
	for (const personagem of lista) {
		const tamanho = JSON.stringify(personagem).length;
		if (atual.length && (atual.length >= maxPorLote || bytes + tamanho > maxBytes)) {
			lotes.push(atual);
			atual = [];
			bytes = 0;
		}
		atual.push(personagem);
		bytes += tamanho;
	}
	if (atual.length) lotes.push(atual);
	return lotes;
}

/** O tamanho do conteúdo de um data URL base64 depois de decodificado. */
export function tamanhoDecodificado(dataURL) {
	const base64 = dataURL.slice(dataURL.indexOf(',') + 1);
	const sobra = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
	return Math.floor((base64.length * 3) / 4) - sobra;
}

/** O tipo declarado no data URL ("image/webp", "image/png"…). */
export function tipoDoDataURL(dataURL) {
	const achado = /^data:([^;,]+)/.exec(dataURL ?? '');
	return achado ? achado[1].toLowerCase() : '';
}

/**
 * Escolhe o retrato que cabe: tenta webp em três qualidades; o navegador sem webp (o Safari devolve PNG para
 * "image/webp") não entra no laço inútil: aceita o PNG se couber, senão tenta jpeg. gerar(tipo, qualidade)
 * é o canvas.toDataURL. Nada cabe: null.
 */
export function escolherRetrato(gerar, maxBytes = MAX_RETRATO_BYTES) {
	for (const qualidade of [0.85, 0.7, 0.5]) {
		const dataURL = gerar('image/webp', qualidade);
		if (tipoDoDataURL(dataURL) !== 'image/webp') {
			if (tipoDoDataURL(dataURL) === 'image/png' && tamanhoDecodificado(dataURL) <= maxBytes) return dataURL;
			return escolherJpeg(gerar, maxBytes);
		}
		if (tamanhoDecodificado(dataURL) <= maxBytes) return dataURL;
	}
	return null;
}

function escolherJpeg(gerar, maxBytes) {
	for (const qualidade of [0.85, 0.7, 0.5]) {
		const dataURL = gerar('image/jpeg', qualidade);
		if (tipoDoDataURL(dataURL) === 'image/jpeg' && tamanhoDecodificado(dataURL) <= maxBytes) return dataURL;
	}
	return null;
}
