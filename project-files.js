/* A complete project carries source plus the optional editable Blockly workspace. */
(() => {
    const editors = () => ({html: window.htmlEditor, css: window.cssEditor, js: window.jsEditor});
    function capture(title = 'My project') {
        const state = window.JavaScriptModes?.getProjectState() || {};
        const files = Object.fromEntries(Object.entries(editors()).map(([type, editor]) => [type, editor.getValue()]));
        return {schemaVersion: 1, title: title || 'My project', files, ...state};
    }
    function validate(document) {
        if (!document || document.schemaVersion !== 1 || typeof document.title !== 'string' ||
            !document.files || ['html', 'css', 'js'].some(type => typeof document.files[type] !== 'string') ||
            (document.blockly !== undefined && (!document.blockly || typeof document.blockly !== 'object' || Array.isArray(document.blockly))) ||
            (document.javascriptMode !== undefined && !['blockly', 'view', 'edit'].includes(document.javascriptMode)) ||
            (document.blockly && document.javascriptMode === 'edit')) {
            throw new Error('This is not a valid HTML Studio project file.');
        }
        return document;
    }
    async function restore(document) {
        validate(document); // Validate source before replacing anything in the editors.
        const ed = editors();
        for (const type of ['html', 'css', 'js']) ed[type].setValue(document.files[type]);
        const hasBlocks = !!document.blockly;
        window.toggleFile?.(hasBlocks ? 'js' : 'html');
        let blocksRestored = false, warning = '';
        try {
            blocksRestored = !!(await window.JavaScriptModes?.restoreProject(document));
            if (hasBlocks && !blocksRestored) warning = window.JavaScriptModes?.isTextEditing()
                ? 'Opened as JavaScript because text editing is enabled in this session.'
                : 'Blockly is unavailable. The saved JavaScript is loaded.';
        } catch (_) {
            ed.js.setValue(document.files.js);
            warning = 'Blockly could not be restored. The saved JavaScript is loaded; reopen the project to retry.';
        }
        window.updatePreview?.();
        return {blocksRestored, warning};
    }
    function download() {
        try {
            const title = document.getElementById('student-cloud-title')?.value.trim() || 'My project';
            const project = capture(title);
            const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], {type: 'application/json'}));
            const link = document.createElement('a');
            link.href = url; link.download = title.replace(/[^a-z0-9_-]/gi, '_') + '.htmlstudio.json';
            document.body.append(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) { window.alert('Could not save project: ' + error.message); }
    }
    const input = document.getElementById('open-project-file');
    input?.addEventListener('change', async () => {
        const file = input.files[0];
        input.value = '';
        if (!file) return;
        try {
            const project = validate(JSON.parse(await file.text()));
            if (!window.confirm(`Open “${project.title}”? This replaces the current project, including unsaved changes.`)) return;
            const result = await restore(project);
            document.getElementById('student-cloud-title').value = project.title;
            window.dispatchEvent(new window.Event('projectopened'));
            if (result.warning) window.alert(result.warning);
        } catch (error) { window.alert('Could not open project: ' + error.message); }
    });
    window.ProjectFiles = {capture, restore, validate, download};
})();
