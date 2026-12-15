# Projeto “Onde a Cidade Planta”

Acervo aberto das hortas, centros de agroecologia e iniciativas agroalimentares
de Belo Horizonte: mapa, ficha por iniciativa e dados para download.

É o Mapa Digital dos Lugares de Aterragem previsto no projeto de extensão
*Onde aterrar em Belo Horizonte* (Edital APUBH-UFMG+ 01/2025, eixo Ciência
Cidadã; SIEX nº 405599), coordenado pelo Prof. Valderí de Castro Alcântara na
FACE/UFMG e vinculado à Rede ECOS.

Site estático — sem banco de dados, sem servidor, sem etapa de build. Tudo o
que aparece na tela vem de um único arquivo, `data/iniciativas.json`.

O mapa interativo abre o site e filtra por tipo, eixo temático e regional,
combinados, com busca por nome ou endereço. No celular ele começa travado: um
toque o libera, para que a rolagem da página não fique presa dentro do mapa. Ao lado dele, um painel mostra a distribuição pelas nove
regionais — inclusive as que ainda não têm registro, que é o que normalmente
interessa num acervo em construção.

## Navegação

O site tem quatro abas, servidas pelo mesmo arquivo `index.html` e trocadas
pelo endereço: `#/bh` (mapa, abertura padrão), `#/hortas` (o acervo),
`#/sobre` (origem no projeto de extensão), `#/equipe` e `#/contato`. A página de dados
fica em `#/dados`, e cada ficha em `#/iniciativa/<slug>` — endereços estáveis,
que podem ser enviados a alguém.

O Arquivo de fotos abre sobre a ficha: percorre todas as imagens da
iniciativa com setas, teclado (← → Esc) e deslize do dedo no celular.

## Estrutura

```
index.html                   estrutura da página
assets/estilo.css            identidade visual
assets/app.js                mapa, fichas e navegação
data/iniciativas.json        o acervo — é o arquivo que você edita
data/bh-limite.geojson       limite municipal (malha IBGE simplificada)
data/regionais.geojson       opcional — regionais administrativas, se você acrescentar
data/pontos.geojson          derivado, gerado pelo script
data/acervo.csv              derivado, gerado pelo script
scripts/exportar.py          gera os dois arquivos derivados
vendor/leaflet/              biblioteca de mapas, embutida
```

## Publicar

Envie os arquivos para um repositório no GitHub e, em **Settings → Pages**,
escolha *Deploy from a branch*, ramo `main`, pasta `/ (root)`. Em dois minutos
o site está no ar. No plano gratuito, o Pages publica a partir de repositórios
públicos.

## Acrescentar uma iniciativa

Abra `data/iniciativas.json` e copie um registro existente dentro da lista
`iniciativas`. Os campos:

| Campo | O que é |
|---|---|
| `slug` | identificador curto, sem acento nem espaço — vira o endereço da ficha |
| `nome` | como a iniciativa é chamada no dia a dia |
| `nome_completo` | razão social ou nome por extenso; pode ficar vazio |
| `tipo` | um dos `id` declarados em `tipos`, no topo do arquivo |
| `resumo` | uma frase, exibida na listagem do acervo |
| `descricao` | texto livre da ficha; quebras de linha viram parágrafos |
| `endereco`, `cep`, `regional` | localização em texto |
| `coordenadas` | `[longitude, latitude]` — nessa ordem, ao contrário do Google Maps |
| `precisao` | `"rua"`, `"numero"` ou `"aproximada"`; aparece na ficha |
| `funcionamento` | dias e horários, quando houver |
| `contato` | objeto livre: `{"email": "...", "instagram": "https://..."}` |
| `parcerias` | lista de nomes |
| `eixos` | lista de `id` declarados em `eixos`, no topo do arquivo; uma iniciativa pode ter vários |
| `fontes` | lista de `{"titulo": "..."}`, com `url` opcional |
| `imagens` | lista de `{"arquivo": "...", "legenda": "...", "credito": "..."}` |

Campos vazios simplesmente não aparecem na ficha. Uma iniciativa sem descrição
entra no acervo assim mesmo, marcada como ficha em aberto — o acervo cresce
por acumulação, não precisa estar completo para ir ao ar.

Depois de editar, rode:

```
python3 scripts/exportar.py
```

O script regenera `pontos.geojson` e `acervo.csv` e lista, ao final, quais
fichas ainda estão sem descrição.

## Tipo e eixo: duas classificações distintas

O **tipo** é o que a iniciativa é — horta comunitária, horta familiar, centro de
agroecologia. É exclusivo: cada iniciativa tem um só, e é ele que define a cor
no mapa.

O **eixo temático** é o que ela faz. Não é exclusivo: uma horta pode operar em
agroecologia, segurança alimentar e educação ambiental ao mesmo tempo. Os eixos
não têm cor — filtram, mas não pintam. Essa separação evita o problema de
tentar representar duas dimensões com um único símbolo.

Os eixos atuais estão declarados em `eixos`, no topo do arquivo, e podem ser
acrescentados à vontade: não há limite de três, porque não consomem a paleta.

## Fotografias

As imagens ficam em `assets/fotos/`, e uma miniatura de mesmo nome em
`assets/fotos/mini/` — a miniatura alimenta a listagem do acervo, a imagem
grande alimenta a ficha. A primeira imagem da lista `imagens` é a de abertura;
as demais formam a galeria.

Duas regras valem para tudo o que entra aqui.

**Pessoas.** Só entram fotografias em que não há rostos identificáveis. Não é
um capricho estético: o acervo é público e as pessoas retratadas não deram
consentimento de imagem para publicação na web. Fotos de pessoas trabalhando
podem entrar quando o rosto não aparece.

**Metadados.** As imagens são reprocessadas antes de entrar no repositório,
o que descarta o EXIF — inclusive as coordenadas de GPS que celulares gravam
na foto. Publicar a imagem original exporia a localização exata registrada no
momento do disparo. Para preparar uma nova foto:

```
python3 -c "
from PIL import Image
im = Image.open('origem.jpg').convert('RGB'); im.thumbnail((1200,1200))
limpa = Image.new('RGB', im.size); limpa.paste(im)
limpa.save('assets/fotos/nome.jpg', quality=76, optimize=True)
limpa.thumbnail((560,560)); limpa.save('assets/fotos/mini/nome.jpg', quality=74)
"
```

## Camada das regionais (opcional)

Se existir um arquivo `data/regionais.geojson` com os polígonos das nove
regionais administrativas, o site passa a oferecer, sozinho, a opção de
exibi-los sob os pontos. Sem o arquivo, a opção simplesmente não aparece —
nada quebra.

A camada pode ser obtida no portal BHGEO da Prefeitura, em *Downloads* →
*Regiões Administrativas de Belo Horizonte (SMPOG)*, ou no CKAN de dados
abertos da PBH, no conjunto *Região Administrativa*. O formato publicado é KML
ou CSV com geometria; a conversão para GeoJSON se faz no QGIS (*Exportar →
Salvar feições como*) ou com `ogr2ogr`:

```
ogr2ogr -f GeoJSON data/regionais.geojson regionais.kml
```

## Acrescentar um tipo de iniciativa

No topo de `iniciativas.json`, a lista `tipos` associa cada tipo a um rótulo e
a uma cor:

```json
{ "id": "feira", "rotulo": "Feira agroecológica", "cor": 2 }
```

O campo `cor` é o número do slot na paleta — 1 (verde), 2 (magenta) ou
3 (azul). **A paleta distingue
com segurança até três tipos simultâneos**, inclusive para quem tem daltonismo:
foi validada para separação em protanopia, deuteranopia e tritanopia. Um quarto
tipo passa a repetir cor e a leitura do mapa se perde. Quando o acervo exigir
mais categorias, o caminho é agrupar os tipos em três famílias e usar um campo
secundário para a distinção fina — não acrescentar um quarto slot.

## Decisões que valem conhecer

**Tudo em um arquivo.** O acervo não tem backend porque não precisa: a edição
é feita por quem mantém, o volume é pequeno e o versionamento do Git já
registra quem mudou o quê e quando. Isso também significa que o histórico de
alterações do acervo é público e auditável, o que importa num material de
pesquisa.

**Biblioteca embutida.** O Leaflet está versionado em `vendor/`, não carregado
de um CDN. O site não quebra se um serviço externo sair do ar ou mudar de
versão — condição para que o endereço continue citável daqui a alguns anos.

**Precisão declarada.** Os pontos atuais foram geocodificados no nível da rua.
O campo `precisao` torna isso explícito em vez de deixar a falsa impressão de
exatidão que um ponto no mapa sempre sugere.

**Tipografia.** Archivo e Source Serif 4, servidas pelo Google Fonts. Se
preferir que o site não dependa de nenhum serviço externo, baixe as duas
famílias, coloque em `vendor/fontes/` e troque o `<link>` do `index.html` por
declarações `@font-face` locais.

## Limite municipal

O polígono vem da malha do IBGE em versão simplificada (código 3106200). Serve
para o mapa temático, não para medir área ou distância até a divisa. Para
análise métrica, baixe a malha em qualidade máxima no portal do IBGE e
substitua o arquivo mantendo o nome.
