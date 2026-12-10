# Guildrest · Mesa (módulo do Foundry VTT)

[English below](#english)

Liga o seu mundo do Foundry à guilda na [Guildrest](https://guildrest.com):

- **Combate:** a vez no combate guia a palavra na Mesa da Guildrest (modo Ordenado), sem o mestre tocar em nada.
- **Personagens:** os personagens dos jogadores aparecem no perfil de cada um na Guildrest, com nome, classe e nível e o retrato. Mudou o nível no Foundry, muda no perfil.

Funciona com o Foundry hospedado (Forge, servidor próprio, Portal da Guildrest) e com o Foundry **local** (`http://localhost:30000` ou o IP da sua rede). Foundry v12 e v13. Licença MIT.

## É seguro? Não é vírus

- **Código 100% aberto.** Tudo o que o módulo faz está neste repositório, em dois arquivos de JavaScript legíveis (`scripts/guildrest-mesa.js` e `scripts/regras.js`). Não há etapa de compilação, código minificado nem dependências de terceiros: o que você lê aqui é exatamente o que roda.
- **Não é um programa.** Não há `.exe`, instalador nem nada que rode no seu computador fora do Foundry. É um módulo comum do Foundry, que roda dentro da página do Foundry no navegador, com as mesmas limitações de qualquer site: não lê os seus arquivos, não instala nada e não tem acesso ao sistema.
- **Fala com um endereço só:** `https://app.guildrest.com`. Nenhum outro servidor, nenhum rastreador, nenhuma propaganda.
- **Manda pouco e diz o quê:** a lista exata está em [Quais dados saem do Foundry](#quais-dados-saem-do-foundry). Nada de fichas, chat, rolagens, mapas, e-mails ou senhas.
- **Dá para conferir o zip.** O zip instalado pelo Foundry é o mesmo do release no GitHub: compare o SHA-256 publicado em cada [release](https://github.com/DanielEgiidio/guildrest-foundry/releases) com o do arquivo baixado (`certutil -hashfile guildrest-mesa-v1.1.0.zip SHA256` no Windows, `shasum -a 256` no Mac e no Linux).
- **Licença MIT:** pode ler, copiar, auditar e modificar.

Achou algo estranho? Abra uma [issue](https://github.com/DanielEgiidio/guildrest-foundry/issues).

## Quais dados saem do Foundry

O módulo roda **só no navegador do mestre ativo** (os aparelhos dos jogadores não mandam nada) e fala só com o endereço configurado em "Endereço da Guildrest" (`https://app.guildrest.com`, por padrão).

**Combate** (`POST /api/integracao/foundry/combate`), a cada início, troca de turno e fim de combate:

- o evento (`inicio`, `turno`, `fim`), o número do turno e da rodada;
- para cada combatente **de jogador** e visível: o id do ator e o nome do combatente;
- combatentes do mestre e ocultos vão só como "vez do mestre": sem nome e sem ator.

**Personagens** (`POST /api/integracao/foundry/personagens`), ao abrir o mundo e quando um ator de jogador é criado, muda ou é apagado (com 2 s de espera para juntar mudanças). Só atores que têm um jogador como dono:

- o id do ator, o nome, o sistema do mundo (`dnd5e`, `pf2e` ou `outro`);
- um resumo curto: no D&D 5e as classes e o nível total (`actor.classes`, `system.details.level`); no Pathfinder 2e a classe e o nível (`actor.class`, `actor.level`); nos outros sistemas, nada;
- o id e o nome do usuário do Foundry dono do ator (para o mestre ligar ao membro certo);
- o retrato do ator recortado em quadrado e reduzido a 256 × 256 px em WebP (até 256 KiB). A imagem padrão (o boneco cinza) não vai;
- quando um ator é apagado ou deixa de ter jogador como dono: só o id dele, para sair da Guildrest.

**Não saem:** fichas, atributos, inventário, magias, rolagens, mensagens do chat, diários, mapas, cenas, tokens, atores do mestre, nomes de inimigos, e-mails ou senhas do Foundry.

Dá para desligar os personagens em **Configurações › Guildrest · Mesa › Mandar os personagens dos jogadores**; aí só o combate sai.

Na Guildrest, o personagem só aparece para os membros da guilda (nunca para visitantes nem para outras guildas), e cada jogador pode escondê-lo do próprio perfil.

## A chave da guilda

- A chave é a credencial da sua guilda para o módulo. Ela fica **só no navegador onde você colou** (configuração de cliente do Foundry, no `localStorage`). Os jogadores do mundo não recebem a chave.
- Usou outro computador ou navegador? Cole a chave de novo lá.
- Na versão 1.0.0 a chave era uma configuração do mundo, que o Foundry manda para todos os jogadores. A 1.1.0 move a chave para o navegador do mestre e apaga a do mundo na primeira vez que o mestre abre o mundo. Se você suspeita que alguém viu a chave antiga, gere outra no Painel do Mestre (a anterior para de valer na hora).
- A chave só serve para as rotas do módulo da sua guilda, tem limite de 120 chamadas por minuto e pode ser revogada no Painel do Mestre.

## Instalar

1. Na Guildrest, abra o **Painel do Mestre › Integrações › Foundry** e toque em **Gerar a chave**. Copie a chave (ela aparece uma vez só).
2. No Foundry, na tela de configuração: **Módulos Adicionais › Instalar Módulo**. No campo **URL do Manifesto**, cole:
   `https://app.guildrest.com/foundry/module.json`
   e toque em **Instalar**.
3. Abra o mundo da campanha como mestre, vá em **Configurações › Gerenciar Módulos** e ative **Guildrest · Mesa**.
4. Em **Configurações › Configurar Definições › Guildrest · Mesa**, cole a chave em **Chave da guilda** e salve.
5. Na Guildrest, em **Painel do Mestre › Integrações › Foundry**, ligue cada personagem ao membro da guilda (a Guildrest sugere pelo nome do usuário do Foundry).
6. Teste: comece um combate no Foundry e veja a vez na Mesa; abra o perfil de um jogador e veja o personagem.

### Foundry hospedado

Nada muda: o navegador do mestre chama a Guildrest pela internet. Se o Foundry abre **dentro do Portal da Guildrest**, o combate vai direto para a janela da Mesa (sem chave); a chave continua necessária para os personagens.

### Foundry local (`http://localhost:30000` ou IP da rede)

Funciona igual: quem fala com a Guildrest é o navegador do mestre, não o servidor do Foundry. Basta o computador do mestre ter internet. A página do Foundry em `http://` chamando a Guildrest em `https://` é permitida pelo navegador (o bloqueio de conteúdo misto vale só para o caminho contrário). Como a imagem dos atores não tem endereço público num Foundry local, o módulo manda o retrato já reduzido.

## Para quem desenvolve

- Código em `scripts/guildrest-mesa.js`, sem build e sem dependências.
- `node tools/empacotar.mjs <pasta static do app>/foundry` gera o zip da versão (`guildrest-mesa-v<versão>.zip`), o `module.json`, o README e o CHANGELOG que o app serve em `https://app.guildrest.com/foundry/`. Sem a pasta, grava em `dist/`.
- Contrato da API: `POST /api/integracao/foundry/combate` e `POST /api/integracao/foundry/personagens`, com o cabeçalho `X-Chave-Guilda`, sem cookie, CORS aberto só nessas rotas.

---

## English

Connects your Foundry world to your guild on [Guildrest](https://guildrest.com):

- **Combat:** the active combatant drives who has the floor on the Guildrest voice table (Ordered mode).
- **Characters:** player characters show up on each member's Guildrest profile with name, class and level, and portrait. Level up in Foundry and the profile follows.

Works with hosted Foundry (Forge, your own server, the Guildrest Portal) and with **local** Foundry (`http://localhost:30000` or your LAN IP). Foundry v12 and v13. MIT license.

### Is it safe? It is not a virus

- **100% open source.** Everything the module does is in this repository, in two readable JavaScript files (`scripts/guildrest-mesa.js` and `scripts/regras.js`). No build step, no minified code, no third-party dependencies: what you read here is exactly what runs.
- **Not a program.** No `.exe`, no installer, nothing that runs on your computer outside Foundry. It is a regular Foundry module running inside the Foundry page in your browser, with the same limits as any website: it cannot read your files, install anything or access your system.
- **Talks to one address only:** `https://app.guildrest.com`. No other server, no trackers, no ads.
- **Sends little and says what:** the exact list is in [What data leaves Foundry](#what-data-leaves-foundry). No sheets, chat, rolls, maps, e-mails or passwords.
- **You can check the zip.** The zip Foundry installs is the same as the GitHub release: compare the SHA-256 published in each [release](https://github.com/DanielEgiidio/guildrest-foundry/releases) with the downloaded file.
- **MIT license:** read, copy, audit and modify it.

### What data leaves Foundry

The module runs **only in the active GM's browser** (players' devices send nothing) and talks only to the configured "Guildrest address" (`https://app.guildrest.com` by default).

**Combat** (`POST /api/integracao/foundry/combate`), on combat start, turn change and end:

- the event (`inicio`, `turno`, `fim`), the turn index and the round;
- for each visible **player** combatant: the actor id and the combatant name;
- GM and hidden combatants are sent only as "GM's turn": no name, no actor.

**Characters** (`POST /api/integracao/foundry/personagens`), when the world opens and when a player-owned actor is created, changed or deleted (2 s debounce). Only actors owned by a player:

- actor id, name, world system (`dnd5e`, `pf2e` or `outro`);
- a short summary: in D&D 5e the classes and total level (`actor.classes`, `system.details.level`); in Pathfinder 2e the class and level (`actor.class`, `actor.level`); nothing for other systems;
- the id and name of the Foundry user who owns the actor (so the GM can link it to the right member);
- the actor portrait, center-cropped and downscaled to 256 × 256 px WebP (up to 256 KiB). The default image (the grey silhouette) is not sent;
- when an actor is deleted or no longer owned by a player: only its id, so it is removed from Guildrest.

**Never sent:** character sheets, attributes, inventory, spells, rolls, chat messages, journals, maps, scenes, tokens, GM actors, enemy names, Foundry e-mails or passwords.

You can turn characters off in **Settings › Guildrest · Mesa › Send player characters**; then only combat is sent.

On Guildrest, a character is visible only to guild members (never to visitors or other guilds), and each player can hide it from their own profile.

### The guild key

- The key is your guild's credential for the module. It is stored **only in the browser where you pasted it** (a Foundry client setting, in `localStorage`). Players in the world never receive it.
- Using another computer or browser? Paste the key there again.
- In 1.0.0 the key was a world setting, which Foundry sends to every player. 1.1.0 moves it to the GM's browser and clears the world setting the first time the GM opens the world. If you think someone saw the old key, generate a new one in the GM Panel (the previous one stops working immediately).
- The key only works for your guild's module routes, is limited to 120 calls per minute and can be revoked in the GM Panel.

### Install

1. On Guildrest, open **GM Panel › Integrations › Foundry** and tap **Generate key**. Copy it (it is shown once).
2. In Foundry's setup screen: **Add-on Modules › Install Module**. In **Manifest URL**, paste
   `https://app.guildrest.com/foundry/module.json`
   and tap **Install**.
3. Open your campaign world as GM, go to **Settings › Manage Modules** and enable **Guildrest · Mesa**.
4. In **Settings › Configure Settings › Guildrest · Mesa**, paste the key into **Guild key** and save.
5. On Guildrest, in **GM Panel › Integrations › Foundry**, link each character to a guild member (Guildrest suggests one by the Foundry user name).
6. Test: start a combat in Foundry and watch the turn on the voice table; open a player's profile and see the character.

**Hosted Foundry:** nothing special; the GM's browser calls Guildrest over the internet. Inside the Guildrest Portal, combat goes straight to the voice table window (no key needed); characters still need the key.

**Local Foundry (`http://localhost:30000` or LAN IP):** works the same, because the GM's browser (not the Foundry server) talks to Guildrest; the GM's computer only needs internet access. An `http://` Foundry page calling `https://` Guildrest is allowed by browsers (mixed-content blocking only applies the other way). Since actor images have no public URL on a local Foundry, the module sends the downscaled portrait itself.

### Development

- Code in `scripts/guildrest-mesa.js`, no build step, no dependencies.
- `node tools/empacotar.mjs <app static folder>/foundry` writes the versioned zip (`guildrest-mesa-v<version>.zip`), `module.json`, README and CHANGELOG served by the app at `https://app.guildrest.com/foundry/`. Without a folder it writes to `dist/`.
