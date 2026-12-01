/*!
 * Liquid Glass — motor
 *
 * Monta, por baixo do conteúdo de cada elemento marcado com data-vidro, uma lente em bolha:
 *   mapa de deslocamento (canvas)  →  filtro SVG  →  backdrop-filter
 * Quem refrata é o navegador, então o que está atrás da peça continua vivo: rola, anima, toca vídeo.
 *
 * Uso:
 *   LiquidGlass.vidro();     monta todas as peças [data-vidro] da página
 *   LiquidGlass.observa();   refaz a lente quando uma peça muda de tamanho
 *   LiquidGlass.lente(el);   monta ou atualiza uma peça só (ao mostrar algo que estava escondido, por exemplo)
 *
 * A ideia de tratar o vidro como óptica (tinta que multiplica o fundo, fosco mínimo, dispersão de cor nas bordas)
 * vem do liquidGL (github.com/naughtyduk/liquidGL, MIT). Aqui não há WebGL nem foto da página.
 */
var LiquidGlass = (function () {
  "use strict";

  /* Um preset por tipo de peça.
       bw       largura do bisel como fração do lado menor (0.5 leva o bisel até o meio: a bolha inteira)
       bwpx     largura do bisel em px; quando existe, vale no lugar de bw (peças grandes)
       fundura  quanto a borda desvia, em frações da largura do bisel
       curva    expoente do perfil: maior concentra o desvio perto da borda
       frost    desfoque do que está atrás, em px (o mínimo é 0.6, só para alisar o serrilhado da refração)
       ab       dispersão de cor nas bordas (0 desliga; ligada, custa duas passadas a mais)
       dye      tinta: multiplica o brilho do fundo (abaixo de 1 escurece, acima clareia)
       tint     opacidade do véu de cor por cima da lente
       luz      força da luz do bisel
       sat      saturação do que está atrás (opcional; sem ele vale 1.4). Com sat 1, dye 1 e tint 0 o vidro fica limpo, sem cor própria */
  var PRESETS = {
    barra: { bw: 0.5, fundura: 0.66, curva: 2, frost: 1.4, ab: 0, dye: 0.46, tint: 0.085, luz: 1 },
    painel: { bwpx: 46, fundura: 0.66, curva: 2, frost: 1.2, ab: 0, dye: 0.62, tint: 0.075, luz: 0.9 },
    folha: { bwpx: 40, fundura: 0.6, curva: 2, frost: 16, ab: 0, dye: 0.44, tint: 0.07, luz: 0.8 },
    lente: { bw: 0.5, fundura: 0.7, curva: 2, frost: 0.6, ab: 0.06, dye: 0.8, tint: 0.07, luz: 1 },
    /* gotas: mais claras que o que está em volta. gota = item selecionado; gota2 = a que acompanha o ponteiro, mais leve */
    gota: { bw: 0.5, fundura: 0.62, curva: 2, frost: 0.7, ab: 0, dye: 1.22, tint: 0.15, luz: 1 },
    gota2: { bw: 0.5, fundura: 0.5, curva: 2, frost: 0.7, ab: 0, dye: 1.1, tint: 0.07, luz: 0.7 }
  };

  /* cores da luz do bisel: o reflexo e a sombra */
  var CLARO = [236, 243, 255], ESCURO = [0, 4, 14];

  var serie = 0, filtros = {}, luzes = {}, defs = null;
  /* só o Chromium aceita filtro SVG em backdrop-filter; os outros navegadores ficam com o fosco de reserva */
  var suporta = /Chrome\//.test(navigator.userAgent), refrata = suporta;

  function ondeDefs() {
    if (!defs) {
      defs = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      defs.setAttribute("aria-hidden", "true"); defs.style.cssText = "position:absolute;width:0;height:0";
      document.body.appendChild(defs);
    }
    return defs;
  }

  /* Mapa de deslocamento. O miolo fica neutro (sem desvio); do começo do bisel até a borda, a imagem é buscada cada vez mais
     para DENTRO da peça:
       t      = distânciaAtéABorda / larguraDoBisel            (0 na borda, 1 onde o bisel acaba)
       desvio = fundura * larguraDoBisel * (1 - t)^curva       (perpendicular à borda; nos cantos, na direção do arco)
     Com fundura acima de 1/curva a imagem chega a espelhar na beirada; abaixo disso ela só estica.
     Nada de fora da peça entra nela: amostrar para fora puxa para dentro o que está ao lado, e isso lê como defeito.
     w, h, r: tamanho e raio da peça; m: margem em volta (para o desfoque); q: resolução do mapa; bev: bisel em px; amax: desvio máximo em px */
  function mapaLente(w, h, r, m, o, q, bev, amax) {
    var W = Math.max(1, Math.round((w + 2 * m) * q)), H = Math.max(1, Math.round((h + 2 * m) * q)), c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d"), img = g.createImageData(W, H), d = img.data, hw = w / 2, hh = h / 2;
    /* a lente é um retângulo de cantos pelo menos tão redondos quanto o bisel é largo: assim a direção do desvio não tem emenda nos cantos */
    var R = Math.max(r, bev), x, y, i = 0;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++, i += 4) {
      var px = (x + 0.5) / q - m - hw, py = (y + 0.5) / q - m - hh, dx = 0, dy = 0;
      if (Math.abs(px) <= hw && Math.abs(py) <= hh) {
        var qx = Math.abs(px) - hw + R, qy = Math.abs(py) - hh + R, mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0, l = Math.sqrt(mx * mx + my * my);
        var dist = Math.max(0, R - l - Math.min(Math.max(qx, qy), 0));
        if (dist < bev) {
          var a = amax * Math.pow(1 - dist / bev, o.curva), sx = px < 0 ? 1 : -1, sy = py < 0 ? 1 : -1;
          if (qx > 0 && qy > 0) { dx = sx * qx / l * a; dy = sy * qy / l * a; } else if (qx > qy) dx = sx * a; else dy = sy * a;
        }
      }
      /* vermelho = desvio horizontal, verde = desvio vertical; 127.5 é "sem desvio" */
      d[i] = 127.5 + dx / amax * 127.5; d[i + 1] = 127.5 + dy / amax * 127.5; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); return c.toDataURL();
  }

  /* Luz do bisel: o arredondamento em profundidade. A borda da peça é tratada como um bisel de perfil curvo (em pé na beirada,
     deitado onde encontra o tampo) e iluminada por uma luz vinda de cima e um pouco da esquerda. Sai daí o que dá espessura ao
     vidro: um fio de reflexo perto da beirada de cima, sombra no bisel de baixo e um reflexo menor na beirada oposta, por onde a
     luz sairia. Não é contorno: a intensidade muda ao longo da borda e some nas laterais. Vira uma imagem transparente por cima da lente. */
  function norma(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  var LUZ1 = norma([-0.4, -0.82, 0.46]), LUZ2 = norma([0.4, 0.82, 0.46]), MEIO1 = norma([LUZ1[0], LUZ1[1], LUZ1[2] + 1]), MEIO2 = norma([LUZ2[0], LUZ2[1], LUZ2[2] + 1]);
  function mapaLuz(w, h, r, o, q) {
    var W = Math.max(1, Math.round(w * q)), H = Math.max(1, Math.round(h * q)), c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d"), img = g.createImageData(W, H), d = img.data, hw = w / 2, hh = h / 2, B = Math.max(4, Math.min(0.2 * Math.min(w, h), 11, Math.max(r, 4))), x, y, i = 0;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++, i += 4) {
      var px = (x + 0.5) / q - hw, py = (y + 0.5) / q - hh, sx = px < 0 ? -1 : 1, sy = py < 0 ? -1 : 1;
      var qx = Math.abs(px) - hw + r, qy = Math.abs(py) - hh + r, mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0, l = Math.sqrt(mx * mx + my * my), dist = r - l - Math.min(Math.max(qx, qy), 0);
      if (dist < 0 || dist >= B) continue;
      var nx = 0, ny = 0; if (qx > 0 && qy > 0) { nx = sx * qx / l; ny = sy * qy / l; } else if (qx > qy) nx = sx; else ny = sy;
      var deita = Math.pow(1 - dist / B, 2.5), sobe = Math.sqrt(1 - deita * deita), Nx = nx * deita, Ny = ny * deita;
      var r1 = Math.pow(Math.max(0, Nx * MEIO1[0] + Ny * MEIO1[1] + sobe * MEIO1[2]), 150), r2 = Math.pow(Math.max(0, Nx * MEIO2[0] + Ny * MEIO2[1] + sobe * MEIO2[2]), 150);
      var df = Nx * LUZ1[0] + Ny * LUZ1[1] + sobe * LUZ1[2] - LUZ1[2];
      /* tudo baixo de propósito: o reflexo é um fio de menos de 1px a meia força, a faixa clara mal se nota e a sombra é suave */
      var v = (0.6 * r1 + 0.24 * r2 + 0.04 * Math.pow(deita, 6) + (df > 0 ? 0.06 * df : 0.26 * df)) * o.luz * Math.min(1, dist * 1.2 + 0.25), cor = v >= 0 ? CLARO : ESCURO;
      d[i] = cor[0]; d[i + 1] = cor[1]; d[i + 2] = cor[2]; d[i + 3] = Math.min(1, Math.abs(v)) * 255;
    }
    g.putImageData(img, 0, 0); return c.toDataURL();
  }

  /* Monta ou atualiza a lente de uma peça. Pode ser chamada quantas vezes for: só refaz o trabalho se o tamanho, o raio ou o preset mudaram. */
  function lente(el) {
    if (!el) return;
    var nome = el.dataset.vidro || "barra", o = PRESETS[nome] || PRESETS.barra, w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return; /* peça escondida mede zero: chame de novo depois de mostrar */
    var lg = null, k = el.firstElementChild, cs = getComputedStyle(el), bf;
    while (k && !lg) { if (k.classList.contains("lg")) lg = k; k = k.nextElementSibling; }
    if (!lg) { lg = document.createElement("span"); lg.className = "lg"; lg.setAttribute("aria-hidden", "true"); el.insertBefore(lg, el.firstChild); el._lgChave = ""; }
    el.style.setProperty("--lg-tint", o.tint);
    /* peça que rola ou recorta o próprio conteúdo não pode ter lente maior que ela: fica o vidro fosco */
    var simples = !refrata || cs.overflowX !== "visible" || cs.overflowY !== "visible";
    var br = cs.borderTopLeftRadius, r = Math.min(br.indexOf("%") > 0 ? parseFloat(br) / 100 * Math.min(w, h) : parseFloat(br) || 0, w / 2, h / 2);
    var medida = nome + "|" + w + "x" + h + "x" + r, chave = (simples ? "s:" : "") + medida;
    if (el._lgChave === chave) return;
    el._lgChave = chave;
    el.style.setProperty("--lg-luz", 'url("' + (luzes[medida] || (luzes[medida] = mapaLuz(w, h, r, o, w * h > 260000 ? 1 : 2))) + '")');
    if (simples) {
      bf = "blur(" + Math.max(o.frost, 10) + "px) brightness(" + o.dye + ") saturate(" + (o.sat || 1.4) + ")";
      lg.style.inset = "0"; lg.style.clipPath = "none"; lg.style.borderRadius = "inherit"; lg.style.webkitBackdropFilter = bf; lg.style.backdropFilter = bf; return;
    }
    /* a margem m não busca nada de fora: só dá ao desfoque pixels de verdade além da borda, para a beirada não clarear */
    var lado = Math.min(w, h), bev = Math.max(2, Math.min(o.bwpx || o.bw * lado, lado / 2)), amax = o.fundura * bev, fr = Math.max(o.frost, 0.6), m = Math.ceil(fr * 3) + 2, W = w + 2 * m, H = h + 2 * m, id = filtros[chave];
    if (!id) {
      id = filtros[chave] = "lg" + (++serie);
      var s = 2 * amax, passo = function (sc, mat, res) { return '<feDisplacementMap in="SourceGraphic" in2="m" scale="' + sc.toFixed(2) + '" xChannelSelector="R" yChannelSelector="G" result="d' + res + '"/><feColorMatrix in="d' + res + '" type="matrix" values="' + mat + '" result="c' + res + '"/>'; };
      /* uma passada de deslocamento e um desfoque não pesam; misturar duas versões da imagem dentro do filtro derruba a rolagem pela metade.
         Peças grandes usam o mapa em meia resolução. */
      ondeDefs().insertAdjacentHTML("beforeend", '<filter id="' + id + '" x="0" y="0" width="' + W + '" height="' + H + '" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="' + mapaLente(w, h, r, m, o, W * H > 260000 ? 0.5 : 1, bev, amax) + '" x="0" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="none" result="m"/>' +
        (o.ab ? passo(s * (1 - o.ab), "1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0", "r") + passo(s, "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0", "g") + passo(s * (1 + o.ab), "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0", "b") +
          '<feBlend in="cr" in2="cg" mode="screen" result="rg"/><feBlend in="rg" in2="cb" mode="screen" result="rgb"/>'
          : '<feDisplacementMap in="SourceGraphic" in2="m" scale="' + s.toFixed(2) + '" xChannelSelector="R" yChannelSelector="G" result="rgb"/>') +
        '<feGaussianBlur in="rgb" stdDeviation="' + fr + '"/></filter>');
    }
    bf = "url(#" + id + ") brightness(" + o.dye + ") saturate(" + (o.sat || 1.4) + ")";
    lg.style.inset = -m + "px"; lg.style.borderRadius = "0"; lg.style.clipPath = "inset(" + m + "px round " + r + "px)";
    lg.style.webkitBackdropFilter = bf; lg.style.backdropFilter = bf;
  }

  /* monta todas as peças dentro de raiz (ou da página inteira) */
  function vidro(raiz) { [].forEach.call((raiz || document).querySelectorAll("[data-vidro]"), lente); }

  /* acompanha o tamanho das peças que existem agora; devolve o ResizeObserver, para observar depois as que forem criadas */
  function observa(raiz) {
    if (!window.ResizeObserver) return null;
    var t = 0, ro = new ResizeObserver(function () { clearTimeout(t); t = setTimeout(function () { vidro(raiz); }, 120); });
    [].forEach.call((raiz || document).querySelectorAll("[data-vidro]"), function (el) { ro.observe(el); });
    return ro;
  }

  /* joga fora os filtros e as luzes de um preset; chame depois de mudar os números dele com a tela aberta */
  function esquece(nome) {
    Object.keys(filtros).forEach(function (k) { if (k.replace(/^s:/, "").indexOf(nome + "|") === 0) { var f = document.getElementById(filtros[k]); if (f) f.parentNode.removeChild(f); delete filtros[k]; } });
    Object.keys(luzes).forEach(function (k) { if (k.indexOf(nome + "|") === 0) delete luzes[k]; });
    [].forEach.call(document.querySelectorAll('[data-vidro="' + nome + '"]'), function (el) { el._lgChave = ""; });
  }

  return {
    presets: PRESETS, lente: lente, vidro: vidro, observa: observa, esquece: esquece, mapaLente: mapaLente, mapaLuz: mapaLuz,
    /* true quando o navegador refrata. Atribuir false força o fosco de reserva (depois, chame vidro() de novo). */
    get suporta() { return suporta; },
    get refrata() { return refrata; },
    set refrata(v) { refrata = !!v && suporta; }
  };
})();
