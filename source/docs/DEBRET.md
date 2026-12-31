# What the plans tell us

## Ground floor

François Debret’s album at the Bibliothèque nationale de France, PLANS GF 227, compares two theatres on [sheet 19](https://commons.wikimedia.org/wiki/File:Plans_de_l%27Op%C3%A9ra_de_la_rue_Le_Peletier_-_Fran%C3%A7ois_Debret_-_btv1b531386047_%2819_of_30%29.jpg). The label on the left identifies Le Peletier. The right half shows the earlier hall on rue de Richelieu. I traced the left half from the orchestra pit’s centreline and reflected that tracing. [Sheet 21](https://commons.wikimedia.org/wiki/File:Plans_de_l%27Op%C3%A9ra_de_la_rue_Le_Peletier_-_Fran%C3%A7ois_Debret_-_btv1b531386047_%2821_of_30%29.jpg) helped me refine the curve of the boxes. [Donnet and Orgiazzi’s plate 20](https://commons.wikimedia.org/wiki/File:Salle_Le_Peletier_-_Donnet_1821_plate20_GB-Ghent_composite.jpg) combines two levels of the same building. It places the ground floor on the left and the foyer level on the right. The 1821 plan records the architect’s intentions. The furnishings may have changed over half a century of use.

Our tracing shows four short strips of seating alongside the musicians’ pit. Behind these lie two rows divided into individual seats, fourteen continuous arcs in the stalls and four in the amphitheatre. The side stairs are also visible. The front block is labelled *Orchestre public*. [Albert Cavos, 1847, pp. 43–44, note on p. 44](https://cnum.cnam.fr/pgi/redir.php?ident=8LE53&onglet=c) describes the French practice of providing numbered seats in front of the stalls and benches in the stalls themselves. His account helps us read the plan. The exact backrest profile, colours and upholstery dimensions remain uncertain.

[The 1862 guide](https://www.e-rara.ch/download/pdf/2810983.pdf#page=22) and the [Paris Opera](https://www.operadeparis.fr/apropos/histoire/salle-le-peletier) give a capacity of 1,800. We divide the benches into sections to build the geometry, place the audience and animate damage. The number of sections has no bearing on the ticket count. The auditorium is empty on the night of the fire.

## Reconstructed details

- We fitted the arcs, slope and clearances to the 3D shell, the pit and the lower line of boxes. Three sets of routes lead to the orchestra, side stairs and vestibule. The five openings in the game follow those directions. Door sizes, leaves, treads, sconces and finishes are reconstructions. Cavos recommends outward-opening doors in chapter III.
- The engraving shows a large decorative stage curtain. It remains in the performance. The separate fire barrier belongs to the player’s experiment.
- The prologue stops the glass above the benches. [Albert de Lasalle, p. 274](https://archive.org/details/lestreizesalles00lasagoog/page/274/mode/1up) places the fall of the chandelier and the collapse of the foyer ceiling at about three in the morning on 29 October. His vantage point was the street. We staged the position over the benches, the way the suspension gives way and the order of impacts inside the hall. [Lanet](https://www.gutenberg.org/files/47680/47680-h/47680-h.htm) describes a fall of ceiling and wall sections at about six in the morning. We treat that as a separate event.
- Spare scenery, the foyer and the boundary of the adjoining mansion play different roles. The sequence of fire spread follows an account of that night. Locating the scenery store and the first flame more precisely would require further evidence. For the wider plan, consult the courtyards, passages, service stairs, singing and dance rooms and dressing rooms on plate 20.

## Seats near the stairs

The carved backs and upholstery on 26 seats beside the pit and 48 immediately behind it are artistic choices. The more distant arcs remain benches. We moved the ends of the short rows 32 cm away from the side door. The roughly 77 cm between the end of the second row and the nearest projection comes from the game geometry. The plan gives no measurement for this clearance. An earlier version of the model obstructed the stair and left a cushion hanging in mid-air. Both were modelling errors.

## Verification

The traced arcs and route axes are in [survey.ts](../src/finish/survey.ts). [openings.ts](../src/finish/openings.ts) cuts openings into the surface buffers. A separate test casts nine rays through each opening at two levels of detail and checks that the benches return to their previous state after a rewind. These checks tell us about the model only. They cannot establish the capacity or fire safety of the original building.
