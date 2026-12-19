const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const create = vm.runInNewContext(fs.readFileSync(__dirname + '/../achievements.js', 'utf8') + '\ncreateAchievements');

function visitor() {
    const store = new Map(), rugs = new Set();
    function open() {
        return create({
            read: key => store.get(key),
            save: (key, value) => store.set(key, String(value)),
            unlock: id => rugs.add(id),
            available: id => rugs.has(id),
        });
    }
    return {open, rugs};
}

test('calendar uses local time, including leap day and both new year dates', () => {
    for (const [month, day, id] of [[12,31,'newyear'], [1,1,'newyear'], [2,29,'leap'], [3,1,'spring'], [4,1,'fool']]) {
        const {open, rugs} = visitor();
        open().visit(new Date(2028, month - 1, day, 12));
        assert.deepEqual([...rugs], [id]);
    }
    for (const hour of [4, 5, 6, 7]) {
        const {open, rugs} = visitor();
        open().visit(new Date(2027, 5, 1, hour));
        assert.equal(rugs.has('dawn'), hour === 5 || hour === 6);
    }
});

test('return after 30 days and seven distinct dates survive reloads', () => {
    const {open, rugs} = visitor();
    const start = new Date(2027, 5, 1, 12).getTime();
    const day = 86400000;
    for (const d of [0,0,0,1,3,6,8,10]) open().visit(new Date(start + day*d));
    assert(!rugs.has('regular'));
    open().visit(new Date(start + 40*day - 1));
    assert(rugs.has('regular') && !rugs.has('nostalgia'));
    open().visit(new Date(start + 70*day - 1));
    assert(rugs.has('nostalgia'));
});

test('visible stillness resets separately from accumulated viewing time', () => {
    const {open, rugs} = visitor();
    const a = open();
    a.watch(0, true, 0);
    a.activity();
    a.watch(600000, true, 600000);
    a.watch(1000000, false, 1000000);
    a.watch(1200000, true, 1200000);
    a.watch(3599999, true, 1799999);
    assert.equal(rugs.size, 0);
    a.watch(3600000, true, 1800000);
    assert.deepEqual([...rugs], ['elder','tv']);
});

test('clean distinct rugs, including all six originals', () => {
    const {open, rugs} = visitor();
    for (const id of ['home','home','amber']) open().cleaned(id);
    assert(!rugs.has('tidy'));
    for (const id of ['lost','malachite','midnight','graphite']) open().cleaned(id);
    assert(rugs.has('tidy') && !rugs.has('restorer'));
    open().cleaned('azure');
    assert(rugs.has('restorer'));
});

test('counts and secret sequence', () => {
    const {open, rugs} = visitor();
    for (let i=0; i<19; i++) open().changed();
    for (let i=0; i<9; i++) open().folded();
    assert.equal(rugs.size, 0);
    const a = open();
    a.changed();
    a.folded();
    for (const key of '↑↑↓↓←→←→ab') a.input(key);
    assert(!rugs.has('retro'));
    for (const key of '↑↑↓↓←→←→ba') a.input(key);
    assert.deepEqual([...rugs], ['restless','curious','retro']);
});

test('desktop konami accepts shift, layout changes and missing physical codes', () => {
    for (const pair of ['ba', 'БА', 'иф', 'BA', 'ab', 'xa']) {
        const {open, rugs} = visitor();
        const {keydown} = open();
        for (const direction of ['Up','Up','Down','Down','Left','Right','Left','Right']) {
            const key = 'Arrow' + direction;
            keydown({key});
            keydown({key, repeat: true});
        }
        keydown({key: 'Shift'});
        for (const key of pair) keydown({key});
        assert.equal(rugs.has('retro'), !['ab', 'xa'].includes(pair), pair);
    }
});
