/*!
 * Liquid Glass — gotas
 *
 * O bloco do item selecionado e o bloco de hover de uma navegação, com a transição líquida: a gota estica até cobrir os dois
 * itens, recolhe no destino e assenta. Depende de liquid-glass.js e de liquid-glass.css.
 *
 * Uso:
 *   var nav = Gotas.liga(container, { item: "button" });   o container precisa da classe .gotas
 *   nav.seleciona(botao);   troca o item ativo por código
 *   nav.assenta();          reposiciona depois de uma mudança de layout
 * O item ativo é o que tem o atributo aria-current.
 */
var Gotas = (function () {
  "use strict";
  var reduz = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function caixa(g, cont) { var c = cont.getBoundingClientRect(), r = g.getBoundingClientRect(); return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height }; }

  /* Leva a gota g até o item alvo. A posição e o tamanho finais são aplicados na hora e o caminho é feito só com transform:
     assim a lente é calculada uma vez, no tamanho final, e estica junto com a animação. */
  function escorre(g, cont, alvo, vert) {
    var de = g._geo && !g._oculta ? caixa(g, cont) : null, c = cont.getBoundingClientRect(), a = alvo.getBoundingClientRect();
    var p = { x: a.left - c.left, y: a.top - c.top, w: a.width, h: a.height }, igual = g._geo && Math.abs(g._geo.x - p.x) < 0.5 && Math.abs(g._geo.y - p.y) < 0.5 && Math.abs(g._geo.w - p.w) < 0.5 && Math.abs(g._geo.h - p.h) < 0.5;
    if (igual && g.firstElementChild) return;
    g._geo = p; g.style.left = p.x + "px"; g.style.top = p.y + "px"; g.style.width = p.w + "px"; g.style.height = p.h + "px";
    LiquidGlass.lente(g);
    if (reduz || !g.animate || !de || !de.w || !de.h) return;
    var T = function (o) { return "translate(" + (o.x - p.x).toFixed(2) + "px," + (o.y - p.y).toFixed(2) + "px) scale(" + (o.w / p.w).toFixed(4) + "," + (o.h / p.h).toFixed(4) + ")"; };
    /* no meio do caminho a gota cobre a origem e o destino de uma vez, um pouco mais fina */
    var x0 = Math.min(de.x, p.x), y0 = Math.min(de.y, p.y), x1 = Math.max(de.x + de.w, p.x + p.w), y1 = Math.max(de.y + de.h, p.y + p.h);
    var meio = vert ? { x: x0 + (x1 - x0) * 0.035, w: (x1 - x0) * 0.93, y: y0, h: y1 - y0 } : { x: x0, w: x1 - x0, y: y0 + (y1 - y0) * 0.07, h: (y1 - y0) * 0.86 };
    var assenta = vert ? "translate(-1%,1.5%) scale(1.02,0.97)" : "translate(-1.5%,2%) scale(1.03,0.96)";
    if (g._anim) g._anim.cancel();
    g._anim = g.animate([{ transform: T(de) }, { transform: T(meio), offset: 0.4 }, { transform: assenta, offset: 0.78 }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(0.3, 0.7, 0.25, 1)" });
    /* o bloco da seleção vira vidro só durante a viagem (e continua vidro se o ponteiro estiver em cima dele) */
    if (g.classList.contains("sel")) { g._anda = 1; g.classList.add("liq"); clearTimeout(g._lt); g._lt = setTimeout(function () { g._anda = 0; if (!g._hover) g.classList.remove("liq"); }, 620); }
  }

  /* Gota de hover: nasce no item, escorre entre os itens e some quando o ponteiro sai (alvo nulo). */
  function paira(g, cont, alvo, vert) {
    if (!g) return;
    if (!alvo) {
      if (g._oculta !== 0) return;
      g._oculta = 1; if (g._anim) g._anim.cancel();
      if (reduz || !g.animate) { g.style.visibility = "hidden"; return; }
      g._anim = g.animate([{ transform: "none", opacity: 1 }, { transform: "translate(8%,8%) scale(0.84)", opacity: 0 }], { duration: 200, easing: "ease-in", fill: "forwards" });
      g._anim.onfinish = function () { if (g._oculta) g.style.visibility = "hidden"; };
      return;
    }
    if (g._oculta === 0) { escorre(g, cont, alvo, vert); return; }
    g._oculta = 1; g._geo = null; escorre(g, cont, alvo, vert); g._oculta = 0; g.style.visibility = "visible";
    if (g._anim) g._anim.cancel();
    if (!reduz && g.animate) g._anim = g.animate([{ transform: "translate(11%,11%) scale(0.78)", opacity: 0 }, { transform: "translate(-1.5%,-1.5%) scale(1.03)", opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }], { duration: 300, easing: "cubic-bezier(0.3, 0.8, 0.3, 1)" });
  }

  /* Liga um grupo de itens. Opções:
       item      seletor dos itens dentro do container (padrão: "button, a")
       vertical  true para listas em coluna
       clicar    false para não trocar a seleção no clique (quando outra parte do código decide o item ativo)
       valor     valor gravado em aria-current (padrão: "true") */
  function liga(cont, o) {
    o = o || {};
    var seletor = o.item || "button, a", vert = !!o.vertical, pt = null;
    var sel = document.createElement("span"), hov = document.createElement("span");
    sel.className = "gota sel glass"; sel.dataset.vidro = "gota"; sel.setAttribute("aria-hidden", "true");
    hov.className = "gota paira glass"; hov.dataset.vidro = "gota2"; hov.setAttribute("aria-hidden", "true");
    /* as gotas entram antes dos itens (para ficarem por baixo deles) e depois da lente do container, se ele também for de vidro */
    var ref = cont.firstElementChild && cont.firstElementChild.classList.contains("lg") ? cont.firstElementChild.nextSibling : cont.firstChild;
    cont.insertBefore(sel, ref); cont.insertBefore(hov, ref);

    function itens() { return [].slice.call(cont.querySelectorAll(seletor)); }
    function atual() { var l = itens(), i, v; for (i = 0; i < l.length; i++) { v = l[i].getAttribute("aria-current"); if (v && v !== "false") return l[i]; } return null; }
    function doGrupo(el) { var b = el && el.closest ? el.closest(seletor) : null; return b && cont.contains(b) ? b : null; }
    function acende(on) { sel._hover = on; if (on) sel.classList.add("liq"); else if (!sel._anda) sel.classList.remove("liq"); }
    /* b é o item sob o ponteiro (ou nulo): sobre o item ativo, é o próprio bloco da seleção que vira vidro; sobre os outros, aparece a gota de hover */
    function olha(b) { var ativo = !!b && b === atual(); acende(ativo); paira(hov, cont, b && !ativo ? b : null, vert); }
    function assenta() { var a = atual(); if (a) { sel.style.visibility = ""; escorre(sel, cont, a, vert); } else sel.style.visibility = "hidden"; }
    function seleciona(b) {
      itens().forEach(function (x) { if (x === b) x.setAttribute("aria-current", o.valor || "true"); else x.removeAttribute("aria-current"); });
      assenta();
      if (pt) olha(doGrupo(document.elementFromPoint(pt[0], pt[1])));
    }

    cont.addEventListener("pointerover", function (e) { if (e.pointerType === "touch") return; pt = [e.clientX, e.clientY]; olha(doGrupo(e.target)); });
    cont.addEventListener("pointermove", function (e) { if (e.pointerType !== "touch") pt = [e.clientX, e.clientY]; });
    cont.addEventListener("pointerleave", function () { pt = null; olha(null); });
    if (o.clicar !== false) cont.addEventListener("click", function (e) { var b = doGrupo(e.target); if (b) seleciona(b); });

    assenta();
    return { seleciona: seleciona, assenta: assenta, atual: atual };
  }

  return { liga: liga, escorre: escorre, paira: paira };
})();
