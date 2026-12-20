// Embedded only in the published bundle. Keep the old per-rug records as a
// fallback and never overwrite newer progress on subsequent visits.
export function migrateProgress(entries) {
    const ids = new Map(entries);
    const prefix = 'rug.v1.';
    try {
        for (const key of ['selected', 'cleaned', 'hints']) {
            const value = localStorage.getItem(prefix + key);
            if (!value) continue;
            const updated = value.split(',').map(id => ids.get(id) ?? id).join(',');
            if (updated !== value) localStorage.setItem(prefix + key, updated);
        }
        for (const [id, alias] of ids) {
            for (const kind of ['unlocked.', 'fresh.', 'dust.', 'count.']) {
                const old = localStorage.getItem(prefix + kind + id);
                const key = prefix + kind + alias;
                if (old !== null && localStorage.getItem(key) === null) localStorage.setItem(key, old);
            }
        }
    } catch {
        // Private browsing may disable storage. The site has an in-memory fallback.
    }
}
