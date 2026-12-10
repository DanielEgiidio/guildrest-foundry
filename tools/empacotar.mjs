// Gera o pacote que o app serve em https://app.guildrest.com/foundry/, sem dependências.
// Uso: node tools/empacotar.mjs [pasta de saída]   (padrão: dist/; para publicar: <app>/web/static/foundry)
// O zip leva só o que o Foundry precisa, com module.json na raiz, e tem a versão no nome
// (guildrest-mesa-v<versão>.zip): o manifest aponta sempre para o zip da própria versão, e os zips antigos
// continuam no ar para quem ainda não atualizou. Confere antes que o "download" bate com esse nome.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(fileURLToPath(import.meta.url), '..', '..');
const incluir = ['module.json', 'LICENSE', 'README.md', 'CHANGELOG.md', 'scripts', 'languages'];
const manifesto = JSON.parse(readFileSync(join(raiz, 'module.json'), 'utf8'));
const tag = `v${manifesto.version}`;
const nomeDoZip = `${manifesto.id}-${tag}.zip`;
const enderecoBase = 'https://app.guildrest.com/foundry/';
if (manifesto.download !== `${enderecoBase}${nomeDoZip}` || manifesto.manifest !== `${enderecoBase}module.json`) {
	console.error(`module.json: manifest devia ser ${enderecoBase}module.json e download ${enderecoBase}${nomeDoZip}`);
	process.exit(1);
}

function arquivosDe(caminho) {
	const completo = join(raiz, caminho);
	if (statSync(completo).isFile()) return [completo];
	return readdirSync(completo).flatMap((nome) => arquivosDe(join(caminho, nome)));
}

const tabelaCrc = Array.from({ length: 256 }, (_, indice) => {
	let valor = indice;
	for (let bit = 0; bit < 8; bit++) valor = valor & 1 ? 0xedb88320 ^ (valor >>> 1) : valor >>> 1;
	return valor >>> 0;
});
function crc32(dados) {
	let crc = 0xffffffff;
	for (const byte of dados) crc = tabelaCrc[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

// zip "stored" (sem compressão): os arquivos são pequenos e o formato fica simples de conferir.
const locais = [];
const centrais = [];
let deslocamento = 0;
for (const arquivo of incluir.flatMap(arquivosDe)) {
	const nome = Buffer.from(relative(raiz, arquivo).split(sep).join('/'), 'utf8');
	const dados = readFileSync(arquivo);
	const crc = crc32(dados);
	const local = Buffer.alloc(30);
	local.writeUInt32LE(0x04034b50, 0);
	local.writeUInt16LE(20, 4);
	local.writeUInt16LE(0x0800, 6); // nomes em UTF-8
	local.writeUInt32LE(crc, 14);
	local.writeUInt32LE(dados.length, 18);
	local.writeUInt32LE(dados.length, 22);
	local.writeUInt16LE(nome.length, 26);
	const central = Buffer.alloc(46);
	central.writeUInt32LE(0x02014b50, 0);
	central.writeUInt16LE(20, 4);
	central.writeUInt16LE(20, 6);
	central.writeUInt16LE(0x0800, 8);
	central.writeUInt32LE(crc, 16);
	central.writeUInt32LE(dados.length, 20);
	central.writeUInt32LE(dados.length, 24);
	central.writeUInt16LE(nome.length, 28);
	central.writeUInt32LE(deslocamento, 42);
	locais.push(local, nome, dados);
	centrais.push(central, nome);
	deslocamento += local.length + nome.length + dados.length;
}
const diretorio = Buffer.concat(centrais);
const fim = Buffer.alloc(22);
fim.writeUInt32LE(0x06054b50, 0);
fim.writeUInt16LE(centrais.length / 2, 8);
fim.writeUInt16LE(centrais.length / 2, 10);
fim.writeUInt32LE(diretorio.length, 12);
fim.writeUInt32LE(deslocamento, 16);
const zip = Buffer.concat([...locais, diretorio, fim]);

const saida = process.argv[2] ? resolve(process.argv[2]) : join(raiz, 'dist');
mkdirSync(saida, { recursive: true });
writeFileSync(join(saida, nomeDoZip), zip);
for (const arquivo of ['module.json', 'README.md', 'CHANGELOG.md', 'LICENSE']) {
	writeFileSync(join(saida, arquivo), readFileSync(join(raiz, arquivo)));
}
const resumo = createHash('sha256').update(zip).digest('hex');
console.log(`${join(saida, nomeDoZip)} (${centrais.length / 2} arquivos, ${zip.length} bytes, sha256 ${resumo})`);
