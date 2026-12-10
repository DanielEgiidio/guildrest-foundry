# Changelog

## 1.1.0 · instalação · 2026-12-10

- O módulo passa a ser instalado pelo endereço da própria Guildrest: `https://app.guildrest.com/foundry/module.json` (o repositório do GitHub citado antes nunca foi aberto). O zip de cada versão fica em `https://app.guildrest.com/foundry/guildrest-mesa-v<versão>.zip`. O código não mudou.

## 1.1.0 · 2026-12-09

- **Segurança:** a chave da guilda sai da configuração de mundo (que o Foundry sincroniza para todos os jogadores) e passa a uma configuração de cliente, só no navegador do mestre. Na primeira abertura do mundo pelo mestre, a chave antiga é movida e apagada do mundo. Como a chave antiga pode ter sido vista pelos jogadores, o aviso da migração pede uma chave nova no Painel do Mestre (a antiga continua valendo até a troca; a Guildrest marca toda chave anterior a esta versão e o /mestre mostra "Gere uma chave nova"). O mestre ativo sem a chave neste navegador recebe um aviso (uma vez por sessão).
- **Quais atores vão:** só personagens de jogador (`type` `character` no D&D 5e e no Pathfinder 2e; nos outros sistemas, `character`, `pc`, `player`, `hero` ou `personagem` se o sistema tiver um deles, senão qualquer tipo) com um jogador dono por permissão **explícita**; a permissão padrão (`ownership.default`) nunca faz um ator ser de jogador, nem no combate. O ator que perde o dono vai em `sem_dono` (a Guildrest guarda o vínculo); o apagado vai em `removidos`.
- **Falhas:** 422 e 5xx avisam uma vez por sessão e o mesmo lote não é reenviado enquanto nada mudar nele; os atores além do limite de 60 da guilda voltam em `recusados` (aviso uma vez) e os outros entram.
- **Retrato:** cache por ator e caminho, apagado quando a imagem do ator muda; no Safari (sem WebP) o PNG que cabe é aceito na hora, senão JPEG.
- As regras puras moram em `scripts/regras.js`, com testes em Node sem dependências (`node --test tests/*.test.js`; o `package.json` é só para isso e não entra no zip).
- **Personagens:** o módulo manda à Guildrest os atores com dono jogador (nome, sistema, resumo de classe e nível no D&D 5e e no Pathfinder 2e, usuário dono e retrato reduzido a 256 px em WebP), no `ready` e nos hooks `createActor`, `updateActor`, `deleteActor` e de itens de classe, com 2 s de espera e sem repetir o que não mudou. Configuração nova "Mandar os personagens dos jogadores" (ligada por padrão).
- **Correção:** fora do Portal, o combate ia para a API com `atorId`, que a API ignorava; agora vai com `ator_id` e o vínculo ator → pessoa funciona também com a chave. Dentro do Portal nada muda.
- `module.json` com `manifest`, `download`, `url`, `bugs` e licença MIT, para o repositório público e os releases do GitHub. Compatível com Foundry 12 e 13.
- `tools/empacotar.mjs` gera o `module.zip` do release sem dependências.

## 1.0.0 · 2026-11-27

- Primeira versão: a vez no combate (`updateCombat`, `combatStart`, `deleteCombat`) guia a palavra na Mesa, pelo Portal (postMessage) ou pela chave da guilda.
