let carpet = document.querySelector('.carpet');

const canvas = document.querySelector('.dust');
const ctx = canvas.getContext('2d');
const dialog = document.querySelector('dialog');
const fallen = document.querySelector('.fallen');
const rehang = fallen.querySelector('.rehang');
const notice = document.querySelector('.notice');
const weave = document.querySelector('.weave');
const letter = weave.querySelector('.letter');
let turned = false;
function rugPhotos(id, width) {
    const path = '/images/' + id;
    return {
        preview: path + '-400.webp',
        src: path + '.webp',
        srcset: path + '-400.webp 400w, ' + path + '-800.webp 800w, ' + path + '.webp ' + width + 'w',
    };
}

const sources = {
    home: {preview: '/images/carpet-480.webp', src: carpet.src, srcset: carpet.srcset},
    malachite: rugPhotos('malachite', 1524),
    midnight: rugPhotos('midnight', 1536),
    amber: rugPhotos('amber', 1536),
    graphite: rugPhotos('graphite', 1536),
    azure: rugPhotos('azure', 1536),
    lost: rugPhotos('lost', 1536),
    dawn: rugPhotos('dawn', 1536),
    elder: rugPhotos('elder', 1536),
    regular: rugPhotos('regular', 1536),
    nostalgia: rugPhotos('nostalgia', 1536),
    tidy: rugPhotos('tidy', 1536),
    perfect: rugPhotos('perfect', 1536),
    restless: rugPhotos('restless', 1536),
    curious: rugPhotos('curious', 1536),
    restorer: rugPhotos('restorer', 1536),
    lefty: rugPhotos('lefty', 1536),
    coder: rugPhotos('coder', 1536),
    retro: rugPhotos('retro', 1536),
    newyear: rugPhotos('newyear', 1536),
    spring: rugPhotos('spring', 1536),
    fool: rugPhotos('fool', 1536),
    leap: rugPhotos('leap', 1536),
    sisyphus: rugPhotos('sisyphus', 1536),
    tv: rugPhotos('tv', 1536),
    hacker: rugPhotos('hacker', 1536),
};
const memory = new Map();

// Separate keys keep a timer update from overwriting a newly cleaned rug in another tab.
function read(key) {
    if (memory.has(key)) return memory.get(key);
    try { return localStorage.getItem('rug.v1.' + key); }
    catch { return memory.get(key); }
}

function save(key, value) {
    try { localStorage.setItem('rug.v1.' + key, value); }
    catch { memory.set(key, String(value)); }
}

const available = id => id === 'home' || read('unlocked.' + id) === '1';
const words = () => translations[document.documentElement.lang];
const rugName = id => words()[id] || translations.en[id] || id;
const pendingRewards = new Set();
let hintId, grannyTimer;
const notices = Object.keys(sources).filter(id => available(id) && read('fresh.' + id) === 'pending');
const selected = read('selected');
let current = Object.hasOwn(sources, selected) && available(selected) ? selected : 'home';
const awards = createAchievements({read, save, unlock, available});
let noticeTimeout;
let total = Math.max(0, Number(read('time')) || 0);
let ready = false;

function caption() {
    const text = words();
    weave.classList.toggle('turnable', current === 'coder');
    letter.textContent = current === 'coder' ? text.letter : '';
    fallen.querySelector('p').textContent = text.missing;
    rehang.textContent = text.rehang;
    weave.setAttribute('aria-label', (current === 'home' ? text.carpet : rugName(current)) + ' · ' + text.collection);
    if (turned) weave.setAttribute('aria-label', text.letter + ' · ' + text.turnBack);
    carpet.alt = current === 'home' ? text.carpet : rugName(current);
}

function rememberReward(id) {
    save('unlocked.' + id, '1');
    if (hintId === id) clearHint();
    save('fresh.' + id, 'pending');
    notices.push(id);
}

// Keep the name visible when switching between the wall and the collection.
function showNotice() {
    clearTimeout(noticeTimeout);
    notice.textContent = '';
    const id = notices[0];
    if (!id || pendingRewards.has(id) || document.hidden || closing ||
        (!ready && !fallen.classList.contains('settled'))) return;
    const target = dialog.open ? hint : notice;
    if (dialog.open) clearHint();
    target.textContent = words().unlocked + ' · ' + rugName(id);
    noticeTimeout = setTimeout(() => {
        if (target === notice || !hintId) target.textContent = '';
        if (read('fresh.' + id) === 'pending') save('fresh.' + id, 'new');
        notices.shift();
        showNotice();
    }, 4500);
}

function unlock(id) {
    if (available(id)) return;
    rememberReward(id);
    if (dialog.open && !closing) renderCollection(new Set([id]));
    if (notices.length === 1) showNotice();
}

// Keep the clean photo separate from the preview canvas, which includes dust.
const previewPhotos = new WeakMap();
async function makePreview(id, container) {
    const active = id === current && ready;
    // A resize can switch the wall's srcset just as the collection opens.
    const image = active && carpet.complete && carpet.naturalWidth ? carpet : new Image();
    if (image !== carpet) {
        image.src = active ? (carpet.currentSrc || carpet.src) : sources[id].preview;
        if (!active) previewPhotos.set(container, image);
        await image.decode();
    }
    const preview = document.createElement('canvas');
    preview.width = active ? width : 400;
    preview.height = active ? height : Math.round(400 * height / width);
    const paint = preview.getContext('2d');
    paint.scale(preview.width / width, preview.height / height);
    const [sx, sy] = photoScale(id);
    const bounds = [width * (1 - sx) / 2, height * (1 - sy) / 2, width * sx, height * sy];
    paint.drawImage(image, ...bounds);
    if (active) {
        if (!canvas.hidden) paint.drawImage(canvas, 0, 0);
    } else {
        const layer = preview.cloneNode();
        const dust = layer.getContext('2d');
        dust.scale(layer.width / width, layer.height / height);
        const times = await loadHistory(id);
        if (paintDust(dust, image, sx, sy, times, Date.now())) {
            paint.drawImage(layer, 0, 0, width, height);
        }
    }
    // A CSS mask keeps the changing light off the transparent margins.
    container.style.setProperty('--photo', 'url("' + image.currentSrc + '")');
    container.style.setProperty('--photo-size', sx * 100 + '% ' + sy * 100 + '%');
    container.replaceChildren(preview);
}

function photoScale(id) {
    return id === 'home' ? [1, 1] : [0.94, 0.91];
}

const collection = dialog.querySelector('.collection');
const reasons = dialog.querySelector('.reasons');
function setReasons(visible) {
    reasons.setAttribute('aria-expanded', visible);
    reasons.textContent = visible ? words().hideReasons : words().showReasons;
    collection.classList.toggle('explained', visible);
    updateCollectionEdges();
}
reasons.onclick = () => {
    if (closing) return;
    const top = collection.getBoundingClientRect().top;
    const anchor = [...collection.children].find(item => item.getBoundingClientRect().bottom > top);
    const before = anchor?.getBoundingClientRect().top;
    setReasons(!collection.classList.contains('explained'));
    if (anchor) collection.scrollTop += anchor.getBoundingClientRect().top - before;
};
function updateCollectionEdges() {
    if (!dialog.open) return;
    const {scrollTop, scrollHeight, clientHeight} = collection;
    const range = scrollHeight - clientHeight;
    const edge = Math.min(64, clientHeight * .1);
    const top = Math.min(edge, Math.max(0, scrollTop));
    const bottom = Math.min(edge, Math.max(0, range - scrollTop));
    collection.style.setProperty('--fade-top', top + 'px');
    collection.style.setProperty('--fade-bottom', bottom + 'px');
    collection.classList.toggle('scrollable', range > 0);
}
collection.addEventListener('scroll', updateCollectionEdges, {passive: true});
new ResizeObserver(updateCollectionEdges).observe(collection);

function renderCollection(reveal = new Set()) {
    const text = words();
    dialog.setAttribute('aria-label', text.collection);
    dialog.querySelector('.close').setAttribute('aria-label', text.close);
    const animate = reveal.size && !reducedMotion.matches;
    const existing = new Map();
    if (animate) {
        for (const button of collection.children) {
            existing.set(button.dataset.rug, {button, rect: button.getBoundingClientRect()});
        }
    }

    const items = Object.keys(sources).filter(id => available(id) && !pendingRewards.has(id)).map(id => {
        if (existing.has(id)) return existing.get(id).button;
        const button = document.createElement('button');
        button.dataset.rug = id;
        const preview = document.createElement('span');
        preview.className = 'preview';
        const label = document.createElement('span');
        label.className = 'rug-name';
        label.textContent = rugName(id);
        const reason = document.createElement('small');
        reason.textContent = text.reasons[id];
        button.append(preview, label, reason);
        if (['pending', 'new'].includes(read('fresh.' + id))) {
            button.classList.add('fresh');
            const prefix = document.createElement('span');
            prefix.className = 'fresh-prefix';
            prefix.textContent = text.unlocked + ' · ';
            label.prepend(prefix);
        }
        button.setAttribute('aria-pressed', id === current);
        button.onclick = () => closeCollection(id);
        if (animate && reveal.has(id)) button.style.opacity = '0';
        makePreview(id, preview).catch(() => preview.remove()).then(() => {
            if (!button.style.opacity) return;
            button.style.opacity = '';
            if (button.isConnected && !closing) {
                button.animate([
                    {opacity: 0, transform: 'translateY(12px) scale(.92)'},
                    {opacity: 1, transform: 'none'},
                ], {duration: 720, delay: 120, fill: 'backwards', easing: 'ease-out'});
            }
        });
        return button;
    });
    collection.replaceChildren(...items);
    updateCollectionEdges();
    count.textContent = items.length + ' / ' + Object.keys(sources).length;
    count.setAttribute('aria-label', count.textContent + ' · ' + granny().label);
    clearUnlockedHint();

    // Keep the old rugs in place visually as the grid changes its row count.
    for (const {button, rect} of existing.values()) {
        const next = button.getBoundingClientRect();
        button.animate([
            {transformOrigin: 'top left', transform: `translate(${rect.left - next.left}px, ${rect.top - next.top}px) scale(${rect.width / next.width})`},
            {transformOrigin: 'top left', transform: 'none'},
        ], {duration: 480, easing: 'ease-in-out'});
    }
}

// Use the wall and thumbnail centres so the same motion works in every grid slot.
let flight;
let closing = false;
async function moveCarpet(opening) {
    const button = dialog.querySelector(`[data-rug="${current}"]`);
    const preview = button?.querySelector('.preview');
    if (!preview) return;
    button.scrollIntoView({block: 'nearest', inline: 'nearest'});
    updateCollectionEdges();
    if (reducedMotion.matches) return;
    const wall = weave.getBoundingClientRect();
    const slot = preview.getBoundingClientRect();
    const dx = wall.left + wall.width / 2 - slot.left - slot.width / 2;
    const dy = wall.top + wall.height / 2 - slot.top - slot.height / 2;
    const scale = wall.width / parseFloat(getComputedStyle(preview).width);
    const options = {
        duration: 540,
        easing: 'cubic-bezier(.42, 0, .22, 1)',
        direction: opening ? 'normal' : 'reverse',
        fill: 'both',
    };
    button.classList.add('moving');
    const motion = preview.animate([
        {transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(0deg)`, filter: 'drop-shadow(0 0 0 transparent)'},
        {transform: `translate(0, 0) scale(1) rotate(${getComputedStyle(preview).getPropertyValue('--tilt')})`,
            filter: getComputedStyle(preview).filter},
    ], options);
    const others = dialog.querySelectorAll('.collection button:not(.moving), .moving .rug-name, .moving small, .profiles, .close, .collection-count, .reasons');
    const fades = Array.from(others, element => element.animate([
        {opacity: 0}, {opacity: 0, offset: 0.26}, {opacity: 1},
    ], options));
    try {
        await motion.finished;
    } finally {
        button.classList.remove('moving');
        motion.cancel();
        for (const fade of fades) fade.cancel();
    }
}

function showCollection() {
    stopHint();
    setReasons(false);
    renderCollection();
    dialog.showModal();
    showNotice();
    flight = moveCarpet(true);
    if (!discovered) {
        discovered = true;
        save('collectionOpened', '1');
    }
    syncClock();
}

// Keep keyboard and assistive activation without treating a tap as a shortcut.
weave.onclick = event => {
    if (turned) {
        if (returnTap || event.detail === 0) turnCarpet(false);
    } else if (ready && event.detail === 0) showCollection();
};
async function closeCollection(id = current) {
    if (closing || !dialog.open) return;
    closing = true;
    clearHint();
    taps = 0;
    await flight;
    let loading;
    if (current !== id) {
        const preview = dialog.querySelector(`[data-rug="${id}"] .preview`);
        let photo = previewPhotos.get(preview);
        // The label may be tapped while the thumbnail is still loading.
        if (photo && !preview.firstChild) {
            try { await photo.decode(); }
            catch { photo = null; }
        }
        current = id;
        save('selected', id);
        save('fresh.' + id, 'seen');
        awards.changed();
        loading = loadCarpet(photo);
        if (!photo) {
            await loading;
            if (preview && ready) await makePreview(id, preview);
        }
    }
    await Promise.all([moveCarpet(false), loading]);
    dialog.close();
    closing = false;
}

// Save immediately, but wait for the visitor to return before showing the rug.
let rewardTimer;
function earnReward(id) {
    if (available(id)) return;
    rememberReward(id);
    pendingRewards.add(id);
    // A background tab or a blocked popup may never take focus.
    clearTimeout(rewardTimer);
    rewardTimer = setTimeout(revealRewards, 900);
}

async function revealRewards() {
    if (!pendingRewards.size) return;
    await flight;
    if (!pendingRewards.size || document.hidden || !document.hasFocus() || !dialog.open || closing) return;
    const rewards = new Set(pendingRewards);
    pendingRewards.clear();
    renderCollection(rewards);
    showNotice();
}

for (const link of dialog.querySelectorAll('a[data-reward]')) {
    link.addEventListener('click', () => earnReward(link.dataset.reward));
    link.addEventListener('auxclick', event => {
        if (event.button === 1) earnReward(link.dataset.reward);
    });
}
window.addEventListener('focus', revealRewards);
document.addEventListener('visibilitychange', revealRewards);
document.addEventListener('visibilitychange', showNotice);
window.addEventListener('pageshow', revealRewards);

dialog.addEventListener('close', () => {
    clearTimeout(rewardTimer);
    pendingRewards.clear();
    showNotice();
    syncClock();
});
dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeCollection();
});
dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.matches('.collection, .close')) closeCollection();
});
window.addEventListener('languagechange', () => {
    clearHint();
    caption();
    setReasons(collection.classList.contains('explained'));
    if (dialog.open) renderCollection();
    showNotice();
});
function checkNight() {
    if (!document.hidden && document.documentElement.hasAttribute('data-night')) unlock('midnight');
}
document.addEventListener('night', checkNight);
document.addEventListener('visibilitychange', checkNight);

let visitTime = 0;
let lastTick = null;
let timeout;
let saved = total;
function syncClock(event) {
    clearTimeout(timeout);
    const now = performance.now();
    if (lastTick !== null) {
        visitTime += now - lastTick;
        total += now - lastTick;
    }
    const running = event?.type !== 'pagehide' && !document.hidden && !dialog.open && ready && !turned;
    lastTick = running ? now : null;
    if (!running || total - saved >= 5000) {
        total = Math.max(total, Number(read('time')) || 0);
        save('time', Math.floor(total));
        saved = total;
    }
    awards.watch(total, running && pointer === null, now);
    if (total >= 300000) unlock('amber');
    if (visitTime >= 30000) {
        const seconds = Math.floor(total / 1000);
        const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
            .map(value => String(value).padStart(2, '0')).join(':');
        document.querySelector('.timer').textContent = words().watching + ' ' + time;
    }
    if (running) timeout = setTimeout(syncClock, 1000 - total % 1000);
}
document.addEventListener('visibilitychange', syncClock);
window.addEventListener('pagehide', syncClock);
window.addEventListener('pageshow', syncClock);

const {width, height} = canvas;
const mask = document.createElement('canvas');
mask.width = 282;
mask.height = 199;
const brush = mask.getContext('2d', {willReadFrequently: true});
let pointer = null;
let previous;
let dragged = false;
let startedClean = false;
let radius;

let scaleX, scaleY;

const day = 86400000;
const week = 7 * day;
const cells = mask.width * mask.height;
const cleanedAt = new Float64Array(cells);
// Old saves contained a PNG or "clean", without a date. Start their clocks together.
const legacyStart = Number(read('dustStart')) || Date.now();
if (!read('dustStart')) save('dustStart', legacyStart);

function dustLevel(timestamp, now) {
    if (!timestamp || now - timestamp >= week) return 1;
    if (now - timestamp < day) return 0;
    return (now - timestamp) / week;
}

// Adjacent pixels usually share a stroke. Save runs as [end, timestamp, ...].
function saveHistory(id, times) {
    const runs = [];
    for (let i = 0; i < times.length; i++) {
        if (times[i] !== times[i + 1]) runs.push(i + 1, times[i]);
    }
    save('dust.' + id, JSON.stringify(runs));
}

async function loadHistory(id) {
    const times = new Float64Array(cells);
    const value = read('dust.' + id);
    if (!value) return times;
    if (value === 'clean') return times.fill(legacyStart);
    if (value.startsWith('data:image/png;base64,')) {
        const image = new Image();
        image.src = value;
        await image.decode().catch(() => {});
        if (image.naturalWidth !== mask.width || image.naturalHeight !== mask.height) return times;
        const old = mask.cloneNode().getContext('2d');
        old.drawImage(image, 0, 0);
        const pixels = old.getImageData(0, 0, mask.width, mask.height).data;
        for (let i = 0; i < cells; i++) {
            if (pixels[4 * i + 3] >= 128) times[i] = legacyStart;
        }
        return times;
    }
    let runs;
    try { runs = JSON.parse(value); } catch { return times; }
    if (!Array.isArray(runs)) return times;
    let start = 0;
    for (let i = 0; i < runs.length; i += 2) {
        const end = runs[i];
        if (!Number.isInteger(end) || end <= start || end > cells || !Number.isFinite(runs[i + 1])) break;
        times.fill(runs[i + 1], start, end);
        start = end;
    }
    return times;
}

// Convert the time map to an eraser mask. Retain the same grain as dust builds up.
function paintDust(target, image, sx, sy, times, now) {
    const layer = mask.cloneNode();
    const eraser = layer.getContext('2d');
    const pixels = eraser.createImageData(mask.width, mask.height);
    let clean = true;
    for (let i = 0; i < cells; i++) {
        const amount = dustLevel(times[i], now);
        pixels.data[4 * i + 3] = 255 * (1 - amount);
        if (amount) clean = false;
    }
    target.clearRect(0, 0, width, height);
    if (clean) return false;
    drawDust(target, image, sx, sy);
    eraser.putImageData(pixels, 0, 0);
    target.drawImage(layer, 0, 0, width, height);
    return true;
}

let lastDustUpdate = 0;
function refreshDust() {
    if (!ready || document.hidden || pointer !== null || closing) return;
    const now = Date.now();
    // A stationary carpet only needs repainting when the mask changes by a visible step.
    const changed = cleanedAt.some(time =>
        Math.round(255 * dustLevel(time, now)) !== Math.round(255 * dustLevel(time, lastDustUpdate))
    );
    if (changed) canvas.hidden = !paintDust(ctx, carpet, scaleX, scaleY, cleanedAt, now);
    lastDustUpdate = now;
    if (dialog.open) {
        for (const button of dialog.querySelectorAll('[data-rug]')) {
            const preview = button.querySelector('.preview');
            if (preview) makePreview(button.dataset.rug, preview).catch(() => {});
        }
    }
}

document.addEventListener('visibilitychange', refreshDust);
window.addEventListener('pageshow', refreshDust);
setInterval(refreshDust, 60000);

// Upgrade in the background. A late or failed download must never replace a
// newer choice, reset the dust mask or interrupt an ongoing gesture.
async function sharpenCarpet(photo, source) {
    const full = photo.cloneNode(false);
    full.srcset = source.srcset;
    full.src = source.src;
    try { await full.decode(); }
    catch { return; }
    if (carpet !== photo) return;
    full.alt = photo.alt;
    photo.replaceWith(full);
    carpet = full;
}

async function loadCarpet(photo) {
    const id = current;
    ready = false;
    ctx.clearRect(0, 0, width, height);
    caption();
    const source = sources[id];
    if (photo) {
        for (const {name, value} of carpet.attributes) {
            if (name !== 'src' && name !== 'srcset') photo.setAttribute(name, value);
        }
        carpet.replaceWith(photo);
        carpet = photo;
    } else {
        carpet.srcset = source.srcset;
        carpet.src = source.src;
    }
    // The new photos have smaller margins. Keep the woven area aligned with saved brush strokes.
    [scaleX, scaleY] = photoScale(id);
    carpet.style.transform = `scale(${scaleX}, ${scaleY})`;
    if (photo) sharpenCarpet(photo, source);
    const times = await loadHistory(id);
    if (id !== current) return;
    if (!photo) {
        try { await carpet.decode(); }
        catch { if (!carpet.naturalWidth) return; }
    }
    if (id !== current) return;

    cleanedAt.set(times);
    measureCorner();
    lastDustUpdate = Date.now();
    canvas.hidden = !paintDust(ctx, carpet, scaleX, scaleY, cleanedAt, lastDustUpdate);
    ready = true;
    showNotice();
    scheduleHint(8000);
    syncClock();
}

function drawDust(ctx, image, scaleX, scaleY) {
    ctx.globalCompositeOperation = 'source-over';
    // A fixed seed prevents specks from jumping on each refresh.
    let seed = 193;
    function random() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    ctx.fillStyle = 'rgba(204, 189, 164, 0.19)';
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 18000; i++) {
        const size = 0.4 + random() ** 5 * 2.8;
        ctx.fillStyle = i % 4 ? '#f6e8ce88' : '#65564366';
        ctx.fillRect(random() * width, random() * height, size, size * 0.7);
    }
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(image, width * (1 - scaleX) / 2, height * (1 - scaleY) / 2, width * scaleX, height * scaleY);
    ctx.globalCompositeOperation = 'destination-out';
}

// Measure freshly cleaned area rather than opacity: faint dust still needs a full pass.
function finishStroke() {
    const now = Date.now();
    const stroke = brush.getImageData(0, 0, mask.width, mask.height).data;
    brush.clearRect(0, 0, width, height);
    brush.drawImage(carpet, width * (1 - scaleX) / 2, height * (1 - scaleY) / 2, width * scaleX, height * scaleY);
    const outline = brush.getImageData(0, 0, mask.width, mask.height).data;
    brush.clearRect(0, 0, width, height);
    let swept = 0;
    let area = 0;
    let dirty = 0;
    for (let i = 0; i < cells; i++) {
        const alpha = i * 4 + 3;
        if (outline[alpha] < 128) continue;
        area++;
        if (stroke[alpha] >= 128) {
            swept++;
            if (!startedClean) cleanedAt[i] = now;
        }
        if (dustLevel(cleanedAt[i], now)) dirty++;
    }
    if (startedClean) {
        if (swept) unlock('sisyphus');
        return;
    }
    if (area && dirty < area * 0.03) {
        if (swept >= area * 0.97) unlock('perfect');
        awards.cleaned(current);
        cleanedAt.fill(now);
        canvas.hidden = true;
        unlock('malachite');
    }
    saveHistory(current, cleanedAt);
}

brush.scale(mask.width / width, mask.height / height);
function brushPoint(event, rect) {
    let {clientX, clientY} = event;
    if (event.pointerType === 'touch') {
        // The nozzle centre is (24, 33) in the 48px SVG, just like the mouse cursor.
        clientX = Math.max(24, Math.min(innerWidth - 24, clientX));
        const top = Math.max(33, rect.top + rect.height * .065);
        const bottom = rect.bottom - rect.height * .065;
        // Reduce the finger offset near the screen edge on short landscape displays.
        const extra = Math.max(0, bottom + 39 - innerHeight);
        const progress = Math.max(0, Math.min(1, (clientY - innerHeight + 80) / 80));
        clientY = Math.max(top, Math.min(bottom, clientY - 39 + extra * progress));
        touchVacuum.style.transform = `translate(${clientX - 24}px, ${clientY - 33}px)`;
    }
    return {
        x: (clientX - rect.left) * width / rect.width,
        y: (clientY - rect.top) * height / rect.height,
    };
}

function clean(event) {
    if (event.pointerId !== pointer) return;
    const rect = weave.getBoundingClientRect();
    const {x, y} = brushPoint(event, rect);
    if (!dragged && Math.hypot(x - previous.x, y - previous.y) * rect.width / width < 5) return;
    if (!dragged && !startedClean && previous.x >= 40 && previous.x <= width * 0.16 &&
        previous.y >= 40 && previous.y <= height * 0.2) unlock('lefty');
    dragged = true;
    for (const context of startedClean ? [brush] : [ctx, brush]) {
        context.beginPath();
        context.moveTo(previous.x, previous.y);
        context.lineTo(x, y);
        context.lineCap = 'round';
        context.lineWidth = radius * 2;
        context.stroke();
    }
    previous = {x, y};
}

const face = document.querySelector('.face');
const fold = document.querySelector('.fold');
const back = fold.getContext('2d');
let corner = null;
const maxFold = 300;
let foldDepth = 0;
let foldTarget = 0;
let foldFrame;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const touchScreen = matchMedia('(hover: none) and (pointer: coarse)');
let discovered = read('collectionOpened') === '1';
let hintTimer;
let hintActive = false;

function stopHint() {
    clearTimeout(hintTimer);
    if (hintActive) {
        hintActive = false;
        moveFold(0, 320);
    }
}

function scheduleHint(delay = 25000 + Math.random() * 15000) {
    stopHint();
    if (discovered || !ready || turned || !touchScreen.matches || reducedMotion.matches ||
        document.hidden || dialog.open || pointer !== null) return;

    hintTimer = setTimeout(() => {
        hintActive = true;
        moveFold(18 * width / weave.getBoundingClientRect().width, 450);
        hintTimer = setTimeout(() => scheduleHint(), 750);
    }, delay);
}

for (const media of [touchScreen, reducedMotion]) {
    media.addEventListener('change', () => scheduleHint(8000));
}
document.addEventListener('visibilitychange', () => scheduleHint(8000));

function moveFold(target, duration = 0) {
    target = Math.min(maxFold, Math.max(0, target));
    if (duration && target === foldTarget) return;
    cancelAnimationFrame(foldFrame);
    foldTarget = target;
    if (!duration || reducedMotion.matches || target === foldDepth) {
        bend(target);
        return;
    }

    const from = foldDepth;
    const start = performance.now();
    function frame(now) {
        const t = Math.max(0, (now - start) / duration);
        if (t >= 1) return bend(target);
        const eased = t * t * (3 - 2 * t);
        bend(from + (target - from) * eased);
        foldFrame = requestAnimationFrame(frame);
    }
    foldFrame = requestAnimationFrame(frame);
}

// Find the first opaque stitch reached by a diagonal crease from the bottom right.
let edgeX, edgeY;
function measureCorner() {
    const size = fold.width - maxFold;
    back.clearRect(0, 0, size, size);
    back.drawImage(carpet, size - width * (1 + scaleX) / 2, size - height * (1 + scaleY) / 2,
        width * scaleX, height * scaleY);
    const data = back.getImageData(0, 0, size, size).data;
    back.clearRect(0, 0, fold.width, fold.height);
    edgeX = edgeY = 44;
    let nearest = size;
    for (let y = 0; y < nearest; y++) {
        for (let x = 0; x + y < nearest; x++) {
            const pixel = (size - 1 - y) * size + size - 1 - x;
            if (data[pixel * 4 + 3] < 128) continue;
            edgeX = x;
            edgeY = y;
            nearest = x + y;
            break;
        }
    }
}

function atCorner(event, rect) {
    const touch = event.pointerType === 'touch';
    const reach = Math.min(54, Math.max(touch ? 52 : 34, rect.width * 0.06));
    const margin = touch ? 24 : 16;
    const dx = rect.right - event.clientX - edgeX * rect.width / width;
    const dy = rect.bottom - event.clientY - edgeY * rect.height / height;
    return dx >= -margin && dy >= -margin && Math.hypot(dx, dy) <= reach;
}

// Cache the weave so individual threads stay fixed to the fabric during a drag.
function backingPattern() {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 96;
    const thread = tile.getContext('2d');
    for (let y = 0; y < tile.height; y += 3) {
        for (let x = 0; x < tile.width; x += 4) {
            const offset = (y / 3 + x / 4) % 2;
            thread.globalAlpha = 0.1 + Math.random() * 0.16;
            thread.fillStyle = '#38291e';
            thread.fillRect(x, y + offset, 4, 1);
            thread.fillStyle = '#e4cfab';
            thread.fillRect(x, y + offset + 1, 3, 1);
        }
    }
    return back.createPattern(tile, 'repeat');
}

let backing;
function turnCarpet(showBack) {
    turned = showBack;
    returnTap = false;
    if (turned) {
        stopHint();
        moveFold(0);
        const fabric = weave.querySelector('.reverse canvas').getContext('2d');
        fabric.save();
        fabric.clearRect(0, 0, width, height);
        fabric.translate(width, 0);
        fabric.scale(-1, 1);
        fabric.drawImage(carpet, width * (1 - scaleX) / 2, height * (1 - scaleY) / 2,
            width * scaleX, height * scaleY);
        fabric.globalCompositeOperation = 'source-atop';
        fabric.fillStyle = '#a18e7477';
        fabric.fillRect(0, 0, width, height);
        fabric.fillStyle = backing ??= backingPattern();
        fabric.fillRect(0, 0, width, height);
        fabric.restore();
        unlock('hacker');
    }
    weave.classList.toggle('turned', turned);
    caption();
    syncClock();
}

// Both fingertips must move away from each other. A stationary second
// finger, a two-finger pan or a cancelled gesture must not earn the rug.
const fingers = new Map();
let returnTap = false;
weave.addEventListener('pointerdown', event => {
    if (turned) {
        returnTap = event.isPrimary && fingers.size === 0;
        return;
    }
    if (!ready || current !== 'coder' || event.pointerType !== 'touch') return;
    if (event.isPrimary) fingers.clear();
    fingers.set(event.pointerId, {x: event.clientX, y: event.clientY, dx: 0, dy: 0});
    if (fingers.size === 2) {
        if (pointer !== null) finishPointer();
        gesture = null;
        for (const point of fingers.values()) {
            point.x += point.dx;
            point.y += point.dy;
            point.dx = point.dy = 0;
        }
    }
});
weave.addEventListener('pointermove', event => {
    const finger = fingers.get(event.pointerId);
    if (!finger || turned) return;
    finger.dx = event.clientX - finger.x;
    finger.dy = event.clientY - finger.y;
    if (fingers.size !== 2) return;
    const [a, b] = fingers.values();
    const x = b.x - a.x, y = b.y - a.y;
    const distance = Math.hypot(x, y);
    if (distance < 1) return;
    const first = -(a.dx * x + a.dy * y) / distance;
    const second = (b.dx * x + b.dy * y) / distance;
    if (first >= 12 && second >= 12 && first + second >= 54) turnCarpet(true);
});
weave.addEventListener('pointerup', event => fingers.delete(event.pointerId));
weave.addEventListener('pointercancel', () => fingers.clear());

function bend(depth) {
    foldDepth = depth;
    if (depth <= 0) {
        face.style.clipPath = '';
        fold.hidden = true;
        return;
    }
    const cut = edgeX + edgeY + depth;
    face.style.clipPath = `polygon(0 0,100% 0,100% ${100 - cut * 100 / height}%,${100 - cut * 100 / width}% 100%,0 100%)`;
    fold.hidden = false;
    const side = fold.width;
    back.clearRect(0, 0, side, side);
    back.save();
    // Reflect the clipped triangle about x + y = crease in the corner canvas.
    const crease = 2 * side - cut;
    back.beginPath();
    back.moveTo(0, 0);
    back.lineTo(side, 0);
    back.lineTo(side, side - cut);
    back.lineTo(side - cut, side);
    back.lineTo(0, side);
    back.clip();
    back.save();
    back.setTransform(0, -1, -1, 0, crease, crease);
    back.drawImage(carpet, side - width * (1 + scaleX) / 2, side - height * (1 + scaleY) / 2,
        width * scaleX, height * scaleY);
    back.restore();
    back.globalCompositeOperation = 'source-atop';
    const ridge = crease / 2;
    const radius = Math.min(42, depth / 2);
    const shade = back.createLinearGradient(ridge, ridge, ridge - radius, ridge - radius);
    shade.addColorStop(0, '#57453785');
    shade.addColorStop(1, '#a18e746e');
    back.fillStyle = shade;
    back.fillRect(0, 0, side, side);
    back.setTransform(0, -1, -1, 0, crease, crease);
    back.fillStyle = backing ??= backingPattern();
    back.fillRect(0, 0, side, side);
    back.restore();
}

// Pivot around the last attachment before gravity takes over.
async function dropCarpet() {
    ready = false;
    syncClock();
    unlock('lost');
    stopHint();
    fallen.hidden = false;
    rehang.disabled = true;
    weave.inert = true;
    if (!reducedMotion.matches) {
        const texture = canvas.cloneNode();
        const paint = texture.getContext('2d');
        paint.drawImage(carpet, width * (1 - scaleX) / 2, height * (1 - scaleY) / 2, width * scaleX, height * scaleY);
        if (!canvas.hidden) paint.drawImage(canvas, 0, 0);
        await fallFromWall(weave, texture, edgeX + edgeY + foldDepth);
    }
    weave.style.visibility = 'hidden';
    fallen.classList.add('settled');
    rehang.disabled = false;
    rehang.focus({preventScroll: true});
    showNotice();
}

rehang.onclick = () => {
    fallen.hidden = true;
    fallen.classList.remove('settled');
    weave.style.visibility = '';
    weave.inert = false;
    if (!reducedMotion.matches) {
        weave.animate([
            { transform: 'translateY(8%) rotate(3deg)', opacity: 0 },
            { transform: 'translateY(0) rotate(0deg)', opacity: 1 },
        ], { duration: 400, easing: 'ease-out' });
    }
    ready = true;
    showNotice();
    refreshDust();
    weave.focus({preventScroll: true});
    syncClock();
    scheduleHint();
};

// A continuous swipe only folds the corner. Take up the slack, then tug again.
function isTug(time) {
    if (foldDepth < maxFold) {
        corner.hold = null;
        return false;
    }
    const distance = corner.distance;
    const hold = corner.hold;
    if (!hold) {
        corner.hold = {time, distance};
        return false;
    }
    const travel = distance - hold.distance;
    if (time - hold.time < 100 || travel < -6) {
        if (Math.abs(travel) > 6) corner.hold = {time, distance};
        return false;
    }
    if (travel <= 6) return false;
    hold.start ??= time;
    if (time - hold.start > 90) {
        corner.hold = {time, distance};
        return false;
    }
    return travel >= Math.min(85, Math.max(36, corner.width * 0.1));
}

const touchVacuum = document.querySelector('.touch-vacuum');

// A single touch swipe belongs to konami. Keep its path until a hold or
// a return stroke makes it clear that the visitor is vacuuming.
let pendingStroke;
function startVacuum() {
    weave.classList.add('vacuuming');
    if (!pendingStroke) return;
    gesture = null;
    touchVacuum.hidden = false;
    for (const point of pendingStroke.points) clean(point);
    pendingStroke = null;
}

function moveStroke(event) {
    if (!pendingStroke) return clean(event);
    const stroke = pendingStroke;
    const dx = event.clientX - stroke.x;
    const dy = event.clientY - stroke.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 8) clearTimeout(stroke.timer);
    stroke.points.push(event);
    if (distance > stroke.reach) {
        stroke.reach = distance;
        stroke.dx = dx;
        stroke.dy = dy;
    } else if (stroke.reach >= 80 &&
        dx * stroke.dx + dy * stroke.dy < (stroke.reach - 80) * stroke.reach) {
        startVacuum();
    }
}

function movePointer(event) {
    if (pointer === null) {
        if (event.pointerType === 'mouse' && ready && !turned && !dialog.open) {
            const rect = weave.getBoundingClientRect();
            if (atCorner(event, rect)) moveFold(20 * width / rect.width, 200);
            else moveFold(0, 320);
        }
        return;
    }
    if (event.pointerId !== pointer || !ready) return;
    if (!corner) return moveStroke(event);
    const dx = corner.x - event.clientX;
    const dy = corner.y - event.clientY;
    const distance = (dx + dy) / 2;
    if (distance === corner.distance) return;
    if (corner.base === undefined) corner.base = foldDepth;
    corner.distance = distance;
    if (distance >= 10) corner.moved = true;
    moveFold(corner.base + distance * width / corner.width);
    if (isTug(event.timeStamp)) {
        weave.releasePointerCapture(pointer);
        dropCarpet();
    }
}

// A fingertip can land just beyond the transparent margin of the image.
document.addEventListener('pointerdown', event => {
    if (!ready || turned || dialog.open || !event.isPrimary || event.button !== 0 || pointer !== null) return;
    const rect = weave.getBoundingClientRect();
    const grab = atCorner(event, rect);
    if (!weave.contains(event.target) && !(event.pointerType === 'touch' && grab)) return;
    stopHint();
    dragged = false;
    if (grab) {
        corner = {x: event.clientX, y: event.clientY, width: rect.width, distance: 0};
        moveFold(20 * width / rect.width, 200);
    } else {
        startedClean = canvas.hidden;
        radius = Math.max(50, 24 * width / rect.width);
        previous = brushPoint(event, rect);
    }
    pointer = event.pointerId;
    weave.setPointerCapture(pointer);
    if (corner) return;
    if (event.pointerType !== 'touch') return startVacuum();
    pendingStroke = {
        x: event.clientX, y: event.clientY, reach: 0, points: [],
        timer: setTimeout(startVacuum, 280),
    };
});
weave.addEventListener('pointermove', movePointer);
weave.addEventListener('pointerleave', () => {
    if (pointer === null) moveFold(0, 320);
});
weave.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return;
    movePointer(event);
    if (ready && corner) {
        if (corner.distance >= Math.min(76, corner.width * 0.1)) showCollection();
        else if (corner.moved) awards.folded();
    }
    endPointer(event);
});
weave.addEventListener('pointercancel', endPointer);
weave.addEventListener('lostpointercapture', endPointer);
function endPointer(event) {
    if (event.pointerId === pointer) finishPointer();
}
function finishPointer() {
    if (pendingStroke) {
        clearTimeout(pendingStroke.timer);
        pendingStroke = null;
    }
    weave.classList.remove('vacuuming');
    touchVacuum.hidden = true;
    pointer = null;
    scheduleHint();
    if (corner) {
        corner = null;
        moveFold(0, 320);
        return;
    }
    if (!dragged) return;
    finishStroke();
}

// Recheck saved cleanups even if every rug has since gathered dust.
awards.cleaned();
// The old clean marker and a uniform full-coverage timestamp both prove a past cleanup.
for (const id of Object.keys(sources)) {
    const history = read('dust.' + id);
    if (history === 'clean' || (history?.startsWith('[' + cells + ',') && !history.endsWith(',0]'))) {
        awards.cleaned(id);
    }
}

function recordVisit() {
    if (!document.hidden) awards.visit();
}
recordVisit();
setInterval(recordVisit, 60000);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) save('lastSeen', Date.now());
    else recordVisit();
});
window.addEventListener('pageshow', recordVisit);

for (const name of ['pointermove', 'pointerdown', 'keydown', 'wheel']) {
    document.addEventListener(name, awards.activity, {passive: true});
}

document.addEventListener('keydown', awards.keydown);

// Observe both the wall and the rug without taking over the vacuum or corner drag.
let gesture;
document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    gesture = event.isPrimary && !corner && !turned && !dialog.open && ready
        ? {id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0}
        : null;
});
function trackSwipe(event) {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    // A finger can slide back a little just before lift-off.
    if (dx * dx + dy * dy > gesture.dx ** 2 + gesture.dy ** 2) {
        gesture.dx = dx;
        gesture.dy = dy;
    }
}
document.addEventListener('pointermove', trackSwipe);
document.addEventListener('pointerup', event => {
    if (gesture?.id !== event.pointerId) return;
    trackSwipe(event);
    if (ready && !dialog.open) awards.touchInput(gesture.dx, gesture.dy, gesture.x < innerWidth / 2);
    gesture = null;
});
document.addEventListener('pointercancel', () => { gesture = null; });

// A link in the console avoids asking visitors to paste executable code.
const secret = '#view-source';
console.info('> ' + location.href.split('#')[0] + secret);
function checkSecret() {
    if (location.hash === secret) unlock('coder');
    else if (location.hash === '#iznanka') unlock('hacker');
    else return;
    history.replaceState(null, '', location.pathname + location.search);
}
checkSecret();
window.addEventListener('hashchange', checkSecret);
const count = dialog.querySelector('.collection-count');
const hint = dialog.querySelector('.granny');
const granny = () => grannyLines[document.documentElement.lang];

function clearUnlockedHint() {
    if (hintId && available(hintId)) clearHint();
}

// Another tab can earn the rug while this clue is still on screen.
window.addEventListener('storage', event => {
    if (hintId && event.key === 'rug.v1.unlocked.' + hintId) clearUnlockedHint();
});
window.addEventListener('pageshow', clearUnlockedHint);
document.addEventListener('visibilitychange', clearUnlockedHint);

function clearHint() {
    clearTimeout(grannyTimer);
    for (const animation of hint.getAnimations()) animation.cancel();
    hint.textContent = '';
    hintId = null;
}

function nextHint() {
    const lines = granny();
    const locked = Object.keys(sources).filter(id => !available(id));
    const ids = locked.length ? locked : Object.keys(lines.done);
    const key = locked.length ? 'hints' : 'farewells';
    const seen = (read(key) || '').split(',').filter(id => ids.includes(id));
    let choices = ids.filter(id => !seen.includes(id));
    if (!choices.length) {
        choices = ids.length > 1 ? ids.filter(id => id !== seen.at(-1)) : ids;
        seen.length = 0;
    }
    hintId = choices[Math.floor(Math.random() * choices.length)];
    save(key, [...seen, hintId].join(','));
    if (hintId === 'hacker' && navigator.maxTouchPoints >= 2 && available('coder')) {
        return lines.reverseHint;
    }
    return locked.length ? lines[hintId] : lines.done[hintId];
}

function showHint() {
    clearHint();
    const line = nextHint();
    hint.textContent = document.documentElement.lang === 'en' ? '“' + line + '”' : '«' + line + '»';
    if (!reducedMotion.matches) {
        hint.animate([{opacity: 0}, {opacity: .88}], {duration: 350});
    }
    grannyTimer = setTimeout(() => {
        if (reducedMotion.matches) return clearHint();
        hint.animate([{opacity: .88}, {opacity: 0}], {duration: 450, fill: 'forwards'}).onfinish = clearHint;
    }, 7000);
}

let taps = 0, lastTap = 0;
count.addEventListener('click', event => {
    if (closing) return;
    taps = event.timeStamp - lastTap > 1000 ? 1 : taps + 1;
    lastTap = event.timeStamp;
    if (taps === 7 && !available('coder')) return unlock('coder');
    showHint();
});

checkNight();
loadCarpet();
