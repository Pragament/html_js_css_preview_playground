const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function setup() {
    const nodes = {};
    function node() { return {hidden: false, disabled: false, classList: {toggle() {}},
        setAttribute() {}, addEventListener(event, fn) {this[event] = fn;}, replaceChildren() {}}; }
    for (const id of ['js-mode-toolbar', 'js-blockly', 'js-mode-status', 'js-mode-blocks', 'js-mode-view', 'js-mode-edit']) nodes[id] = node();
    let value = 'existing();', change, readOnly;
    const editor = {getValue: () => value, setValue(v) {value = v; change?.();},
        setOption(key, v) {readOnly = v;}, getWrapperElement: node, refresh() {}, focus() {},
        on(event, fn) {change = fn;}};
    let listener, disposed = false, generated = 'generated();';
    const workspace = {clearUndo() {}, zoomToFit() {}, addChangeListener(fn) {listener = fn;}, dispose() {disposed = true;}};
    const window = {jsEditor: editor, confirm: () => true, alert: message => {throw Error(message);},
        Blockly: {Blocks: {math_number: {}}, Msg: {ADD_COMMENT: 'comment'}, inject(host, options) {
            assert.equal(options.media, 'https://unpkg.com/blockly@12.3.1/media/');
            return workspace;
        }, svgResize() {}, serialization: {workspaces: {save() {return {blocks: {languageVersion: 0, blocks: []}};}, load(state, ws) {
            assert(state.blocks); assert.equal(ws, workspace);
        }}}},
        javascript: {javascriptGenerator: {workspaceToCode: () => generated}}};
    vm.runInNewContext(fs.readFileSync('blockly-toolbox.js', 'utf8'), {window});
    vm.runInNewContext(fs.readFileSync('javascript-modes.js', 'utf8'), {window,
        Blockly: window.Blockly, javascript: window.javascript,
        document: {getElementById: id => nodes[id]}, requestAnimationFrame: fn => fn()});
    return {nodes, window, editor, get readOnly() {return readOnly;}, get disposed() {return disposed;},
        generate() {listener({isUiEvent: false});}};
}
test('blocks and read-only source stay in sync; editing permanently disables blocks', async () => {
    const s = setup(); s.window.JavaScriptModes.selectFile('js');
    assert.equal(s.readOnly, true);
    await s.nodes['js-mode-blocks'].click(); s.generate();
    assert.equal(s.editor.getValue(), 'generated();');
    s.nodes['js-mode-view'].click(); assert.equal(s.nodes['js-blockly'].hidden, true);
    assert.equal(s.readOnly, true);
    await s.nodes['js-mode-blocks'].click(); assert.equal(s.nodes['js-blockly'].hidden, false);
    s.nodes['js-mode-edit'].click(); assert.equal(s.readOnly, false);
    assert.equal(s.nodes['js-mode-blocks'].disabled, true);
    await s.nodes['js-mode-blocks'].click(); assert.equal(s.nodes['js-blockly'].hidden, true);
    s.editor.setValue('manual();'); s.generate(); assert.equal(s.editor.getValue(), 'manual();');
    s.window.JavaScriptModes.selectFile('html'); s.window.JavaScriptModes.selectFile('js');
    assert.equal(s.nodes['js-mode-blocks'].disabled, true);
});
test('cancel preserves existing code; external source clears obsolete blocks', async () => {
    const s = setup(); s.window.JavaScriptModes.selectFile('js');
    s.window.confirm = () => false;
    await s.nodes['js-mode-blocks'].click(); assert.equal(s.editor.getValue(), 'existing();');
    s.nodes['js-mode-edit'].click(); assert.equal(s.readOnly, true);
    s.window.confirm = () => true; await s.nodes['js-mode-blocks'].click();
    s.editor.setValue('sample();'); assert.equal(s.disposed, true);
    assert.equal(s.nodes['js-blockly'].hidden, true); assert.equal(s.editor.getValue(), 'sample();');
});

test('Blockly sample opens without replacement confirmation and respects the text lock', async () => {
    const s = setup(); s.window.JavaScriptModes.selectFile('js');
    s.window.confirm = () => {throw Error('Sample loading should not prompt');};
    const state = {blocks: {languageVersion: 0, blocks: []}};
    assert.equal(await s.window.JavaScriptModes.loadSample(state), true);
    assert.equal(s.window.JavaScriptModes.isBlocksActive(), true);
    assert.equal(s.editor.getValue(), 'generated();');
    s.window.confirm = () => true; s.nodes['js-mode-edit'].click();
    s.editor.setValue('sample fallback');
    assert.equal(await s.window.JavaScriptModes.loadSample(state), false);
    assert.equal(s.editor.getValue(), 'sample fallback');
    assert.equal(s.readOnly, false);
});

test('project snapshots include blocks even in code view, and omit them after text editing', async () => {
    const s = setup(); s.window.JavaScriptModes.selectFile('js');
    await s.window.JavaScriptModes.loadSample({blocks: {languageVersion: 0, blocks: []}});
    s.nodes['js-mode-view'].click();
    const snapshot = s.window.JavaScriptModes.getProjectState();
    assert.equal(snapshot.javascriptMode, 'blockly'); assert(snapshot.blockly.blocks);
    s.nodes['js-mode-edit'].click();
    assert.equal(s.window.JavaScriptModes.getProjectState().javascriptMode, 'edit');
    assert.equal(s.window.JavaScriptModes.getProjectState().blockly, undefined);
});
