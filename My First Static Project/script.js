const pageTitle = document.getElementById("pageTitle");
if (pageTitle) {
    pageTitle.textContent = document.title;
}

const button = document.getElementById("myButton");
const resetButton = document.getElementById("resetButton");
const accountInfo = document.getElementById("accountInfo");
const screamSound = document.getElementById("screamSound");
const banSound = document.getElementById("banSound");
const banScreen = document.getElementById("banScreen");

const SERVER = "http://localhost:8000";
const TRIGGER_NUMBERS = [67, 6767, 676767];
const HOLD_MS = 3000;
const MIN_CLICK_GAP = 40; // ms: iki tiklama arasi bundan kisaysa supheli

let clickCount = 0;
let accountId = null;
let holdTimer = null;
let lastClickTime = 0;
let isBanned = false;

// --- Device fingerprint ---
function getDeviceFingerprint() {
    const parts = [
        navigator.userAgent,
        navigator.language,
        navigator.platform,
        screen.width + "x" + screen.height,
        screen.colorDepth,
        new Date().getTimezoneOffset()
    ];
    return parts.join("~");
}
const deviceFingerprint = getDeviceFingerprint();

function updateButtonText() {
    if (button) {
        button.textContent = `Clicked ${clickCount} times`;
    }
}

// --- BAN SCREEN: tung-tung loop + "GET THE FUCK UP!" ---
function showBanScreen() {
    isBanned = true;
    if (banScreen) {
        banScreen.classList.add("active");
    }
    // Butonlari ol
    if (button) button.disabled = true;
    if (resetButton) resetButton.disabled = true;
    clearHoldTimer();
    if (accountInfo) accountInfo.textContent = "";
    // tung-tung-sahur loop
    if (banSound) {
        banSound.loop = true;
        banSound.currentTime = 0;
        const p = banSound.play();
        if (p && p.catch) p.catch(() => {});
    }
}

// Ban yeni yakalandi: once scream, sonra sayfa yenile
function triggerBanAndReload(reason) {
    isBanned = true;
    if (button) button.disabled = true;
    if (resetButton) resetButton.disabled = true;
    clearHoldTimer();

    const reload = () => window.location.reload();

    if (screamSound) {
        screamSound.currentTime = 0;
        const onEnded = () => {
            screamSound.removeEventListener("ended", onEnded);
            reload();
        };
        screamSound.addEventListener("ended", onEnded);
        const p = screamSound.play();
        if (p && p.catch) {
            p.catch(() => {
                screamSound.removeEventListener("ended", onEnded);
                reload();
            });
        }
    } else {
        reload();
    }
}

// --- Account ---
async function loadAccount() {
    try {
        const res = await fetch(`${SERVER}/hesap`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ device: deviceFingerprint })
        });
        const data = await res.json();
        accountId = data.account;

        if (data.banned) {
            // Sunucu bu hesabi banlamis -> dogrudan ban ekrani
            showBanScreen();
            return;
        }

        clickCount = data.record || 0;
        if (accountInfo) {
            accountInfo.textContent = `Account: ${accountId} — record loaded`;
        }
        updateButtonText();
    } catch (err) {
        clickCount = 0;
        if (accountInfo) {
            accountInfo.textContent = "Account unavailable (server offline)";
        }
    }
}

async function saveCount() {
    try {
        const res = await fetch(`${SERVER}/kaydet`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ device: deviceFingerprint, tiklama: clickCount })
        });
        const data = await res.json();
        if (data.banned) {
            triggerBanAndReload(data.ban_reason);
            return false;
        }
        return true;
    } catch (err) {
        return true;
    }
}

async function resetCount() {
    try {
        const res = await fetch(`${SERVER}/sifirla`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ device: deviceFingerprint })
        });
        const data = await res.json();
        if (data.banned) {
            triggerBanAndReload(data.ban_reason);
            return;
        }
    } catch (err) {}
    clickCount = 0;
    updateButtonText();
}

// --- 67 / 6767 / 676767 scream trigger ---
function clearHoldTimer() {
    if (holdTimer !== null) {
        clearTimeout(holdTimer);
        holdTimer = null;
    }
}

function playScreamThenReset() {
    if (screamSound) {
        screamSound.currentTime = 0;
        const onEnded = () => {
            screamSound.removeEventListener("ended", onEnded);
            resetCount();
        };
        screamSound.addEventListener("ended", onEnded);
        const p = screamSound.play();
        if (p && p.catch) {
            p.catch(() => {
                screamSound.removeEventListener("ended", onEnded);
                resetCount();
            });
        }
    } else {
        resetCount();
    }
}

function checkTrigger() {
    clearHoldTimer();
    if (TRIGGER_NUMBERS.includes(clickCount)) {
        holdTimer = setTimeout(() => {
            holdTimer = null;
            playScreamThenReset();
        }, HOLD_MS);
    }
}

// --- Click with client-side anti-cheat (speed check) ---
if (button) {
    button.addEventListener("click", async () => {
        if (isBanned) return;

        const now = performance.now();
        const gap = now - lastClickTime;
        lastClickTime = now;

        // Insan ustu hiz -> hemen ban tetikle
        if (gap < MIN_CLICK_GAP && clickCount > 0) {
            triggerBanAndReload("superhuman click speed (client)");
            return;
        }

        clickCount += 1;
        updateButtonText();
        const ok = await saveCount();
        if (ok && !isBanned) {
            checkTrigger();
        }
    });
}

if (resetButton) {
    resetButton.addEventListener("click", () => {
        if (isBanned) return;
        clearHoldTimer();
        resetCount();
    });
}

loadAccount();
