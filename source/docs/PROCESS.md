# From the drawing to the third knock

The original second brief survives in [Russian](THE-THIRD-KNOCK-v2.ru.txt) and [English](THE-THIRD-KNOCK-v2.en.txt) versions. These are the starting instructions for a collaboration with repeated revisions. They contain ideas that changed during development. The [sound notes](SOUND.md) cover the original Foley and French speech. The [English prompter](SOUND-EN.md) uses the same fictional voice. See the [credits](../README.md#how-it-was-made) for the division of work.

## What the player does

Start on opening night with a ticket to the first tier. Walk to the door of the box and open it. A glimpse of the fire gives way to the construction of the theatre. Follow the carpenter’s mark through the family or skip to the choice. After the third knock, decide whether to change the plans. Spend up to 65 coins, including the inspection. Sign off the work, predict which event comes first and watch two fires from one seat. You can drag the dividing line, stop the clock and inspect either building. The prediction records what you expected. It cannot cause an outcome.

The first drawing hid too much in one mechanical adjustment. We let the player test a particular purchase in its own room. Lift a mason’s line and the brickwork appears in courses. Release it early and the estimate stays put. In the fire, inspect the same wall and the roof behind it. The fate of the hall and the fate of the roof can differ.

On the results ticket, use **What made a difference?** to put back one original condition and leave the rest of your choices alone. Find the earliest divergence on the same replay clock. A later arrival of smoke in one box tells you little about the load still borne by the roof.

## What was built

The scene is made in TypeScript and Three.js from procedural surfaces, measured drawings and authored motion. The two runs share a starting scenario and view. A model supplies the physical state used for smoke, exposure and losses. Animated geometry is evaluated at the selected time, so seeking backwards can restore the same damaged room. The two acoustic traces use samples from the same model as the audible knocks.

We tried a passive cut into the first tier. The approach to the box became a walk. Visitors turn as you pass. In a brief vision of the future, the edge of the invitation burns away. You can go back and see it whole again. Pulling the brass handle opens a real leaf. Testing discovered a hinge cutting into the casing. Small local rebates let the knuckles pass while keeping the line of the door intact.

## Where fiction begins

The handrail mark, the family, the host, the concertgoers in the passage and the warning on opening night are inventions. The man running through smoke is a premonition. The watch shows selected reported times. The fire experiment runs on a separate clock. Its costs, timings, damage and possible repairs are exploratory game rules. The 2026 visit is an optional imagined ending. The map of Paris records a different history.

## Reproducing the hosted entry

Run `npm ci` once and `npm run build:contest` for the English site. Serve the contents of `dist-contest/` together. The entry point is `index.html`. The build selects the walk to the box, locks the interface to English even in a browser with a saved Russian preference, and replaces the prompter cue at build time. `node tools/portable.mjs output/PLAY-EN.html contest` makes the corresponding offline game. Run `node tools/check-hosted.mjs test-results/site dist-contest` to exercise the entry page, workshop, comparison, optional return to 2026 and restart under a subdirectory.

The bilingual development site has its own output, `dist/`. The Russian voice edit, comparison sliders, unprocessed art and production evidence stay outside the hosted entry.
