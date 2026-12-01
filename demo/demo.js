/* Página de demonstração: monta as cenas, liga as peças e os controles. O efeito em si está em src/. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var cada = function (sel, fn, raiz) { [].forEach.call((raiz || document).querySelectorAll(sel), fn); };
  var reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var P = LiquidGlass.presets;

  /* ---------- cenas: o que passa por baixo de cada peça ----------
     Dois tipos. data-cena="texto": palavras grandes correndo de lado, em HTML e CSS (bordas retas e nítidas, boas para ver a
     refração). Os demais: um gradiente líquido, só em azul. Para o gradiente, um único contexto WebGL desenha numa tela pequena,
     fora da página; cada palco copia para a própria tela (2D) um recorte diferente dela, e o CSS amplia. Assim não há um contexto
     WebGL por palco, e palco fora da tela não é redesenhado. */
  var PALAVRAS = ["Refração", "Bisel", "Tinta", "Fosco", "Lente", "Gota", "Fundura", "Curva", "Luz", "Vidro"];
  var cenas = [], fonte = document.createElement("canvas"), FW = 512, FH = 288, parado = false;
  fonte.width = FW; fonte.height = FH;
  function letras(palco) {
    var c = document.createElement("div"), h = "", i, k, t;
    c.className = "cena letras"; c.setAttribute("aria-hidden", "true");
    /* cada linha traz a frase duas vezes e anda metade da própria largura: a volta não tem emenda */
    for (i = 0; i < 5; i++) { t = ""; for (k = 0; k < 6; k++) t += "<span>" + PALAVRAS[(i * 3 + k) % PALAVRAS.length] + "</span>"; h += '<div class="c-linha anda">' + t + t + "</div>"; }
    c.innerHTML = '<div class="linhas">' + h + "</div>"; palco.insertBefore(c, palco.firstChild);
  }
  cada("[data-cena]", function (palco, i) {
    if (palco.dataset.cena === "texto") { letras(palco); return; }
    var cv = document.createElement("canvas"); cv.className = "cena"; cv.setAttribute("aria-hidden", "true");
    palco.insertBefore(cv, palco.firstChild);
    cenas.push({ palco: palco, cv: cv, ctx: cv.getContext("2d"), fx: (i * 0.37 + 0.13) % 1, fy: (i * 0.61 + 0.29) % 1, vira: i % 2 === 1, suja: 1 });
  });
  function medeCenas() {
    cenas.forEach(function (c) { var w = c.palco.clientWidth || 300, h = c.palco.clientHeight || 200, W = w > 700 ? 512 : 320, H = Math.max(40, Math.round(W * h / w)); if (c.cv.width !== W || c.cv.height !== H) { c.cv.width = W; c.cv.height = H; c.suja = 1; } });
  }
  function recorta(c) {
    var A = c.cv.width / c.cv.height, sh = FH * 0.8, sw = sh * A; if (sw > FW) { sw = FW; sh = sw / A; }
    c.ctx.setTransform(c.vira ? -1 : 1, 0, 0, 1, c.vira ? c.cv.width : 0, 0);
    c.ctx.drawImage(fonte, (FW - sw) * c.fx, (FH - sh) * c.fy, sw, sh, 0, 0, c.cv.width, c.cv.height);
    c.suja = 0;
  }
  medeCenas();
  (function () {
    var gl = null; try { gl = fonte.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: true }); } catch (err) { gl = null; }
    var sem = function () { document.body.classList.add("sem-gl"); };
    if (!gl) { sem(); return; }
    /* ruído dobrado sobre si mesmo (o desenho de um líquido se misturando), pintado só com azuis: quase preto, marinho, azul forte e um fio de azul-claro */
    var VS = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
    var FS = [
      "precision highp float; uniform vec2 r; uniform float t;",
      "float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
      "float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }",
      "float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }",
      "void main(){",
      "  vec2 uv = gl_FragCoord.xy / r, p = vec2(uv.x * r.x / r.y, uv.y) * 1.15; float tt = t * 0.045;",
      "  vec2 q = vec2(fbm(p + vec2(0.0, tt)), fbm(p + vec2(5.2, -tt * 0.8)));",
      "  vec2 w = vec2(fbm(p + 2.3 * q + vec2(1.7 - tt * 0.6, 9.2)), fbm(p + 2.3 * q + vec2(8.3, 2.8 + tt * 0.7)));",
      "  float f = fbm(p * 0.9 + 2.6 * w);",
      "  vec3 c = mix(vec3(0.006, 0.016, 0.036), vec3(0.022, 0.078, 0.176), smoothstep(0.2, 0.55, f));",
      "  c = mix(c, vec3(0.035, 0.165, 0.43), smoothstep(0.46, 0.82, f) * 0.85);",
      "  c = mix(c, vec3(0.3, 0.56, 0.95), smoothstep(0.62, 0.95, length(w)) * smoothstep(0.5, 0.9, f) * 0.3);",
      "  gl_FragColor = vec4(c, 1.0);",
      "}"].join("\n");
    var faz = function (tipo, src) { var sh = gl.createShader(tipo); gl.shaderSource(sh, src); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
    var a = faz(gl.VERTEX_SHADER, VS), b = faz(gl.FRAGMENT_SHADER, FS), prog = gl.createProgram(); if (!a || !b) { sem(); return; }
    gl.attachShader(prog, a); gl.attachShader(prog, b); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { sem(); return; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, FW, FH); gl.uniform2f(gl.getUniformLocation(prog, "r"), FW, FH);
    var ut = gl.getUniformLocation(prog, "t"), ultimo = 0, id = 0, tempo = 12;
    var desenha = function () { gl.uniform1f(ut, tempo); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    desenha(); cenas.forEach(recorta);
    if (reduz) return;
    var quadro = function (agora) {
      id = requestAnimationFrame(quadro);
      var passo = agora - ultimo; if (passo < 33) return; ultimo = agora;
      /* só redesenha quem está na tela e em movimento; quem mudou de tamanho recebe o quadro atual */
      var vivas = cenas.filter(function (c) { return !parado && c.palco.classList.contains("viva") && !c.palco.classList.contains("quieta"); });
      if (vivas.length) { tempo += Math.min(passo, 100) / 1000; desenha(); vivas.forEach(recorta); }
      cenas.forEach(function (c) { if (c.suja) recorta(c); });
    };
    document.addEventListener("visibilitychange", function () { cancelAnimationFrame(id); if (!document.hidden) id = requestAnimationFrame(quadro); });
    id = requestAnimationFrame(quadro);
  })();
  /* cena fora da tela não anima */
  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("viva", e.isIntersecting); }); }, { rootMargin: "60px" });
    cada(".palco", function (p) { io.observe(p); });
  } else cada(".palco", function (p) { p.classList.add("viva"); });

  /* ---------- anatomia: os dois mapas que o motor calcula, mostrados como imagem ---------- */
  (function () {
    var o = P.barra, w = 300, h = 110, r = 55, lado = Math.min(w, h), bev = Math.max(2, Math.min(o.bwpx || o.bw * lado, lado / 2));
    $("am-mapa").innerHTML = '<img alt="Mapa de deslocamento de uma peça de 300 por 110 px: cinza neutro no miolo, cores nas bordas" src="' + LiquidGlass.mapaLente(w, h, r, 0, o, 1, bev, o.fundura * bev) + '">';
    $("am-luz").innerHTML = '<img alt="Luz do bisel da mesma peça, ampliada três vezes: um fio claro acompanha o canto de cima" src="' + LiquidGlass.mapaLuz(w, h, r, o, 3) + '">';
  })();

  /* ---------- ajuste: um preset de teste que muda com os controles ---------- */
  var T = P.teste = {}, peca = $("aj-peca"), pend = 0;
  var REGS = [["bw", 0.08, 0.5, 0.01], ["bwpx", 0, 80, 1], ["fundura", 0, 1.2, 0.02], ["curva", 1, 4, 0.1], ["frost", 0.6, 20, 0.1], ["ab", 0, 0.3, 0.01], ["dye", 0.3, 1.4, 0.02], ["tint", 0, 0.3, 0.005], ["luz", 0, 2.5, 0.05], ["sat", 1, 2, 0.05]];
  var ORDEM = ["bw", "bwpx", "fundura", "curva", "frost", "ab", "dye", "tint", "luz"];
  $("aj-regs").innerHTML = REGS.map(function (r) { return '<div class="reg"><label for="aj-' + r[0] + '">' + r[0] + '</label><input type="range" id="aj-' + r[0] + '" min="' + r[1] + '" max="' + r[2] + '" step="' + r[3] + '"><output id="aj-' + r[0] + '-v" for="aj-' + r[0] + '"></output></div>'; }).join("");
  $("aj-presets").innerHTML = ["barra", "painel", "folha", "lente", "gota", "gota2"].map(function (n) { return '<button type="button" data-preset="' + n + '" aria-pressed="false">' + n + "</button>"; }).join("");
  function perfil() {
    var lado = Math.min(peca.offsetWidth, peca.offsetHeight) || 66, bev = Math.max(2, Math.min(T.bwpx || T.bw * lado, lado / 2)), amax = T.fundura * bev;
    var x0 = 12, x1 = 228, y0 = 70, alt = 58, topo = Math.max(amax, bev * 0.5, 1), d = "", i, t;
    for (i = 0; i <= 40; i++) { t = i / 40; d += (i ? "L" : "M") + (x0 + (x1 - x0) * t).toFixed(1) + " " + (y0 - alt * amax * Math.pow(1 - t, T.curva) / topo).toFixed(1); }
    $("aj-perfil").innerHTML = '<path d="M' + x0 + " " + y0 + "H" + x1 + '" stroke="rgba(158,195,247,0.25)" fill="none"/><path d="' + d + '" fill="none" stroke="#9ec3f7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<text x="' + x0 + '" y="90" font-size="10" fill="#8b9bb7">borda</text><text x="' + x1 + '" y="90" font-size="10" fill="#8b9bb7" text-anchor="end">fim do bisel</text>';
    $("aj-leitura").textContent = "Bisel de " + Math.round(bev) + " px e desvio de até " + Math.round(amax) + " px na borda. " + (T.fundura * T.curva > 1 ? "A imagem espelha bem na beirada." : "A imagem só estica, sem espelhar.");
  }
  function aplica() {
    pend = 0; LiquidGlass.esquece("teste"); LiquidGlass.lente(peca); perfil();
    /* sat só entra no resultado quando sai do padrão do motor (1.4) */
    $("aj-codigo").textContent = "meuPreset: { " + ORDEM.concat("sat").filter(function (k) { return T[k] !== undefined && !(k === "bw" && T.bwpx) && !(k === "sat" && T.sat === 1.4); }).map(function (k) { return k + ": " + T[k]; }).join(", ") + " }";
  }
  function le() {
    REGS.forEach(function (r) { var k = r[0], v = +$("aj-" + k).value; if (k === "bwpx" && !v) delete T.bwpx; else T[k] = v; $("aj-" + k + "-v").textContent = k === "bwpx" && !v ? "–" : String(v); });
    if (!pend) pend = requestAnimationFrame(aplica);
  }
  function carrega(nome) {
    var o = P[nome];
    REGS.forEach(function (r) { $("aj-" + r[0]).value = o[r[0]] === undefined ? (r[0] === "bwpx" ? 0 : r[0] === "sat" ? 1.4 : 0.5) : o[r[0]]; });
    cada("#aj-presets button", function (b) { b.setAttribute("aria-pressed", b.dataset.preset === nome ? "true" : "false"); });
    le();
  }
  $("aj-regs").addEventListener("input", function () { cada("#aj-presets button", function (b) { b.setAttribute("aria-pressed", "false"); }); le(); });
  $("aj-presets").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) carrega(b.dataset.preset); });
  $("aj-formas").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    peca.dataset.forma = b.dataset.forma; cada("#aj-formas button", function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    LiquidGlass.lente(peca); perfil();
  });
  carrega("barra");
  if (pend) { cancelAnimationFrame(pend); aplica(); }

  /* tabela de presets, lida do próprio motor */
  var USO = { barra: "Barra, chip, aviso", painel: "Painel", folha: "Folha, janela, cartão flutuante", lente: "Botão redondo", gota: "Bloco do item selecionado", gota2: "Bloco de hover" };
  $("tab-presets").innerHTML = "<thead><tr><th>Preset</th>" + ORDEM.map(function (c) { return "<th>" + c + "</th>"; }).join("") + "<th>Peças</th></tr></thead><tbody>" +
    Object.keys(USO).map(function (n) { return "<tr><td><code>" + n + "</code></td>" + ORDEM.map(function (c) { return "<td>" + (P[n][c] === undefined ? "–" : P[n][c]) + "</td>"; }).join("") + "<td>" + USO[n] + "</td></tr>"; }).join("") + "</tbody>";

  /* preset só desta página: a lente grande de arrastar. É vidro limpo: sem véu e quase sem tinta nem saturação a mais (o miolo
     mostra o fundo como ele é), desvio concentrado na beirada, que chega a espelhar, e luz do bisel mais forte. Sem dispersão de
     cor, porque a lente passa por cima de texto branco. */
  P.lupa = { bw: 0.5, fundura: 0.85, curva: 2.6, frost: 0.6, ab: 0, dye: 1.03, tint: 0, sat: 1.1, luz: 2 };

  /* ---------- liga o vidro e as gotas ---------- */
  LiquidGlass.vidro();
  var grupos = [];
  cada("[data-gotas]", function (el) { grupos.push(Gotas.liga(el, { item: "button", vertical: el.dataset.gotas === "v" })); });
  LiquidGlass.observa();

  /* barra de seções: o item ativo acompanha a rolagem */
  var dock = $("dock"), nav = Gotas.liga(dock, { item: "a", clicar: false, valor: "location" }), trava = 0, quadro = 0;
  var secoes = [].map.call(dock.querySelectorAll("a"), function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
  grupos.push(nav);
  function espia() {
    quadro = 0; if (Date.now() < trava) return;
    var corte = window.innerHeight * 0.36, ativa = secoes[0];
    secoes.forEach(function (s) { if (s.getBoundingClientRect().top <= corte) ativa = s; });
    var a = dock.querySelector('a[href="#' + ativa.id + '"]');
    if (a && a !== nav.atual()) nav.seleciona(a);
  }
  dock.addEventListener("click", function (e) { var a = e.target.closest("a"); if (!a) return; nav.seleciona(a); trava = Date.now() + 1100; setTimeout(espia, 1150); });
  window.addEventListener("scroll", function () { if (!quadro) quadro = requestAnimationFrame(espia); }, { passive: true });
  espia();

  /* a fonte carrega depois e o layout muda de tamanho: refaz as lentes e reposiciona as gotas */
  var rt = 0;
  function reassenta() { medeCenas(); LiquidGlass.vidro(); grupos.forEach(function (g) { g.assenta(); }); perfil(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reassenta);
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(reassenta, 160); });

  /* ---------- controles da página ---------- */
  var alt = $("alterna");
  function pinta() { var on = LiquidGlass.refrata; alt.setAttribute("aria-pressed", on ? "true" : "false"); $("alterna-t").textContent = on ? "Refração ligada" : "Fosco de reserva"; }
  if (!LiquidGlass.suporta) { alt.disabled = true; $("aviso-fosco").hidden = false; }
  alt.addEventListener("click", function () { LiquidGlass.refrata = !LiquidGlass.refrata; pinta(); LiquidGlass.vidro(); });
  pinta();
  var pausa = $("pausa");
  if (reduz) pausa.hidden = true;
  pausa.addEventListener("click", function () { parado = !parado; document.body.classList.toggle("parado", parado); pausa.setAttribute("aria-pressed", parado ? "true" : "false"); pausa.textContent = parado ? "Retomar o movimento das cenas" : "Pausar o movimento das cenas"; });

  /* lente de arrastar, no palco de abertura */
  (function () {
    var el = $("hero-lente"), palco = $("p-hero"), x = 0, y = 0, on = false, ox = 0, oy = 0;
    function poe() {
      x = Math.max(-el.offsetLeft, Math.min(palco.clientWidth - el.offsetLeft - el.offsetWidth, x)); y = Math.max(-el.offsetTop, Math.min(palco.clientHeight - el.offsetTop - el.offsetHeight, y));
      el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
    }
    function solta() { on = false; el.classList.remove("pega"); }
    el.addEventListener("pointerdown", function (e) { on = true; ox = e.clientX - x; oy = e.clientY - y; el.classList.add("pega"); try { el.setPointerCapture(e.pointerId); } catch (err) { /* sem captura, o arrasto vale enquanto o ponteiro estiver sobre a lente */ } });
    el.addEventListener("pointermove", function (e) { if (!on) return; x = e.clientX - ox; y = e.clientY - oy; poe(); });
    el.addEventListener("pointerup", solta); el.addEventListener("pointercancel", solta);
    el.addEventListener("keydown", function (e) { var p = { ArrowLeft: [-18, 0], ArrowRight: [18, 0], ArrowUp: [0, -18], ArrowDown: [0, 18] }[e.key]; if (!p) return; e.preventDefault(); x += p[0]; y += p[1]; poe(); });
    window.addEventListener("resize", poe);
  })();

  /* peças que abrem: mostrar de novo refaz a entrada; a lente é montada depois de a peça ter tamanho */
  function mostra(el) { el.hidden = true; void el.offsetWidth; el.hidden = false; if (el.dataset.vidro) LiquidGlass.lente(el); LiquidGlass.vidro(el); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-rep], [data-fecha], [data-copia]") : null; if (!b) return;
    if (b.dataset.rep) mostra($(b.dataset.rep));
    else if (b.dataset.fecha) $(b.dataset.fecha).hidden = true;
    else copia(b);
  });
  /* botão redondo: toca e pausa a cena de trás */
  var play = $("demo-play"), video = $("p-video");
  video.classList.add("quieta");
  play.setAttribute("aria-pressed", "false"); play.setAttribute("aria-label", "Tocar a cena");
  play.addEventListener("click", function () {
    var parada = video.classList.toggle("quieta");
    play.setAttribute("aria-pressed", parada ? "false" : "true"); play.setAttribute("aria-label", parada ? "Tocar a cena" : "Pausar a cena");
    play.querySelector("path").setAttribute("d", parada ? "M8 5v14l11-7z" : "M7 5h4v14H7zM13 5h4v14h-4z");
  });

  /* ---------- código: os três arquivos, lidos da própria página ou buscados ao lado dela ---------- */
  function poe(idCodigo, idEmbutido, caminho) {
    var alvo = $(idCodigo), el = $(idEmbutido);
    if (el && el.textContent.trim()) { alvo.textContent = el.textContent.replace(/^\s*\n/, "").replace(/\s+$/, ""); return; }
    if (!window.fetch || location.protocol === "file:") { alvo.textContent = "Abra o arquivo " + caminho + ". Com a página aberta direto do disco, o navegador não deixa ler os arquivos vizinhos."; return; }
    fetch(caminho).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then(function (t) { alvo.textContent = t.replace(/\s+$/, ""); }, function () { alvo.textContent = "Não foi possível carregar " + caminho + "."; });
  }
  poe("cod-css", "fonte-css", "src/liquid-glass.css");
  poe("cod-js", "fonte-motor", "src/liquid-glass.js");
  poe("cod-gotas", "fonte-gotas", "src/liquid-glass-gotas.js");
  function copia(b) {
    var alvo = $(b.dataset.copia), volta = function (txt, ms) { b.textContent = txt; setTimeout(function () { b.textContent = "Copiar"; }, ms); };
    var seleciona = function () { var r = document.createRange(), s = window.getSelection(); r.selectNodeContents(alvo); s.removeAllRanges(); s.addRange(r); volta("Selecionado: use Ctrl+C", 2600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(alvo.textContent).then(function () { volta("Copiado", 1600); }, seleciona); else seleciona();
  }

  /* ---------- fundo vivo da página: três luzes largas de azul-marinho derivando devagar ---------- */
  (function () {
    var cv = $("fundo"); if (!cv || reduz) return;
    var gl = null; try { gl = cv.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power" }); } catch (err) { gl = null; }
    if (!gl) return;
    var VS = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
    var FS = [
      "precision highp float; uniform vec2 r; uniform float t;",
      "float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
      "float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }",
      "float luz(vec2 p, vec2 c, vec2 s){ vec2 d = (p - c) / s; return exp(-dot(d, d)); }",
      "void main(){",
      "  vec2 uv = gl_FragCoord.xy / r; float a = r.x / r.y, tt = t * 0.05; vec2 p = vec2(uv.x * a, uv.y);",
      "  p += 0.16 * (vec2(n(p * 1.1 + vec2(tt * 0.3, 0.0)), n(p * 1.1 + vec2(7.3, tt * 0.25))) - 0.5);",
      "  float f = 0.95 * luz(p, vec2(a * (0.16 + 0.07 * sin(tt * 0.9)), 0.2 + 0.08 * cos(tt * 0.7)), vec2(0.6, 0.46))",
      "    + luz(p, vec2(a * (0.8 + 0.07 * cos(tt * 0.6 + 1.3)), 0.82 + 0.07 * sin(tt * 0.8 + 0.4)), vec2(0.66, 0.5))",
      "    + 0.4 * luz(p, vec2(a * (0.52 + 0.12 * sin(tt * 0.5 + 2.1)), 0.5 + 0.1 * cos(tt * 0.45 + 4.0)), vec2(0.6, 0.42));",
      "  vec3 c = mix(vec3(0.008, 0.019, 0.043), vec3(0.019, 0.062, 0.143), smoothstep(0.0, 0.9, f));",
      "  c = mix(c, vec3(0.032, 0.118, 0.295), smoothstep(0.55, 1.5, f) * 0.75);",
      "  c += (h(gl_FragCoord.xy + t) - 0.5) * 1.6 / 255.0;",
      "  gl_FragColor = vec4(c, 1.0);",
      "}"].join("\n");
    var faz = function (tipo, src) { var sh = gl.createShader(tipo); gl.shaderSource(sh, src); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
    var a = faz(gl.VERTEX_SHADER, VS), b = faz(gl.FRAGMENT_SHADER, FS), prog = gl.createProgram(); if (!a || !b) return;
    gl.attachShader(prog, a); gl.attachShader(prog, b); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var ur = gl.getUniformLocation(prog, "r"), ut = gl.getUniformLocation(prog, "t"), ultimo = 0, id = 0;
    /* tela pequena ampliada pelo CSS (é um gradiente, não perde nada), no máximo 30 quadros por segundo, parada com a aba oculta */
    var mede = function () { var w = 320, h = Math.max(120, Math.round(w * window.innerHeight / Math.max(1, window.innerWidth))); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.uniform2f(ur, w, h); };
    var quadro = function (agora) { id = requestAnimationFrame(quadro); if (agora - ultimo < 33) return; ultimo = agora; gl.uniform1f(ut, agora / 1000 + 40); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    mede(); window.addEventListener("resize", mede);
    document.addEventListener("visibilitychange", function () { cancelAnimationFrame(id); if (!document.hidden) id = requestAnimationFrame(quadro); });
    gl.uniform1f(ut, 40); gl.drawArrays(gl.TRIANGLES, 0, 3); cv.classList.add("ligado");
    id = requestAnimationFrame(quadro);
  })();
})();
