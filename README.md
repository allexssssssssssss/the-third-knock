# The Third Knock

[![A chandelier falling into the stalls of the Salle Le Peletier, captured in the game](cover.jpg)](https://allexssssssssssss.github.io/the-third-knock/)

**[Play in your browser](https://allexssssssssssss.github.io/the-third-knock/)**  ·  **[Watch the trailer on X](https://x.com/USAlex189560/status/2139213103778689171)**  ·  [Source](source/)  ·  [Prompts](source/docs/PROCESS.md)  ·  [Visual studies](source/docs/VISUAL-SOURCES.md)  ·  [Research](source/docs/RESEARCH.md)  ·  [Credits](source/docs/CREDITS.md)

A seventeen-year-old carpenter cuts a notch in the rail of a theatre built to be temporary. Fifty-two years later, the Paris Opéra burns. His great-grandson finds the mark by touch.

**Could a different plan have saved the theatre?** Return to 1821 with 65 coins. Test the fire curtain, decide what can wait, and watch two versions of the same night from the same seat. Stop the clock. Walk through the damage. Trace an outcome back to the first difference you can see.

## Inside the new edition

Open the box door and look across the stalls. For two short moments the same seats, balconies and curtains appear in the fire of 1873. When the chandelier falls, the curved backs of the seats catch the light and give way under the brass. The foyer changes from afternoon sun to burning drapery and the cold light of a missing roof.

The [seating plan](source/docs/DEBRET.md) distinguishes what the drawings establish from what we imagined. The [visual production notes](source/docs/VISUAL-SOURCES.md) include all 54 new image prompts and links to 21 adapted meshes. Thanks to Voyager for the production credits.

[The Third Knock on Astra Games](https://astra-games.ycombinator.com/g/the-third-knock-2p9)

## At the door

WebGL 2 is required. A desktop browser with hardware acceleration is recommended. The competition build is in English. Sound is optional.

| Action | Control |
| --- | --- |
| Reach your box | Hold **W** to walk, **S** to step back, or use the walk button. Drag to look around. |
| Enter | Pull the handle to the left, or click the door control. |
| Go straight to the decisions | Use the shortcut during the story. |
| Change the plans | Test the fire curtain with its ring. Check the remaining coins and opening date. |
| Compare outcomes | Drag the divider. Pause, rewind, change the viewpoint or inspect the finished buildings. |

## How two fires share one frame

The two runs start from the same incident. At 30 model steps per second, each stores 1,801 states including the starting state. A common camera and time index keep both sides aligned as the player moves the divider or rewinds. A separate retest changes one item while holding the remaining work constant. A forecast records a guess and never feeds back into the fire.

The visible sound trace and the sound of the staff use the same samples. The three strikes answer differently in the wooden frame, the occupied hall and the ruins. Every essential clue also has a visual form.

## Reading the evidence

This is a work of historical fiction about the Salle Le Peletier. Follow the [drawings and sources](source/docs/REFERENCES.md), [night ledger](source/docs/NIGHT.md), [room studies](source/docs/GALLERIES.md) and [site in present-day Paris](source/docs/SITE.md). The watch follows reported events. The experiment has its own compressed clock. It cannot certify a building, reconstruct exact fire conditions or predict casualties.

## Reproduce the entry

The repository root holds the static English build. The [source directory](source/) contains the TypeScript, assets, tooling, locked dependencies and tests. With Node 22.12 or a later 22.x version and npm, run the following from the repository root.

```sh
cd source
npm ci
npm test
npm run build:contest
```

The resulting site is in `source/dist-contest/`. [Build and offline instructions](source/README.md) · [First concept](source/docs/FIRST-CONCEPT.md) · [First brief](source/docs/THE-THIRD-KNOCK.en.txt) · [Revised brief](source/docs/THE-THIRD-KNOCK-v2.en.txt) · [Visual prompts](source/docs/ART.md) · [Sound prompts](source/docs/SOUND.md) · [Third-party notices](NOTICE.txt)

Created for **12 Days of Astra**. The cover is an in-game frame with the title added for presentation.
