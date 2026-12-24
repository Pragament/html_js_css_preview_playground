const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let JSDOM, Blockly, generator;
try {
    ({JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom'));
    const moduleName = process.env.BLOCKLY_MODULE || 'blockly';
    Blockly = require(moduleName);
    generator = require(moduleName + '/javascript').javascriptGenerator;
} catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' || process.env.JSDOM_MODULE || process.env.BLOCKLY_MODULE) throw error;
}
const root = path.resolve(__dirname, '../..');
const options = {skip: (!JSDOM || !Blockly) && 'Install jsdom and Blockly or configure their module paths'};
const sample = JSON.parse(fs.readFileSync(path.join(root, 'samples.json'))).find(s => s.id === 'reach-20');
const clone = value => JSON.parse(JSON.stringify(value));
function setup() {
    const dom = new JSDOM(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), {url: 'https://htmlstudio.test/', runScripts: 'outside-only'});
    const window = dom.window, workspaces = [], alerts = [];
    window.requestAnimationFrame = () => 0;
    window.confirm = () => true; window.alert = text => alerts.push(text);
    for (const type of ['html', 'css', 'js']) {
        const callbacks = [], wrapper = window.document.createElement('div');
        window[type + 'Editor'] = {value: '', readOnly: false,
            setValue(value) {this.value = value; callbacks.forEach(fn => fn());}, getValue() {return this.value;},
            setOption(key, value) {this[key] = value;}, on(event, fn) {if (event === 'change') callbacks.push(fn);},
            getWrapperElement: () => wrapper, refresh() {}, focus() {}};
    }
    window.Blockly = {...Blockly, svgResize() {}, inject() {
        const workspace = new Blockly.Workspace(); workspace.zoomToFit = () => {};
        workspaces.push(workspace); return workspace;
    }};
    window.javascript = {javascriptGenerator: generator};
    window.updatePreview = () => {};
    window.toggleFile = type => window.JavaScriptModes.selectFile(type);
    for (const file of ['blockly-toolbox.js', 'blockly-page-blocks.js', 'javascript-modes.js', 'project-files.js']) {
        window.eval(fs.readFileSync(path.join(root, file), 'utf8'));
    }
    return {window, alerts, workspaces, close() {workspaces.forEach(ws => {if (!ws.disposed) ws.dispose();}); window.close();}};
}
function sampleProject() {return {schemaVersion: 1, title: 'Saved game', files: {html: sample.html, css: sample.css, js: sample.js}, blockly: clone(sample.blockly), javascriptMode: 'blockly'};}
test('JSON project round trip restores edited blocks, all source files, and editable Blockly mode', options, async () => {
    const first = setup(), second = setup();
    try {
        await first.window.ProjectFiles.restore(sampleProject());
        const ws = first.workspaces[0];
        ws.getTopBlocks(false).find(b => b.type === 'variables_set').getInputTargetBlock('VALUE').setFieldValue('2', 'NUM');
        first.window.htmlEditor.setValue('<h1>My edited game</h1>' + sample.html);
        first.window.cssEditor.setValue('body {color: purple}');
        first.window.document.getElementById('js-mode-view').click();
        first.window.toggleFile('html');
        const saved = clone(first.window.ProjectFiles.capture('My edited game'));
        assert(saved.blockly); assert.equal(saved.javascriptMode, 'blockly');
        assert(saved.files.js.includes('n = 2;'), 'capture flushes pending generation');
        const restored = await second.window.ProjectFiles.restore(saved);
        assert.equal(restored.blocksRestored, true); assert.equal(restored.warning, '');
        assert.equal(second.window.JavaScriptModes.isBlocksActive(), true);
        assert.equal(second.window.jsEditor.readOnly, true);
        for (const type of ['html', 'css', 'js']) assert.equal(second.window[type + 'Editor'].getValue(), saved.files[type]);
        assert.deepEqual(clone(second.window.ProjectFiles.capture(saved.title).blockly), saved.blockly);
        const nodes = {number: {}, result: {}};
        const game = vm.createContext({document: {getElementById: id => nodes[id]}});
        vm.runInContext(saved.files.js + '\nplay(1);', game); assert.equal(nodes.number.innerText, 3);
        second.workspaces[0].getTopBlocks(false).find(b => b.type === 'variables_set').getInputTargetBlock('VALUE').setFieldValue('4', 'NUM');
        assert(second.window.ProjectFiles.capture('Changed again').files.js.includes('n = 4;'));
    } finally {first.close(); second.close();}
});
test('text-mode projects exclude stale blocks, and the current session lock remains enforced', options, async () => {
    const first = setup(), second = setup();
    try {
        await first.window.ProjectFiles.restore(sampleProject());
        first.window.document.getElementById('js-mode-edit').click();
        first.window.jsEditor.setValue('const manual = 42;');
        const saved = clone(first.window.ProjectFiles.capture('Text project'));
        assert.equal(saved.blockly, undefined); assert.equal(saved.javascriptMode, 'edit');
        await second.window.ProjectFiles.restore(saved);
        assert.equal(second.window.jsEditor.getValue(), saved.files.js);
        assert.equal(second.window.jsEditor.readOnly, false);
        assert.equal(second.window.JavaScriptModes.isTextEditing(), true);
        const result = await second.window.ProjectFiles.restore(sampleProject());
        assert.equal(result.blocksRestored, false); assert.match(result.warning, /text editing is enabled/);
        assert.equal(second.window.jsEditor.getValue(), sample.js);
    } finally {first.close(); second.close();}
});
test('legacy projects open, invalid documents leave code intact, and bad blocks retain fallback source', options, async () => {
    const app = setup();
    try {
        const legacy = {schemaVersion: 1, title: 'Legacy', files: {html: '<h1>Old</h1>', css: '', js: 'let old = 1;'}};
        await app.window.ProjectFiles.restore(legacy);
        assert.equal(app.window.htmlEditor.getValue(), legacy.files.html);
        await assert.rejects(app.window.ProjectFiles.restore({...legacy, files: {html: 'bad'}}), /valid HTML Studio/);
        assert.equal(app.window.htmlEditor.getValue(), legacy.files.html);
        const broken = sampleProject(); broken.blockly = {blocks: {languageVersion: 0, blocks: [{type: 'unknown_block_type'}]}};
        const result = await app.window.ProjectFiles.restore(broken);
        assert.equal(result.blocksRestored, false); assert.match(result.warning, /could not be restored/);
        assert.equal(app.window.jsEditor.getValue(), sample.js);
    } finally {app.close();}
});

test('cloud save and reopen use the full project document including edited blocks', options, async () => {
    const app = setup();
    try {
        const {window} = app, saved = new Map();
        const session = {student: {name: 'Test student'}, accountKey: 'student-a'};
        window.document.getElementById('student-cloud-dialog').showModal = function () {this.open = true;};
        window.document.getElementById('student-cloud-dialog').close = function () {this.open = false;};
        window.createStudentSso = () => ({restore: async () => session, action: async (action, payload) => {
            if (action === 'list') return Array.from(saved.values(), item => ({id: item.id, title: item.document.title, updated_at: new Date().toISOString()}));
            if (action === 'save') {
                const item = {id: payload.id, version: 1, document: clone(payload.document)};
                saved.set(item.id, item); return item;
            }
            if (action === 'load') return clone(saved.get(payload.id));
            throw Error('Unexpected action ' + action);
        }});
        window.openPasswordDialog = () => {};
        window.showActivities = () => {};
        // Execute the real cloud UI with only its service imports replaced by test doubles.
        const source = fs.readFileSync(path.join(root, 'student-cloud.js'), 'utf8').replace(/^import .*?;\s*$/gm, '');
        window.eval(source);
        await new Promise(resolve => setImmediate(resolve));
        await window.ProjectFiles.restore(sampleProject());
        app.workspaces[0].getTopBlocks(false).find(b => b.type === 'variables_set').getInputTargetBlock('VALUE').setFieldValue('3', 'NUM');
        window.document.getElementById('student-cloud-title').value = 'Cloud blocks';
        await window.document.getElementById('student-cloud-save').onclick();
        await new Promise(resolve => setImmediate(resolve));
        const document = Array.from(saved.values())[0].document;
        assert(document.blockly); assert.equal(document.title, 'Cloud blocks');
        assert(document.files.js.includes('n = 3;'));
        window.htmlEditor.setValue('different'); window.jsEditor.setValue('different();');
        const button = window.document.querySelector('#student-cloud-list button');
        assert(button); await button.onclick();
        assert.equal(window.htmlEditor.getValue(), document.files.html);
        assert.equal(window.JavaScriptModes.isBlocksActive(), true);
        assert.deepEqual(clone(window.ProjectFiles.capture(document.title).blockly), document.blockly);
        await new Promise(resolve => setImmediate(resolve));
    } finally {app.close();}
});

test('local Save project downloads the workspace and Open project restores its JSON', options, async () => {
    const app = setup();
    try {
        const {window} = app;
        await window.ProjectFiles.restore(sampleProject());
        window.document.getElementById('student-cloud-title').value = 'Local blocks';
        let downloaded;
        window.URL.createObjectURL = blob => {downloaded = blob; return 'blob:test';};
        window.URL.revokeObjectURL = () => {};
        window.HTMLAnchorElement.prototype.click = function () {assert.equal(this.download, 'Local_blocks.htmlstudio.json');};
        window.ProjectFiles.download();
        const json = await new Promise(resolve => {
            const reader = new window.FileReader(); reader.onload = () => resolve(reader.result); reader.readAsText(downloaded);
        });
        assert(JSON.parse(json).blockly);
        window.jsEditor.setValue('other();');
        const input = window.document.getElementById('open-project-file');
        Object.defineProperty(input, 'files', {value: [{text: async () => json}]});
        input.dispatchEvent(new window.Event('change'));
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(window.JavaScriptModes.isBlocksActive(), true);
        assert.equal(window.document.getElementById('student-cloud-title').value, 'Local blocks');
        assert.equal(app.alerts.length, 0);
    } finally {app.close();}
});
