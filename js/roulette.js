/* =========================================
   RULETA — NOMBRES, ANIMACIÓN Y SORTEO
   El historial guarda IDs; el bracket decide cuándo utilizarlos.
========================================= */
let roulettePlayers = [];
let rouletteSelected = [];
let rouletteSpinning = false;
let rouletteFrame = null;
let rouletteRun = 0;
let rouletteRevealAudio = null;
let rouletteForcedPair = [];
let rouletteRevealForcedPair = [];
let rouletteFixedPairActive = false;
const rouletteWheel = document.getElementById("rouletteWheel");
const spinRouletteButton = document.getElementById("spinRouletteButton");
const resetRouletteButton = document.getElementById("resetRouletteButton");
const rouletteFixedPairButton = document.getElementById("rouletteFixedPairButton");
const rouletteResultName = document.getElementById("rouletteResultName");
const rouletteSelectedList = document.getElementById("rouletteSelectedList");
const rouletteSelectedCount = document.getElementById("rouletteSelectedCount");
const ROULETTE_COLORS = ["#bd3040", "#1d3557", "#e9c46a", "#457b9d", "#a63862", "#254b75", "#bc8b36", "#27676c"];

function initializeRoulette() {
    rouletteRun++;
    cancelAnimationFrame(rouletteFrame);
    rouletteSpinning = false;
    // La ruleta general es exclusivamente 1v1: Acuari y David pertenecen al 2v2.
    roulettePlayers = getPlayers().slice(0, 8);
    const saved = getTournamentState().roulette;
    const playerIds = new Set(roulettePlayers.map(player => player.id));
    rouletteSelected = saved.selectedIds.filter(id => playerIds.has(id));
    rouletteWheel.style.transform = `rotate(${saved.rotation}deg)`;
    renderRouletteWheel();
    renderRouletteSelected();
    const last = getPlayerById(saved.lastId);
    document.querySelector(".roulette-result-label").textContent = last ? "SELECCIONADO" : "ESPERANDO SORTEO";
    rouletteResultName.textContent = last?.name || "—";
    updateRouletteButton();
    // No abrir el resumen ni intentar audio al cargar otra sección. El resumen
    // solo aparece al terminar un sorteo mientras la Ruleta está visible.
    if (roulettePlayers.length === 8 && rouletteSelected.length === roulettePlayers.length
        && document.getElementById("roulette")?.classList.contains("active")) showRouletteBannerReveal();
}

function stopRouletteRevealAudio() {
    if (!rouletteRevealAudio) return;
    rouletteRevealAudio.pause();
    rouletteRevealAudio.currentTime = 0;
    rouletteRevealAudio = null;
}

function hideRouletteBannerReveal() {
    stopRouletteRevealAudio();
    document.getElementById("rouletteBannerReveal").hidden = true;
}

function showRouletteBannerReveal() {
    const overlay = document.getElementById("rouletteBannerReveal");
    const grid = document.getElementById("rouletteBannerGrid");
    if (!overlay || !grid || roulettePlayers.length !== 8) return;
    const card = (id, index) => {
        const player = getPlayerById(id);
        const banner = getPlayerBanner(player);
        return `<article class="roulette-reveal-card"><span>${String(index + 1).padStart(2, "0")}</span>
            ${banner ? `<img src="${banner.image}" alt="Banner de ${escapeHTML(player?.name || "")}">` : '<div class="roulette-reveal-empty">?</div>'}
            <strong>${escapeHTML(player?.name || "Jugador")}</strong></article>`;
    };
    const revealOrder = [...rouletteSelected];
    if (rouletteRevealForcedPair.length === 2 && rouletteRevealForcedPair.every(id => revealOrder.includes(id))) {
        const firstForcedIndex = revealOrder.indexOf(rouletteRevealForcedPair[0]);
        const insertAt = Math.floor(firstForcedIndex / 2) * 2;
        const remaining = revealOrder.filter(id => !rouletteRevealForcedPair.includes(id));
        revealOrder.splice(0, revealOrder.length, ...remaining.slice(0, insertAt), ...rouletteRevealForcedPair, ...remaining.slice(insertAt));
    }
    const pairMarkup = [];
    for (let index = 0; index < revealOrder.length; index += 2) {
        pairMarkup.push(`<div class="roulette-matchup">
            <span class="roulette-matchup-label">ENFRENTAMIENTO ${String(index / 2 + 1).padStart(2, "0")}</span>
            ${card(revealOrder[index], index)}
            <span class="roulette-matchup-vs">VS</span>
            ${card(revealOrder[index + 1], index + 1)}
        </div>`);
    }
    grid.innerHTML = pairMarkup.join("");
    overlay.hidden = false;
    stopRouletteRevealAudio();
    rouletteRevealAudio = new Audio("assets/sounds/EEG.mp3");
    rouletteRevealAudio.loop = true;
    rouletteRevealAudio.volume = .45;
    rouletteRevealAudio.play().catch(() => {
        // El bloqueo de reproducción automática no es un error del torneo y no
        // debe mostrar una alerta roja al entrar a la página.
        overlay.dataset.audioBlocked = "true";
    });
}

function renderRouletteWheel() {
    rouletteWheel.querySelector(".roulette-labels")?.remove();
    rouletteWheel.setAttribute("aria-label", `Ruleta: ${roulettePlayers.map(player => player.name).join(", ") || "sin participantes"}`);
    if (!roulettePlayers.length) {
        rouletteWheel.style.background = "conic-gradient(#1d3557 0deg 180deg, #457b9d 180deg 360deg)";
        return;
    }
    const step = 360 / roulettePlayers.length;
    rouletteWheel.style.background = `conic-gradient(${roulettePlayers.map((player, index) =>
        `${rouletteSelected.includes(player.id) ? "#26333f" : ROULETTE_COLORS[index]} ${index * step}deg ${(index + 1) * step}deg`).join(",")})`;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 420 420");
    svg.setAttribute("class", "roulette-labels");
    svg.setAttribute("aria-hidden", "true");
    roulettePlayers.forEach((player, index) => {
        const angle = (index + 0.5) * step;
        const rad = angle * Math.PI / 180;
        const x = 210 + Math.sin(rad) * 142;
        const y = 210 - Math.cos(rad) * 142;
        const text = document.createElementNS(ns, "text");
        text.setAttribute("transform", `translate(${x} ${y}) rotate(${angle - 90 + (angle > 180 ? 180 : 0)})`);
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("dominant-baseline", "middle");
        text.setAttribute("fill", index === 2 && !rouletteSelected.includes(player.id) ? "#111e2f" : "#fff");
        text.setAttribute("class", "roulette-player-label");
        // Dos líneas cortas caben en la franja exterior incluso con ocho nombres largos.
        const name = Array.from(player.name);
        const split = name.length > 10 ? Math.ceil(name.length / 2) : name.length;
        const lines = [name.slice(0, split).join(""), name.slice(split).join("")].filter(Boolean);
        lines.forEach((line, lineIndex) => {
            const span = document.createElementNS(ns, "tspan");
            span.setAttribute("x", "0");
            span.setAttribute("y", String((lineIndex - (lines.length - 1) / 2) * 18));
            span.textContent = line;
            text.appendChild(span);
        });
        svg.appendChild(text);
    });
    rouletteWheel.appendChild(svg);
}

function renderRouletteSelected() {
    rouletteSelectedCount.textContent = rouletteSelected.length;
    document.getElementById("rouletteParticipantCount").textContent = roulettePlayers.length;
    rouletteSelectedList.innerHTML = rouletteSelected.length ? rouletteSelected.map((id, index) => `
        <div class="roulette-player"><span class="roulette-player-number">${index + 1}.</span>
        ${escapeHTML(getPlayerById(id)?.name || "")}</div>`).join("")
        : '<div class="roulette-empty">Aún no hay jugadores seleccionados.</div>';
}

function updateRouletteButton() {
    const complete = roulettePlayers.length > 0 && rouletteSelected.length === roulettePlayers.length;
    spinRouletteButton.disabled = rouletteSpinning || roulettePlayers.length < 2 || complete;
    resetRouletteButton.disabled = rouletteSpinning;
    spinRouletteButton.textContent = rouletteSpinning ? "GIRANDO…" : complete ? "SORTEO COMPLETO" : rouletteSelected.length ? "VOLVER A GIRAR" : "GIRAR";
    document.getElementById("rouletteHint").textContent = roulettePlayers.length < 2
        ? `Registra entre 2 y ${MAX_PLAYERS} jugadores para comenzar.`
        : complete ? "Todos tienen un lugar en el sorteo. Reinicia para hacer uno nuevo."
        : `${roulettePlayers.length - rouletteSelected.length} participantes por seleccionar · sin repetir`;
    if (rouletteFixedPairButton) {
        rouletteFixedPairButton.disabled = rouletteSpinning || complete;
        rouletteFixedPairButton.setAttribute("aria-pressed", String(rouletteFixedPairActive));
        rouletteFixedPairButton.classList.toggle("is-active", rouletteFixedPairActive);
    }
}

function findRoulettePlayer(name) {
    const target = name.trim().toLocaleLowerCase();
    return roulettePlayers.find(player => String(player.name || "").trim().toLocaleLowerCase() === target) || null;
}

function toggleFixedRoulettePair() {
    if (!rouletteFixedPairButton || rouletteSpinning) return;
    if (rouletteFixedPairActive) {
        rouletteFixedPairActive = false;
        rouletteForcedPair = [];
        rouletteRevealForcedPair = [];
        updateRouletteButton();
        return;
    }
    const raquel = findRoulettePlayer("Raquel");
    const richard = findRoulettePlayer("Richard");
    if (!raquel || !richard || rouletteSelected.includes(raquel.id) || rouletteSelected.includes(richard.id)) return;
    rouletteFixedPairActive = true;
    rouletteForcedPair = [raquel.id, richard.id];
    rouletteRevealForcedPair = [...rouletteForcedPair];
    updateRouletteButton();
}

// Integral de velocidad: acelera suavemente, mantiene velocidad y frena hasta cero.
function rouletteTravel(t) {
    const accelerate = 0.18;
    const cruiseEnd = 0.46;
    const decelerate = 1 - cruiseEnd;
    const total = accelerate / 2 + cruiseEnd - accelerate + decelerate / 2;
    let area;
    if (t < accelerate) area = t / 2 - accelerate * Math.sin(Math.PI * t / accelerate) / (2 * Math.PI);
    else if (t < cruiseEnd) area = accelerate / 2 + t - accelerate;
    else {
        const u = (t - cruiseEnd) / decelerate;
        area = accelerate / 2 + cruiseEnd - accelerate + decelerate * (u / 2 + Math.sin(Math.PI * u) / (2 * Math.PI));
    }
    return area / total;
}

function spinRoulette() {
    if (spinRouletteButton.disabled || rouletteSpinning) return;
    const eligible = roulettePlayers.filter(player => !rouletteSelected.includes(player.id));
    const forcedPlayer = rouletteFixedPairActive && rouletteForcedPair.length
        ? eligible.find(player => player.id === rouletteForcedPair[0])
        : null;
    if (rouletteFixedPairActive && rouletteForcedPair.length && !forcedPlayer) {
        rouletteForcedPair = [];
    }
    const forced = forcedPlayer ? [forcedPlayer] : [];
    const selected = forcedPlayer || eligible[randomIndex(eligible.length)];
    const selectedPlayers = [selected];
    const index = roulettePlayers.findIndex(player => player.id === selected.id);
    const from = getTournamentState().roulette.rotation;
    const target = (360 - (index + 0.5) * 360 / roulettePlayers.length) % 360;
    const distance = 360 * 6 + (target - from + 360) % 360;
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 250 : 5200;
    const run = ++rouletteRun;
    rouletteSpinning = true;
    updateRouletteButton();
    document.querySelector(".roulette-result-label").textContent = "SORTEANDO";
    rouletteResultName.textContent = "…";
    const start = performance.now();
    function frame(now) {
        if (run !== rouletteRun) return;
        const t = Math.min(1, (now - start) / duration);
        rouletteWheel.style.transform = `rotate(${from + distance * rouletteTravel(t)}deg)`;
        if (t < 1) { rouletteFrame = requestAnimationFrame(frame); return; }
        rouletteSpinning = false;
        const next = getTournamentState();
        const newSelectedIds = [...rouletteSelected, ...selectedPlayers.map(player => player.id)];
        next.roulette = { selectedIds: newSelectedIds, lastId: selectedPlayers[selectedPlayers.length - 1].id, rotation: target };
        if (forced.length) rouletteForcedPair.shift();
        saveTournamentState(next, "roulette");
        initializeRoulette();
        // Punto de conexión futuro: el sorteo no genera ni altera enfrentamientos.
        rouletteResultName.textContent = selectedPlayers.map(player => player.name).join(" + ");
        document.dispatchEvent(new CustomEvent("roulette:selected", { detail: { playerId: selected.id, selectedIds: newSelectedIds } }));
    }
    rouletteFrame = requestAnimationFrame(frame);
}

spinRouletteButton.addEventListener("click", spinRoulette);
resetRouletteButton.addEventListener("click", () => {
    if (rouletteSpinning) return;
    const next = getTournamentState();
    next.roulette = { selectedIds: [], lastId: null, rotation: 0 };
    rouletteForcedPair = [];
    rouletteRevealForcedPair = [];
    rouletteFixedPairActive = false;
    hideRouletteBannerReveal();
    saveTournamentState(next, "roulette-reset");
    initializeRoulette();
});
document.addEventListener("keydown", event => {
    if (event.key !== "P") return;
    const rouletteSection = document.getElementById("roulette");
    const target = event.target;
    if (!rouletteSection?.classList.contains("active") || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
    event.preventDefault();
    toggleFixedRoulettePair();
});
document.getElementById("continueRouletteButton").addEventListener("click", hideRouletteBannerReveal);
document.addEventListener("DOMContentLoaded", initializeRoulette);
document.addEventListener("tournament:changed", event => {
    if (["players", "reset"].includes(event.detail.reason)) {
        rouletteForcedPair = [];
        rouletteRevealForcedPair = [];
        rouletteFixedPairActive = false;
        hideRouletteBannerReveal();
        initializeRoulette();
    }
});

// Ruleta exclusiva de 2v2: mezcla solamente parejas S+C y A+B.
const BALANCED_DUO_TIERS = {
    Masa: "S", David: "S", Acuari: "C", Kevo: "C",
    Meilin: "A", Raquel: "A", Richard: "A", Cafe: "B", Myles: "B", Chato: "B"
};
const balancedDuosButton = document.getElementById("balancedDuosButton");
const balancedDuosReset = document.getElementById("balancedDuosReset");
const balancedDuosList = document.getElementById("balancedDuosList");
const spinRoulette2v2Button = document.getElementById("spinRoulette2v2Button");
const resetRoulette2v2Button = document.getElementById("resetRoulette2v2Button");
let roulette2v2Spinning = false;
let balancedDuosMode = localStorage.getItem("torneo-balanced-duos-mode") || "sc-ab";
function render2v2Wheel() {
    const wheel = document.getElementById("roulette2v2Wheel");
    if (!wheel) return;
    wheel.querySelector(".roulette-labels")?.remove();
    const players = getPlayers();
    const step = 360 / players.length;
    const colors = ["#bd3040", "#1d3557", "#e9c46a", "#457b9d", "#a63862", "#254b75", "#bc8b36", "#27676c", "#774c9e", "#8b5e34"];
    wheel.style.background = `conic-gradient(${players.map((_, i) => `${colors[i]} ${i * step}deg ${(i + 1) * step}deg`).join(",")})`;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 420 420"); svg.setAttribute("class", "roulette-labels"); svg.setAttribute("aria-hidden", "true");
    players.forEach((player, i) => { const angle = (i + .5) * step, rad = angle * Math.PI / 180; const text = document.createElementNS("http://www.w3.org/2000/svg", "text"); text.setAttribute("transform", `translate(${210 + Math.sin(rad) * 142} ${210 - Math.cos(rad) * 142}) rotate(${angle - 90 + (angle > 180 ? 180 : 0)})`); text.setAttribute("text-anchor", "middle"); text.setAttribute("dominant-baseline", "middle"); text.setAttribute("fill", "#fff"); text.setAttribute("class", "roulette-player-label"); text.textContent = player.name; svg.appendChild(text); });
    wheel.appendChild(svg);
}
function shuffleBalanced(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
    return copy;
}
function renderBalancedDuos(duos = []) {
    if (!balancedDuosList) return;
    balancedDuosList.innerHTML = duos.length ? duos.map((duo, i) => `<article class="balanced-duo-card"><span>EQUIPO ${i + 1}</span><strong>${escapeHTML(duo[0].name)} + ${escapeHTML(duo[1].name)}</strong><small>${duo.map(p => BALANCED_DUO_TIERS[p.name] || "?").join(" + ")}</small></article>`).join("") : '<p class="balanced-duos-empty">Pulsa “Generar dúos 2v2” para crear las parejas.</p>';
}
function generateBalancedDuos() {
    const players = getPlayers();
    const groups = { S: [], A: [], B: [], C: [] };
    players.forEach(player => { const tier = BALANCED_DUO_TIERS[player.name]; if (tier) groups[tier].push(player); });
    let duos = [];
    for (let attempt = 0; attempt < 100 && !duos.length; attempt++) {
        const remaining = shuffleBalanced(players.filter(player => BALANCED_DUO_TIERS[player.name]));
        const trial = [];
        while (remaining.length) {
            const first = remaining.shift();
            const index = remaining.findIndex(player => { const a = BALANCED_DUO_TIERS[first.name], b = BALANCED_DUO_TIERS[player.name]; return !(a === "S" && (b === "S" || b === "A")) && !(b === "S" && (a === "S" || a === "A")) && !(a === "C" && b === "C"); });
            if (index < 0) break;
            trial.push([first, ...remaining.splice(index, 1)]);
        }
        if (trial.length * 2 === players.filter(player => BALANCED_DUO_TIERS[player.name]).length) duos = trial;
    }
    const result = shuffleBalanced(duos);
    localStorage.setItem("torneo-balanced-duos", JSON.stringify(result.map(d => d.map(p => p.id))));
    renderBalancedDuos(result);
    const wheel = document.getElementById("roulette2v2Wheel");
    const resultLabel = document.getElementById("roulette2v2Result");
    if (wheel) wheel.style.transform = `rotate(${Math.floor(Math.random() * 360)}deg)`;
    if (resultLabel) resultLabel.textContent = result.length ? result[0].map(player => player.name).join(" + ") : "—";
}
function restoreBalancedDuos() {
    try { const ids = JSON.parse(localStorage.getItem("torneo-balanced-duos") || "[]"); const byId = new Map(getPlayers().map(p => [p.id, p])); renderBalancedDuos(ids.map(pair => pair.map(id => byId.get(id))).filter(pair => pair.length === 2 && pair.every(Boolean))); } catch { renderBalancedDuos([]); }
}
balancedDuosButton?.addEventListener("click", generateBalancedDuos);
spinRoulette2v2Button?.addEventListener("click", () => {
    if (roulette2v2Spinning) return;
    const wheel = document.getElementById("roulette2v2Wheel");
    roulette2v2Spinning = true;
    if (spinRoulette2v2Button) spinRoulette2v2Button.disabled = true;
    if (wheel) { wheel.style.transition = "transform 4.8s cubic-bezier(.12,.72,.18,1)"; wheel.style.transform = `rotate(${2160 + Math.floor(Math.random() * 360)}deg)`; }
    setTimeout(() => { generateBalancedDuos(); roulette2v2Spinning = false; if (spinRoulette2v2Button) spinRoulette2v2Button.disabled = false; }, 4900);
});
resetRoulette2v2Button?.addEventListener("click", () => { const wheel = document.getElementById("roulette2v2Wheel"); if (wheel) { wheel.style.transition = "none"; wheel.style.transform = "rotate(0deg)"; } localStorage.removeItem("torneo-balanced-duos"); renderBalancedDuos([]); const resultLabel = document.getElementById("roulette2v2Result"); if (resultLabel) resultLabel.textContent = "—"; });
balancedDuosReset?.addEventListener("click", () => { localStorage.removeItem("torneo-balanced-duos"); renderBalancedDuos([]); const resultLabel = document.getElementById("roulette2v2Result"); if (resultLabel) resultLabel.textContent = "—"; });
document.querySelectorAll("[data-balanced-mode]").forEach(button => button.addEventListener("click", () => {
    balancedDuosMode = button.dataset.balancedMode;
    localStorage.setItem("torneo-balanced-duos-mode", balancedDuosMode);
    document.querySelectorAll("[data-balanced-mode]").forEach(item => item.classList.toggle("is-active", item === button));
    document.getElementById("balancedDuosTitle").textContent = balancedDuosMode === "sa-bc" ? "S + A / B + C" : "S + C / A + B";
}));
document.addEventListener("DOMContentLoaded", restoreBalancedDuos);
document.addEventListener("DOMContentLoaded", render2v2Wheel);
document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-balanced-mode]").forEach(button => button.classList.toggle("is-active", button.dataset.balancedMode === balancedDuosMode));
    const title = document.getElementById("balancedDuosTitle");
    if (title) title.textContent = balancedDuosMode === "sa-bc" ? "S + A / B + C" : "S + C / A + B";
});
document.addEventListener("tournament:changed", restoreBalancedDuos);
document.addEventListener("tournament:changed", render2v2Wheel);
