// Optional student sign-in and cloud library for HTML Studio.
// Guest mode is unchanged: local saving never depends on this file, and every
// failure here leaves the editors and local files untouched.
import {createStudentSso} from './student-sso.js';
import {openPasswordDialog} from './student-password.js';

// No build step, so the API is chosen from the page address. Use "localhost"
// (not 127.0.0.1) locally: the backend allows exact origins only.
// The dev site (htmlstudio.dev.technikh.com) uses the dev server; every other address uses the live one.
const SSO_URL = location.hostname === 'localhost' ? 'http://localhost:3001'
    : location.hostname.endsWith('.dev.technikh.com') ? 'https://sso.dev.technikh.com'
    : 'https://sso.technikh.com';
const server = new URL(SSO_URL).origin;
let sso = null;
try { sso = createStudentSso({baseUrl: SSO_URL, appId: 'htmlstudio'}); } catch (_) { /* cloud stays unavailable */ }

let session = null;      // {student:{name}, accountKey, ...} or null in guest mode
let cloudLink = null;    // {server, accountKey, id, version, title} of the open cloud project
let revision = 0;
let dirty = false;       // editors changed since the last cloud open/save
let busy = false;

// The school PIN chooses the student's school. The shared sign-in is used only if its PIN record turns it on;
// otherwise student-sso.js signs in directly to the school's Supabase, for this browser tab only.
// It identifies the school, not the student, so it is remembered on this device
// after a successful sign-in (like the Ledger). The preview iframe is sandboxed
// with its own opaque origin, so student code cannot read it.
const PIN_KEY = 'htmlstudio-school-pin';
function storedPin() { try { return localStorage.getItem(PIN_KEY) || ''; } catch (_) { return ''; } }
function rememberPin(pin) { try { localStorage.setItem(PIN_KEY, pin); } catch (_) { /* this visit only */ } }
function forgetPin() { try { localStorage.removeItem(PIN_KEY); } catch (_) { /* nothing stored */ } }

const $ = id => document.getElementById(id);
const editors = () => ({html: window.htmlEditor, css: window.cssEditor, js: window.jsEditor});

// Friendly wording by error code; the backend's own texts mention presentations. Codes without a case, such as
// SERVICE_UNAVAILABLE, use the text from student-sso.js, which knows if the shared server or the school did not answer.
function messageFor(error) {
    switch (error && error.code) {
        case 'PIN_REQUIRED': return 'Enter your school PIN.';
        case 'SCHOOL_PIN_REJECTED': return 'That school PIN did not work. Check it with your teacher.';
        case 'PIN_SERVICE_UNAVAILABLE': return 'The school PIN service is waking up. Try again in a minute. Your code is safe here.';
        case 'TOO_MANY_ATTEMPTS': return 'Too many tries. Wait 15 minutes and try again.';
        case 'SIGN_IN_REQUIRED': return 'Your student sign-in has ended. Sign in again. Your code is still here.';
        case 'NOT_FOUND': return 'That project is no longer in your cloud.';
        case 'INVALID_DOCUMENT': return 'This project could not be saved. It may be larger than 2 MB.';
        case 'APP_NOT_CONFIGURED': return 'Cloud saving for HTML Studio is not set up yet. Your code is safe on this device.';
        case 'ORIGIN_DENIED': return 'This copy of HTML Studio is not allowed to use student sign-in.';
        default: return (error && error.message) || 'Something went wrong. Your code is safe on this device.';
    }
}

function setSession(next) {
    session = next;
    if (!session) cloudLink = null;
    const button = $('student-button');
    if (button) {
        button.textContent = session ? '☁️ My cloud' : '🎓 Student sign in';
        const school = session && session.school ? ` (${session.school.name})` : '';
        button.title = session ? `Signed in as ${session.student.name}${school}` : 'Sign in with your admission number to save to the cloud';
    }
    // Only schools with class PINs and passwords report mustSetPassword.
    if ($('student-cloud-password')) $('student-cloud-password').hidden = !session?.mustSetPassword;
    if (!session && $('student-cloud-dialog')?.open) $('student-cloud-dialog').close();
}

function handleAuthLoss(error) {
    if (error && error.status === 401) { setSession(null); return true; }
    return false;
}

// ---------- Sign in ----------
function openSignIn() {
    $('student-signin-error').textContent = '';
    $('student-signin-form').reset();
    setVisible('student-phone', false);
    setVisible('student-pin', false);
    setVisible('student-password', false);
    showMethod();
    const pin = storedPin();
    $('student-pin').value = pin;
    $('student-pin-forget').hidden = !pin;
    $('student-signin-dialog').showModal();
    $(pin ? 'student-admission' : 'student-pin').focus();
}

const signInMethod = () => document.querySelector('input[name="student-method"]:checked')?.value || 'class_pin';
function showMethod() {
    const password = signInMethod() === 'password';
    $('student-password-fields').hidden = !password;
    $('student-class-pin-fields').hidden = password;
}
// Never keep the phone number, class PIN or password around.
function clearSecrets() { for (const field of ['student-phone', 'student-class-pin', 'student-password']) $(field).value = ''; }

function setPassword() {
    if (!sso) { $('student-signin-error').textContent = messageFor({code: 'APP_NOT_CONFIGURED'}); return; }
    const signinOpen = $('student-signin-dialog').open;
    openPasswordDialog({
        sso, pin: (signinOpen && $('student-pin').value.trim()) || storedPin(),
        admission: signinOpen ? $('student-admission').value.trim() : '',
        onSignedIn(next, pin) {
            setSession(next);
            rememberPin(pin);
            if ($('student-signin-dialog').open) closeSignIn();
            if (!$('student-cloud-dialog').open) openLibrary();
        },
    });
}

function closeSignIn() {
    clearSecrets();
    $('student-signin-dialog').close();
}

// Show/hide for the masked fields.
function setVisible(field, visible) {
    $(field).type = visible ? 'text' : 'password';
    $(`${field}-toggle`).textContent = visible ? 'Hide' : 'Show';
    $(`${field}-toggle`).setAttribute('aria-pressed', String(visible));
}

async function submitSignIn(event) {
    event.preventDefault();
    if (busy) return;
    const admission = $('student-admission').value.trim();
    const phone = $('student-phone').value.trim();
    const pin = $('student-pin').value.trim();
    const password = $('student-password').value;
    const byPassword = signInMethod() === 'password';
    const error = $('student-signin-error');
    if (!pin) { error.textContent = messageFor({code: 'PIN_REQUIRED'}); $('student-pin').focus(); return; }
    if (!admission || !(byPassword ? password : phone)) {
        error.textContent = byPassword ? 'Enter your admission number and password.' : 'Enter your admission number and phone number.';
        return;
    }
    if (!sso) { error.textContent = messageFor({code: 'APP_NOT_CONFIGURED'}); return; }
    busy = true;
    $('student-signin-submit').disabled = true;
    $('student-signin-submit').textContent = 'Signing in…';
    try {
        setSession(byPassword ? await sso.loginWithPassword({admission, password, pin})
            : await sso.loginWithClassPin({admission, phone, classPin: $('student-class-pin').value.trim(), pin}));
        rememberPin(pin);
        closeSignIn();
        openLibrary();
    } catch (e) {
        error.textContent = messageFor(e);
        // A remembered PIN that no longer works is forgotten, so the next try starts clean.
        if (e && e.code === 'SCHOOL_PIN_REJECTED') {
            if (pin === storedPin()) forgetPin();
            $('student-pin-forget').hidden = !storedPin();
            $('student-pin').focus();
        }
    } finally {
        clearSecrets();
        busy = false;
        $('student-signin-submit').disabled = false;
        $('student-signin-submit').textContent = 'Sign in';
    }
}

// ---------- Cloud library ----------
function status(text, actions = []) {
    const box = $('student-cloud-status');
    box.replaceChildren(document.createTextNode(text));
    actions.forEach(([label, onClick]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.onclick = onClick;
        box.append(' ', b);
    });
}

function openLibrary() {
    if (!session) return openSignIn();
    $('student-cloud-name').textContent = session.student.name;
    $('student-cloud-title').value = cloudLink?.title || $('student-cloud-title').value || 'My project';
    status(cloudLink ? `Open cloud project: ${cloudLink.title} (version ${cloudLink.version}).` : 'This code is not in your cloud yet.');
    if (!$('student-cloud-dialog').open) $('student-cloud-dialog').showModal();
    refreshList();
}

async function refreshList() {
    const list = $('student-cloud-list');
    list.replaceChildren(Object.assign(document.createElement('li'), {textContent: 'Loading…'}));
    try {
        const items = await sso.action('list');
        list.replaceChildren();
        if (!Array.isArray(items) || !items.length) {
            list.append(Object.assign(document.createElement('li'), {textContent: 'No cloud projects yet. Use “Save to cloud”.'}));
            return;
        }
        for (const item of items) {
            const li = document.createElement('li');
            const label = document.createElement('span');
            label.textContent = `${item.title} · ${new Date(item.updated_at).toLocaleString()}`;
            const open = document.createElement('button');
            open.type = 'button';
            open.textContent = cloudLink?.id === item.id ? 'Reopen' : 'Open';
            open.setAttribute('aria-label', `Open ${item.title}`);
            open.onclick = () => openProject(item.id);
            li.append(label, open);
            list.append(li);
        }
    } catch (e) {
        if (handleAuthLoss(e)) return;
        list.replaceChildren(Object.assign(document.createElement('li'), {textContent: messageFor(e)}));
    }
}

function currentDocument(title) {
    return window.ProjectFiles.capture(title);
}

async function save(asNew) {
    if (!session || busy) return;
    const title = $('student-cloud-title').value.trim() || 'My project';
    // Reuse the open project only if it belongs to this server and this student.
    const own = !asNew && cloudLink && cloudLink.server === server && cloudLink.accountKey === session.accountKey;
    const id = own ? cloudLink.id : crypto.randomUUID();
    busy = true;
    status('Saving…');
    try {
        const document = currentDocument(title);
        const savedRevision = revision;
        const saved = await sso.action('save', {id, expected_version: own ? cloudLink.version : null, document});
        cloudLink = {server, accountKey: session.accountKey, id: saved.id, version: saved.version, title};
        dirty = revision !== savedRevision;
        status(`Saved “${title}” to your cloud (version ${saved.version}).`);
        refreshList();
    } catch (e) {
        if (handleAuthLoss(e)) return;
        if (e.status === 409) {
            status('There is a newer cloud copy of this project.', [
                ['Open the newer cloud copy', () => openProject(cloudLink.id, true)],
                ['Save as new copy', () => save(true)],
            ]);
        } else status(messageFor(e));
    } finally { busy = false; }
}

async function openProject(id, force = false) {
    if (!session || busy) return;
    if (dirty && !force && !confirm('Opening this project replaces the code in the editors. Unsaved changes will be lost. Continue?\n\nTip: Cancel, then use “Save to cloud” or the Files “Save project” button first.')) return;
    busy = true;
    status('Opening…');
    try {
        const loaded = await sso.action('load', {id});
        const result = await window.ProjectFiles.restore(loaded.document);
        cloudLink = {server, accountKey: session.accountKey, id: loaded.id, version: loaded.version, title: loaded.document.title};
        dirty = false;
        $('student-cloud-title').value = cloudLink.title;
        status(`Opened “${cloudLink.title}” (version ${cloudLink.version}). ${result.warning}`.trim());
        refreshList();
    } catch (e) {
        if (handleAuthLoss(e)) return;
        status(messageFor(e));
    } finally { busy = false; }
}

async function signOut() {
    try { await sso.logout(); } catch (_) { /* session is cleared locally either way */ }
    setSession(null);
}

// ---------- Startup ----------
async function restore() {
    if (!sso) return;
    try { setSession(await sso.restore()); }
    catch (e) { if (e.status === 401) setSession(null); /* offline or backend down: stay as-is, guest mode unaffected */ }
}

function init() {
    $('student-button').onclick = () => (session ? openLibrary() : openSignIn());
    $('student-signin-form').onsubmit = submitSignIn;
    $('student-signin-cancel').onclick = closeSignIn;
    $('student-signin-dialog').addEventListener('close', clearSecrets);
    document.querySelectorAll('input[name="student-method"]').forEach(radio => { radio.onchange = showMethod; });
    $('student-set-password').onclick = setPassword;
    $('student-cloud-set-password').onclick = setPassword;
    $('student-password-toggle').onclick = () => setVisible('student-password', $('student-password').type === 'password');
    $('student-phone-toggle').onclick = () => setVisible('student-phone', $('student-phone').type === 'password');
    $('student-pin-toggle').onclick = () => setVisible('student-pin', $('student-pin').type === 'password');
    $('student-pin-forget').onclick = () => {
        forgetPin();
        $('student-pin').value = '';
        $('student-pin-forget').hidden = true;
        $('student-pin').focus();
    };
    $('student-cloud-save').onclick = () => save(false);
    $('student-cloud-save-copy').onclick = () => save(true);
    $('student-cloud-refresh').onclick = refreshList;
    $('student-cloud-signout').onclick = signOut;
    $('student-cloud-close').onclick = () => $('student-cloud-dialog').close();
    Object.values(editors()).forEach(editor => editor && editor.on('change', () => { revision++; dirty = true; }));
    window.addEventListener('projectchange', () => { revision++; dirty = true; });
    window.addEventListener('projectopened', () => { cloudLink = null; dirty = true; });
    restore();
    // A sign-out in Slide Studio or Sheet Studio shows up here when the tab regains focus.
    window.addEventListener('focus', restore);
}

init();

import {showActivities} from './studio-activities.js';
$('assigned-activities').onclick = () => showActivities({
    api: createStudentSso({baseUrl: SSO_URL, appId:'levelup'}), studio:'html',
    async openTemplate(blob,title) {
        if (!confirm('Replace the code currently open with the activity template?')) return;
        const ed=editors();
        ed.html.setValue(await blob.text()); ed.css.setValue(''); ed.js.setValue('');
        cloudLink=null; dirty=true; $('student-cloud-title').value=title;
    },
    currentFile: () => new Blob([JSON.stringify(currentDocument($('student-cloud-title').value))],{type:'application/json'}),
});
