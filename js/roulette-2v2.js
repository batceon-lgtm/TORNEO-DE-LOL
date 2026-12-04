/* Ruleta independiente de 2 VS 2. Cada giro revela y guarda un solo dúo. */
const ROULETTE_2V2_KEY = "torneoLOL_roulette_2v2_v2";
const ROULETTE_2V2_TIERS = {
    masa: "S", david: "S", meilin: "A", raquel: "A", richard: "A",
    cafe: "B", myles: "B", chato: "B", kevo: "C", acuari: "C"
};
const ROULETTE_2V2_COLORS = ["#bd3040", "#1d3557", "#e9c46a", "#457b9d", "#a63862", "#254b75", "#bc8b36", "#27676c", "#774c9e", "#8b5e34"];
const roulette2v2Wheel = document.getElementById("roulette2v2Wheel");
const roulette2v2Spin = document.getElementById("spinRoulette2v2Button");
const roulette2v2Reset = document.getElementById("resetRoulette2v2Button");
const roulette2v2Result = document.getElementById("roulette2v2Result");
const roulette2v2ResultLabel = document.getElementById("roulette2v2ResultLabel");
const roulette2v2List = document.getElementById("roulette2v2SelectedList");
const roulette2v2Count = document.getElementById("roulette2v2SelectedCount");
const roulette2v2Hint = document.getElementById("roulette2v2Hint");
let roulette2v2Players = [];
let roulette2v2State = { pairs: [], rotation: 0 };
let roulette2v2Frame = null;
let roulette2v2Run = 0;
let roulette2v2Spinning = false;
let roulette2v2Audio = null;

function roulette2v2Tier(player) {
    return ROULETTE_2V2_TIERS[String(player?.name || "").trim().toLocaleLowerCase()] || null;
}

function roulette2v2Compatible(first, second) {
    const a = roulette2v2Tier(first), b = roulette2v2Tier(second);
    if (!a || !b || first.id === second.id) return false;
    return !(a === "S" && (b === "S" || b === "A"))
        && !(b === "S" && (a === "S" || a === "A"))
        && !(a === "C" && b === "C");
}

function roulette2v2Shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

// Una pareja solo es elegible si los jugadores restantes todavía pueden formar dúos.
function roulette2v2CanFinish(players) {
    if (!players.length) return true;
    const [first, ...rest] = players;
    return rest.some((candidate, index) => roulette2v2Compatible(first, candidate)
        && roulette2v2CanFinish(rest.filter((_, restIndex) => restIndex !== index)));
}

function roulette2v2PickPair(remaining) {
    for (const first of roulette2v2Shuffle(remaining)) {
        for (const second of roulette2v2Shuffle(remaining.filter(player => player.id !== first.id))) {
            if (!roulette2v2Compatible(first, second)) continue;
            if (roulette2v2CanFinish(remaining.filter(player => player.id !== first.id && player.id !== second.id))) {
                return [first, second];
            }
        }
    }
    return null;
}

function roulette2v2Read() {
    try {
        const saved = JSON.parse(localStorage.getItem(ROULETTE_2V2_KEY) || "null");
        if (!saved || !Array.isArray(saved.pairs)) return { pairs: [], rotation: 0 };
        const byId = new Map(roulette2v2Players.map(player => [player.id, player]));
        const used = new Set();
        const pairs = [];
        for (const pair of saved.pairs.slice(0, 5)) {
            if (!Array.isArray(pair) || pair.length !== 2) break;
            const first = byId.get(pair[0]), second = byId.get(pair[1]);
            if (!first || !second || used.has(first.id) || used.has(second.id) || !roulette2v2Compatible(first, second)) break;
            pairs.push([first.id, second.id]);
            used.add(first.id); used.add(second.id);
        }
        return { pairs, rotation: Number.isFinite(saved.rotation) ? ((saved.rotation % 360) + 360) % 360 : 0 };
    } catch { return { pairs: [], rotation: 0 }; }
}

function roulette2v2Save() {
    try { localStorage.setItem(ROULETTE_2V2_KEY, JSON.stringify(roulette2v2State)); }
    catch { roulette2v2Hint.textContent = "El navegador no pudo guardar el sorteo."; }
}

function roulette2v2RenderWheel() {
    roulette2v2Wheel.querySelector(".roulette-labels")?.remove();
    const players = roulette2v2Players;
    roulette2v2Wheel.setAttribute("aria-label", `Ruleta 2 VS 2: ${players.map(player => player.name).join(", ")}`);
    if (!players.length) return;
    const used = new Set(roulette2v2State.pairs.flat());
    const step = 360 / players.length;
    roulette2v2Wheel.style.background = `conic-gradient(${players.map((player, index) =>
        `${used.has(player.id) ? "#26333f" : ROULETTE_2V2_COLORS[index % ROULETTE_2V2_COLORS.length]} ${index * step}deg ${(index + 1) * step}deg`).join(",")})`;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 420 420");
    svg.setAttribute("class", "roulette-labels");
    svg.setAttribute("aria-hidden", "true");
    players.forEach((player, index) => {
        const angle = (index + .5) * step;
        const rad = angle * Math.PI / 180;
        const label = document.createElementNS(ns, "text");
        label.setAttribute("transform", `translate(${210 + Math.sin(rad) * 147} ${210 - Math.cos(rad) * 147}) rotate(${angle - 90 + (angle > 180 ? 180 : 0)})`);
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("dominant-baseline", "middle");
        label.setAttribute("fill", used.has(player.id) ? "#aab3bb" : index === 2 ? "#15263c" : "#fff");
        label.setAttribute("class", "roulette-player-label");
        label.textContent = player.name;
        svg.appendChild(label);
    });
    roulette2v2Wheel.appendChild(svg);
}

function roulette2v2Render() {
    const byId = new Map(roulette2v2Players.map(player => [player.id, player]));
    const pairs = roulette2v2State.pairs.map(ids => ids.map(id => byId.get(id)));
    const selectedCount = pairs.length * 2;
    roulette2v2Count.textContent = String(selectedCount);
    roulette2v2List.innerHTML = pairs.length ? pairs.map((pair, index) => `
        <article class="roulette-player roulette-2v2-pair">
            <span class="roulette-player-number">EQUIPO ${index + 1}</span>
            <strong>${escapeHTML(pair[0].name)} + ${escapeHTML(pair[1].name)}</strong>
            <small>${roulette2v2Tier(pair[0])} + ${roulette2v2Tier(pair[1])}</small>
        </article>`).join("") : '<div class="roulette-empty">Aún no hay dúos seleccionados.</div>';
    const complete = roulette2v2Players.length === 10 && selectedCount === 10;
    roulette2v2Spin.disabled = roulette2v2Spinning || roulette2v2Players.length !== 10 || complete;
    roulette2v2Reset.disabled = roulette2v2Spinning;
    roulette2v2Spin.textContent = roulette2v2Spinning ? "GIRANDO…" : complete ? "SORTEO COMPLETO" : pairs.length ? "VOLVER A GIRAR" : "GIRAR";
    roulette2v2Hint.textContent = roulette2v2Players.length !== 10
        ? "Se necesitan los 10 jugadores guardados para este sorteo."
        : complete ? "Los cinco dúos están completos. Reinicia para volver a sortear."
        : `${10 - selectedCount} participantes por seleccionar · sin repetir`;
    const lastPair = pairs.at(-1);
    roulette2v2ResultLabel.textContent = roulette2v2Spinning ? "SORTEANDO" : lastPair ? "DÚO SELECCIONADO" : "ESPERANDO SORTEO";
    roulette2v2Result.textContent = roulette2v2Spinning ? "…" : lastPair ? lastPair.map(player => player.name).join(" + ") : "—";
    roulette2v2RenderWheel();
}

function roulette2v2Initialize() {
    roulette2v2Run++;
    cancelAnimationFrame(roulette2v2Frame);
    stopRouletteSpinSound();
    roulette2v2Spinning = false;
    roulette2v2Players = getPlayers().filter(player => roulette2v2Tier(player));
    roulette2v2State = roulette2v2Read();
    roulette2v2Wheel.style.transform = `rotate(${roulette2v2State.rotation}deg)`;
    roulette2v2Render();
}

function roulette2v2StopAudio() {
    if (!roulette2v2Audio) return;
    roulette2v2Audio.pause();
    roulette2v2Audio.currentTime = 0;
    roulette2v2Audio = null;
}

function roulette2v2SpinWheel() {
    if (roulette2v2Spin.disabled || roulette2v2Spinning) return;
    const used = new Set(roulette2v2State.pairs.flat());
    const remaining = roulette2v2Players.filter(player => !used.has(player.id));
    const pair = roulette2v2PickPair(remaining);
    if (!pair) { roulette2v2Hint.textContent = "No se puede completar el sorteo con estos rangos."; return; }
    const index = roulette2v2Players.findIndex(player => player.id === pair[0].id);
    const from = roulette2v2State.rotation;
    const target = (360 - (index + .5) * 360 / roulette2v2Players.length) % 360;
    const distance = 360 * 6 + (target - from + 360) % 360;
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 250 : 5200;
    const run = ++roulette2v2Run;
    roulette2v2Spinning = true;
    startRouletteSpinSound();
    roulette2v2Render();
    const start = performance.now();
    function frame(now) {
        if (run !== roulette2v2Run) return;
        const progress = Math.min(1, (now - start) / duration);
        roulette2v2Wheel.style.transform = `rotate(${from + distance * rouletteTravel(progress)}deg)`;
        if (progress < 1) { roulette2v2Frame = requestAnimationFrame(frame); return; }
        roulette2v2Spinning = false;
        stopRouletteSpinSound();
        roulette2v2State.pairs.push(pair.map(player => player.id));
        roulette2v2State.rotation = target;
        roulette2v2Save();
        roulette2v2Render();
        if (roulette2v2State.pairs.length === 5) {
            roulette2v2StopAudio();
            roulette2v2Audio = new Audio("assets/sounds/EEG.mp3");
            roulette2v2Audio.volume = .45;
            roulette2v2Audio.play().catch(() => {});
        }
    }
    roulette2v2Frame = requestAnimationFrame(frame);
}

roulette2v2Spin?.addEventListener("click", roulette2v2SpinWheel);
roulette2v2Reset?.addEventListener("click", () => {
    if (roulette2v2Spinning) return;
    roulette2v2StopAudio();
    roulette2v2State = { pairs: [], rotation: 0 };
    roulette2v2Save();
    roulette2v2Wheel.style.transform = "rotate(0deg)";
    roulette2v2Render();
});
document.addEventListener("DOMContentLoaded", roulette2v2Initialize);
document.addEventListener("tournament:changed", event => {
    if (["players", "reset"].includes(event.detail.reason)) roulette2v2Initialize();
});
