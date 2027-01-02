# The Third Knock

This visual edition builds on the original English competition entry. It revises the light, materials, seating and the walk into the box. See [visual changes and source prompts](docs/VISUAL-SOURCES.md). A family of stagehands leaves a mark inside the Salle Le Peletier in Paris. Revisit the night of the fire and change the plans drawn fifty-two years earlier. All essential clues remain available with the sound muted.

## Build the English visual edition

Use Node.js 22.12 or later in the 22.x line and npm. Run the following commands from this directory.

```sh
npm ci
npm test
npm run build:contest
node tools/portable.mjs output/PLAY-EN.html contest
```

Serve the contents of `dist-contest/` together on a static host, or open the standalone HTML file locally in a browser with WebGL 2. For an end-to-end check, set `THEATRE_CHROME` to a Chromium executable if necessary and run `node tools/check-hosted.mjs test-results/site dist-contest`. The check serves the game in a subdirectory and plays through the final decision.

## Controls

Use W and S to walk towards your box or back away. Drag to look around. You can also walk with the on-screen button. Pull the brass handle or click it. After the third knock, choose whether to change the plans. Test the safety curtain, review your estimate and compare two fires. Pause to inspect the building, rewind, or drag the dividing line. A prediction records your expectation and cannot change the simulation.

## Development

The standard `npm run build` command writes a development build to `dist/`. `npm run dev` starts the development server. `npm run test:journey` checks two viewport sizes after the standard build. The public competition entry always starts in English on the walk to the box.

## How it was made

Read the [research guide](docs/RESEARCH.md), [production credits](docs/CREDITS.md), [technical and creative process](docs/PROCESS.md), [initial concept](docs/FIRST-CONCEPT.md), [first brief](docs/THE-THIRD-KNOCK.en.txt), [revised brief](docs/THE-THIRD-KNOCK-v2.en.txt), [visual prompts](docs/ART.md), [Foley](docs/SOUND.md) and [English speech](docs/SOUND-EN.md). Third-party notices are in [NOTICE.txt](NOTICE.txt).
