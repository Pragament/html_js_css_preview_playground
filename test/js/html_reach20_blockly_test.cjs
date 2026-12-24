// BLOCKLY_MODULE can point to a locally installed Blockly package directory.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let Blockly, generator;
try {
    const moduleName = process.env.BLOCKLY_MODULE || 'blockly';
    Blockly = require(moduleName);
    generator = require(moduleName + '/javascript').javascriptGenerator;
} catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' || process.env.BLOCKLY_MODULE) throw error;
}
test('Reach 20 saved blocks generate a playable strategy game', {skip: !Blockly && 'Install Blockly or set BLOCKLY_MODULE'}, () => {
    const root = path.resolve(__dirname, '../..');
    const context = {window: {}};
    vm.runInNewContext(fs.readFileSync(path.join(root, 'blockly-page-blocks.js'), 'utf8'), context);
    context.window.registerPlaygroundBlocks(Blockly, generator);
    const sample = JSON.parse(fs.readFileSync(path.join(root, 'samples.json'))).find(s => s.id === 'reach-20');
    const workspace = new Blockly.Workspace();
    try {
        Blockly.serialization.workspaces.load(sample.blockly, workspace);
        const code = generator.workspaceToCode(workspace);
        assert(workspace.getAllBlocks(false).length > 30, 'Game uses editable logic, not a raw code block');
        const elements = {number: {innerText: 0}, result: {innerText: ''}};
        const game = vm.createContext({document: {getElementById: id => elements[id]}});
        vm.runInContext(code, game);
        const run = code => vm.runInContext(code, game);
        run('play(0)'); assert.equal(elements.number.innerText, 0);
        run('play(3); play(0); play(3); play(0); play(1); play(1)');
        assert.equal(elements.number.innerText, 20); assert.equal(elements.result.innerText, 'You Win!');
        run('play(3)'); assert.equal(elements.number.innerText, 20);
        run('restart(); play(3); play(0); play(0); play(0)');
        assert.equal(elements.number.innerText, 24); assert.equal(elements.result.innerText, 'You Lose!');
        run('play(1)'); assert.equal(elements.number.innerText, 24);
        run('restart()'); assert.equal(elements.number.innerText, 0); assert.equal(elements.result.innerText, '');
    } finally { workspace.dispose(); }
});

test('all toolbox entries load and generate JavaScript with the pinned Blockly version', {skip: !Blockly && 'Install Blockly or set BLOCKLY_MODULE'}, () => {
    const root = path.resolve(__dirname, '../..');
    const context = {window: {}};
    vm.runInNewContext(fs.readFileSync(path.join(root, 'blockly-toolbox.js'), 'utf8'), context);
    vm.runInNewContext(fs.readFileSync(path.join(root, 'blockly-page-blocks.js'), 'utf8'), context);
    context.window.registerPlaygroundBlocks(Blockly, generator);
    const toolbox = context.window.createPlaygroundToolbox();
    const categories = toolbox.contents.filter(item => item.kind === 'category');
    assert.deepEqual(Array.from(categories, item => item.name), ['Logic', 'Loops', 'Math', 'Text', 'Lists', 'Page', 'Variables', 'Functions']);
    for (const category of categories) {
        for (const entry of category.contents || []) {
            const workspace = new Blockly.Workspace();
            try {
                const {kind, ...state} = entry;
                const block = Blockly.serialization.blocks.append(state, workspace);
                assert.equal(block.type, entry.type);
                assert.doesNotThrow(() => generator.workspaceToCode(workspace), entry.type);
                // Default shadow values must connect to a real input, rather than be discarded.
                for (const name of Object.keys(entry.inputs || {})) {
                    assert(block.getInputTargetBlock(name), `${entry.type}.${name}`);
                }
            } finally { workspace.dispose(); }
        }
    }
});
