# From the stage to the street door

In the comparison, open the camera menu. Choose Foyer, Lobby or Dance room. Detail, Doorway and Wide cycle between three views while retaining the tick and divider. The receipt saves the camera as well as the design. In the chronicle the left-hand watch follows the night. The right-hand trial still has its own 60-second scale.

## What the evidence supports

- [Donnet, plate 20, 1821](https://commons.wikimedia.org/wiki/File:Salle_Le_Peletier_-_Donnet_1821_plate20_GB-Ghent_composite.jpg) shows different floors on either side of the centre line. The entrance vestibule lies below the public foyer. The numbered plan superimposes the levels for navigation. Two pins at the street end represent the two floors.
- [Lasalle, p. 241](https://archive.org/details/lestreizesalles00lasagoog/page/241/mode/1up) informed the palette and the dancing room. The guest contributor's plan provided additional layout notes. Proportions, furnishings, lamps, moving doors and the exact number and position of the openings are interpretations. The early plan is not a survey from October 1873.
- [Lanet, 8 November 1873](https://www.gutenberg.org/files/47680/47680-h/47680-h.htm) describes the progression from smoke near the orchestra to the house and subsequently the foyer. [Lasalle, p. 274](https://archive.org/details/lestreizesalles00lasagoog/page/274/mode/1up) places the chandelier and foyer ceiling falls near three in the morning. The camera visits the two in sequence at the same approximate hour. The order, fragment shapes, patch of missing ceiling and timing within the shot are staging. The later ceiling and wall losses reported by Lanet do not identify individual panels.
- The surviving library belongs to the historical account in [Revue et Gazette musicale, 2 November 1873](https://artlyrique.fr/dicos/Opera%20Le%20Peletier.html). The morning cut and the walk include an invented desk and doorway. They represent one corner of the rescued library. The trial does not simulate the archive wing or decide the fate of the collection.

## How an adjoining room changes

The simulation advances at 30 ticks per model second. The main model has stage, auditorium and roof compartments. Each adjoining room samples a delayed trace from them. This adds no mass to their ledger and does not feed back into their temperatures or change who wins. The entrance has an extra mixing step through the foyer. Its source also includes a smaller signal from the hall. The dance room draws mainly from the stage.

The code in [galleries.ts](../src/sim/galleries.ts) normalises the upstream tracer concentration with c/(0.75+c), mixes it with a lag and decays the room signal. Input minus removal is checked against the trace throughout a run. A separate thermal path rises and cools, accumulating dose only above its threshold. A loss requires sufficient cumulative dose. A visible secondary flame also requires current heat and a fire still burning upstream. Residual staining and broken parts remain when the lamps go out and the open flames die away. Dust rises briefly at the impact site. Turning back the clock restores both halves independently.

| Game signal | Foyer | Entrance vestibule | Dance room |
| --- | ---: | ---: | ---: |
| Lag in model seconds | 2.13 | 1.34 | 1.26 |
| Dose begins above | 0.22 | 0.16 | 0.25 |
| Dose for flame onset | 5.10 | 2.56 | 2.15 |
| Dose for damage | 10.23 | 5.10 | 11.40 |
| Local damage shown | Ceiling failure | Chipped plaster | Broken mirror |

The scale is illustrative. Lag, flow rates and thresholds were chosen to make the reported order legible in the open-stage reconstruction. That trace reaches the foyer ignition threshold at tick 1074 and the damage threshold at 1392. [The watch](NIGHT.md) holds reported times. The two shots around 02:30 show a burning foyer beside a failing roof. Experimental time is a separate accelerated scale. In the two simulations the same equations apply to both designs. Damage to a room can occur later or never. These values are unsuitable for fire protection design or estimating historical temperatures.

## Reading a comparison

In the default 1873 game model the stage support fails at tick 795. The first weak visible flame in the foyer appears at 1150. Sustained ignition begins at 1179. Small flames linger after 1515 and go out after 1544. Loss of the roof support over the audience at 1561 comes before failure of the foyer ceiling at 1579. That support loss and the first additional opening for flow at 1586 are different events. A receipt using the older fixed roof retains the original vent. These figures describe the fictional reference design. The open-stage trace for the historical film follows a separate sequence.

When flames are gone, either half may offer a return to the strongest visible flame already seen in that room. This seeks the common playhead. A weak flicker can be recalled even when the stronger threshold was never reached. The two sides keep their respective damage and camera.

On the survey, a reading such as “Smoke reached foyer” records an earlier crossing. “Foyer fire” names the visible state now, including flames that have died out. Heat, burning, soot and smoke percentages are relative game indicators. The box probe uses multiples of its detection threshold. A gap uses metres. A design detail may appear before the fire responds. Only the overview recommendation and its short descriptions filter out marginal threshold pulses. The underlying simulation and records stay intact. The survey requires both original runs and their telemetry. There are no paired readings against a historical witness.
