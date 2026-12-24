/* Small DOM bridge for programs that update the HTML preview. */
window.registerPlaygroundBlocks = function (Blockly, generator) {
    if (Blockly.Blocks.page_set_text) return;
    Blockly.defineBlocksWithJsonArray([{
        type: 'page_set_text',
        message0: 'set text of element id %1 to %2',
        args0: [
            {type: 'field_input', name: 'ID', text: 'result'},
            {type: 'input_value', name: 'TEXT'}
        ],
        previousStatement: null, nextStatement: null, colour: 160,
        tooltip: 'Update the text of an HTML element using its id.'
    }]);
    generator.forBlock.page_set_text = (block, gen) => {
        const id = JSON.stringify(block.getFieldValue('ID'));
        const text = gen.valueToCode(block, 'TEXT', 0) || "''";
        return `document.getElementById(${id}).innerText = ${text};\n`;
    };
};
