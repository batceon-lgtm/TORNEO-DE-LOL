/* =========================================
   CONFIGURACIÓN Y ESTADO COMPARTIDO
   Los jugadores siguen viviendo en players.js / torneoLOL_players.
========================================= */
const TOURNAMENT_STORAGE_KEY = "torneoLOL_tournament_v1";
const TOURNAMENT_CONFIG = Object.freeze({
    pointsWin: 3,
    pointsLoss: 0,
    pointsLoserWin: 1,
    version: 1
});
const TOURNAMENT_MODULES = Object.freeze([
    { id: "module-1", label: "MÓDULO 1", title: "PRIMER 1VS1", enabled: true },
    { id: "module-2", label: "MÓDULO 2", title: "SEGUNDO 1VS1", enabled: true },
    { id: "module-3", label: "MÓDULO 3", title: "2 VS 2 ARAM", enabled: true, teamMode: true }
]);

const MODULE3_LEAGUE_ROUNDS = Object.freeze([
    [[0, 1], [2, 3]],
    [[0, 2], [1, 4]],
    [[0, 3], [2, 4]],
    [[0, 4], [1, 3]],
    [[1, 2], [3, 4]]
]);

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function announce(message, error = false) {
    const notice = document.getElementById("appNotice");
    if (!notice) return;
    notice.textContent = message;
    notice.classList.toggle("is-error", error);
    notice.hidden = false;
    clearTimeout(announce.timer);
    announce.timer = setTimeout(() => { notice.hidden = true; }, error ? 12000 : 4500);
}

function writeStoredJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        announce("No se pudo guardar en este navegador. Mantén la página abierta para no perder los cambios.", true);
        return false;
    }
}

function randomIndex(length) {
    // Rechazo del sobrante para no favorecer a ningún participante.
    if (!Number.isInteger(length) || length < 1) throw new Error("La lista está vacía.");
    const range = 2 ** 32;
    const limit = range - range % length;
    const buffer = new Uint32Array(1);
    do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
    return buffer[0] % length;
}

let tournamentState = null;

function createTournamentState() {
    return {
        version: TOURNAMENT_CONFIG.version,
        participantIds: getPlayers().map(player => player.id),
        currentModule: TOURNAMENT_MODULES[0].id,
        modules: Object.fromEntries(TOURNAMENT_MODULES.map(module => [module.id, module.teamMode
            ? createTeamModuleState()
            : { matches: [], loserMatches: [], created: false }])),
        roulette: { selectedIds: [], lastId: null, rotation: 0 },
        randomizer: { mode: "single", playerIds: [null, null], activePlayerId: null, champions: [], championsByPlayer: {}, slotRoles: [null, null, null] }
    };
}

function createEmptyTeams() {
    return Array.from({ length: 5 }, (_, index) => ({
        id: `module-3-team-${index + 1}`,
        playerIds: [null, null]
    }));
}

function createTeamModuleState() {
    const teams = createEmptyTeams();
    const leagueMatches = MODULE3_LEAGUE_ROUNDS.flatMap((round, roundIndex) => round.map((pair, matchIndex) => ({
        id: `module-3-league-${roundIndex + 1}-${matchIndex + 1}`,
        teamIds: pair.map(index => teams[index].id),
        winnerId: null,
        phase: "league",
        round: roundIndex + 1,
        derived: false
    })));
    return {
        teams,
        matches: [
            ...leagueMatches,
            { id: "module-3-semi-1", teamIds: [null, null], winnerId: null, phase: "semifinal", derived: true },
            { id: "module-3-semi-2", teamIds: [null, null], winnerId: null, phase: "semifinal", derived: true },
            { id: "module-3-final-1", teamIds: [null, null], winnerId: null, phase: "final", derived: true }
        ],
        loserMatches: [],
        created: false
    };
}

function normalizeTeamModule(source, ids) {
    const empty = createTeamModuleState();
    if (!source || typeof source !== "object") return empty;
    const used = new Set();
    const teams = createEmptyTeams().map((team, index) => {
        const saved = Array.isArray(source.teams) ? source.teams[index] : null;
        const playerIds = [0, 1].map(slot => {
            const id = saved?.playerIds?.[slot];
            if (!ids.has(id) || used.has(id)) return null;
            used.add(id);
            return id;
        });
        return { ...team, playerIds };
    });
    const sourceMatches = Array.isArray(source.matches) ? source.matches : [];
    const template = createTeamModuleState();
    const matches = template.matches.map(match => {
        const saved = sourceMatches.find(item => item?.id === match.id);
        const teamIds = match.phase === "league" ? [...match.teamIds] : [0, 1].map(slot =>
            teams.some(team => team.id === saved?.teamIds?.[slot]) ? saved.teamIds[slot] : null);
        return {
            ...match,
            teamIds,
            winnerId: teamIds.every(Boolean) && teamIds.includes(saved?.winnerId) ? saved.winnerId : null
        };
    });
    const created = teams.every(team => team.playerIds.every(Boolean));
    return { matches, loserMatches: [], teams, created };
}

/* Normalizar al cargar y al cambiar participantes. No acumular estadísticas:
   clasificación y progreso se derivan siempre de los resultados vigentes. */
function normalizeTournamentState(saved) {
    const next = createTournamentState();
    const ids = new Set(next.participantIds);
    if (!saved || typeof saved !== "object" || saved.version !== TOURNAMENT_CONFIG.version) return next;
    if (TOURNAMENT_MODULES.some(module => module.id === saved.currentModule && module.enabled)) next.currentModule = saved.currentModule;
    for (const definition of TOURNAMENT_MODULES) {
        if (!definition.enabled) continue;
        const source = saved.modules?.[definition.id];
        if (definition.teamMode) {
            next.modules[definition.id] = normalizeTeamModule(source, ids);
            continue;
        }
        if (!source || !Array.isArray(source.matches)) continue;
        const used = new Set();
        next.modules[definition.id].created = source.created === true;
        const matchLimit = definition.enabled ? 8 : MAX_PLAYERS / 2;
        // El tercer puesto ya no es una partida aparte: se deriva del perdedor
        // de la final principal en la composición de doble llave.
        const sourceMatches = source.matches.filter(match => !match?.id?.endsWith("-third-1"));
        next.modules[definition.id].matches = sourceMatches.slice(0, matchLimit).map((match, index) => {
            const playerIds = [0, 1].map(slot => {
                const id = match?.playerIds?.[slot];
                if (match?.derived === true) return ids.has(id) ? id : null;
                if (!ids.has(id) || used.has(id)) return null;
                used.add(id);
                return id;
            });
            const winnerId = playerIds.every(Boolean) && playerIds.includes(match?.winnerId) ? match.winnerId : null;
            return { id: match?.id || `${definition.id}-match-${index + 1}`, playerIds, winnerId, derived: match?.derived === true };
        });
        // Al agregar jugadores se habilitan espacios nuevos sin alterar cruces resueltos.
        const module = next.modules[definition.id];
        if (module.created) {
            while (module.matches.length < Math.ceil(ids.size / 2)) {
                module.matches.push({ id: `${definition.id}-match-${module.matches.length + 1}`, playerIds: [null, null], winnerId: null, derived: false });
            }
            if (definition.enabled) {
                const requiredDerived = ["semi-1", "semi-2", "final-1", "revanch-1"];
                requiredDerived.forEach(suffix => {
                    if (!module.matches.some(match => match.id === `${definition.id}-${suffix}`)) {
                        module.matches.push({ id: `${definition.id}-${suffix}`, playerIds: [null, null], winnerId: null, derived: true });
                    }
                });
                const loserSource = Array.isArray(source.loserMatches) ? source.loserMatches : [];
                module.loserMatches = loserSource.slice(0, 5).map((match, index) => ({
                    id: match?.id || `${definition.id}-loser-${index + 1}`,
                    playerIds: [0, 1].map(slot => ids.has(match?.playerIds?.[slot]) ? match.playerIds[slot] : null),
                    winnerId: ids.has(match?.winnerId) ? match.winnerId : null,
                    derived: true
                }));
                while (module.loserMatches.length < 5) {
                    module.loserMatches.push({ id: `${definition.id}-loser-${module.loserMatches.length + 1}`, playerIds: [null, null], winnerId: null, derived: true });
                }
            }
        }
    }
    const selected = Array.isArray(saved.roulette?.selectedIds) ? saved.roulette.selectedIds : [];
    next.roulette.selectedIds = [...new Set(selected.filter(id => ids.has(id)))].slice(0, MAX_PLAYERS);
    next.roulette.lastId = ids.has(saved.roulette?.lastId) ? saved.roulette.lastId : null;
    next.roulette.rotation = Number.isFinite(saved.roulette?.rotation) ? saved.roulette.rotation % 360 : 0;
    if (saved.randomizer?.mode === "duel") next.randomizer.mode = "duel";
    next.randomizer.playerIds = [0, 1].map(slot => ids.has(saved.randomizer?.playerIds?.[slot]) ? saved.randomizer.playerIds[slot] : null);
    if (next.randomizer.playerIds[0] === next.randomizer.playerIds[1]) next.randomizer.playerIds[1] = null;
    next.randomizer.activePlayerId = ids.has(saved.randomizer?.activePlayerId)
        ? saved.randomizer.activePlayerId : next.participantIds[0] || null;
    next.randomizer.champions = Array.isArray(saved.randomizer?.champions)
        ? saved.randomizer.champions.filter(name => typeof name === "string").slice(0, 2) : [];
    const savedChampionLists = saved.randomizer?.championsByPlayer && typeof saved.randomizer.championsByPlayer === "object"
        ? saved.randomizer.championsByPlayer : {};
    next.randomizer.championsByPlayer = Object.fromEntries(next.participantIds.map(id => [id,
        [...new Set(Array.isArray(savedChampionLists[id])
            ? savedChampionLists[id].filter(name => typeof name === "string" && LOL_CHAMPIONS.includes(name)) : [])].slice(0, 3)
    ]));
    const validRoles = new Set(Object.keys(CHAMPION_ROLE_POOLS));
    next.randomizer.slotRoles = [0, 1, 2].map(slot => {
        const savedRole = saved.randomizer?.slotRoles?.[slot];
        if (validRoles.has(savedRole)) return savedRole;
        const playerWithPick = next.participantIds.find(id => next.randomizer.championsByPlayer[id]?.[slot]);
        const inferred = playerWithPick ? getChampionRole(next.randomizer.championsByPlayer[playerWithPick][slot]) : null;
        return validRoles.has(inferred) ? inferred : null;
    });
    return next;
}

function getTournamentState() {
    return JSON.parse(JSON.stringify(tournamentState));
}

function saveTournamentState(next, reason = "update") {
    tournamentState = normalizeTournamentState(next);
    const persisted = writeStoredJSON(TOURNAMENT_STORAGE_KEY, tournamentState);
    document.dispatchEvent(new CustomEvent("tournament:changed", { detail: { reason, persisted } }));
    return persisted;
}

function getTournamentMatches(state = tournamentState) {
    return TOURNAMENT_MODULES.filter(module => module.enabled)
        .flatMap(module => [...(state?.modules[module.id]?.matches || []), ...(state?.modules[module.id]?.loserMatches || [])]);
}

function getModuleProgress(module) {
    const matches = [...(module?.matches || []), ...(module?.loserMatches || [])];
    const playable = matches.filter(match => {
        if (match.playerIds) return match.playerIds.every(Boolean);
        if (!match.teamIds?.every(Boolean)) return false;
        if (!module?.teams) return true;
        return match.teamIds.every(teamId => module.teams.find(team => team.id === teamId)?.playerIds.every(Boolean));
    });
    const completed = playable.filter(match => match.winnerId).length;
    return { total: playable.length, completed, complete: playable.length > 0 && completed === playable.length };
}

function resetTournament() {
    if (!confirm("¿Seguro que deseas reiniciar los brackets? Se borrarán todos los cruces, participantes asignados y resultados. Tus jugadores, perfiles y banners permanecerán registrados.")) return;
    const current = getTournamentState();
    const reset = createTournamentState();
    // El reinicio vuelve a dejar los cruces vacíos, pero conserva los sorteos
    // y la configuración de jugadores fuera del bracket.
    reset.roulette = current.roulette;
    reset.randomizer = current.randomizer;
    if (saveTournamentState(reset, "reset")) {
        announce("Brackets reiniciados. Selecciona los cruces desde cero; tus jugadores y banners siguen registrados.");
    }
}

document.addEventListener("players:changed", () => {
    if (tournamentState) saveTournamentState(tournamentState, "players");
});

document.addEventListener("DOMContentLoaded", () => {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(TOURNAMENT_STORAGE_KEY) || "null");
    } catch {
        announce("No se pudo leer el torneo guardado. Los jugadores se conservan.", true);
    }
    tournamentState = normalizeTournamentState(saved);
    document.getElementById("resetTournamentButton").addEventListener("click", resetTournament);
});
