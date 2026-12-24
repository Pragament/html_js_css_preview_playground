# Blockly features and samples

Blockly provides visual JavaScript coding in HTML Studio. Build programs with blocks, see the generated JavaScript, and run them alongside separate HTML and CSS in the live preview.

## Load a Blockly sample

1. Open **Samples** to display the **Sample Codes Library**.
2. Select **Blockly samples (4)** to show the available block-based games. Blockly samples also appear first in **All samples**.
3. Choose a card marked **Blockly · Editable blocks** and click **Load in Blockly**.
4. Edit the blocks in `script.js`. Use `index.html` and `style.css` to edit the page and its styling.

Search works with game titles, descriptions, and the word `Blockly`. **More filters** provides curriculum and source-code filters. **Clear filters** restores all samples. The library keeps your filter selections when you close and reopen it.

## Coding modes

| Mode | Behavior |
| --- | --- |
| **Blockly** | Drag, connect, and edit blocks. Changes generate JavaScript and update the preview. |
| **View JavaScript** | Inspect generated code read-only. Switch back to Blockly to continue editing blocks. |
| **Edit JavaScript** | After confirmation, edit JavaScript directly. Blockly stays disabled for the rest of the current page session. |

Choosing **Edit JavaScript** preserves the generated source. Loading another sample does not remove the editing lock. The library then shows **Load JavaScript** for Blockly samples and explains that they will open as text. Reloading the page starts a new session. Reopen a saved project to restore its modified block workspace.

Starting an empty Blockly program asks before replacing existing JavaScript. Existing JavaScript is not automatically converted into blocks. Blockly samples instead include a saved block workspace.

## Workspace features

- Drag-and-drop block editing with category toolboxes.
- Editable numbers, text, variables, function parameters, and conditions.
- JavaScript generation on program changes, shared with the existing live preview.
- Scrollbars, zoom controls, mouse-wheel zoom, and a trashcan.
- Automatic resizing and fit-to-workspace when loading a sample.
- Toolbox default input values matching the Blockly Code demo.
- Separate HTML and CSS editors for the page around the block program.

Blockly **12.3.1**, its JavaScript generator, English messages, and media load from the same pinned package on `unpkg.com`. Internet access is required when Blockly first opens.

## Built-in blocks

The toolbox follows the built-in categories in the [Blockly Code demo](https://blockly-demo.appspot.com/static/demos/code/index.html).

| Category | Available operations |
| --- | --- |
| **Logic** | If / else; comparisons; AND / OR; NOT; true / false; null; conditional value. |
| **Loops** | Repeat a number of times; while / until; count from / to / by; for each item in a list; break / continue. |
| **Math** | Numbers; arithmetic and powers; square root, absolute value and other single-number operations; trigonometry; constants; number properties; rounding; list statistics; remainder; constrain to a range; random integer; random fraction; atan2. |
| **Text** | Text values; join; append to a variable; length; empty check; find text; get a character; substring; change case; trim; print; prompt. |
| **Lists** | Create an empty list or a list with items; repeat an item; length; empty check; find an item; get or remove an item; set or insert an item; sublist; split / join; sort. |
| **Variables** | Create, get, set, and change variables. The available variable blocks update dynamically. |
| **Functions** | Define functions with or without return values; add parameters; call functions; conditional return. The available call blocks update dynamically. |

Some blocks offer several operations through a dropdown or mutator. Loop flow blocks belong inside loops, and conditional return belongs inside a function. The built-in **print** block opens an alert; use the custom Page block to display text in the HTML preview.

## Custom blocks

There is one custom block, under **Page**:

| Block | Purpose | Generated JavaScript |
| --- | --- | --- |
| **set text of element id … to …** | Update a heading, paragraph, or other HTML element by its `id`. | `document.getElementById("result").innerText = value;` |

The supplied ID must match an element in the HTML editor. The math games use this block to display the current number and win/loss feedback. Their arithmetic, comparisons, conditions, variables, and functions use built-in blocks.

## Blockly sample list

All four samples are Class 7 JavaScript strategy games. They use minimal HTML, separate CSS, and editable Blockly programs. Each has a **Restart** button, win/loss feedback, and stops accepting moves after the game ends.

| Sample | ID | Start | Moves | Win | Lose |
| --- | --- | --- | --- | --- | --- |
| [Math Game – Reach 20](https://htmlstudio.technikh.com/?sample=reach-20) | `reach-20` | 0 | +1, +3, ×2 | Reach exactly 20. | Go above 20. |
| [Math Game – Count Down to Zero](https://htmlstudio.technikh.com/?sample=countdown-zero) | `countdown-zero` | 12 | −1, −3 | Reach exactly 0. | Go below 0. |
| [Math Game – Make 24](https://htmlstudio.technikh.com/?sample=make-24) | `make-24` | 1 | +2, ×2 | Reach exactly 24. | Go above 24. |
| [Math Game – Balance Zero](https://htmlstudio.technikh.com/?sample=balance-zero) | `balance-zero` | 5 | +2, −3 | Reach exactly 0. | Go below 0 or above 10. |

These games teach numerical planning, arithmetic, variables, functions, comparisons, and conditions. Balance Zero also uses AND / OR to check its bounds. The game programs do not require loops, arrays, random numbers, timers, animation, or canvas.

## Load samples by URL

Add `?sample=<sample-id>` to the playground address, or `&sample=<sample-id>` if it already has query parameters. For example:

```text
https://htmlstudio.technikh.com/?sample=make-24
http://localhost:5000/?sample=balance-zero
```

A sample link loads the current catalog entry, selects its main editor, restores its Blockly workspace when available, and suppresses the automatic quiz popup. Unknown IDs show **Sample not found**. If the URL also contains a shared `#code=…` snapshot, that snapshot takes precedence.

## Saving and sharing

**Save to cloud** stores the HTML, CSS, JavaScript, and editable Blockly workspace together. Reopening the cloud project restores the edited blocks and opens Blockly, unless text editing has already been enabled in the current page session.

For a local copy, choose **Files → Save project**. This downloads a `.htmlstudio.json` file containing all source files and the workspace. Use **Files → Open project** to reopen it. Project saving includes blocks even when you are viewing generated JavaScript or editing HTML/CSS. The latest block changes are generated before saving.

After choosing **Edit JavaScript**, project saves store text-editing mode and omit the obsolete block workspace. Reopening that project enables direct JavaScript editing. Older projects without Blockly data still open as source. If Blockly cannot load or a workspace is invalid, the saved JavaScript remains available and a message explains the fallback.

Individual-file **Save** and shared `#code=…` snapshots still contain source only. Loading source without a workspace clears previous blocks. Catalog sample links restore the original sample blocks, not your edits. Use a complete project save to retain changes to the blocks.

## Implementation files

| File | Responsibility |
| --- | --- |
| [samples.json](samples.json) | Sample metadata, HTML, CSS, JavaScript fallback, and serialized `blockly` workspaces. |
| [blockly-toolbox.js](blockly-toolbox.js) | Built-in categories, default inputs, and the Page category. |
| [blockly-page-blocks.js](blockly-page-blocks.js) | Custom Page block definition and JavaScript generator. |
| [project-files.js](project-files.js) | Capture and validate complete project documents, restore blocks and source, and download/open local project files. |
| [student-cloud.js](student-cloud.js) | Save and reopen the complete document through the student cloud. |
| [javascript-modes.js](javascript-modes.js) | Blockly loading, workspace restoration, code generation, mode switching, and the one-way text-editing lock. |
| [playground-features.js](playground-features.js) | Catalog loading, library filters and cards, sample selection, and URL sample loading. |
| [index.html](index.html) | JavaScript mode controls, workspace container, and sample library markup. |
| [playground-features.css](playground-features.css) | Editor/workspace layout and sample library presentation. |

A sample opens in Blockly when its catalog entry includes a serialized workspace in `blockly`. The loader calls `JavaScriptModes.loadSample(sample.blockly)`, which restores it with `Blockly.serialization.workspaces.load(...)` and generates source with `javascriptGenerator.workspaceToCode(...)`. Samples without this field load as source code.
