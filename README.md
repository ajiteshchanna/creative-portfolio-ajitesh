# Ajitesh Channa — Creative Portfolio V2

Local development handoff of the latest approved visual iteration. The deployed site's source snapshot is preserved byte-for-byte under `dist/` (source commit `ada23194931eda5953e0027ef0b445ba5ce99560`). No account credentials, hosting configuration, Git metadata, or deployment secrets are included.

## Run on Windows in VS Code

1. Extract the ZIP, then open the **Ajitesh-Creative-Portfolio** folder in VS Code.
2. Open a VS Code terminal in that folder.
3. If Python is installed, run:

   ```powershell
   py -m http.server 8000 --directory dist
   ```

   If your installation uses `python` instead of `py`, substitute `python`. Alternatively use the VS Code Live Server extension to serve `dist/index.html`.
4. Open http://localhost:8000 in a browser. Stop the Python server with Ctrl+C.

This is a static HTML/CSS/JavaScript site: no npm install, framework, API keys or build command are required. Serving through localhost rather than file:// is recommended for predictable clipboard and browser behavior.

## What is where

- `dist/index.html` — original page markup, embedded CSS and JavaScript. The primary editing file.
- `dist/assets/` — locally hosted fonts, concept artwork and placeholder cover images. Includes licenses for third-party fonts and previously trialled font assets.
- `dist/assets/media/` — five placeholder covers for each portfolio category.
- `scripts/build-heading-font.py` — optional source generator for the custom geometric TTF. It requires Python and fontTools only if regenerating that font; ordinary site development does not require it.
- `CLAUDE_CODE_HANDOFF.txt` — the initial prompt for Claude Code.

## What must stay intact

Pure white (#ffffff) light and pure black (#000000) dark mode; custom geometric heading font including the subtitle; Arvo body and secondary typography; selected work rail; category tabs and cover rails with four visible on desktop where space permits; drag/touch, arrows, view-all archives, previews, focus blur, reveal transitions, interactions and synthesized Web Audio sounds. Theme and sound preferences are localStorage-backed.

## Known intentional placeholders / limits

- All current artwork thumbnails and descriptions are concept or temporary content, not verified released work.
- The AC monogram and toolkit initials are CSS/text placeholders. They may be replaced later by supplied portraits or official software icons.
- Contact is a message-preparation form: it copies content to the clipboard; it does not send email or store submissions. Connect it to a real contact destination only after Ajitesh confirms the details and behavior.
- No hosting is configured in this local export. Deployment is a separate step.
- The prior hosted site remains unchanged. This ZIP is a portable development copy, not a migration of account access or live hosting.

## Safely begin development

Paste the included handoff prompt into Claude Code while the extracted project is open. Have Claude inventory and test the existing design first, then make incremental changes only when requested. Keep the original ZIP as your recovery checkpoint.
