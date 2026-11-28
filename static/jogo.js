// ==========================================
//  IRONBYTE - Batalha de Tanques
//  Jogo feito em HTML, CSS e JavaScript.
//  Roda no navegador de quem acessa o site.
//
//  Modo 1 jogador: ondas de inimigos, chefes, power-ups e combos
//  Modo 2 jogadores (X1): dois tanques no mesmo teclado
// ==========================================

const tela = document.getElementById("tela");
const ctx = tela.getContext("2d");

const LARGURA = tela.width;
const ALTURA = tela.height;
const TAMANHO_TANQUE = 36;

// ----- Controles -----
const CONTROLE_SOLO = {
    cima: ["KeyW", "ArrowUp"], baixo: ["KeyS", "ArrowDown"],
    esquerda: ["KeyA", "ArrowLeft"], direita: ["KeyD", "ArrowRight"], tiro: ["Space"]
};
const CONTROLE_P1 = { cima: ["KeyW"], baixo: ["KeyS"], esquerda: ["KeyA"], direita: ["KeyD"], tiro: ["Space"] };
const CONTROLE_P2 = { cima: ["ArrowUp"], baixo: ["ArrowDown"], esquerda: ["ArrowLeft"], direita: ["ArrowRight"], tiro: ["Enter", "NumpadEnter"] };

// ----- Tipos de inimigo -----
const TIPOS_INIMIGO = {
    grunt: { vida: 1, velocidade: 1.1, recarga: 120, corCorpo: "#b23636", corEsteira: "#3a0f0f", pontos: 10, tamanho: 36 },
    scout: { vida: 1, velocidade: 2.0, recarga: 90,  corCorpo: "#e0901e", corEsteira: "#5a3505", pontos: 15, tamanho: 30 },
    heavy: { vida: 3, velocidade: 0.7, recarga: 100, corCorpo: "#8a56c0", corEsteira: "#2a1646", pontos: 30, tamanho: 46 }
};

// ----- Power-ups -----
const TIPOS_POWERUP = {
    escudo: { cor: "#4da6ff", letra: "E" },
    rapido: { cor: "#ffd633", letra: "R" },
    vida:   { cor: "#ff5a5a", letra: "+" },
    triplo: { cor: "#9acd32", letra: "3" }
};

// ----- Variáveis do jogo -----
let modo = 1;
let jogadores = [];
let inimigos = [];
let tiros = [];
let explosoes = [];
let particulas = [];
let fumacas = [];
let powerups = [];
let textos = [];        // textos flutuantes (+10, COMBO x3)
let pontos = 0;
let nivel = 0;
let recorde = 0;
let estado = "menu";
let faltamNaOnda = 0;
let tempoEntreOndas = 0;
let tempoSpawn = 0;
let tempoPowerup = 600;
let tremor = 0;
let flashDano = 0;
let combo = 0;
let comboTempo = 0;
let teclas = {};
let toque = { ativo: false, dx: 0, dy: 0, tiro: false, idJoy: null, idTiro: null };
let animMenu = 0;
let cenario = null;      // imagem do fundo+paredes, desenhada uma vez só

// Paredes do mapa
const paredes = [
    { x: 140, y: 120, w: 150, h: 30 },
    { x: 590, y: 120, w: 150, h: 30 },
    { x: 410, y: 210, w: 60,  h: 140 },
    { x: 140, y: 390, w: 30,  h: 110 },
    { x: 710, y: 390, w: 30,  h: 110 },
    { x: 280, y: 310, w: 90,  h: 30 },
    { x: 520, y: 310, w: 90,  h: 30 }
];
const pontosDeEntrada = [ { x: 40, y: 40 }, { x: 440, y: 40 }, { x: 840, y: 40 } ];


// ==========================================
//  SOM (gerado na hora, sem arquivos)
// ==========================================
let audioCtx = null;
function iniciarAudio() {
    if (audioCtx === null) {
        try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
        catch (e) { audioCtx = false; }
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
function bip(freq, dur, tipo, volume) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = tipo || "square"; osc.frequency.value = freq;
    gain.gain.value = volume || 0.08;
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
}
function somExplosao() {
    if (!audioCtx) return;
    const dur = 0.35;
    const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const fonte = audioCtx.createBufferSource(), gain = audioCtx.createGain();
    gain.gain.value = 0.3; fonte.buffer = buffer; fonte.connect(gain); gain.connect(audioCtx.destination);
    fonte.start();
}
function somTiro()    { bip(180, 0.07, "square", 0.04); }
function somPowerup() { bip(440, 0.1, "sine", 0.1); bip(680, 0.12, "sine", 0.1); }
function somOnda()    { bip(300, 0.18, "triangle", 0.12); }


// ==========================================
//  Cores auxiliares
// ==========================================
function clarear(hex, qtd) {
    let r = parseInt(hex.slice(1, 3), 16) + qtd;
    let g = parseInt(hex.slice(3, 5), 16) + qtd;
    let b = parseInt(hex.slice(5, 7), 16) + qtd;
    r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
    return "rgb(" + r + "," + g + "," + b + ")";
}


// ==========================================
//  Cenário (fundo + paredes) desenhado 1 vez
// ==========================================
function montarCenario() {
    cenario = document.createElement("canvas");
    cenario.width = LARGURA; cenario.height = ALTURA;
    const c = cenario.getContext("2d");

    // terra base
    const g = c.createLinearGradient(0, 0, 0, ALTURA);
    g.addColorStop(0, "#39431f"); g.addColorStop(1, "#262d16");
    c.fillStyle = g; c.fillRect(0, 0, LARGURA, ALTURA);

    // manchas de terra
    for (let i = 0; i < 70; i++) {
        const x = Math.random() * LARGURA, y = Math.random() * ALTURA;
        const r = 10 + Math.random() * 40;
        c.beginPath(); c.ellipse(x, y, r, r * 0.6, Math.random() * 3, 0, Math.PI * 2);
        c.fillStyle = Math.random() < 0.5 ? "rgba(60,50,30,0.25)" : "rgba(90,105,55,0.18)";
        c.fill();
    }
    // crateras
    for (let i = 0; i < 10; i++) {
        const x = 40 + Math.random() * (LARGURA - 80), y = 40 + Math.random() * (ALTURA - 80);
        const r = 12 + Math.random() * 14;
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = "rgba(0,0,0,0.3)"; c.fill();
        c.beginPath(); c.arc(x - 2, y - 2, r * 0.7, 0, Math.PI * 2); c.fillStyle = "rgba(30,25,15,0.5)"; c.fill();
    }

    // paredes como sacos de areia empilhados
    for (let p = 0; p < paredes.length; p++) desenharParedeSacos(c, paredes[p]);
}
function desenharParedeSacos(c, p) {
    // sombra
    c.fillStyle = "rgba(0,0,0,0.35)";
    c.fillRect(p.x + 3, p.y + 4, p.w, p.h);
    const sacoW = 22, sacoH = 15;
    for (let y = p.y; y < p.y + p.h; y += sacoH) {
        const desloca = ((y - p.y) / sacoH) % 2 === 0 ? 0 : sacoW / 2;
        for (let x = p.x - desloca; x < p.x + p.w; x += sacoW) {
            const sx = Math.max(p.x, x), sw = Math.min(x + sacoW, p.x + p.w) - sx;
            if (sw <= 2) continue;
            const g = c.createLinearGradient(0, y, 0, y + sacoH);
            g.addColorStop(0, "#b08a4a"); g.addColorStop(1, "#7a5d2e");
            c.fillStyle = g;
            roundRect(c, sx, y, sw, Math.min(sacoH, p.y + p.h - y) - 1, 4); c.fill();
            c.strokeStyle = "rgba(60,40,20,0.6)"; c.lineWidth = 1; c.stroke();
        }
    }
}
function roundRect(c, x, y, w, h, r) {
    if (w < 2 * r) r = w / 2; if (h < 2 * r) r = h / 2;
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
}


// ==========================================
//  Começar / reiniciar
// ==========================================
function criarJogador(nome, x, y, angulo, corCorpo, corEsteira, controle) {
    return {
        nome: nome, x: x, y: y, angulo: angulo, velocidade: 2.6,
        vidas: 3, recargaTiro: 0, invencivel: 60,
        escudo: 0, rapido: 0, triplo: 0, tamanho: TAMANHO_TANQUE,
        corCorpo: corCorpo, corEsteira: corEsteira, controle: controle,
        andou: 0, ehJogador: true
    };
}
function iniciarJogo(modoEscolhido) {
    iniciarAudio();
    modo = modoEscolhido;
    if (modo === 1) {
        jogadores = [ criarJogador("Você", LARGURA / 2, 510, -Math.PI / 2, "#6b8e23", "#2f3f12", CONTROLE_SOLO) ];
    } else {
        jogadores = [
            criarJogador("P1", 60, 510, -Math.PI / 2, "#6b8e23", "#2f3f12", CONTROLE_P1),
            criarJogador("P2", LARGURA - 60, 50, Math.PI / 2, "#1e6fbf", "#0d2f52", CONTROLE_P2)
        ];
    }
    inimigos = []; tiros = []; explosoes = []; particulas = []; fumacas = []; powerups = []; textos = [];
    pontos = 0; nivel = 0; combo = 0; comboTempo = 0;
    tempoPowerup = 600;
    estado = "jogando";
    esconderCaixas();
    mostrarControles(modo === 1);
    document.getElementById("botaoVoltar").classList.add("mostrar");
    if (modo === 1) proximaOnda();
    atualizarPainel();
}
function proximaOnda() {
    nivel++;
    estado = "onda";
    tempoEntreOndas = 120;
    somOnda();
    if (nivel % 5 === 0) {
        // onda de chefe
        faltamNaOnda = 1;
        tempoSpawn = 60;
        inimigos.push(criarChefe());
        faltamNaOnda = 0;
    } else {
        faltamNaOnda = 3 + nivel * 2;
        tempoSpawn = 40;
    }
}
function esconderCaixas() {
    document.getElementById("menu").classList.add("escondido");
    document.getElementById("fimDeJogo").classList.add("escondido");
    document.getElementById("fimX1").classList.add("escondido");
}
function voltarAoMenu() {
    estado = "menu"; esconderCaixas();
    mostrarControles(false);
    document.getElementById("botaoVoltar").classList.remove("mostrar");
    document.getElementById("menu").classList.remove("escondido");
    document.getElementById("painel").innerHTML = "";
}


// ==========================================
//  Teclado
// ==========================================
document.addEventListener("keydown", function (e) {
    if (document.activeElement.id === "nome") return;
    iniciarAudio();
    teclas[e.code] = true;
    if (estado === "menu") {
        if (e.code === "Digit1" || e.code === "Numpad1") iniciarJogo(1);
        if (e.code === "Digit2" || e.code === "Numpad2") iniciarJogo(2);
    }
    if (e.code === "KeyP") {
        if (estado === "jogando" || estado === "onda") estado = "pausado";
        else if (estado === "pausado") estado = "jogando";
    }
    // ESC ou M volta ao menu
    if ((e.code === "Escape" || e.code === "KeyM") && estado !== "menu" && estado !== "fim") voltarAoMenu();
    if (estado !== "menu" && estado !== "fim") {
        if (e.code === "Space" || e.code === "Enter" || e.code.startsWith("Arrow")) e.preventDefault();
    }
});
document.addEventListener("keyup", function (e) { teclas[e.code] = false; });
function apertou(lista) { for (let i = 0; i < lista.length; i++) if (teclas[lista[i]]) return true; return false; }


// ==========================================
//  Colisão
// ==========================================
function retanguloDe(obj, tamanho) {
    const t = tamanho || TAMANHO_TANQUE;
    return { x: obj.x - t / 2, y: obj.y - t / 2, w: t, h: t };
}
function colide(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function posicaoLivre(tanque, x, y, tamanho) {
    const t = tamanho || TAMANHO_TANQUE;
    const r = { x: x - t / 2, y: y - t / 2, w: t, h: t };
    if (r.x < 0 || r.y < 0 || r.x + r.w > LARGURA || r.y + r.h > ALTURA) return false;
    for (let i = 0; i < paredes.length; i++) if (colide(r, paredes[i])) return false;
    const todos = inimigos.concat(jogadores);
    for (let i = 0; i < todos.length; i++)
        if (todos[i] !== tanque && colide(r, retanguloDe(todos[i], todos[i].tamanho))) return false;
    return true;
}


// ==========================================
//  Tiros e efeitos
// ==========================================
function atirar(tanque, dono, forcarTriplo) {
    const t = tanque.tamanho || TAMANHO_TANQUE;
    const ponta = t / 2 + 6;
    const v = dono !== null ? 7.5 : 4.3;
    let angulos = [tanque.angulo];
    if ((dono !== null && dono.triplo > 0) || forcarTriplo)
        angulos = [tanque.angulo - 0.25, tanque.angulo, tanque.angulo + 0.25];
    for (let i = 0; i < angulos.length; i++) {
        const a = angulos[i];
        tiros.push({
            x: tanque.x + Math.cos(a) * ponta, y: tanque.y + Math.sin(a) * ponta,
            vx: Math.cos(a) * v, vy: Math.sin(a) * v, dono: dono, rastro: []
        });
    }
    // clarão do cano
    const fx = tanque.x + Math.cos(tanque.angulo) * ponta, fy = tanque.y + Math.sin(tanque.angulo) * ponta;
    explosoes.push({ x: fx, y: fy, t: 0, dur: 6, raio: 10, cor: "#ffe27a", flash: true });
    somTiro();
}
function criarExplosao(x, y, forte) {
    explosoes.push({ x: x, y: y, t: 0, dur: forte ? 34 : 22, raio: forte ? 48 : 30 });
    const nSpark = forte ? 26 : 14;
    for (let i = 0; i < nSpark; i++) {
        const a = Math.random() * Math.PI * 2, vel = 1 + Math.random() * (forte ? 6 : 4);
        particulas.push({ x: x, y: y, vx: Math.cos(a) * vel, vy: Math.sin(a) * vel,
            vida: 18 + Math.random() * 18, vidaMax: 36, cor: Math.random() < 0.5 ? "#ffd86b" : "#ff8a3c", tam: 2 + Math.random() * 3 });
    }
    const nFumaca = forte ? 7 : 4;
    for (let i = 0; i < nFumaca; i++) {
        const a = Math.random() * Math.PI * 2, vel = Math.random() * 1.2;
        fumacas.push({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10,
            vx: Math.cos(a) * vel, vy: Math.sin(a) * vel - 0.3,
            vida: 40 + Math.random() * 30, vidaMax: 70, raio: 6 + Math.random() * 8 });
    }
    somExplosao();
    tremor = Math.max(tremor, forte ? 14 : 7);
}
function criarFaisca(x, y) {
    for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        particulas.push({ x: x, y: y, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, vida: 10, vidaMax: 10, cor: "#dddddd", tam: 2 });
    }
}
function criarTexto(x, y, txt, cor, tam) {
    textos.push({ x: x, y: y, txt: txt, cor: cor, tam: tam || 18, vida: 50 });
}
function criarPowerup() {
    const tipos = Object.keys(TIPOS_POWERUP);
    const tipo = tipos[Math.floor(Math.random() * tipos.length)];
    for (let k = 0; k < 20; k++) {
        const x = 60 + Math.random() * (LARGURA - 120), y = 80 + Math.random() * (ALTURA - 160);
        const r = { x: x - 14, y: y - 14, w: 28, h: 28 };
        let livre = true;
        for (let i = 0; i < paredes.length; i++) if (colide(r, paredes[i])) livre = false;
        if (livre) { powerups.push({ x: x, y: y, tipo: tipo, tempo: 0 }); return; }
    }
}
function pegarPowerup(jogador, p) {
    if (p.tipo === "escudo") jogador.escudo = 420;
    else if (p.tipo === "rapido") jogador.rapido = 420;
    else if (p.tipo === "triplo") jogador.triplo = 420;
    else if (p.tipo === "vida") jogador.vidas++;
    somPowerup();
    criarTexto(p.x, p.y - 10, "POWER-UP!", TIPOS_POWERUP[p.tipo].cor, 16);
    for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        particulas.push({ x: p.x, y: p.y, vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, vida: 22, vidaMax: 22, cor: TIPOS_POWERUP[p.tipo].cor, tam: 3 });
    }
    atualizarPainel();
}


// ==========================================
//  Jogadores
// ==========================================
function atualizarJogador(jogador) {
    if (jogador.vidas <= 0) return;
    const c = jogador.controle;
    let dx = 0, dy = 0;
    if (apertou(c.cima)) dy = -1;
    else if (apertou(c.baixo)) dy = 1;
    else if (apertou(c.esquerda)) dx = -1;
    else if (apertou(c.direita)) dx = 1;
    // controle de toque (celular) move o jogador do modo 1
    if (modo === 1 && jogador.ehJogador && toque.ativo) {
        if (Math.abs(toque.dx) > Math.abs(toque.dy)) { dx = toque.dx > 0 ? 1 : -1; dy = 0; }
        else { dy = toque.dy > 0 ? 1 : -1; dx = 0; }
    }
    if (dx !== 0 || dy !== 0) {
        jogador.angulo = Math.atan2(dy, dx);
        const nx = jogador.x + dx * jogador.velocidade, ny = jogador.y + dy * jogador.velocidade;
        if (posicaoLivre(jogador, nx, ny)) { jogador.x = nx; jogador.y = ny; jogador.andou += jogador.velocidade; }
    }
    if (jogador.recargaTiro > 0) jogador.recargaTiro--;
    const querAtirar = apertou(c.tiro) || (modo === 1 && jogador.ehJogador && toque.tiro);
    if (querAtirar && jogador.recargaTiro === 0) { atirar(jogador, jogador); jogador.recargaTiro = jogador.rapido > 0 ? 8 : 18; }
    if (jogador.invencivel > 0) jogador.invencivel--;
    if (jogador.escudo > 0) jogador.escudo--;
    if (jogador.rapido > 0) jogador.rapido--;
    if (jogador.triplo > 0) jogador.triplo--;
    for (let i = powerups.length - 1; i >= 0; i--)
        if (colide(retanguloDe(jogador, jogador.tamanho), retanguloDe(powerups[i], 28))) { pegarPowerup(jogador, powerups[i]); powerups.splice(i, 1); }
}


// ==========================================
//  Inimigos
// ==========================================
function criarChefe() {
    criarTexto(LARGURA / 2, 120, "CHEFE!", "#ff5a5a", 34);
    return {
        x: LARGURA / 2, y: 50, angulo: Math.PI / 2, velocidade: 0.6,
        vida: 18 + nivel * 2, vidaMax: 18 + nivel * 2,
        tempoTrocarDirecao: 60, recargaTiro: 80,
        corCorpo: "#b0383a", corEsteira: "#2a0d0d", pontos: 200,
        tamanho: 72, recargaBase: 70, chefe: true
    };
}
function criarInimigo() {
    let tipo = "grunt";
    const s = Math.random();
    if (nivel >= 3 && s < 0.25) tipo = "heavy";
    else if (s < 0.45) tipo = "scout";
    const base = TIPOS_INIMIGO[tipo];
    const entrada = pontosDeEntrada[Math.floor(Math.random() * pontosDeEntrada.length)];
    const novo = {
        x: entrada.x, y: entrada.y, angulo: Math.PI / 2,
        velocidade: base.velocidade + nivel * 0.05, vida: base.vida, vidaMax: base.vida,
        tempoTrocarDirecao: 60, recargaTiro: 60 + Math.floor(Math.random() * 60),
        corCorpo: base.corCorpo, corEsteira: base.corEsteira, pontos: base.pontos,
        tamanho: base.tamanho, recargaBase: base.recarga, andou: 0
    };
    if (posicaoLivre(novo, novo.x, novo.y, novo.tamanho)) inimigos.push(novo);
}
function escolherDirecao(inimigo) {
    const dirs = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const alvo = jogadores[0];
    if (Math.random() < 0.65 && alvo.vidas > 0) {
        const dx = alvo.x - inimigo.x, dy = alvo.y - inimigo.y;
        if (Math.abs(dx) > Math.abs(dy)) inimigo.angulo = dx > 0 ? 0 : Math.PI;
        else inimigo.angulo = dy > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else inimigo.angulo = dirs[Math.floor(Math.random() * 4)];
    inimigo.tempoTrocarDirecao = 50 + Math.floor(Math.random() * 80);
}
function atualizarInimigos() {
    if (estado === "onda") { tempoEntreOndas--; if (tempoEntreOndas <= 0) estado = "jogando"; }
    if (estado === "jogando" && faltamNaOnda > 0 && inimigos.length < 5) {
        tempoSpawn--;
        if (tempoSpawn <= 0) { criarInimigo(); faltamNaOnda--; tempoSpawn = 50; }
    }
    if (estado === "jogando" && faltamNaOnda === 0 && inimigos.length === 0) proximaOnda();

    for (let i = 0; i < inimigos.length; i++) {
        const inim = inimigos[i];
        const nx = inim.x + Math.cos(inim.angulo) * inim.velocidade, ny = inim.y + Math.sin(inim.angulo) * inim.velocidade;
        if (posicaoLivre(inim, nx, ny, inim.tamanho)) { inim.x = nx; inim.y = ny; inim.andou += inim.velocidade; }
        else escolherDirecao(inim);
        inim.tempoTrocarDirecao--;
        if (inim.tempoTrocarDirecao <= 0) escolherDirecao(inim);
        inim.recargaTiro--;
        if (inim.recargaTiro <= 0) {
            // o chefe mira no jogador e atira em leque
            if (inim.chefe && jogadores[0].vidas > 0) {
                inim.angulo = Math.atan2(jogadores[0].y - inim.y, jogadores[0].x - inim.x);
                atirar(inim, null, true);
            } else atirar(inim, null);
            inim.recargaTiro = Math.max(40, inim.recargaBase - nivel * 6) + Math.floor(Math.random() * 50);
        }
    }
}


// ==========================================
//  Tiros
// ==========================================
function atualizarTiros() {
    for (let i = tiros.length - 1; i >= 0; i--) {
        const tiro = tiros[i];
        tiro.rastro.push({ x: tiro.x, y: tiro.y });
        if (tiro.rastro.length > 7) tiro.rastro.shift();
        tiro.x += tiro.vx; tiro.y += tiro.vy;
        const rt = { x: tiro.x - 3, y: tiro.y - 3, w: 6, h: 6 };
        let remover = false;
        if (tiro.x < 0 || tiro.x > LARGURA || tiro.y < 0 || tiro.y > ALTURA) remover = true;
        for (let p = 0; p < paredes.length; p++) if (!remover && colide(rt, paredes[p])) { remover = true; criarFaisca(tiro.x, tiro.y); }

        if (tiro.dono !== null) {
            for (let j = inimigos.length - 1; j >= 0; j--) {
                if (!remover && colide(rt, retanguloDe(inimigos[j], inimigos[j].tamanho))) {
                    remover = true; inimigos[j].vida--;
                    if (inimigos[j].vida <= 0) {
                        const inim = inimigos[j];
                        criarExplosao(inim.x, inim.y, inim.tamanho > 40);
                        combo++; comboTempo = 100;
                        const ganho = inim.pontos * (combo >= 2 ? combo : 1);
                        pontos += ganho;
                        if (pontos > recorde) recorde = pontos;
                        criarTexto(inim.x, inim.y - 10, "+" + ganho, "#ffe066", 18);
                        if (combo >= 2) criarTexto(inim.x, inim.y - 32, "COMBO x" + combo, "#9acd32", 20);
                        inimigos.splice(j, 1);
                        atualizarPainel();
                    } else criarFaisca(tiro.x, tiro.y);
                }
            }
        }
        for (let j = 0; j < jogadores.length; j++) {
            const jog = jogadores[j];
            if (!remover && tiro.dono !== jog && jog.vidas > 0 && colide(rt, retanguloDe(jog, jog.tamanho))) {
                remover = true;
                if (jog.invencivel === 0) jogadorAtingido(jog);
            }
        }
        if (remover) tiros.splice(i, 1);
    }
}
function jogadorAtingido(jogador) {
    if (jogador.escudo > 0) { jogador.escudo = 0; criarFaisca(jogador.x, jogador.y); criarTexto(jogador.x, jogador.y - 10, "ESCUDO!", "#4da6ff", 16); return; }
    criarExplosao(jogador.x, jogador.y, false);
    jogador.vidas--; flashDano = 14; combo = 0;
    atualizarPainel();
    if (jogador.vidas <= 0) fimDeJogo(jogador);
    else jogador.invencivel = 120;
}
function atualizarParticulas() {
    for (let i = explosoes.length - 1; i >= 0; i--) { explosoes[i].t++; if (explosoes[i].t > explosoes[i].dur) explosoes.splice(i, 1); }
    for (let i = particulas.length - 1; i >= 0; i--) {
        const p = particulas[i];
        p.x += p.vx; p.y += p.vy; p.vx *= 0.93; p.vy *= 0.93; p.vida--;
        if (p.vida <= 0) particulas.splice(i, 1);
    }
    for (let i = fumacas.length - 1; i >= 0; i--) {
        const f = fumacas[i];
        f.x += f.vx; f.y += f.vy; f.vy -= 0.01; f.raio += 0.4; f.vida--;
        if (f.vida <= 0) fumacas.splice(i, 1);
    }
    for (let i = textos.length - 1; i >= 0; i--) { textos[i].y -= 0.7; textos[i].vida--; if (textos[i].vida <= 0) textos.splice(i, 1); }
    for (let i = 0; i < powerups.length; i++) powerups[i].tempo++;
    if (tremor > 0) tremor--;
    if (flashDano > 0) flashDano--;
    if (comboTempo > 0) { comboTempo--; if (comboTempo === 0) combo = 0; }
    if (estado === "jogando" || estado === "onda") {
        tempoPowerup--;
        if (tempoPowerup <= 0 && powerups.length < 3) { criarPowerup(); tempoPowerup = 500 + Math.random() * 300; }
    }
}


// ==========================================
//  Desenho dos tanques
// ==========================================
function desenharTanque(t) {
    const tam = t.tamanho || TAMANHO_TANQUE;
    ctx.save();
    ctx.translate(t.x, t.y);

    // sombra no chão
    ctx.beginPath(); ctx.ellipse(0, tam * 0.15, tam * 0.6, tam * 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fill();

    // escudo
    if (t.escudo > 0) {
        ctx.beginPath(); ctx.arc(0, 0, tam / 2 + 7, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(77,166,255," + (0.5 + 0.3 * Math.sin(t.escudo / 4)) + ")";
        ctx.lineWidth = 3; ctx.shadowColor = "#4da6ff"; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
    }

    ctx.rotate(t.angulo);
    // esteiras com segmentos animados
    ctx.fillStyle = t.corEsteira;
    ctx.fillRect(-tam / 2, -tam / 2, tam, 9);
    ctx.fillRect(-tam / 2, tam / 2 - 9, tam, 9);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    const off = (t.andou || 0) % 8;
    for (let i = -tam / 2 - off; i < tam / 2; i += 8) {
        if (i > -tam / 2) { ctx.fillRect(i, -tam / 2, 3, 9); ctx.fillRect(i, tam / 2 - 9, 3, 9); }
    }
    // corpo
    const g = ctx.createLinearGradient(0, -tam / 2, 0, tam / 2);
    g.addColorStop(0, clarear(t.corCorpo, 45)); g.addColorStop(0.5, t.corCorpo); g.addColorStop(1, clarear(t.corCorpo, -35));
    ctx.fillStyle = g;
    roundRect(ctx, -tam / 2 + 3, -tam / 2 + 7, tam - 6, tam - 14, 4); ctx.fill();
    // manchas de camuflagem
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.beginPath(); ctx.ellipse(-tam * 0.12, -tam * 0.1, tam * 0.14, tam * 0.1, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(tam * 0.14, tam * 0.12, tam * 0.12, tam * 0.08, -0.3, 0, Math.PI * 2); ctx.fill();
    // rebites
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    const rb = tam / 2 - 7;
    [[-rb + 2, -rb + 4], [rb - 2, -rb + 4], [-rb + 2, rb - 4], [rb - 2, rb - 4]].forEach(function (pt) {
        ctx.beginPath(); ctx.arc(pt[0], pt[1], 1.6, 0, Math.PI * 2); ctx.fill();
    });
    // canhão
    ctx.fillStyle = clarear(t.corEsteira, 20);
    ctx.fillRect(0, -3.5, tam / 2 + 7, 7);
    // torre
    const gt = ctx.createRadialGradient(-2, -2, 1, 0, 0, tam * 0.28);
    gt.addColorStop(0, clarear(t.corCorpo, 20)); gt.addColorStop(1, clarear(t.corCorpo, -25));
    ctx.beginPath(); ctx.arc(0, 0, tam * 0.27, 0, Math.PI * 2); ctx.fillStyle = gt; ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = 1.5; ctx.stroke();
    // escotilha
    ctx.beginPath(); ctx.arc(-tam * 0.06, 0, tam * 0.1, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fill();
    ctx.restore();

    if (modo === 2) {
        ctx.fillStyle = "white"; ctx.font = "bold 13px Arial"; ctx.textAlign = "center";
        ctx.fillText(t.nome, t.x, t.y - tam / 2 - 10);
    }
}

function corDoTiro(tiro) {
    if (tiro.dono === null) return "#ff6b6b";
    if (tiro.dono.nome === "P2") return "#66ccff";
    return "#ffe066";
}


// ==========================================
//  Desenho geral
// ==========================================
function desenhar() {
    ctx.save();
    if (tremor > 0) ctx.translate((Math.random() - 0.5) * tremor, (Math.random() - 0.5) * tremor);

    ctx.drawImage(cenario, 0, 0);

    // power-ups (com brilho)
    for (let i = 0; i < powerups.length; i++) {
        const p = powerups[i], cfg = TIPOS_POWERUP[p.tipo], pulso = 14 + Math.sin(p.tempo / 8) * 2;
        ctx.shadowColor = cfg.cor; ctx.shadowBlur = 15;
        ctx.beginPath(); ctx.arc(p.x, p.y, pulso, 0, Math.PI * 2);
        ctx.fillStyle = cfg.cor; ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = "white"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#111"; ctx.font = "bold 16px Arial"; ctx.textAlign = "center";
        ctx.fillText(cfg.letra, p.x, p.y + 6);
    }

    // fumaça (atrás dos tanques)
    for (let i = 0; i < fumacas.length; i++) {
        const f = fumacas[i], a = (f.vida / f.vidaMax) * 0.4;
        const gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.raio);
        gr.addColorStop(0, "rgba(90,90,90," + a + ")"); gr.addColorStop(1, "rgba(60,60,60,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, f.raio, 0, Math.PI * 2); ctx.fill();
    }

    // jogadores
    for (let i = 0; i < jogadores.length; i++) {
        const j = jogadores[i], piscando = j.invencivel > 0 && Math.floor(j.invencivel / 5) % 2 === 0;
        if (!piscando && j.vidas > 0) desenharTanque(j);
    }
    // inimigos + barra de vida
    for (let i = 0; i < inimigos.length; i++) {
        const inim = inimigos[i];
        desenharTanque(inim);
        if (inim.vidaMax > 1) {
            const larg = inim.tamanho;
            ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(inim.x - larg / 2, inim.y - inim.tamanho / 2 - 10, larg, 5);
            ctx.fillStyle = inim.chefe ? "#ff5a5a" : "#7dff5a";
            ctx.fillRect(inim.x - larg / 2, inim.y - inim.tamanho / 2 - 10, larg * (inim.vida / inim.vidaMax), 5);
        }
    }

    // tiros com brilho e rastro
    for (let i = 0; i < tiros.length; i++) {
        const tiro = tiros[i], cor = corDoTiro(tiro);
        for (let r = 0; r < tiro.rastro.length; r++) {
            ctx.globalAlpha = r / tiro.rastro.length * 0.4;
            ctx.beginPath(); ctx.arc(tiro.rastro[r].x, tiro.rastro[r].y, 3, 0, Math.PI * 2); ctx.fillStyle = cor; ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.shadowColor = cor; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(tiro.x, tiro.y, 4, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
        ctx.beginPath(); ctx.arc(tiro.x, tiro.y, 2.5, 0, Math.PI * 2); ctx.fillStyle = cor; ctx.fill();
        ctx.shadowBlur = 0;
    }

    // partículas (faíscas)
    for (let i = 0; i < particulas.length; i++) {
        const p = particulas[i];
        ctx.globalAlpha = Math.max(0, p.vida / p.vidaMax);
        ctx.fillStyle = p.cor; ctx.fillRect(p.x - p.tam / 2, p.y - p.tam / 2, p.tam, p.tam);
    }
    ctx.globalAlpha = 1;

    // explosões (bola de fogo + onda de choque)
    for (let i = 0; i < explosoes.length; i++) desenharExplosao(explosoes[i]);

    // textos flutuantes
    for (let i = 0; i < textos.length; i++) {
        const tx = textos[i];
        ctx.globalAlpha = Math.min(1, tx.vida / 20);
        ctx.font = "bold " + tx.tam + "px Arial"; ctx.textAlign = "center";
        ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillText(tx.txt, tx.x + 1, tx.y + 1);
        ctx.fillStyle = tx.cor; ctx.fillText(tx.txt, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;

    // aviso de onda
    if (estado === "onda") {
        ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(0, ALTURA / 2 - 55, LARGURA, 110);
        ctx.textAlign = "center";
        ctx.shadowColor = "#9acd32"; ctx.shadowBlur = 20;
        ctx.fillStyle = "#9acd32"; ctx.font = "bold 50px Arial";
        ctx.fillText(nivel % 5 === 0 ? "CHEFE - ONDA " + nivel : "ONDA " + nivel, LARGURA / 2, ALTURA / 2 + 16);
        ctx.shadowBlur = 0;
    }
    if (estado === "pausado") {
        ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(0, 0, LARGURA, ALTURA);
        ctx.fillStyle = "white"; ctx.font = "bold 46px Arial"; ctx.textAlign = "center";
        ctx.fillText("PAUSADO", LARGURA / 2, ALTURA / 2);
    }

    ctx.restore();

    // vinheta (cantos escuros) sempre por cima
    const vin = ctx.createRadialGradient(LARGURA / 2, ALTURA / 2, ALTURA * 0.35, LARGURA / 2, ALTURA / 2, ALTURA * 0.75);
    vin.addColorStop(0, "rgba(0,0,0,0)"); vin.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vin; ctx.fillRect(0, 0, LARGURA, ALTURA);

    if (flashDano > 0) { ctx.fillStyle = "rgba(255,0,0," + (flashDano / 45) + ")"; ctx.fillRect(0, 0, LARGURA, ALTURA); }
}

function desenharExplosao(e) {
    const prog = e.t / e.dur;      // 0 a 1
    const raio = e.raio * prog;
    if (e.flash) {
        // só o clarão do cano
        ctx.globalAlpha = 1 - prog;
        ctx.shadowColor = "#ffdd66"; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(e.x, e.y, 6 * (1 - prog) + 2, 0, Math.PI * 2);
        ctx.fillStyle = "#fff3b0"; ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        return;
    }
    // onda de choque
    ctx.globalAlpha = (1 - prog) * 0.7;
    ctx.beginPath(); ctx.arc(e.x, e.y, raio, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffbf69"; ctx.lineWidth = 3 * (1 - prog) + 1; ctx.stroke();
    // bola de fogo
    const rf = raio * 0.75;
    const gr = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, Math.max(1, rf));
    gr.addColorStop(0, "rgba(255,255,220," + (1 - prog) + ")");
    gr.addColorStop(0.4, "rgba(255,180,60," + (1 - prog) * 0.9 + ")");
    gr.addColorStop(1, "rgba(200,40,20,0)");
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(1, rf), 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
    ctx.globalAlpha = 1;
}


// ==========================================
//  Painel (HUD em HTML)
// ==========================================
function atualizarPainel() {
    const painel = document.getElementById("painel");
    if (modo === 1) {
        const j = jogadores[0];
        let bonus = "";
        if (j && j.escudo > 0) bonus += " [E]";
        if (j && j.rapido > 0) bonus += " [R]";
        if (j && j.triplo > 0) bonus += " [3]";
        painel.innerHTML =
            "Pontos: <b>" + pontos + "</b> &nbsp; Vidas: <b>" + (j ? j.vidas : 0) + "</b>" +
            " &nbsp; Onda: <b>" + nivel + "</b> &nbsp; Recorde: <b>" + recorde + "</b>" +
            "<span class='bonus'>" + bonus + "</span>";
    } else {
        painel.innerHTML = "<span class='verde'>P1</span> Vidas: <b>" + jogadores[0].vidas + "</b>" +
            " &nbsp; X &nbsp; <span class='azul'>P2</span> Vidas: <b>" + jogadores[1].vidas + "</b>";
    }
}


// ==========================================
//  Fim de jogo
// ==========================================
function fimDeJogo(perdedor) {
    estado = "fim";
    mostrarControles(false);
    document.getElementById("botaoVoltar").classList.remove("mostrar");
    if (modo === 1) {
        document.getElementById("pontosFinal").textContent = pontos;
        document.getElementById("ondaFinal").textContent = nivel;
        document.getElementById("fimDeJogo").classList.remove("escondido");
        document.getElementById("botaoSalvar").disabled = false;
        document.getElementById("nome").focus();
        carregarRanking();
    } else {
        let v = (perdedor === jogadores[0]) ? jogadores[1] : jogadores[0];
        const texto = document.getElementById("textoVencedor");
        if (v.nome === "P1") { texto.textContent = "JOGADOR 1 VENCEU!"; texto.className = "verde"; }
        else { texto.textContent = "JOGADOR 2 VENCEU!"; texto.className = "azul"; }
        document.getElementById("fimX1").classList.remove("escondido");
    }
}


// ==========================================
//  Ranking (conversa com o Flask)
// ==========================================
function carregarRanking() {
    fetch("/ranking").then(function (r) { return r.json(); }).then(function (l) { mostrarRanking(l); }).catch(function () { mostrarRanking([]); });
}
function mostrarRanking(lista) {
    const ol = document.getElementById("listaRanking"); ol.innerHTML = "";
    for (let i = 0; i < lista.length; i++) {
        const li = document.createElement("li"); li.textContent = lista[i][0] + " - " + lista[i][1] + " pts"; ol.appendChild(li);
    }
}
document.getElementById("botaoSalvar").addEventListener("click", function () {
    const nome = document.getElementById("nome").value;
    this.disabled = true;
    fetch("/salvar", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: nome, pontos: pontos }) }).then(function () { carregarRanking(); }).catch(function () {});
});


// ==========================================
//  Botões
// ==========================================
document.getElementById("botao1Jogador").addEventListener("click", function () { this.blur(); iniciarJogo(1); });
document.getElementById("botao2Jogadores").addEventListener("click", function () { this.blur(); iniciarJogo(2); });
document.getElementById("botaoJogar").addEventListener("click", function () { this.blur(); iniciarJogo(1); });
document.getElementById("botaoRevanche").addEventListener("click", function () { this.blur(); iniciarJogo(2); });
const botoesMenu = document.getElementsByClassName("botaoMenu");
for (let i = 0; i < botoesMenu.length; i++) botoesMenu[i].addEventListener("click", function () { this.blur(); voltarAoMenu(); });
document.getElementById("botaoVoltar").addEventListener("click", function () { this.blur(); voltarAoMenu(); });


// ==========================================
//  Menu (fundo animado; o emblema fica em HTML por cima)
// ==========================================
let tanquesMenu = [];
let embersMenu = [];
function desenharMenu() {
    animMenu++;
    ctx.drawImage(cenario, 0, 0);
    ctx.fillStyle = "rgba(13,17,9,0.55)"; ctx.fillRect(0, 0, LARGURA, ALTURA);

    if (tanquesMenu.length === 0) {
        tanquesMenu = [
            { x: -50, y: 150, v: 0.9, corCorpo: "#6b8e23", corEsteira: "#2f3f12" },
            { x: LARGURA + 50, y: 430, v: -0.7, corCorpo: "#b23636", corEsteira: "#3a0f0f" },
            { x: 200, y: 515, v: 1.2, corCorpo: "#1e6fbf", corEsteira: "#0d2f52" }
        ];
    }
    for (let i = 0; i < tanquesMenu.length; i++) {
        const tm = tanquesMenu[i];
        tm.x += tm.v; tm.andou = (tm.andou || 0) + Math.abs(tm.v);
        if (tm.x < -60) tm.x = LARGURA + 60; if (tm.x > LARGURA + 60) tm.x = -60;
        desenharTanque({ x: tm.x, y: tm.y, angulo: tm.v > 0 ? 0 : Math.PI, tamanho: 38, corCorpo: tm.corCorpo, corEsteira: tm.corEsteira, escudo: 0, andou: tm.andou });
    }

    if (animMenu % 5 === 0) embersMenu.push({ x: Math.random() * LARGURA, y: ALTURA + 10, vy: -0.5 - Math.random(), vida: 120 + Math.random() * 80, tam: 1 + Math.random() * 2 });
    for (let i = embersMenu.length - 1; i >= 0; i--) {
        const b = embersMenu[i];
        b.y += b.vy; b.x += Math.sin(b.y / 30) * 0.3; b.vida--;
        if (b.vida <= 0) { embersMenu.splice(i, 1); continue; }
        ctx.globalAlpha = Math.min(1, b.vida / 60) * 0.6;
        ctx.fillStyle = "#ffb04a"; ctx.shadowColor = "#ff8a3c"; ctx.shadowBlur = 6;
        ctx.fillRect(b.x, b.y, b.tam, b.tam); ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
}


// ==========================================
//  Controles de toque (celular)
// ==========================================
const ehToque = ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
if (ehToque) document.body.classList.add("toque");
const controles = document.getElementById("controlesToque");
function mostrarControles(v) {
    if (!ehToque) return;
    if (v) controles.classList.add("ativo"); else controles.classList.remove("ativo");
}
const joyBase = document.getElementById("joyBase");
const joyKnob = document.getElementById("joyKnob");
const btnTiro = document.getElementById("botaoTiro");
function joyAtualiza(e) {
    if (toque.idJoy === null || e.pointerId !== toque.idJoy) return;
    const r = joyBase.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = r.width / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > max) { dx = dx / dist * max; dy = dy / dist * max; }
    joyKnob.style.transform = "translate(" + dx + "px," + dy + "px)";
    if (Math.hypot(dx, dy) / max < 0.25) { toque.ativo = false; toque.dx = 0; toque.dy = 0; }
    else { toque.ativo = true; toque.dx = dx; toque.dy = dy; }
}
function joySolta(e) {
    if (e.pointerId !== toque.idJoy) return;
    toque.idJoy = null; toque.ativo = false; toque.dx = 0; toque.dy = 0;
    joyKnob.style.transform = "translate(0,0)";
}
joyBase.addEventListener("pointerdown", function (e) { iniciarAudio(); toque.idJoy = e.pointerId; joyAtualiza(e); });
window.addEventListener("pointermove", joyAtualiza);
window.addEventListener("pointerup", joySolta);
window.addEventListener("pointercancel", joySolta);
btnTiro.addEventListener("pointerdown", function (e) { e.preventDefault(); iniciarAudio(); toque.idTiro = e.pointerId; toque.tiro = true; });
window.addEventListener("pointerup", function (e) { if (e.pointerId === toque.idTiro) { toque.tiro = false; toque.idTiro = null; } });


// ==========================================
//  Loop principal
// ==========================================
function loop() {
    if (estado === "jogando" || estado === "onda") {
        for (let i = 0; i < jogadores.length; i++) atualizarJogador(jogadores[i]);
        if (modo === 1) atualizarInimigos();
        atualizarTiros();
    }
    atualizarParticulas();
    if (estado === "menu") desenharMenu();
    else desenhar();
    requestAnimationFrame(loop);
}

montarCenario();
loop();
