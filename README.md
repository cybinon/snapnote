# Snapnote

A Chrome extension for feedback in a meeting, on any site. You select an area of the page, draw on it, type a note and press Enter. Claude adds a short explanation of each shot, using your own Claude login. After the meeting everything comes out as one file.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**. Click **Load unpacked** and choose `extension/`.
2. For the Claude notes, run these once:
   ```sh
   claude auth login      # signs in the Claude CLI with your subscription
   host/install.sh        # registers the Claude host with Chrome, Chromium and Brave
   ```

To change either shortcut, go to `chrome://extensions/shortcuts`. The extension ID is fixed by `key` in the manifest. You can move the folder, or load it again, and your shots stay where they are.

## In the meeting

| | |
|---|---|
| **Alt+Shift+S** or click the icon | the view freezes; drag to select an area (a click or **Enter** takes the whole view) |
| ✎ ▭ ↗ T and the three colours | pen, box, arrow, text; **Ctrl+Z** undoes |
| type your note, **Enter** | saved; the icon shows the number of shots. **Esc** cancels |
| **Alt+Shift+V** | opens the review page (below) |

The note field keeps the typing cursor while you draw, so you can draw and type in any order.

## After

Press **Alt+Shift+V**, or right-click the icon and choose **Бүгдийг харах**. If the page is already open, it comes to the front instead of opening a second copy. Every shot is listed with your note and Claude's, and both can be edited. **✨ Claude дахин бичих** asks Claude again. **HTML татах** saves one file with the pictures inside. **PDF / хэвлэх** prints one shot per page. Untick **Claude тайлбар бичих** for meetings whose screens shouldn't leave this computer.

## Sound

On the review page, choose your microphone in the list and press **● Дуу бичих** at the start of the meeting. The first time, Chrome (and macOS) ask to allow the microphone; after that the list shows each microphone by name, and your choice is remembered. Keep the review page open in a tab while you record: closing it stops the recording. **■ Зогсоох** saves one sound file to Downloads (`.m4a` on a Mac, about 30 MB an hour). Each shot taken while recording shows how far into the file it is, as 🎙 12:40. The sound is not transcribed and never leaves the computer.

## How Claude is reached

`background.js` sends each saved shot to `host/claude-host.mjs` through Chrome's native messaging. The host runs `claude -p` with Sonnet and no tools, settings, plugins or saved session, so a note takes about 2.5 s. The answer goes into `ai:<time>`. Nothing passes through any server of ours, and there is no API key: the `claude` CLI uses your own login. To use another model, add `SNAPNOTE_MODEL=haiku` to `host/run.sh`.
