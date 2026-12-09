# System Audio AI Assistant

Windows desktop app (Electron + React + TypeScript + SQLite) that captures **only system playback audio**
(WASAPI loopback), transcribes it live, summarizes it, and lets you ask Claude questions about it.

## Privacy & safety design
- **Playback only.** Main process answers `getDisplayMedia` with `audio: 'loopback'` (WASAPI loopback of the default output device). The code never requests a microphone stream; the `media` permission is denied; a unit test greps the source for mic APIs; the self-test proves `getUserMedia({audio})` is rejected.
- **User-controlled, visible.** Capture only starts when you click *Start capture* (after ticking a consent box). The main process refuses the capture request unless that click armed it. While recording: red banner + timer + level meter, window title `● RECORDING`, and a red taskbar overlay icon. Capture stops on Stop, app quit, or if the audio track ends.
- **Credentials.** API keys are encrypted with Windows DPAPI (`safeStorage`), stored in the app's user-data folder, and never sent to the renderer.
- **No assessments.** First-run notice, per-session consent checkbox, and a Claude system prompt that declines live interview/exam help.
- **Data.** Transcripts live in a local SQLite file (`%APPDATA%\system-audio-ai-assistant\sessions.db`). Transcript text goes to Deepgram and Anthropic using *your* keys.
- Note: Chromium requires a video track in `getDisplayMedia`; it is stopped and discarded immediately — no screen content is read.

## Requirements
Windows 10/11 x64, Node.js 22+ (developed on 24), a Deepgram API key (speech-to-text) and an Anthropic API key (Claude).

## Install & run (development)
```
npm install
npm run dev
```
Then open **Settings**, paste both API keys, go to **Live capture**, play audio, tick the consent box, **Start capture**.

> If Electron prints `Cannot read properties of undefined (reading 'setPath')`, your shell has `ELECTRON_RUN_AS_NODE` set (VS Code terminals can). Run `set ELECTRON_RUN_AS_NODE=` (cmd) / `Remove-Item Env:ELECTRON_RUN_AS_NODE` (PowerShell) first.

## Build the Windows installer
```
npm run icon     # optional, regenerates build/icon.ico
npm run dist     # -> dist\System Audio AI Assistant Setup 0.1.0.exe
```
The installer is unsigned, so Windows SmartScreen will warn ("More info" → "Run anyway"). Sign with your own certificate for distribution.

To rebuild from scratch (PowerShell), delete the old `dist` folder first:
```powershell
Remove-Item -Recurse -Force dist
npm run dist
```
If `Remove-Item` fails, the app is still running and has the files locked. Close it and try again.

## Tests
```
npm test                      # unit tests: SQLite/FTS, STT client vs mock server, context building, privacy checks
npm run typecheck
```
Real-audio capture test (needs speakers/headphones and something playing — e.g. a YouTube video):
```
npm run build
electron . --capture-selftest=8 --selftest-out=result.json
```
It prints `SELFTEST_RESULT {...}`: `ok`, `micBlocked` (must be true), `trackLabel`, `rmsPeak`, `nonSilentFrac`. Silence gives 0; playing audio gives >0.

## Manual end-to-end check
1. Settings → save keys. 2. Open https://www.youtube.com/watch?v=jNQXAC9IVRw. 3. Live capture → consent → Start. Lines appear with timestamps. 4. Stop → Library → Summary → Generate; Ask Claude tab → ask a question (answer streams). 5. Search tab → search a word.

## Layout
`src/main` (Electron main: capture permission handling, SQLite `db.ts`, Deepgram `stt.ts`, Claude `claude.ts`, DPAPI `secrets.ts`) · `src/preload` · `src/renderer` (React dashboard, `capture.ts` loopback + AudioWorklet) · `tests`.
