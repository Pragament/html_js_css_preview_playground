# HTML Studio user guide

Create a webpage from AI-generated HTML, save it to your school cloud, and share a preview.

![Animated HTML Studio walkthrough with large, high-contrast subtitles](docs/media/html-studio-user-guide.gif)

[Open or download the GIF visual guide](docs/media/html-studio-user-guide.gif). This walkthrough uses real screenshots from the hosted HTML Studio app and a demo project.

## 1. Open HTML Studio and sign in

1. Open [HTML Studio](https://htmlstudio.technikh.com).
2. Click **Student sign in** in the toolbar.
3. Enter your **School PIN**, **Admission number**, and **Registered phone number**. Ask your teacher for the school PIN or help with your registered details.
4. Click **Sign in**. Your cloud library opens, and the toolbar button changes to **My cloud**.
5. Click **Close** to return to the editor.

The school PIN is remembered on this device. You can use **Show** to check a masked field. You can also write code without signing in, but signing in and an internet connection are required for cloud saving.

## 2. Create a new file

1. Use the **Simple editor** for a single HTML page. If you are in Advanced mode, click **Switch to Simple**.
2. Click **＋ New** in the **Files** toolbar group.
3. If the editor already contains code, a **Save before creating a new file** dialog opens. Enter a filename such as `previous-page.html` and click **Save & New** to keep that code locally and start a blank file. **Cancel** keeps the current file open.

The Files **Save** button and **Saved files** list use this browser's local storage. Use **My cloud** for projects you want to reopen on another device.

## 3. Copy and paste AI-generated HTML

1. Ask your AI assistant for one complete HTML page. For example:

   > Create a short HTML page explaining factors of 12. Use only HTML and inline CSS, with no JavaScript. Return one complete HTML document.

2. Copy the HTML code from the AI response. Copy only the code, without explanatory text or the opening and closing Markdown code fences.
3. Click inside the HTML editor and paste using **Ctrl+V** on Windows/Linux or **Command+V** on Mac.
4. Check the live preview, which updates as you edit. If the AI response includes CSS inside `<style>` or JavaScript inside `<script>`, keep those parts in the complete HTML document. If it gives separate CSS or JavaScript files, ask for a single HTML document or use **Switch to Advanced** to paste each part into its matching editor.

## 4. Save the project in the cloud

1. Click **My cloud**.
2. Enter a clear **Project name**, such as `Factors of 12`.
3. Click **Save as new copy** when creating a separate project. This is especially useful if you previously opened another cloud project.
4. Wait for the confirmation: **Saved “Factors of 12” to your cloud (version …).** The project appears under **Your cloud projects**.
5. Click **Close** to keep working.

To update the cloud project you last saved or opened, click **My cloud → Save to cloud**. If no cloud project is linked yet, **Save to cloud** creates one. Changing the project name alone does not create a separate copy; use **Save as new copy** for that.

Cloud saving is manual. Save again after editing, and wait for the success message before leaving the page.

## 5. View and reopen previously saved projects

1. Open HTML Studio and sign in if needed.
2. Click **My cloud**.
3. Look under **Your cloud projects** for project names and their last-updated dates. Click **Refresh** if needed.
4. Click **Open** beside a project, or **Reopen** beside the currently linked project. Its code loads into the editors.
5. Click **Close** to view or edit it. Use **My cloud → Save to cloud** to save your changes back to that project.

Opening a project replaces the code in the editors. Save any work you want to keep first. If an unsaved-changes warning appears, cancel and save before continuing.

## 6. Share a project preview URL

1. Open the project you want to share and check its preview. Save your latest changes to the cloud.
2. Close the cloud library and click **Share & QR** in the toolbar.
3. Select **Cloud Web** under **Choose Target Network** for sharing beyond your local Wi-Fi. When using the hosted HTML Studio website, the generated link uses the website you have open.
4. Select **Live Output Only (Recommended)** to make the link open the rendered webpage.
5. Click **Copy Link**. Paste the complete link into your message or assignment submission.
6. Click **Open** in the sharing dialog to test the preview in a new tab. Click **Done** when finished.

The preview URL contains a snapshot of the HTML, CSS, and JavaScript currently in the editors. It does not automatically update when you edit or save the cloud project. After making changes, open **Share & QR** again and copy a fresh link. Anyone with the link can view the shared code's output; include only content you intend to share.

You can also share the project QR code. Keep the full-project QR mode: **Simple URL QR** shares only the app's address and does not carry your project code. If the project is too large for a QR code, use **Copy Link**.

## If something does not work

- **Sign-in details do not match:** Check your school PIN, admission number, and registered phone number with your teacher.
- **You are asked to sign in again in a new tab or another app:** Some schools do not use the shared sign-in. Then each app and each browser tab needs its own sign-in. Your saved projects are the same.
- **Cloud is starting up or unavailable:** Keep the editor open and try again shortly. You can use **Files → Save** to keep a local copy while waiting.
- **There is a newer cloud copy:** Use **Save as new copy** to preserve your current work separately, or open the newer cloud copy if you want that version.
- **A shared link opens the editor instead of the preview:** Select **Live Output Only (Recommended)** and copy the link again.

On a shared computer, finish by opening **My cloud → Sign out**.


### JavaScript: blocks or text

Open `script.js` and choose **Blockly** to build a program with blocks, or **Edit JavaScript** to write code. Starting a new Blockly program asks before replacing existing JavaScript; existing text is not converted into blocks. Blockly loads from the internet when first opened.

While using blocks, **View JavaScript** shows the generated code read-only. You can return to **Blockly** at any time. Choosing **Edit JavaScript** asks for confirmation, preserves the generated code, and disables Blockly for the rest of the current page session. Reloading starts a new session.

Loading a sample, uploaded file, or saved project replaces the source and clears any previous block workspace. Samples with a built-in Blockly workspace, such as **Math Game – Reach 20**, then open their editable blocks automatically. If text editing has already been enabled, Blockly stays disabled. Complete project saves preserve HTML, CSS, JavaScript, and the Blockly workspace. Use **Save to cloud** or **Files → Save project**, then reopen the cloud project or use **Files → Open project** to restore editable blocks. Individual-file saves and shared code snapshots preserve source only. Projects saved after choosing **Edit JavaScript** reopen in text-editing mode.


### Open a sample from a URL

Add `?sample=<sample-id>` to the playground URL. For example, [Reach 20](https://htmlstudio.technikh.com/?sample=reach-20) opens the game with its Blockly workspace, and [Multiplication Quiz](https://htmlstudio.technikh.com/?sample=multiplication-details) opens the HTML sample. IDs come from `samples.json`. Use `&sample=<sample-id>` when the URL already has query parameters.

Sample links load the current catalog version and suppress the automatic quiz popup. Unknown IDs show a “Sample not found” message. If a URL also contains a shared `#code=…` snapshot, the snapshot takes precedence.


### Minimal Blockly math games

These strategy games open in Blockly with separate HTML and CSS tabs. Change the blocks to experiment with their rules. Each game includes Restart and stops accepting moves after a win or loss.

| Sample | Rules | URL parameter |
| --- | --- | --- |
| Count Down to Zero | Start at 12; subtract 1 or 3; reach 0 without going below it. | `?sample=countdown-zero` |
| Make 24 | Start at 1; add 2 or double; reach 24 without going above it. | `?sample=make-24` |
| Balance Zero | Start at 5; add 2 or subtract 3; reach 0 while staying between 0 and 10. | `?sample=balance-zero` |


### Save and reopen a complete local project

Choose **Files → Save project** to download a `.htmlstudio.json` file containing HTML, CSS, JavaScript, and any editable Blockly workspace. Choose **Files → Open project**, select the JSON file, and confirm replacement of the current project. The edited blocks reopen in Blockly unless direct JavaScript editing has already been enabled in the current page session. This also works when the project was saved while viewing code or editing HTML/CSS.

**My cloud → Save to cloud** uses the same complete project format. Reopening a cloud project restores the workspace. If Blockly is unavailable or its data cannot be restored, the saved JavaScript remains loaded and the app explains the fallback; reopen the original saved project to retry.
