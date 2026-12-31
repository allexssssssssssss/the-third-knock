# A street across the stage

The public diagram compares a simplified trace of an early architectural engraving with the modern cadastre. It is a way of testing a reconstruction. The engine still uses the stage opening as its origin. The exercise does not move the theatre, change the game measures, or infer modern survival from fire containment.

## What to show

The auditorium projects inside the present block west of rue Chauchat. The axis of the stage crosses the gap between modern plots. The eastern rooms appear on the other side. The interval across the street along the selected axis is about 12 m, including pavement. The footprint of a specific modern room, the position of the chandelier to within a metre, survival of individual piles and the alignment of a commemorative plaque are all unresolved. Avoid identifying the lamp with a particular modern atrium.

In real history the theatre was lost. The [Paris Opera](https://www.operadeparis.fr/apropos/histoire/salle-le-peletier) dates its opening to 16 August 1821, and records the loss and the removal of historic documents. The [Palais Garnier](https://www.operadeparis.fr/apropos/theatres-et-ateliers/palais-garnier) opened on 5 January 1875. An inscription on the [Carnavalet drawing of the ruins](https://www.parismuseescollections.paris.fr/es/node/174570) dates demolition to March 1875. It does not date every phase of site clearance. The [Marville commentary at Vergue](https://vergue.com/post/593/Passage-Opera.html) cites the 19 August 1875 decree and describes the extension of rue Chauchat as a dead end. The later extension in the 1920s was a separate event. [The municipal heritage commission, p. 13](https://cdn.paris.fr/paris/2019/07/24/d7247a0a0096cc91a9c8be0ae7d293ea.pdf#page=13) identifies the new plots at 3 rue Drouot and 4 rue Chauchat and dates the buildings to 1876 and 1878. [The works record for 6 boulevard Haussmann](https://www.bercail.com/paris/75009/boulevard-haussmann/6) includes 12–16 rue Le Peletier and the office addresses on rue Rossini and rue Chauchat.

## Why we revised the positions

The author's December 27 research file offers six possible fates and proposed coordinates. The file itself says the original researcher could not inspect the scans or street panoramas. We checked the supplied numbers as hypotheses, using east and north offsets from 2.339500 E, 48.872700 N. Their conversion to local metres agrees with ours. The assignments to modern parcels are less reliable.

| Landmark | Point in the research, checked against the cadastre | Our three registrations of the early plan |
| --- | --- | --- |
| House centre | AU 106 | AU 106 |
| Stage opening | Gap along rue Chauchat | Near the eastern edge of AU 106 |
| Midstage | AU 104 | Gap along rue Chauchat |
| Rear stage wall | AU 104 | AU 104, further west within that parcel |

A difference between two point estimates does not establish a precise historic position. The plate is an early depiction and combines several levels. We use the street crossing the stage as a conclusion that is stable across the three registrations. The suggested alternative theatre in 2026, the funding decisions and the retention of the wooden house are explicitly fictional. No real tenants or logos are needed.

## Inputs and checks

1. [Donnet after Debret, plate 20](https://commons.wikimedia.org/wiki/File:Salle_Le_Peletier_-_Donnet_1821_plate20_GB-Ghent_composite.jpg). The 3780 × 3257 composite includes a 40 m scale, approximately 712 pixels long. Measurements on the right half use x 2911 for the centre line and y 2736 to 489 between the west and east fronts. The portico is inside the site boundary. The hall reference is the estimated centre of curvature. The opening and assumed rear of the main stage are at y 1876 and 1378. The dance room and courtyard are indicative. This is a new diagram. It inherits no texture from the print.
2. [DGFiP / Etalab, 9th arrondissement 75109, 1 September 2026](https://cadastre.data.gouv.fr/data/etalab-cadastre/2026-09-01/geojson/communes/75/75109/), [documentation](https://cadastre.data.gouv.fr/datasets/cadastre-etalab), Licence Ouverte 2.0. Buildings and parcels are projected to a local tangent plane, clipped, rotated, and simplified for the display. AU 106 has a cadastral area of 4,638 m². The street band is drawn between parcel lines, without claiming the width of the carriageway. The selected alignment of the theatre tilts about 18.54 degrees clockwise from east. North is indicated on the map.
3. [ALPAGE, A.-L. Bethe, Vasserot parcels](https://www.data.gouv.fr/datasets/vasserot-parcelles-1810-1836), database under ODbL 1.0, historical control only. Chaussée d’Antin, block 3, record PA22947, sheet ANO090. Its fields carry both 1824 and 1813–1814, so it cannot establish the as-built theatre in 1873. We used the parcel as an independent check on the envelope. No ALPAGE polygons appear in the viewer.

We tested fitting the north frontage between the projected streets, using the printed metric scale in both directions, and an approximate four-corner interpolation using the early estate. These methods share the architectural drawing. They are sensitivity tests, not independent surveys. Rings around the marks indicate uncertainty rather than a statistical confidence interval. Pin 3 sits in the backstage band, beyond the rear wall. Its precise position is illustrative. The map shows a real street in the contemporary overlay only. The dated drawing is not a plan of the present boulevard.

The [diagram geometry](../src/atlas/paris.ts) is included. The diagram and both languages work offline. Opening an external source requires a connection.
