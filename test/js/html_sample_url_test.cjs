const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom')); }
catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' || process.env.JSDOM_MODULE) throw error;
}
const root = path.resolve(__dirname, '../..');
const samples = JSON.parse(fs.readFileSync(path.join(root, 'samples.json')));
async function open(url, {failCatalog = false, textEditing = false} = {}) {
    const dom = new JSDOM(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), {url, runScripts: 'outside-only'});
    const window = dom.window;
    Object.defineProperty(window.document, 'readyState', {value: 'complete'});
    const timers = [], blocks = [], files = [];
    window.requestAnimationFrame = () => 0;
    window.setTimeout = (callback, delay) => { timers.push(delay); return 0; };
    window.clearTimeout = () => {};
    for (const type of ['html', 'css', 'js']) window[type + 'Editor'] = {
        value: 'initial', setValue(value) { this.value = value; }, getValue() { return this.value; }
    };
    window.updatePreview = () => {};
    window.toggleFile = type => files.push(type);
    window.JavaScriptModes = {isTextEditing: () => textEditing, loadSample: async state => { if (!textEditing) blocks.push(state); }};
    window.fetch = async url => {
        if (failCatalog && url.endsWith('samples.json')) throw Error('Offline');
        return {ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(root,
            url.endsWith('samples.json') ? 'samples.json' : 'fib-questions.json')))};
    };
    window.eval(fs.readFileSync(path.join(root, 'playground-features.js'), 'utf8'));
    await new Promise(resolve => setImmediate(resolve));
    return {dom, window, timers, blocks, files};
}
const options = {skip: !JSDOM && 'Install jsdom or set JSDOM_MODULE'};
test('sample URL loads all sources, selects JS, restores blocks, and skips quiz popup', options, async () => {
    const result = await open('https://htmlstudio.technikh.com/?other=1&sample=%20reach-20%20');
    try {
        const sample = samples.find(s => s.id === 'reach-20');
        for (const type of ['html', 'css', 'js']) assert.equal(result.window[type + 'Editor'].value, sample[type]);
        assert.deepEqual(result.files, ['js']);
        assert.deepEqual(result.blocks, [sample.blockly]);
        assert.equal(result.window.document.getElementById('pf-sample-select').value, sample.id);
        assert(!result.timers.includes(600));
    } finally { result.dom.window.close(); }
});
test('HTML sample URLs load without Blockly', options, async () => {
    const result = await open('https://htmlstudio.technikh.com/?sample=multiplication-details');
    try {
        assert.deepEqual(result.files, ['html']); assert.equal(result.blocks.length, 0);
        assert.equal(result.window.htmlEditor.value, samples.find(s => s.id === 'multiplication-details').html);
    } finally { result.dom.window.close(); }
});
test('unknown sample and catalog failures preserve source and show feedback', options, async () => {
    for (const failCatalog of [false, true]) {
        const result = await open('https://htmlstudio.technikh.com/?sample=missing', {failCatalog});
        try {
            assert.equal(result.window.htmlEditor.value, 'initial');
            assert.match(result.window.document.getElementById('pf-toast').innerText,
                failCatalog ? /Could not load samples/ : /Sample not found: missing/);
        } finally { result.dom.window.close(); }
    }
});
test('shared code snapshot takes precedence over sample parameter', options, async () => {
    const snapshot = {h: '<h1>Shared</h1>', c: 'h1 {color:red}', j: 'const shared = true;'};
    const result = await open('https://htmlstudio.technikh.com/?sample=reach-20#code=uri_' + encodeURIComponent(JSON.stringify(snapshot)));
    try {
        assert.equal(result.window.htmlEditor.value, snapshot.h);
        assert.equal(result.window.cssEditor.value, snapshot.c);
        assert.equal(result.window.jsEditor.value, snapshot.j);
        assert.equal(result.blocks.length, 0); assert(!result.timers.includes(600));
    } finally { result.dom.window.close(); }
});
test('ordinary and empty sample URLs retain normal quiz startup', options, async () => {
    for (const query of ['', '?sample=']) {
        const result = await open('https://htmlstudio.technikh.com/' + query);
        try { assert(result.timers.includes(600)); assert.equal(result.window.htmlEditor.value, 'initial'); }
        finally { result.dom.window.close(); }
    }
});

for (const id of ['countdown-zero', 'make-24', 'balance-zero']) {
    test(`${id} URL selects the game and restores its Blockly workspace`, options, async () => {
        const result = await open('https://htmlstudio.technikh.com/?sample=' + id);
        try {
            const sample = samples.find(s => s.id === id);
            assert.equal(result.window.htmlEditor.value, sample.html);
            assert.equal(result.window.cssEditor.value, sample.css);
            assert.equal(result.window.jsEditor.value, sample.js);
            assert.deepEqual(result.blocks, [sample.blockly]);
            assert.deepEqual(result.files, ['js']);
            assert.equal(result.window.document.getElementById('pf-sample-select').value, id);
            assert(!result.timers.includes(600));
        } finally { result.dom.window.close(); }
    });
}

test('library highlights Blockly first, filters in one click, and loads a selected game', options, async () => {
    const result = await open('https://htmlstudio.technikh.com/');
    try {
        const {window} = result, document = window.document;
        await window.PlaygroundFeatures.openSamplesModal();
        const blocklySamples = samples.filter(s => s.blockly);
        const cards = () => Array.from(document.querySelectorAll('.pf-sample-card'));
        const shortcuts = document.querySelectorAll('.pf-sample-shortcuts button');
        assert.equal(cards().length, samples.length);
        assert.deepEqual(cards().slice(0, blocklySamples.length).map(card => card.dataset.sampleId), blocklySamples.map(s => s.id));
        assert.equal(document.querySelector('.pf-sample-more-filters').open, false);
        shortcuts[1].click();
        assert.equal(shortcuts[1].getAttribute('aria-pressed'), 'true');
        assert.equal(cards().length, blocklySamples.length);
        assert(cards().every(card => card.querySelector('.pf-blockly-badge')));
        assert(cards().every(card => card.querySelector('button').textContent.includes('Load in Blockly')));
        const search = document.querySelector('#pf-sample-filters input[type="search"]');
        search.value = 'Make 24'; search.dispatchEvent(new window.Event('input'));
        assert.equal(cards().length, 1);
        cards()[0].querySelector('button').click();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(result.blocks.length, 1);
        assert.equal(window.htmlEditor.value, samples.find(s => s.id === 'make-24').html);
        assert.equal(document.getElementById('pf-samples-modal').classList.contains('open'), false);
        await window.PlaygroundFeatures.openSamplesModal();
        assert.equal(cards().length, 1); // Preserve browsing state when reopening.
        Array.from(document.querySelectorAll('#pf-sample-filters button')).find(button => button.textContent === 'Clear filters').click();
        assert.equal(cards().length, samples.length);
        assert.equal(shortcuts[0].getAttribute('aria-pressed'), 'true');
    } finally { result.dom.window.close(); }
});

test('Blockly shortcut combines with curriculum filters and text search', options, async () => {
    const result = await open('https://htmlstudio.technikh.com/');
    try {
        const {window} = result, document = window.document;
        await window.PlaygroundFeatures.openSamplesModal();
        const search = document.querySelector('#pf-sample-filters input[type="search"]');
        search.value = 'blockly'; search.dispatchEvent(new window.Event('input'));
        assert.equal(document.querySelectorAll('.pf-sample-card').length, 4);
        document.querySelectorAll('.pf-sample-shortcuts button')[1].click();
        const include = document.querySelector('[aria-label="Include Topics: Subtraction"]');
        include.checked = true; include.dispatchEvent(new window.Event('change'));
        assert.deepEqual(Array.from(document.querySelectorAll('.pf-sample-card'), card => card.dataset.sampleId), ['countdown-zero', 'balance-zero']);
    } finally { result.dom.window.close(); }
});

test('library communicates the one-way text lock and loads JavaScript instead of blocks', options, async () => {
    const result = await open('https://htmlstudio.technikh.com/', {textEditing: true});
    try {
        const {window} = result, document = window.document;
        await window.PlaygroundFeatures.openSamplesModal();
        assert.equal(document.querySelector('.pf-blockly-lock-note').hidden, false);
        const button = document.querySelector('.pf-sample-card-blockly button');
        assert.equal(button.textContent, 'Load JavaScript');
        button.click(); await new Promise(resolve => setImmediate(resolve));
        assert.equal(result.blocks.length, 0);
        assert.equal(window.jsEditor.value, samples.find(s => s.id === 'reach-20').js);
    } finally { result.dom.window.close(); }
});
