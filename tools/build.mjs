import {createHash} from 'node:crypto';
import {cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {parse, tokenizer} from 'acorn';
import {minify} from 'terser';
import {migrateProgress} from './progress.mjs';

const read = file => readFileSync(file, 'utf8');
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 14);
const options = {ecmaVersion: 'latest'};
const app = read('carpet.js');
const sources = parse(app, options).body.flatMap(node => node.declarations ?? [])
    .find(node => node.id.name === 'sources').init;
const ids = sources.properties.map(property => property.key.name);
// Stable across builds, including when a new rug is added.
const aliases = new Map(ids.map(id => [id, 'r' + hash('nukeolay/rugs/' + id)]));
if (new Set(aliases.values()).size !== ids.length) throw new Error('Duplicate public rug id');

// Pack strings as data, never as executable code. This hides casual spoilers
// in the inspector, without claiming to protect secrets from a determined reader.
function pack(value) {
    const data = Buffer.from(JSON.stringify(value)).toString('base64');
    return `JSON.parse(new TextDecoder().decode(Uint8Array.from(atob("${data}"),c=>c.charCodeAt(0))))`;
}

function rewrite(source, strings) {
    const tokens = [...tokenizer(source, options)];
    let result = '', offset = 0;
    for (const [i, token] of tokens.entries()) {
        const {start, end, value, type} = token;
        let replacement;
        if (type.label === 'name' && tokens[i + 1]?.type.label === ':' && aliases.has(value)) {
            replacement = aliases.get(value);
        } else if (type.label === 'string') {
            if (strings) {
                // Translated names such as "home" must stay literal, even if they match an id.
                replacement = `wordsTable[${strings.push(value) - 1}]`;
            } else if (aliases.has(value)) {
                replacement = JSON.stringify(aliases.get(value));
            }
        }
        if (replacement === undefined) continue;
        result += source.slice(offset, start) + replacement;
        offset = end;
    }
    return result + source.slice(offset);
}

const strings = [];
const locale = rewrite(read('locale.js'), strings);
const common = `const wordsTable = ${pack(strings)};\n${locale}`;
const migration = `(${migrateProgress.toString()})(${pack([...aliases])});`;
const main = [common, read('fall.js'), rewrite(read('achievements.js')), migration, rewrite(app)].join('\n;\n');

async function bundle(page, code) {
    const result = await minify(`(()=>{\n${code}\n})();`, {toplevel: true, format: {comments: false}});
    for (const phrase of strings) {
        if (phrase.length >= 24 && phrase.includes(' ') && result.code.includes(phrase)) {
            throw new Error('Unpacked translation in ' + page);
        }
    }
    const file = hash(result.code) + '.js';
    writeFileSync('dist/' + file, result.code);
    const html = read(page)
        .replace(/<script defer src="\/locale\.js[^"]*"><\/script>/, `<script defer src="/${file}"></script>`)
        .replace(/\s*<script defer src="\/(fall|achievements|carpet)\.js[^"]*"><\/script>/g, '')
        .replace(/data-reward="(\w+)"/g, (_, id) => {
            if (!aliases.has(id)) throw new Error('Unknown reward ' + id);
            return `data-reward="${aliases.get(id)}"`;
        });
    if (!html.includes(file) || /\/(locale|carpet|achievements|fall)\.js/.test(html)) {
        throw new Error('Unexpected script references in ' + page);
    }
    writeFileSync('dist/' + page, html);
}

// Only the distribution directory is uploaded. Keep existing standalone sites intact.
rmSync('dist', {recursive: true, force: true});
mkdirSync('dist/images', {recursive: true});
for (const path of ['CNAME', 'apple-touch-icon.png', 'favicon.png', 'vacuum.svg', 'wall.webp',
    'carpet.webp', 'scene.css', 'light.js', 'fonts', 'assets', 'calc', 'job_keeper', 'linked_quiz',
    'peaceit', 'smalltalk', 'susanin']) {
    cpSync(path, 'dist/' + path, {recursive: true, filter: file => !file.endsWith('.DS_Store')});
}
for (const file of readdirSync('images')) {
    if (file.startsWith('.')) continue;
    const name = file.replace(/^\w+(?=-|\.)/, id => {
        if (['wall', 'carpet', 'avatar'].includes(id)) return id;
        if (!aliases.has(id)) throw new Error('Unmapped image ' + file);
        return aliases.get(id);
    });
    cpSync('images/' + file, 'dist/images/' + name);
}
await bundle('index.html', main);
await bundle('404.html', common);
