// The caller owns persistence and the collection UI. All dates use the visitor's clock.
function createAchievements({read, save, unlock, available}) {
    const calendar = {
        '12-31': 'newyear', '1-1': 'newyear', '3-1': 'spring',
        '4-1': 'fool', '2-29': 'leap',
    };
    const minute = 60000;
    let idleSince = null;
    let code = '';

    function visit(now = new Date()) {
        const last = Number(read('lastSeen'));
        if (last > 0 && now.getTime() - last >= 30 * 24 * 60 * minute) unlock('nostalgia');
        save('lastSeen', now.getTime());
        const date = (now.getMonth() + 1) + '-' + now.getDate();
        if (calendar[date]) unlock(calendar[date]);
        if (now.getHours() >= 5 && now.getHours() < 7) unlock('dawn');
        if (!available('regular')) {
            const days = new Set((read('visitDays') || '').split(',').filter(Boolean));
            const today = now.getFullYear() + '-' + date;
            if (!days.has(today)) {
                days.add(today);
                save('visitDays', [...days].join(','));
            }
            if (days.size >= 7) unlock('regular');
        }
    }

    function watch(total, running, now) {
        if (total >= 60 * minute) unlock('elder');
        if (!running) idleSince = null;
        else {
            idleSince ??= now;
            if (now - idleSince >= 10 * minute) unlock('tv');
        }
    }

    function count(id, goal) {
        if (available(id)) return;
        const key = 'count.' + id;
        const value = (Number(read(key)) || 0) + 1;
        save(key, value);
        if (value >= goal) unlock(id);
    }

    function cleaned(id) {
        const rugs = new Set((read('cleaned') || '').split(',').filter(Boolean));
        if (id && !rugs.has(id)) {
            rugs.add(id);
            save('cleaned', [...rugs].join(','));
        }
        if (rugs.size >= 3) unlock('tidy');
        if (rugs.size >= 6) unlock('restorer');
    }

    const sequence = '↑↑↓↓←→←→ba';
    function input(symbol) {
        code += symbol;
        // Keep a partial restart, e.g. three up swipes still end with two.
        while (!sequence.startsWith(code)) code = code.slice(1);
        if (code === sequence) {
            unlock('retro');
            code = '';
        }
    }

    function touchInput(dx, dy, left) {
        const expected = sequence[code.length];
        const distance = Math.hypot(dx, dy);
        if (distance <= 24 && (expected === 'b' || expected === 'a')) {
            input(left ? 'b' : 'a');
            return;
        }
        if (distance < 12) return;
        const horizontal = dx < 0 ? '←' : '→';
        const vertical = dy < 0 ? '↑' : '↓';
        // Near a diagonal either axis is plausible. Prefer the expected one.
        if (expected === vertical && Math.abs(dy) >= .65 * Math.abs(dx)) input(vertical);
        else if (expected === horizontal && Math.abs(dx) >= .65 * Math.abs(dy)) input(horizontal);
        else input(Math.abs(dx) > Math.abs(dy) ? horizontal : vertical);
    }

    const arrows = {ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→'};
    const letters = {b: 'b', a: 'a', 'б': 'b', 'а': 'a', 'и': 'b', 'ф': 'a'};
    function keydown(event) {
        if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
        if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph'].includes(event.key)) return;
        // Accept physical B/A as well as typed letters when the keyboard layout changes.
        if (event.code === 'KeyB') return input('b');
        if (event.code === 'KeyA') return input('a');
        input(arrows[event.key] || arrows[event.code] || letters[event.key.toLowerCase()] || ' ');
    }

    return {
        visit, watch, cleaned, input, keydown, touchInput,
        activity() { idleSince = null; },
        changed() { count('restless', 20); },
        folded() { count('curious', 10); },
    };
}
