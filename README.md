# Liquid Glass

Vidro líquido para interfaces web: cada peça flutuante é uma lente em bolha. O miolo mostra o que está atrás sem desvio e, do começo do bisel até a borda, a imagem estica para dentro da peça.

**[Ver a demonstração](https://tiago-d-nina.github.io/liquid-glass/)**

![Peças de vidro sobre um gradiente em movimento](demo/capa.jpg)

Três características separam este vidro de um painel translúcido comum:

- **Refrata de verdade.** Quem dobra a imagem é o navegador, com `backdrop-filter`. O que está atrás continua vivo: rola, anima, toca vídeo.
- **Transparente por inteiro.** O vidro escurece o fundo por multiplicação. Nenhuma camada leitosa cobre o miolo.
- **Espessura sem contorno.** O volume vem de um fio de luz no bisel de cima e de sombra no de baixo. Nenhuma linha de 1px em volta.

São três arquivos, sem dependências e sem etapa de build.

## Ver funcionando

A demonstração está em https://tiago-d-nina.github.io/liquid-glass/. Abra no Chrome, no Edge ou em outro navegador baseado no Chromium. Ela é também a documentação completa: todas as peças, um painel para ajustar os números do efeito, as regras de desenho e as armadilhas.

O [exemplo mínimo](https://tiago-d-nina.github.io/liquid-glass/exemplos/minimo.html) é o menor caso de uso: uma barra de vidro fixa sobre uma página que rola.

Para rodar na sua máquina, abra `index.html` ou `exemplos/minimo.html` direto do disco, com duplo clique. No Safari e no Firefox as peças aparecem como vidro fosco (veja [Suporte](#suporte-e-custo)).

## Usar em outra aplicação

1. Copie a pasta `src/` para o seu projeto.
2. Inclua `liquid-glass.css` e `liquid-glass.js`. Para seleção e hover com a transição líquida, inclua também `liquid-glass-gotas.js`.
3. Marque cada peça com a classe `glass` e o atributo `data-vidro` com o nome de um preset.
4. Chame `LiquidGlass.vidro()` depois que a tela estiver montada e `LiquidGlass.observa()` para acompanhar mudanças de tamanho.

```html
<link rel="stylesheet" href="liquid-glass.css">

<nav class="barra glass gotas" data-vidro="barra">
  <button type="button" aria-current="true">Início</button>
  <button type="button">Biblioteca</button>
  <button type="button">Agenda</button>
</nav>

<style>
  .barra { position: fixed; top: 12px; left: 0; right: 0; margin-inline: auto; width: max-content;
           height: 54px; padding-inline: 6px; border-radius: 27px; display: flex; align-items: center; gap: 2px; }
  .barra button { height: 42px; padding-inline: 14px; border: 0; background: none; color: #e9eef8;
                  font: inherit; text-shadow: 0 1px 3px rgba(2, 5, 11, 0.55); }
</style>

<script src="liquid-glass.js"></script>
<script src="liquid-glass-gotas.js"></script>
<script>
  LiquidGlass.vidro();     // monta as peças
  LiquidGlass.observa();   // acompanha mudanças de tamanho
  Gotas.liga(document.querySelector(".barra"), { item: "button" });
</script>
```

O que a peça precisa ter por conta própria: tamanho, `border-radius` e posição (`fixed`, `absolute`, `sticky` ou `relative`). O motor lê essas medidas e calcula a lente para elas.

Peças que aparecem depois (uma folha, uma janela, um aviso) nascem escondidas e medem zero. Ao mostrar, chame `LiquidGlass.lente(el)`.

### API

| Chamada | O que faz |
| --- | --- |
| `LiquidGlass.vidro(raiz?)` | Monta todas as peças `[data-vidro]` dentro de `raiz` (ou da página). |
| `LiquidGlass.lente(el)` | Monta ou atualiza uma peça. Só refaz o trabalho se o tamanho, o raio ou o preset mudaram. |
| `LiquidGlass.observa(raiz?)` | Refaz a lente quando uma peça muda de tamanho. Devolve o `ResizeObserver`. |
| `LiquidGlass.presets` | Os presets. Acrescente os seus: `LiquidGlass.presets.meu = { ... }`. |
| `LiquidGlass.esquece(nome)` | Joga fora o cache de um preset, depois de mudar os números dele com a tela aberta. |
| `LiquidGlass.refrata` | `true` quando o navegador refrata. Atribuir `false` força o fosco de reserva. |
| `Gotas.liga(container, opções)` | Cria o bloco da seleção e o bloco de hover num grupo de itens. Opções: `item` (seletor), `vertical`, `clicar`, `valor`. Devolve `{ seleciona, assenta, atual }`. |

### Em React

O motor não depende de framework: só precisa do elemento já montado e medido. Um ponto de partida, que ainda não foi rodado dentro de uma aplicação React:

```jsx
import { useLayoutEffect, useRef } from "react";

export function useVidro(preset = "barra") {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    LiquidGlass.lente(el);
    const ro = new ResizeObserver(() => LiquidGlass.lente(el));
    ro.observe(el);
    return () => ro.disconnect();
  }, [preset]);
  return ref;
}
```

Escreva a lente no JSX, como primeiro filho, para o motor não inserir um nó que o React não conhece:

```jsx
<nav ref={useVidro("barra")} className="barra glass" data-vidro="barra">
  <span className="lg" aria-hidden="true" />
  …
</nav>
```

## Como funciona

O elemento que recebe o vidro fica transparente. O efeito é feito por duas camadas por baixo do conteúdo:

1. **A lente** (`.lg`, um `<span>` que o motor cria). O motor calcula um mapa de deslocamento para o tamanho exato da peça, monta com ele um filtro SVG (`feImage` + `feDisplacementMap` + `feGaussianBlur`) e usa o filtro em `backdrop-filter`, seguido de `brightness()` (a tinta) e `saturate()`. Um véu de cor bem fino fica por cima.
2. **A luz do bisel** (`::after`). Outra imagem calculada: um fio de reflexo na beirada de cima e sombra no lado oposto. Como muda ao longo da borda, dá espessura sem virar contorno.

A conta da lente:

```
t      = distância até a borda ÷ largura do bisel     (0 na borda, 1 onde o bisel acaba)
desvio = fundura × bisel × (1 − t)^curva               (para dentro, perpendicular à borda)
```

Com `fundura × curva` acima de 1, a imagem chega a espelhar bem na beirada. Abaixo disso ela só estica. A amostragem é sempre para dentro: nada do que está ao lado da peça entra nela.

## Presets

Um preset por tipo de peça.

| Preset | bw | bwpx | fundura | curva | frost | ab | dye | tint | luz | Peças |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `barra` | 0.5 | – | 0.66 | 2 | 1.4 | 0 | 0.46 | 0.085 | 1 | Barra, chip, aviso |
| `painel` | – | 46 | 0.66 | 2 | 1.2 | 0 | 0.62 | 0.075 | 0.9 | Painel |
| `folha` | – | 40 | 0.6 | 2 | 16 | 0 | 0.44 | 0.07 | 0.8 | Folha, janela, cartão flutuante |
| `lente` | 0.5 | – | 0.7 | 2 | 0.6 | 0.06 | 0.8 | 0.07 | 1 | Botão redondo |
| `gota` | 0.5 | – | 0.62 | 2 | 0.7 | 0 | 1.22 | 0.15 | 1 | Bloco do item selecionado |
| `gota2` | 0.5 | – | 0.5 | 2 | 0.7 | 0 | 1.1 | 0.07 | 0.7 | Bloco de hover |

| Número | O que faz |
| --- | --- |
| `bw` | Largura do bisel como fração do lado menor. Com 0.5 o bisel vai até o meio da peça: a bolha inteira. |
| `bwpx` | Largura do bisel em px. Quando existe, vale no lugar de `bw`. Para peças grandes, onde metade do lado seria bisel demais. |
| `fundura` | Quanto a borda desvia, em frações da largura do bisel. É o número para mexer se quiser mais ou menos bolha. |
| `curva` | Expoente do perfil. Maior concentra o desvio na beirada; 1 é uma rampa reta. |
| `frost` | Desfoque do que está atrás, em px. O mínimo é 0.6, só para alisar o serrilhado da refração. Alto apenas em peças com texto corrido por cima. |
| `ab` | Dispersão de cor nas bordas. Custa duas passadas a mais de deslocamento. Sobre formas claras de contorno nítido, como texto branco, aparece mancha de cor; funciona bem sobre imagem, vídeo e gradiente. |
| `dye` | Tinta: multiplica o brilho do fundo. Abaixo de 1 escurece; acima de 1 clareia, como nas gotas. |
| `tint` | Opacidade do véu de cor por cima da lente. A cor do véu vem da variável CSS `--lg-cor` (padrão `120, 160, 235`). |
| `luz` | Força da luz do bisel. |
| `sat` | Saturação do que está atrás. Opcional: sem ele vale 1.4. Com `sat: 1`, `dye: 1` e `tint: 0` o vidro fica limpo, sem cor própria. |

O painel "Ajuste" da página de demonstração mexe nesses números ao vivo e devolve o preset pronto para copiar.

## Peças

| Peça | Preset | Uso |
| --- | --- | --- |
| Barra | `barra` | Navegação principal, fixa no topo. Altura 54, raio 27. |
| Chip | `barra` | Cápsula pequena para marca, notificações e conta. Altura 46, raio 23. |
| Gota de seleção | `gota` | Bloco do item ativo de uma navegação. |
| Gota de hover | `gota2` | Bloco que acompanha o ponteiro entre os itens. |
| Folha | `folha` | Abre embaixo da barra: resultados de busca, menus longos. O que rola é um filho, nunca a própria peça. |
| Janela | `folha` | Confirmações e formulários curtos, sobre um véu de cor translúcida. |
| Aviso | `barra` | Confirmação curta que sobe do rodapé. |
| Cartão flutuante | `folha` | Bloco de destaque solto sobre o conteúdo. |
| Botão redondo | `lente` | Lente de 60px sobre vídeo ou imagem. A única com dispersão de cor. |
| Painel | `painel` | Coluna lateral ou bloco grande, com bisel de largura fixa. |

## Gotas

O bloco do item selecionado e o bloco de hover são lentes. Eles escorrem de um item ao outro: esticam até cobrir os dois, recolhem no destino e assentam, em 560 ms.

```js
var nav = Gotas.liga(container, { item: "button", vertical: false });
nav.seleciona(botao);   // troca o item ativo por código
nav.assenta();          // reposiciona depois de uma mudança de layout (fonte carregada, janela redimensionada)
```

- O container precisa da classe `gotas`. O item ativo é o que tem `aria-current`.
- O item ativo parado é chapado e translúcido, sem lente. Ele vira vidro enquanto viaja ou com o ponteiro em cima.
- O raio das gotas vem da variável CSS `--gota-raio` do container.
- A posição e o tamanho finais são aplicados na hora; o caminho é feito só com `transform`. Assim a lente é calculada uma vez, no tamanho final.
- Com "reduzir movimento" ligado no sistema, a gota troca de lugar sem animação.

## Regras de desenho

Cada regra veio de uma versão que foi construída, vista na tela e descartada.

- **Sem contorno uniforme.** Linha de 1px em volta transforma a peça em moldura. A espessura vem da luz do bisel.
- **Transparente por inteiro.** Camada leitosa e desfoque forte apagam o que passa por baixo. A tinta escurece por multiplicação.
- **A lente só distorce o que está embaixo dela.** Buscar para fora traz para dentro da peça o que está ao lado.
- **A luz do bisel é um fio.** Menos de 1px, a meia força. Faixa clara larga deixa o vidro grosseiro.
- **Nenhuma luz segue o ponteiro.** O hover é a gota que escorre.
- **Selecionado parado é chapado.** Vira vidro só em movimento ou sob o ponteiro.
- **Fosco alto só onde há leitura.** Folha, janela e cartão usam `frost: 16`. Barras, chips e gotas ficam entre 0.6 e 1.4.
- **O fundo da página fica discreto.** O conteúdo que rola por baixo já dá ao vidro o que refratar.
- **Texto sobre vidro leva sombra curta.** `text-shadow: 0 1px 3px rgba(2, 5, 11, 0.55)`.

## Armadilhas técnicas

- **Ancestral que corta o fundo.** `opacity` menor que 1, `filter`, `mask`, `clip-path`, `mix-blend-mode` ou `backdrop-filter` num ancestral fazem a lente enxergar só o que está dentro dele: o vidro fica vazio. Nas peças e nos ancestrais delas, anime apenas `transform`. Para escurecer atrás de uma janela, use cor de fundo translúcida no véu.
- **Ancestral com canto arredondado que recorta.** Se um ancestral da peça tiver `overflow: hidden` com `border-radius` e houver algo animado por baixo dela (um `transform` em animação, por exemplo), o navegador deixa de aplicar o recorte da lente e aparece uma moldura retangular escura em volta da peça. Com canto reto ou com o conteúdo parado isso não acontece. Recorte o conteúdo num elemento irmão da peça, não num ancestral dela.
- **Peça que recorta o próprio conteúdo.** A lente sangra alguns px para fora da peça, para o desfoque ter margem, e se recorta sozinha. Se o elemento tiver `overflow` diferente de `visible`, o motor cai no fosco simples. O que rola vai num filho.
- **Rolagem lateral perto da borda da tela.** A lente sangra para fora da peça: poucos px nas barras, até 50px na folha, por causa do fosco alto. Uma peça encostada na borda da tela pode criar rolagem lateral. Corte com `overflow-x: clip` num invólucro de canto reto em volta do conteúdo.
- **Tamanho novo, mapa novo.** O mapa vale para um tamanho exato e fica em cache. Nunca anime `width` ou `height` de uma peça: seria um filtro novo por quadro. Anime `transform: scale`.
- **Peça escondida mede zero.** Chame `lente(el)` logo depois de mostrar.
- **Contexto de empilhamento.** A lente usa `z-index: -1` dentro da peça. O CSS de base cria o contexto com `isolation: isolate`.
- **Itens por cima das gotas.** As gotas são posicionadas, então os itens também precisam ser e vir depois delas no HTML. O CSS de base cuida disso dentro de `.gotas`.

## Suporte e custo

| Navegador | O que aparece |
| --- | --- |
| Chrome, Edge, Opera, Brave, Arc | Refração completa. |
| Safari e Firefox | Fosco de reserva: desfoque, tinta e luz do bisel. O motor decide sozinho. |
| Qualquer navegador no iPhone e no iPad | Fosco de reserva, porque todos usam o motor do Safari. |

Medido rolando uma grade de cards num notebook com gráfico integrado (Radeon Vega 8): cerca de 35 quadros por segundo sem vidro e de 29 a 31 com a barra, dois chips e uma coluna lateral de vidro. Uma versão anterior, que misturava dois desfoques dentro do filtro para ter miolo fosco e borda nítida, caía para 15. Por isso cada peça usa uma passada de deslocamento e um desfoque, e peças grandes usam o mapa em meia resolução.

## Estrutura

```
src/
  liquid-glass.css          a peça, a lente, a luz do bisel e as gotas
  liquid-glass.js           o motor: presets, mapas e montagem da lente
  liquid-glass-gotas.js     seleção e hover com a transição líquida (opcional)
index.html                  demonstração e documentação
demo/                       estilos, script e imagem da página de demonstração
exemplos/minimo.html        o menor caso de uso
```

## Origem

A ideia de tratar o vidro como óptica (tinta que multiplica o fundo em vez de cobrir, fosco mínimo, dispersão de cor nas bordas) vem do [liquidGL](https://github.com/naughtyduk/liquidGL), de NaughtyDuk, distribuído sob licença MIT.

O liquidGL refrata uma foto da página tirada por um rasterizador próprio em WebGL: ele pula elementos com `position: fixed` e não acompanha animação em CSS. Este motor troca a foto pelo `backdrop-filter` do navegador, amostra para dentro da peça e calcula a luz do bisel, que no liquidGL vem da refração de um entorno claro.
