// Efectos breves de interfaz y audio de giro compartido por ambas ruletas.
const uiClickSound = new Audio("assets/sounds/Click.mp3");
uiClickSound.preload = "auto";
uiClickSound.volume = 0.28;

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    if (!event.target.closest("button, a, select, input, textarea, summary, label, [role='button']")) return;
    uiClickSound.currentTime = 0;
    uiClickSound.play().catch(() => {});
}, true);

const rouletteSpinSound = new Audio("assets/sounds/Ruleta.mp3");
rouletteSpinSound.preload = "auto";
rouletteSpinSound.loop = true;
rouletteSpinSound.volume = 0.38;

function startRouletteSpinSound() {
    rouletteSpinSound.currentTime = 0;
    rouletteSpinSound.play().catch(() => {});
}

function stopRouletteSpinSound() {
    rouletteSpinSound.pause();
    rouletteSpinSound.currentTime = 0;
}
