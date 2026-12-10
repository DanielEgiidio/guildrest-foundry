// Guildrest · Mesa: o módulo da Guildrest para o Foundry VTT (licença MIT).
//
// O que faz:
//   1. Combate: avisa a Mesa da Guildrest de quem está agindo, para a palavra seguir a iniciativa. Só
//      ordem, turno e rodada; personagens de jogador vão com o id do ator e o nome; os combatentes do
//      mestre e os ocultos vão como "vez do mestre", sem nome e sem ator.
//   2. Personagens (1.1.0): manda os atores que têm um jogador como dono (nome, sistema, um resumo curto
//      como "Bárbaro, nível 6", o usuário dono no Foundry e o retrato reduzido a 256 px), para o mestre
//      ligar cada um ao membro da guilda e o personagem aparecer no perfil. Fichas, rolagens, mapas,
//      diários e atores do mestre não saem.
//
// Por onde vai:
//   - Foundry aberto dentro do Portal da Guildrest: o combate vai por postMessage para a janela da Mesa,
//     no próprio navegador do mestre, sem servidor.
//   - Foundry fora do Portal (hospedado ou local, como http://localhost:30000): POST para a API da
//     Guildrest com a chave da guilda no cabeçalho X-Chave-Guilda, sem cookie.
//
// Segurança: a chave fica só no navegador do mestre (configuração de cliente, no localStorage). Uma
// configuração de mundo é sincronizada para todos os jogadores, e qualquer um a leria pelo console.
// Só o aparelho do mestre ativo envia.
//
// As regras puras (quem envia, a migração da chave, o filtro de atores, os lotes, o retrato) estão em
// regras.js, com testes em Node (tests/).

import {
	PADRAO_ID,
	assinaturaDe,
	classificarResposta,
	donoExplicito,
	ehPersonagemDeJogador,
	emLotes,
	escolherRetrato,
	migracaoDaChave,
	souQuemEnvia as regraDeQuemEnvia
} from './regras.js';

const MODULO = 'guildrest-mesa';
const FONTE = 'guildrest-mesa';
const SERVIDOR_PADRAO = 'https://app.guildrest.com';
const ESPERA_PERSONAGENS_MS = 2000;
const LADO_DO_RETRATO = 256;

Hooks.once('init', () => {
	// A chave nova: só no navegador de quem colou (localStorage). O Foundry v13 também tem o escopo
	// "user", mas ele fica no banco do mundo; "client" é o único que nunca sai deste aparelho.
	game.settings.register(MODULO, 'chaveLocal', {
		name: 'GUILDREST.chave',
		hint: 'GUILDREST.chaveDica',
		scope: 'client',
		config: true,
		restricted: true,
		type: String,
		default: ''
	});
	// A chave antiga (1.0.0) era de mundo: fica registrada escondida só para ser apagada no ready.
	game.settings.register(MODULO, 'chave', {
		scope: 'world',
		config: false,
		type: String,
		default: ''
	});
	game.settings.register(MODULO, 'servidor', {
		name: 'GUILDREST.servidor',
		hint: 'GUILDREST.servidorDica',
		scope: 'world',
		config: true,
		restricted: true,
		type: String,
		default: SERVIDOR_PADRAO
	});
	game.settings.register(MODULO, 'enviarPersonagens', {
		name: 'GUILDREST.enviarPersonagens',
		hint: 'GUILDREST.enviarPersonagensDica',
		scope: 'world',
		config: true,
		restricted: true,
		type: Boolean,
		default: true
	});
});

/** Só um aparelho envia: o do mestre ativo. */
function souQuemEnvia() {
	return regraDeQuemEnvia(game.user, game.users?.activeGM);
}

// Os avisos que saem uma vez por sessão (a mesma falha não enche a tela a cada lote).
const avisados = new Set();
function avisarUmaVez(chaveDoTexto, tipo = 'warn') {
	if (avisados.has(chaveDoTexto)) return;
	avisados.add(chaveDoTexto);
	ui.notifications?.[tipo](game.i18n.localize(chaveDoTexto), { permanent: tipo === 'warn' });
}

/** Dentro do Portal, a janela de cima é a Mesa (outra origem): só o navegador do mestre ouve. */
function dentroDoPortal() {
	try {
		return window.top !== window.self;
	} catch {
		return true;
	}
}

function chaveDaGuilda() {
	return game.settings.get(MODULO, 'chaveLocal') || '';
}

function enderecoDoServidor() {
	return (game.settings.get(MODULO, 'servidor') || SERVIDOR_PADRAO).replace(/\/+$/, '');
}

/** Chama a API da Guildrest com a chave, sem cookie. Devolve a resposta ou null se a rede falhou. */
async function chamarGuildrest(caminho, corpo) {
	const chave = chaveDaGuilda();
	if (!chave) return null;
	try {
		const resposta = await fetch(`${enderecoDoServidor()}${caminho}`, {
			method: 'POST',
			credentials: 'omit',
			headers: { 'Content-Type': 'application/json', 'X-Chave-Guilda': chave },
			body: JSON.stringify(corpo)
		});
		if (resposta.status === 401) avisarUmaVez('GUILDREST.chaveRecusada');
		return resposta;
	} catch (erro) {
		console.warn(`${MODULO}: não deu para falar com a Guildrest`, erro);
		return null;
	}
}

/**
 * A chave da 1.0.0 morava numa configuração de mundo, que todo jogador recebe. No ready, o mestre leva a
 * chave para o próprio navegador (para não parar de funcionar) e apaga a do mundo; como ela pode ter sido
 * vista, o aviso pede uma chave nova no Painel do Mestre.
 */
async function tirarAChaveDoMundo() {
	const migracao = migracaoDaChave({ ehMestre: !!game.user?.isGM, antiga: game.settings.get(MODULO, 'chave'), local: chaveDaGuilda() });
	if (!migracao) return;
	if (migracao.novaLocal !== chaveDaGuilda()) await game.settings.set(MODULO, 'chaveLocal', migracao.novaLocal);
	await game.settings.set(MODULO, 'chave', '');
	if (migracao.pedirChaveNova) avisarUmaVez('GUILDREST.chaveMudouDeLugar');
}

/** O mestre ativo sem a chave neste navegador (fora do Portal): o combate e os personagens não saem daqui. */
function avisarSemChave() {
	if (souQuemEnvia() && !dentroDoPortal() && !chaveDaGuilda()) avisarUmaVez('GUILDREST.semChaveNesteNavegador');
}

// ------------------------------------------------------------------ combate

/** A linha de cada combatente na ordem do Foundry, sem nada que revele o mestre. */
function linhaDe(combatente) {
	const ator = combatente.actor;
	// dono jogador só por permissão explícita: um monstro aberto a todos (ownership.default) continua do mestre
	const deJogador = !combatente.hidden && !!ator && !!donoDe(ator);
	if (!deJogador) return { jogador: false };
	return { jogador: true, atorId: ator.id, nome: combatente.name ?? ator.name ?? '' };
}

/**
 * O combate como a API espera (ator_id). A 1.0.0 mandava atorId também para a API, que o ignorava: a
 * vez chegava sem o ator e o vínculo com a pessoa nunca batia fora do Portal. O Portal (postMessage)
 * continua com atorId, que é o que a Mesa lê lá.
 */
function paraAPI(pedido) {
	if (!pedido.combatentes) return pedido;
	const combatentes = pedido.combatentes.map(({ atorId, ...resto }) => (atorId ? { ...resto, ator_id: atorId } : resto));
	return { ...pedido, combatentes };
}

function pedidoDo(combate, evento) {
	if (evento === 'fim') return { evento };
	const turnos = combate.turns ?? [];
	return {
		evento,
		combatentes: turnos.slice(0, 40).map(linhaDe),
		turno: Math.max(0, combate.turn ?? 0),
		rodada: Math.max(0, combate.round ?? 0)
	};
}

async function avisarCombate(combate, evento) {
	if (!souQuemEnvia()) return;
	const pedido = pedidoDo(combate, evento);
	if (dentroDoPortal()) {
		window.parent.postMessage({ fonte: FONTE, combate: pedido }, '*');
		return;
	}
	await chamarGuildrest('/api/integracao/foundry/combate', paraAPI(pedido));
}

// Por que updateCombat e não combatTurn: o combatTurn dispara só no aparelho de quem passou o turno,
// antes de salvar; o updateCombat chega a todos depois de salvo.
Hooks.on('updateCombat', (combate, mudanca) => {
	if (!combate.started) return;
	const comecou = 'round' in mudanca && mudanca.round === 1 && (combate.previous?.round ?? 0) === 0;
	if (comecou) return void avisarCombate(combate, 'inicio');
	if ('turn' in mudanca || 'round' in mudanca) void avisarCombate(combate, 'turno');
});

Hooks.on('combatStart', (combate) => void avisarCombate(combate, 'inicio'));

Hooks.on('deleteCombat', (combate) => {
	if (combate.started) void avisarCombate(combate, 'fim');
});

// ------------------------------------------------------------------ personagens

/** O sistema do mundo como a Guildrest entende. */
function sistemaDoMundo() {
	const id = game.system?.id;
	return id === 'dnd5e' || id === 'pf2e' ? id : 'outro';
}

/** O resumo curto ("Bárbaro, nível 6"); cada sistema tem o seu jeito. Sem dado, null. */
function resumoDe(ator) {
	try {
		if (game.system?.id === 'dnd5e') return resumoDnd5e(ator);
		if (game.system?.id === 'pf2e') return resumoPf2e(ator);
	} catch (erro) {
		console.debug(`${MODULO}: resumo indisponível para ${ator.id}`, erro);
	}
	return null;
}

function comNivel(classes, nivel) {
	const temNivel = Number.isFinite(nivel) && nivel > 0;
	if (classes && temNivel) return game.i18n.format('GUILDREST.resumoClasseNivel', { classes, nivel });
	if (classes) return classes;
	if (temNivel) return game.i18n.format('GUILDREST.resumoNivel', { nivel });
	return null;
}

// dnd5e: actor.classes é um objeto com os itens de classe (cada um com system.levels) e
// actor.system.details.level é o nível total do personagem.
function resumoDnd5e(ator) {
	const classes = Object.values(ator.classes ?? {});
	const nomes = classes.length > 1
		? classes.map((classe) => `${classe.name} ${classe.system?.levels ?? ''}`.trim())
		: classes.map((classe) => classe.name);
	return comNivel(nomes.filter(Boolean).join(' / '), Number(ator.system?.details?.level));
}

// pf2e: actor.class é o item da classe (ou null) e actor.level o nível.
function resumoPf2e(ator) {
	return comNivel(ator.class?.name ?? '', Number(ator.level));
}

/** O jogador dono do ator por permissão explícita (nunca pela permissão padrão). */
function donoDe(ator) {
	return donoExplicito(ator, game.users ?? []);
}

/** O ator é personagem de jogador: tipo de personagem do sistema e dono jogador explícito. */
function ehDeJogador(ator) {
	return ehPersonagemDeJogador(ator, game.users ?? [], sistemaDoMundo(), game.documentTypes?.Actor ?? []);
}

function ehPadrao(caminho) {
	if (!caminho) return true;
	const padroes = [globalThis.CONST?.DEFAULT_TOKEN, globalThis.Actor?.DEFAULT_ICON, 'icons/svg/mystery-man.svg'];
	return padroes.filter(Boolean).includes(caminho);
}

const retratosProntos = new Map(); // ator → { caminho, dataURL } (vale enquanto o caminho for o mesmo)

/**
 * Reduz a imagem do ator a um quadrado de 256 px num canvas: no Foundry local a URL da imagem não é pública,
 * então o módulo manda os bytes. Imagem de outro site sem CORS suja o canvas: sai sem retrato. O cache é por
 * ator e caminho; trocar a imagem no ator (updateActor com img) apaga o do ator.
 */
async function retratoDe(ator) {
	const caminho = ator.img;
	if (ehPadrao(caminho)) return null;
	const pronto = retratosProntos.get(ator.id);
	if (pronto?.caminho === caminho) return pronto.dataURL;
	const dataURL = await reduzirImagem(caminho).catch((erro) => {
		console.debug(`${MODULO}: retrato indisponível (${caminho})`, erro);
		return null;
	});
	retratosProntos.set(ator.id, { caminho, dataURL });
	return dataURL;
}

async function reduzirImagem(caminho) {
	const imagem = new Image();
	imagem.crossOrigin = 'anonymous';
	imagem.decoding = 'async';
	imagem.src = caminho;
	await imagem.decode();
	const lado = Math.min(imagem.naturalWidth, imagem.naturalHeight);
	if (!lado) return null;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = LADO_DO_RETRATO;
	const contexto = canvas.getContext('2d');
	// recorte central em quadrado, como o medalhão do perfil
	const origemX = (imagem.naturalWidth - lado) / 2;
	const origemY = (imagem.naturalHeight - lado) / 2;
	contexto.drawImage(imagem, origemX, origemY, lado, lado, 0, 0, LADO_DO_RETRATO, LADO_DO_RETRATO);
	return escolherRetrato((tipo, qualidade) => canvas.toDataURL(tipo, qualidade));
}

const enviados = new Map(); // ator → assinatura do que já foi mandado (não repete o mesmo)
const falhos = new Map(); // ator → assinatura que a Guildrest recusou (não manda de novo em laço)
const pendentes = new Set();
const removidos = new Set(); // apagados no Foundry
const semDono = new Set(); // continuam no Foundry, mas perderam o jogador dono
let espera = null;

function agendarEnvio() {
	clearTimeout(espera);
	espera = setTimeout(() => void enviarPendentes(), ESPERA_PERSONAGENS_MS);
}

function podeMandarPersonagens() {
	return souQuemEnvia() && !!chaveDaGuilda() && game.settings.get(MODULO, 'enviarPersonagens');
}

function marcarAtor(ator) {
	if (!PADRAO_ID.test(ator.id ?? '')) return;
	if (ehDeJogador(ator)) {
		pendentes.add(ator.id);
		removidos.delete(ator.id);
		semDono.delete(ator.id);
	} else if (enviados.has(ator.id)) {
		// deixou de ser personagem de jogador: a Guildrest guarda a linha (vínculo e "esconder"), sem o dono
		semDono.add(ator.id);
		pendentes.delete(ator.id);
	}
}

async function personagemDe(ator) {
	const personagem = {
		ator_id: ator.id,
		nome: (ator.name || ator.id).slice(0, 120),
		sistema: sistemaDoMundo(),
		resumo: resumoDe(ator)?.slice(0, 120) ?? null,
		retrato: await retratoDe(ator)
	};
	const dono = donoDe(ator);
	if (dono) personagem.foundry_usuario = dono;
	return personagem;
}

/** Avisa uma vez por sessão o que a Guildrest recusou ou não conseguiu receber. */
function avisarResposta(resposta) {
	const situacao = classificarResposta(resposta ? resposta.status : null);
	if (situacao === 'recusado') avisarUmaVez('GUILDREST.personagensRecusados');
	else if (situacao === 'servidor') avisarUmaVez('GUILDREST.guildrestFora');
	return situacao;
}

async function mandarLote(corpo, aoAceitar, aoRecusar) {
	const resposta = await chamarGuildrest('/api/integracao/foundry/personagens', corpo);
	const situacao = avisarResposta(resposta);
	if (situacao === 'ok') {
		const lido = await resposta.json().catch(() => ({}));
		const recusados = new Set((lido?.recusados ?? []).map((recusado) => recusado.ator_id));
		if (recusados.size) avisarUmaVez('GUILDREST.limiteDaGuilda');
		aoAceitar(recusados);
	} else if (situacao === 'recusado' || situacao === 'servidor') {
		aoRecusar();
	}
}

async function enviarPendentes() {
	if (!podeMandarPersonagens()) return;
	const lista = [];
	for (const id of pendentes) {
		const ator = game.actors?.get(id);
		if (!ator || !ehDeJogador(ator)) continue;
		const personagem = await personagemDe(ator);
		const assinatura = assinaturaDe(personagem);
		if (enviados.get(id) === assinatura || falhos.get(id) === assinatura) continue;
		lista.push(personagem);
	}
	pendentes.clear();
	const apagar = [...removidos];
	const tirarDono = [...semDono];
	removidos.clear();
	semDono.clear();
	for (const lote of emLotes(lista)) {
		await mandarLote(
			{ personagens: lote },
			(recusados) => {
				for (const personagem of lote) {
					const assinatura = assinaturaDe(personagem);
					if (recusados.has(personagem.ator_id)) falhos.set(personagem.ator_id, assinatura);
					else enviados.set(personagem.ator_id, assinatura);
				}
			},
			// o mesmo lote não volta enquanto nada mudar nele (sem laço contra a recusa)
			() => lote.forEach((personagem) => falhos.set(personagem.ator_id, assinaturaDe(personagem)))
		);
	}
	if (apagar.length || tirarDono.length) {
		const corpo = { personagens: [] };
		if (apagar.length) corpo.removidos = apagar;
		if (tirarDono.length) corpo.sem_dono = tirarDono;
		await mandarLote(
			corpo,
			() => [...apagar, ...tirarDono].forEach((id) => enviados.delete(id)),
			() => {}
		);
	}
}

Hooks.once('ready', async () => {
	await tirarAChaveDoMundo();
	avisarSemChave();
	if (!podeMandarPersonagens()) return;
	game.actors?.forEach((ator) => {
		if (ehDeJogador(ator)) marcarAtor(ator);
	});
	agendarEnvio();
});

Hooks.on('createActor', (ator) => {
	if (!podeMandarPersonagens()) return;
	marcarAtor(ator);
	agendarEnvio();
});

Hooks.on('updateActor', (ator, mudanca) => {
	if (!podeMandarPersonagens()) return;
	if ('img' in (mudanca ?? {})) retratosProntos.delete(ator.id);
	marcarAtor(ator);
	agendarEnvio();
});

Hooks.on('deleteActor', (ator) => {
	retratosProntos.delete(ator.id);
	if (!podeMandarPersonagens() || !PADRAO_ID.test(ator.id ?? '')) return;
	if (!ehDeJogador(ator) && !enviados.has(ator.id)) return;
	pendentes.delete(ator.id);
	semDono.delete(ator.id);
	removidos.add(ator.id);
	agendarEnvio();
});

// Trocar de classe ou subir de nível mexe nos itens de classe (dnd5e, pf2e), não no ator.
for (const evento of ['createItem', 'updateItem', 'deleteItem']) {
	Hooks.on(evento, (item) => {
		const ator = item.parent;
		if (!ator || item.type !== 'class' || !podeMandarPersonagens()) return;
		marcarAtor(ator);
		agendarEnvio();
	});
}
