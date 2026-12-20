const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('existing selections, hints, cleaning and unlocks survive repeated migration', async () => {
    const {migrateProgress} = await import('../tools/progress.mjs');
    const storage = new Map(Object.entries({
        'rug.v1.unlocked.amber': '1',
        'rug.v1.fresh.amber': 'new',
        'rug.v1.dust.amber': 'clean',
        'rug.v1.count.curious': '8',
        'rug.v1.selected': 'amber',
        'rug.v1.cleaned': 'home,amber',
        'rug.v1.hints': 'curious,unknown',
    }));
    const migrate = vm.runInNewContext('(' + migrateProgress.toString() + ')', {
        localStorage: {getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value)},
    });
    const aliases = [['amber', 'r1'], ['home', 'r2'], ['curious', 'r3']];
    migrate(aliases);
    assert.equal(storage.get('rug.v1.unlocked.r1'), '1');
    assert.equal(storage.get('rug.v1.selected'), 'r1');
    assert.equal(storage.get('rug.v1.cleaned'), 'r2,r1');
    assert.equal(storage.get('rug.v1.hints'), 'r3,unknown');
    assert.equal(storage.get('rug.v1.count.r3'), '8');
    assert.equal(storage.get('rug.v1.dust.r1'), 'clean');
    assert.equal(storage.get('rug.v1.fresh.r1'), 'new');
    storage.set('rug.v1.dust.r1', '[123,456]');
    migrate(aliases);
    assert.equal(storage.get('rug.v1.dust.r1'), '[123,456]');
});

test('each collectible has a name, reason, clue and three photos', () => {
    const source = fs.readFileSync('locale.js', 'utf8').replace(/^localize\(\);$/m, '');
    const {translations, grannyLines} = vm.runInNewContext(source + '\n({translations, grannyLines})',
        {window: {addEventListener() {}}});
    const ids = [...fs.readFileSync('carpet.js', 'utf8').matchAll(/rugPhotos\('(\w+)'/g)].map(m => m[1]);
    assert(ids.includes('hacker'));
    for (const id of ids) {
        for (const suffix of ['', '-400', '-800']) assert(fs.existsSync('images/' + id + suffix + '.webp'));
        for (const lang of ['ru', 'en', 'uz', 'ba']) {
            const t = translations[lang];
            assert(t[id] && t.reasons[id] && grannyLines[lang][id], lang + ' ' + id);
        }
    }
});
