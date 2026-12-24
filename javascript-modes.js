/* Blockly owns generated code until the user commits to text editing. */
(() => {
    const blocklyBaseUrl = 'https://unpkg.com/blockly@12.3.1/';
    const editor = window.jsEditor;
    const toolbar = document.getElementById('js-mode-toolbar');
    const host = document.getElementById('js-blockly');
    const status = document.getElementById('js-mode-status');
    const blocks = document.getElementById('js-mode-blocks');
    const view = document.getElementById('js-mode-view');
    const edit = document.getElementById('js-mode-edit');
    let sourceVersion = 0;
    let workspace, loading, writing = false, locked = false, mode = 'view', active = false;
    editor.setOption?.('readOnly', true);

    function render() {
        toolbar.hidden = !active;
        host.hidden = !active || mode !== 'blocks';
        editor.getWrapperElement().classList.toggle('hidden', !active || mode === 'blocks');
        blocks.disabled = locked || !!loading;
        blocks.setAttribute('aria-pressed', String(mode === 'blocks'));
        view.setAttribute('aria-pressed', String(mode === 'view'));
        edit.setAttribute('aria-pressed', String(mode === 'edit'));
        status.textContent = locked ? 'JavaScript editing enabled. Blockly is disabled for this page session.' :
            workspace ? 'Switch between blocks and read-only JavaScript, or choose Edit JavaScript.' :
                'Choose Blockly or edit JavaScript. Starting blocks replaces the current JavaScript.';
        requestAnimationFrame(() => {
            editor.refresh?.();
            if (workspace && !host.hidden) Blockly.svgResize(workspace);
        });
    }
    function script(file) {
        return new Promise((resolve, reject) => {
            const tag = document.createElement('script');
            tag.src = blocklyBaseUrl + file;
            tag.onload = resolve;
            tag.onerror = () => { tag.remove(); reject(new Error('Blockly could not load. Check your connection and try again.')); };
            document.head.append(tag);
        });
    }
    async function loadBlockly() {
        if (!window.Blockly) await script('blockly_compressed.js');
        if (!window.Blockly.Blocks.math_number) await script('blocks_compressed.js');
        if (!window.javascript?.javascriptGenerator) await script('javascript_compressed.js');
        if (!window.Blockly.Msg.ADD_COMMENT) await script('msg/en.js');
        window.registerPlaygroundBlocks?.(Blockly, javascript.javascriptGenerator);
    }
    async function openBlocks(state) {
        const version = sourceVersion;
        if (locked || loading) return;
        if (!workspace) {
            if (!state && editor.getValue().trim() && !window.confirm('Start a new Blockly program? This replaces the current JavaScript. Existing JavaScript cannot be converted to blocks.')) return;
            loading = loadBlockly(); render();
            try {
                await loading;
                if (locked || version !== sourceVersion) return false;
                host.hidden = false;
                workspace = Blockly.inject(host, {media: blocklyBaseUrl + 'media/', toolbox: window.createPlaygroundToolbox(), trashcan: true, scrollbars: true, zoom: {controls: true, wheel: true}});
                workspace.addChangeListener(event => {
                    if (locked || event.isUiEvent) return;
                    writing = true;
                    try {
                        const code = javascript.javascriptGenerator.workspaceToCode(workspace);
                        if (code !== editor.getValue()) editor.setValue(code);
                        if (event.recordUndo !== false && event.type !== 'finished_loading') {
                            window.dispatchEvent?.(new window.Event('projectchange'));
                        }
                    }
                    finally { writing = false; }
                });
                writing = true;
                try { if (!state) editor.setValue(''); } finally { writing = false; }
            } catch (error) {
                window.alert(error.message);
                return;
            } finally { loading = null; render(); }
        }
        if (locked) return false;
        if (state) {
            writing = true;
            try {
                Blockly.serialization.workspaces.load(state, workspace);
                editor.setValue(javascript.javascriptGenerator.workspaceToCode(workspace));
                workspace.clearUndo();
            } catch (error) {
                workspace.dispose(); workspace = null; host.replaceChildren();
                mode = 'view'; render();
                throw error;
            } finally { writing = false; }
        }
        mode = 'blocks'; render();
        if (state) requestAnimationFrame(() => workspace?.zoomToFit());
        return true;
    }
    blocks.addEventListener('click', () => openBlocks());
    view.addEventListener('click', () => {
        mode = locked ? 'edit' : 'view'; render();
    });
    function enableTextEditing() {
        locked = true; mode = 'edit'; editor.setOption?.('readOnly', false); render();
    }
    edit.addEventListener('click', () => {
        if (!locked && !window.confirm('Edit JavaScript directly? You will not be able to switch back to Blockly in this page session.')) return;
        enableTextEditing();
        window.dispatchEvent?.(new window.Event('projectchange'));
        editor.focus?.();
    });
    editor.on('change', () => {
        // Samples, uploads and saved projects supply text, not a matching block workspace.
        if (writing) return;
        sourceVersion++;
        if (locked) return;
        if (workspace) { workspace.dispose(); workspace = null; host.replaceChildren(); }
        mode = 'view'; render();
    });
    window.JavaScriptModes = {
        getProjectState() {
            if (locked) return {javascriptMode: 'edit'};
            if (!workspace) return {javascriptMode: 'view'};
            // Flush generation before capturing: Blockly change events may still be queued.
            writing = true;
            try {
                const code = javascript.javascriptGenerator.workspaceToCode(workspace);
                if (code !== editor.getValue()) editor.setValue(code);
            }
            finally { writing = false; }
            return {javascriptMode: 'blockly', blockly: Blockly.serialization.workspaces.save(workspace)};
        },
        async restoreProject(document) {
            if (document.javascriptMode === 'edit') { enableTextEditing(); return false; }
            if (!document.blockly || locked) return false;
            return this.loadSample(document.blockly);
        },
        async loadSample(state) {
            const version = sourceVersion;
            if (locked) return false;
            if (loading) await loading;
            if (version !== sourceVersion) return false;
            return openBlocks(state);
        },
        selectFile(type) { active = type === 'js'; render(); },
        isTextEditing() { return locked; },
        isBlocksActive() { return active && mode === 'blocks'; }
    };
    if (window.ResizeObserver) new ResizeObserver(() => {
        if (workspace && !host.hidden) Blockly.svgResize(workspace);
    }).observe(host);
    render();
})();
