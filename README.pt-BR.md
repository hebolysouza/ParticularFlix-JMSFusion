<p align="center">
  <img src="img/particularflix-banner.svg" alt="ParticularFlix, JMSFusion para Jellyfin" width="100%" />
</p>

<p align="center">
  <b>A tela inicial de cinema do ParticularFlix, pronta para o seu servidor Jellyfin.</b>
</p>

<p align="center">
  <a href="https://github.com/hebolysouza/ParticularFlix-JMSFusion/releases/latest"><img alt="Última versão" src="https://img.shields.io/github/v/release/hebolysouza/ParticularFlix-JMSFusion?style=for-the-badge&label=Vers%C3%A3o&labelColor=0B0B0B&color=E50914" /></a>
  <img alt="Jellyfin 12.x e 10.11" src="https://img.shields.io/badge/Jellyfin-12.x%20%7C%2010.11-E50914?style=for-the-badge&labelColor=0B0B0B" />
  <a href="LICENSE"><img alt="Licença GPL-3.0" src="https://img.shields.io/badge/Licen%C3%A7a-GPL--3.0-9E0812?style=for-the-badge&labelColor=0B0B0B" /></a>
</p>

<p align="center">
  <a href="#instalar-e-atualizar">Instalar</a> •
  <a href="#o-que-o-particularflix-acrescenta">O que acrescenta</a> •
  <a href="#compatibilidade">Compatibilidade</a> •
  <a href="#trailers-automáticos">Trailers</a> •
  <a href="docs/seerr-arr-integration.md">Seerr e Arr</a> •
  <a href="CHANGELOG.md">Changelog</a> •
  <a href="README.md"><b>English</b></a>
</p>

---

## Sobre

O **ParticularFlix** é um servidor de mídia self-hosted feito sobre o Jellyfin. Este repositório guarda o plugin que desenha a interface dele: um slider grande na tela inicial, trailers, coleções por estúdio, seletor de perfis e tela de pausa no estilo Netflix.

É um fork mantido do **JMSFusion** ([Jellyfin-MonWUI-Plugin](https://github.com/G-grbz/Jellyfin-MonWUI-Plugin), de G-grbz), arquivado em agosto de 2026. O ID do plugin é o mesmo, então ele atualiza uma instalação existente do JMSFusion. No catálogo do Jellyfin, o plugin continua com o nome **JMSFusion**.

## O que o ParticularFlix acrescenta

| | |
| --- | --- |
| **Configuração mais segura** | Os segredos ficam ocultos para usuários comuns, e só administradores alteram a configuração do plugin. |
| **Ajustes por perfil** | Cada usuário tem o próprio layout, com versões separadas para desktop e celular. Administradores podem publicar um padrão para todos. |
| **Trailers automáticos** | Uma tarefa agendada encontra e baixa os trailers que faltam. |
| **Slider sempre atual** | Mostra lançamentos ou estreias recentes, com o selo vermelho "Nova temporada" nas séries que voltaram. |
| **Seis estilos de slider** | Normal, Peak, Compact, Cinema, Mosaic e Coverflow, cada um com posições próprias e editor de arrastar e soltar. |
| **Layout de celular** | Slides empilhados, botões fáceis de tocar e painel de ajustes que cabe na tela. |
| **Tela inicial mais rápida** | Módulos compactados e em cache, imagens mais leves e bem menos trabalho durante o carregamento. |
| **Pasta custom** | Seus arquivos `.js` e `.css` carregam junto com a página, sem editar o `index.html`. |

<details>
<summary><b>Tudo o que vem do JMSFusion</b></summary>

<br>

| Área | Recursos |
| --- | --- |
| **Tela inicial** | Listas do slider por usuário, atualização automática das linhas, consultas à API, posicionamento manual |
| **Descoberta** | Janelas de detalhes, trailers ao passar o mouse, prévias compactas, recomendações, linhas por gênero, diretor e recentes, coleções por estúdio |
| **Metadados** | Selos de qualidade, notas, classificação indicativa, elenco e direção, legendas e idiomas, links externos |
| **Perfis** | Seletor no estilo Netflix, geração de avatar, avatares prontos, troca rápida de perfil |
| **Reprodução** | Player de música GMMP, letras, legendas personalizadas, tela de pausa no estilo Netflix, PIN parental, Smart Pause |
| **Administração** | Ajustes centralizados, interface em vários idiomas, backup e restauração, notificações, watchlist |

</details>

## Instalar e atualizar

1. Faça backup da configuração do Jellyfin.
2. Abra **Painel**, **Plugins**, **Repositórios**, clique em **+** e adicione esta URL com qualquer nome:

   ```text
   https://raw.githubusercontent.com/hebolysouza/ParticularFlix-JMSFusion/main/manifest.json
   ```

3. Em **Catálogo**, encontre **JMSFusion** e instale a versão do seu servidor.
4. Reinicie o Jellyfin e atualize o navegador com **Ctrl + F5**.

> [!IMPORTANT]
> Passar do Jellyfin 10.11 para o 12 migra o banco de dados do servidor, e isso não tem volta. Antes de atualizar, faça backup de toda a pasta de configuração com o servidor parado.

> [!TIP]
> No Docker Desktop para Windows, deixe a pasta do plugin em um volume do Docker, não em um bind mount. Arquivos grandes do plugin podem chegar corrompidos por bind mount.

## Compatibilidade

| Jellyfin | Versão do plugin | Situação |
| --- | --- | --- |
| **12.x** | 4.0.x | Linha ativa, testada no 12.3 |
| **10.11.x** | 3.8.2.45 | Última versão para o 10.11, ainda no catálogo. Não inclui as correções seguintes, entre elas as de segurança da 4.0.0.11 e da 4.0.0.13 |

| Funciona em | Não funciona em |
| --- | --- |
| Navegadores, Jellyfin para Android, Jellyfin para iOS | Jellyfin para Android TV e outros apps nativos de TV |

O plugin adiciona JavaScript e CSS à interface web do Jellyfin. Um app que não carrega o `/web/index.html` do seu servidor não consegue mostrá-lo.

<p align="center">
  <img src="img/how-it-works.pt-BR.svg" alt="Como funciona: o servidor Jellyfin e a sua pasta custom alimentam o JMSFusion, que muda a interface web vista no navegador e nos apps de celular" width="100%" />
</p>

## Trailers automáticos

A tarefa agendada **JMSFusion: sincronizar trailers** roda a cada 6 horas e procura um trailer para cada pasta de filme ou série que não tem. Títulos novos também são atendidos quando entram na biblioteca.

**Requisitos**

- Uma chave da API do TMDb nos ajustes do plugin.
- Pastas da biblioteca com permissão de escrita para o Jellyfin. Pastas somente leitura são ignoradas.
- Uma pasta por título, como `Filme (2024)/filme.mkv`. O trailer é salvo nela como `trailer.mp4`.

<details>
<summary><b>Ordem de busca, verificações e cookies do YouTube</b></summary>

<br>

Vale o primeiro candidato que passar nas verificações:

1. Trailer brasileiro oficial (pt-BR) no TMDb.
2. Busca no YouTube em português: dublado primeiro, depois legendado.
3. Trailer oficial em português de outro país no TMDb.
4. Trailer oficial em inglês no TMDb.
5. Trailer da página do IMDb.
6. Busca no YouTube em inglês.

Os resultados do YouTube são conferidos pelo título, ano e duração. Canais de loja e aluguel, críticas, reações e vídeos de fãs são recusados. Se nada passar, nada é baixado. Um título que falhou é tentado de novo depois de 5 horas, e as linhas de log começam com `[JMS trailers]` no log normal do Jellyfin. Pastas chamadas `xxx`, `adult` ou `adultos` são sempre ignoradas.

Trailers em AV1 e abaixo de 720p podem ser trocados por uma versão melhor. O arquivo antigo volta se o novo download falhar.

**Cookies do YouTube (opcional)**

O YouTube costuma pedir login para servidores, e alguns trailers falham. Para resolver:

1. Exporte os cookies de `youtube.com` no formato Netscape `cookies.txt`. Uma conta descartável é mais segura que a sua principal.
2. Salve como `cookies.txt` na pasta de configuração do Jellyfin (`/config` no Docker), ou aponte a variável `JMSFUSION_COOKIES` para o caminho completo dentro do container.
3. Rode a tarefa uma vez. O log mostra `Cookies do YouTube: ... (copia temporaria)` quando o arquivo é encontrado.

O plugin só lê o arquivo, por uma cópia temporária. Quando a sessão expirar, exporte de novo.

Se você usava um script externo de trailers, desligue-o antes, para dois programas não gravarem nas mesmas pastas.

</details>

## Scripts e estilos próprios

Coloque arquivos `.js` ou `.css` na pasta `custom` do plugin e eles carregam junto com a página, em ordem alfabética. Na imagem Docker oficial, a pasta é:

```text
/config/data/plugins/configurations/JMSFusion/custom
```

As mudanças aparecem no próximo carregamento. Os nomes podem ter letras, números, ponto, hífen e sublinhado. Fontes, e arquivos cujo nome começa com `_`, são servidos mas não carregam sozinhos.

O cabeçalho do ParticularFlix para o Jellyfin 12 é um exemplo pronto: [`extras/particularflix-modern-header.js`](extras/particularflix-modern-header.js).

## Desinstalar

1. Em **Painel**, **Plugins**, desinstale o **JMSFusion**.
2. Reinicie o Jellyfin e atualize o navegador com **Ctrl + F5**.

Se sobrar alguma parte da interface, limpe os dados do navegador para o endereço do seu Jellyfin.

## Créditos e licença

- **JMSFusion**: criado por [G-grbz](https://github.com/G-grbz) e colaboradores.
- **Ideia original do slider JMS**: [BobHasNoSoul](https://github.com/BobHasNoSoul).
- **Fork ParticularFlix**: mantido por [hebolysouza](https://github.com/hebolysouza).

Distribuído sob a [GNU General Public License v3.0](LICENSE), "como está" e sem garantia. Mantido por uma pessoa, conforme a disponibilidade. Sem vínculo com o projeto original nem com o Jellyfin.

<p align="center">
  <br>
  <img src="img/particularflix-icon.svg" alt="ParticularFlix" width="56" />
</p>
