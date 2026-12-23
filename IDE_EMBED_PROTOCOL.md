# Embedded IDE communication protocol

This guide documents how `quiz-embed.html` communicates with its containing parent page and how to implement the same interface in another IDE. Communication uses the browser's `window.postMessage` API and works across origins.

There are two separate frames to distinguish: the parent page embeds the IDE, and the IDE may contain its own preview iframe. This protocol connects the parent page to the IDE; it does not connect to the inner preview iframe.

## Message contract

| Direction | Type | Fields | Behavior |
| --- | --- | --- | --- |
| Parent → IDE | `LEVELUP_CODE_INIT` | `code`: string; `livePreview`: optional boolean | Set initial code once, enable live preview only when `true`, and run the preview immediately. |
| Parent → IDE | `LEVELUP_CODE_REQUEST` | `requestId`: safe integer | Request the current editor contents. |
| IDE → parent | `LEVELUP_CODE_RESPONSE` | `requestId`: matching safe integer; `code`: string | Return the current code. |

Example payloads:

```js
{ type: 'LEVELUP_CODE_INIT', code: '<h1>Hello</h1>', livePreview: true }
{ type: 'LEVELUP_CODE_REQUEST', requestId: 1 }
{ type: 'LEVELUP_CODE_RESPONSE', requestId: 1, code: '<h1>Hello</h1>' }
```

Initialization is accepted only once per IDE document load. Subsequent initialization messages are ignored. Code requests can be handled before or after initialization. Editing and pressing Run do not send messages to the parent: the parent explicitly requests the latest code.

## IDE implementation

Adapt `getCode`, `setCode`, `runPreview`, and `onCodeChange` to your editor's API. Register this listener after the editor is ready. This matches the existing protocol, including a 450 ms live-preview debounce.

```js
// Implement these adapters for Monaco, CodeMirror, Ace, or another IDE:
// getCode()                  -> current source string
// setCode(code)              -> replace editor contents
// runPreview()               -> render or execute the current code
// onCodeChange(callback)     -> subscribe to editor changes

let initializedByQuiz = false;
let livePreview = false;
let previewTimer;

function run() {
  clearTimeout(previewTimer);
  runPreview();
}

onCodeChange(() => {
  if (!livePreview) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(run, 450);
});

const LEVELUP_ORIGINS = ['https://levelup.technikh.com', 'http://localhost:5600', 'http://127.0.0.1:5600'];

window.addEventListener('message', event => {
  if (
    window.parent === window ||
    event.source !== window.parent ||
    !LEVELUP_ORIGINS.includes(event.origin)
  ) return;

  const data = event.data;

  if (
    data?.type === 'LEVELUP_CODE_INIT' &&
    typeof data.code === 'string' &&
    !initializedByQuiz
  ) {
    initializedByQuiz = true;
    setCode(data.code);
    livePreview = data.livePreview === true;
    run();
    return;
  }

  if (
    data?.type !== 'LEVELUP_CODE_REQUEST' ||
    !Number.isSafeInteger(data.requestId)
  ) return;

  event.source.postMessage({
    type: 'LEVELUP_CODE_RESPONSE',
    requestId: data.requestId,
    code: getCode()
  }, event.origin);
});
```

For example, CodeMirror 5 adapters use `editor.getValue()`, `editor.setValue(code)`, and `editor.on('change', callback)`. A textarea uses `textarea.value` and an `input` listener. Keep the message payloads unchanged so the parent can work with either IDE.

## Parent page implementation

Register the handlers before assigning the iframe URL. Use a unique request ID for each request and match responses to pending requests.

```html
<iframe id="ide" title="Code editor"></iframe>
<script>
  const iframe = document.getElementById('ide');
  const embedUrl = new URL('/quiz-embed.html', location.href);
  const embedOrigin = embedUrl.origin;
  const pending = new Map();
  let nextRequestId = 0;

  iframe.addEventListener('load', () => {
    // Outstanding requests belong to the previous document.
    for (const request of pending.values()) {
      request.reject(new Error('IDE reloaded'));
    }
    pending.clear();

    iframe.contentWindow.postMessage({
      type: 'LEVELUP_CODE_INIT',
      code: '<h1>Hello</h1>',
      livePreview: true
    }, embedOrigin);
  });

  window.addEventListener('message', event => {
    if (
      event.source !== iframe.contentWindow ||
      event.origin !== embedOrigin
    ) return;

    const data = event.data;
    if (
      data?.type !== 'LEVELUP_CODE_RESPONSE' ||
      !Number.isSafeInteger(data.requestId) ||
      typeof data.code !== 'string'
    ) return;

    const request = pending.get(data.requestId);
    if (!request) return;
    pending.delete(data.requestId);
    request.resolve(data.code);
  });

  function requestCode(timeoutMs = 5000) {
    const requestId = ++nextRequestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(requestId);
        reject(new Error('IDE code request timed out'));
      }, timeoutMs);

      pending.set(requestId, {
        resolve(code) { clearTimeout(timer); resolve(code); },
        reject(error) { clearTimeout(timer); reject(error); }
      });

      iframe.contentWindow.postMessage({
        type: 'LEVELUP_CODE_REQUEST',
        requestId
      }, embedOrigin);
    });
  }

  iframe.src = embedUrl.href;

  // Call after the IDE has loaded, e.g. in a Submit button handler:
  // const code = await requestCode();
</script>
```

For a cross-origin IDE, change `embedUrl` to its full HTTPS URL. The example assumes the final iframe URL has the same origin as `embedUrl`.

## Origin checks and lifecycle

- `quiz-embed.html` accepts messages only from its immediate parent and only from LevelUp: `https://levelup.technikh.com`, or `http://localhost:5600` / `http://127.0.0.1:5600` for local development (`LEVELUP_ORIGINS` in the page). On `*.dev.technikh.com` it accepts only `https://levelup.dev.technikh.com`. Any other site can still embed the page, but it cannot set the starter code or read the student's answer. To allow another host, add its exact origin to `LEVELUP_ORIGINS`. Another IDE implementing this protocol should check `event.origin` against its own explicit allowlist the same way.
- The parent checks both the iframe window and its expected origin. Both sides send to a specific target origin rather than `'*'`.
- Serve the pages over HTTP/HTTPS. A `file:` parent, or any origin not in `LEVELUP_ORIGINS`, is rejected by the IDE's origin check. An IDE iframe sandboxed without `allow-same-origin` has an opaque origin and will not work with the parent's exact-origin checks shown here. The existing inner preview iframe uses a separate sandbox and does not affect the IDE's origin.
- The current protocol has no ready notification, initialization acknowledgment, automatic code-change event, or error response. The existing IDE registers its listener during page loading, so initialization from the parent's `load` handler works. An IDE that initializes asynchronously must register its listener before that message can arrive, or coordinate readiness through an agreed protocol extension.
- The contract carries one source string. Multi-file projects require an agreed extension on both sides, such as a new message type carrying a file map.

## Manual verification

1. Embed the IDE on an HTTP/HTTPS parent page and confirm the initialization code appears and runs.
2. Send another initialization message and confirm it does not overwrite the editor.
3. Edit the code, request it, and confirm the response contains the latest text and matching request ID.
4. Make concurrent requests and confirm each promise receives its matching response.
5. Enable live preview and confirm edits run after the debounce; disable it and confirm edits require an explicit Run action.
6. Confirm messages from sibling frames and responses with unexpected origins are ignored.
7. Confirm malformed message types, non-string code, and non-integer request IDs are ignored.
