# Light, materials and the view from the box

This edition follows the same family and the same fire. The view through the open door now travels over the audience before looking up. Two glimpses of the burning auditorium interrupt the opening night. They are fictional visions of the same space, separated from the historical account of the fire.

## Reading the images

The author directed the look using a storyboard, stills from the game and feedback on the model. The storyboard is a visual target. The moving scenes use geometry, materials, animation and lighting in WebGL 2. The foyer footage rendered separately for the earlier film is described in [the credits](CREDITS.md).

- **Seats.** [The plans](DEBRET.md) establish the arcs of seating. [The curved profiles](../src/finish/pitBack.ts) and [the seat construction](../src/finish/parterre.ts) add walnut frames, upholstered backs, separate pads and a shared bearer. [Reflected light](../src/finish/seatLight.ts) gives adjacent backs a warm edge. The fire stays attached to the local surface as each section moves.
- **Chandelier.** The lamp has modelled glass shades, relief around the metal rings and highlights that move with the viewer. The same suspension and impact state drive its position and fallen parts.
- **Interior.** Increasing the contrast between polished wood, gilding, velvet and burned material helps identify the same rooms across three conditions. The ground, temporary structure and hoist in the building sequence follow the plan of the hall. The foyer has shafts of daylight, burning scraps and a damp floor. Outside, damaged supports and scattered debris show what happened to the canopy.
- **People.** The box spectators use a coupled head and neck pose. The opera glasses follow the eye line. Costumes, portraits, hand contact, placement and the family story are artistic reconstructions.
- **Evidence.** See the [research guide](RESEARCH.md) for documentary sources. Generated surface studies, ornaments and portraits are creative assets. A term such as “scan” in a prompt describes a requested visual appearance. None of these images documents a surviving object from the theatre.

## Production and source prompts

This pass used 54 original image studies from GPT Image 2.6 Sunburst through Voyager. For 21 of them the corresponding study also served as the image input to Tripo H3.5 through Voyager. Each such entry links to the processed mesh alongside the image. The text below reproduces the image prompts. The mesh stage took the image as its reference.

Codex processed the results into local WebP textures and compressed geometry, adjusted scale, placement, materials and animation, and integrated the new seats, fire response, light and camera work. Rebuilding the game from this package uses the included assets and requires no generation account. The game does not contact a generation service.

## Surface and painting studies

### Ashlar

[Texture](../assets/surfaces/ashlar.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing pale honey grey Paris Lutetian limestone, one continuous block, 1.5 metres wide, slightly mottled mineral and shell fossil inclusions, chisel traces along the bedding, patina of old soot in crevices and sparse pit marks and a few fine water stains. Pale warm, range of values from oatmeal to pewter, no masonry joints or seams. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Balustrade

[Texture](../assets/surfaces/balustrade.webp)

> Make a physically realistic square BASE COLOUR MAP for the ivory and gold balcony-front mouldings of a grand French Opera in Paris, 1821. Perfectly orthographic museum scan of an old ivory stucco architectural frieze. Four horizontal, identical parallel wide decorated BANDS stacked vertically, no space in between. Each band begins and ends with the same acanthus scroll of the same thickness so seamless horizontally. Each single band spans the entire width and is exactly a quarter of the image high. Each band consists of a delicate intricate hand carved antique gold foil pattern over a satin warm ivory field, elegant symmetrical scrolling acanthus leaves, rosettes, shell, urn and lyre, fine curling tendrils in wrought old gold. Broad sculptural highlights, dark bronze underneath the gold in low folds, carved leaves and flared palmettes, beaded golden string courses along top and bottom of each band. Subtle genuine age and craquelure in gesso and gold leaf. Late Empire style around 1821. Directionless soft even light so that gold and cream stand apart. Exquisite crisp natural photoreal detail. Only seamless frieze material, no room, no light sources, no people, no text, no geometry at an angle, no crop, no vignette, no white margin, no watermark.

### Burnt velour

[Texture](../assets/surfaces/burntVelour.webp)

> Original PBR texture source from a master upholsterer's conservation studio. Head-on orthographic scanner image of a FULL SQUARE of antique theatre chair fabric after partial fire damage. Fill every pixel with fabric, no chair or edges. Wine-dark garnet mohair velvet upholstery with barely discernible self-coloured tiny period damask figures. Several diffuse irregular islands of blistered brittle matte near-black charcoal and fire-blasted embers now cold with tiny tan exposed canvas threads, soot stains feather outward, isolated very small grey-white ash flecks, dense pilling in the nap, dry. It is still 55 percent garnet velvet between the charred parts. Macro scale: this texture covers about 65 cm. Varied uniform distribution over entire frame, seamless tile in both directions. Flat diffuse albedo only. No lights, shadows, glow, flames, sparks, lettering, seams, furniture or background.

### Coal

[Texture](../assets/surfaces/coal.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing fire-charred nineteenth century oak, scorched jet black with alligator cracking across hard horizontal grain. Flaky irregular carbon crust and deep fissures, soft graphite highlights, tiny silvery ash deposits, small islands of brown blasted fibres. A close up area about 26 cm across, no joins. Cold burn scar, no flame, no glowing elements. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Cord

[Texture](../assets/surfaces/cord.webp)

> Extremely tactile orthographic flat material scan of a very thick, softly twisted, three strand, spun golden silk cord on a theatre curtain in 1821, covering all four edges, arranged as twelve tightly adjacent vertical parallel gold fabric cords side by side of the same size filling a square top to bottom, no space between. Luminous bright antique gilded metallic threads interwoven with dense ochre silk floss fibres, loose tiny individual silk filaments. Seamless repeat, thin dark interstices, careful natural worn glints on old gold and muted ochre. Flattest diffuse illumination, no specular highlights, no directional shadows or lettering. No modern nylon, just pure tactile, natural gold cord filling entire square under neutral light.

### Couched

[Texture](../assets/surfaces/couched.webp)

> Create a photoreal seamless tiling square PBR albedo material for a full-scale 3D opera house. One surface fills edge to edge. Exact perpendicular orthographic scan under neutral diffuse illumination, no perspective, no horizon, no exterior, no cast shadow or hot spots. No text nor symbols. Match opposite edges. Rare dark oxblood red cut theatre velvet with an unobtrusive historic ornament of faded old rose red acanthus leaves in damask weave. ONE broad balanced symmetrical palmette per tile, organic negative space, subtle frayed pile, faint highlights on the fabric nap. Mid-dark value. NO gold, NO folds and no seams. Embroidery is barely lighter than deep carmine ground.

### Damask

[Texture](../assets/surfaces/damask.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing deep bottle green historic Parisian woven silk wall covering with subtle tone on tone Empire palmette motifs and paired wreaths, tiny gold thread accents, interlaced leaves in half drop, four repeats across a square field, folds completely flat, no borders. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Drop lake

[Texture](../assets/surfaces/dropLake.webp)

> A perfectly rectified high definition photograph of the actual painted linen scenery canvas in a Paris opera, year 1821. This is a texture for a historical simulation. Show the painted surface from edge to edge and nothing else. No frame, fabric folds, words, letters or people, no stage view, no border, no curtains. Painted in the Italian Romantic illusionist theatre style with delicate but visible dry brush handling and scumbled casein. The depicted scene is strongly backlit silver moonlight and diffuse Prussian blue shadows with pale rose on the horizon. Cornices gilded in ochre, dark laurel foliage, architectural capriccio. Print on softly textured canvas, softly aged varnish with fine cracks. A landscape composition. In the background the rising moon in a sky of glowing clouds above a mountain lake. The moon is just to the right of centre, one third down from the top. Misty shores, a fine high classical viaduct, ruins of a small temple on a rocky headland, cypresses, reflections, little torches along the bridge. Foreground rocky path in the bottom quarter, sight lines converge near centre, a broken marble staircase enters bottom left, an overhanging laurel tree enters top left. Clear perspective, restrained deep teal-green and warm umber colours, airy misty distant peaks.

### Floss

[Texture](../assets/surfaces/floss.webp)

> A perfectly straight-on scan of a 35 by 35 cm square sample of dark forest green and muted peacock-blue silk brocade from a Parisian opera costume circa 1821. Original continuous repeating pattern of small interlaced tulip stems, fans and feather-shaped boteh medallions, embroidered in slightly brighter peacock green and tiny traces of antique gold. Dense fine thread detail with a clear woven warp. Flat, even diffuse light with moderate contrast. Seamless PBR albedo texture, tileable horizontally and vertically, crop tight, no border, no swatch edge, no writing, folds, highlights or vignette.

### Fresco

[Texture](../assets/surfaces/fresco.webp)

> Conservation photograph, a perfectly square seamless FULL ALBEDO MAP, rectified overhead flat scan of one ORIGINAL round French Restoration operatic ceiling fresco painted about 1821, seen absolutely flat EXACTLY FROM BELOW with NO room, NO chandelier, lighting nor perspective distortion. Museum grade painting of music and drama. A small gilded sunflower central boss at image centre, a bold narrow circular antique-gold rosette at radius 14% of the image, then a pale lapis-blue background, 8 outward radial panels with ornate sheaves of ochre and gold acanthus and pearl cartouches, with eight DIFFERENT delicately painted draped adult female Muses playing lyres among clouds in the blue azure panels, ivory trefoils between, incredibly fine realistic faces and tiny flying white ribbons, water gilding. A dark vermilion rim with repeating old-gold palmettes, egg and dart, and fine fluting. A hand painted oil ceiling in a dusty Parisian theatre, some crazing but beautiful. Muted blue-green, rich mahogany, dark cool teal, flesh and ivory, gold entirely luminous in muted colour. TOTALLY PERFECT CIRCLES concentric at exact centre. Outside golden ring very nearly touches picture borders. Fill corners with the dark lapis background. NEUTRAL museum scan entire subject evenly lit with no shadows, no gradient of light. No inscriptions, letters or type, no borders around the square, no real light, environment, holes, chain, chandelier, architecture, watermark or photographic surround. Fill all the frame with the flat matter of canvas, antique oil paint, gold and plaster.

### Gilt

[Texture](../assets/surfaces/gilt.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing distressed gilded wood surface, flat real hand-laid fine 23k gold leaf over red bole, subtle irregular leaf square edges, warm pale gold, wrinkles, tiny scratches and scattered small chips reveal red oxide undercoat in less than 5 percent, field width about 40 cm, unobtrusive, no relief or pattern. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Hide

[Texture](../assets/surfaces/hide.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing an extremely fine-grained patch of worn reddish brown glove leather photographed at 8 cm macro scale with fine organic cross hatching, delicate incidental nicks and abrasion. Very detailed mature kidskin grain without visible seams, dye pooling, stippling or folds. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Linen

[Texture](../assets/surfaces/linen.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing densely woven unbleached natural flax cloth, subtle ecru twill in light grey and cream. Twelve centimetres across. Threads are visible in slight relief with an occasional flax slub, irregular thread thickness, a few stray fibres. Cloth stretched taut and perfectly flat. No folds, hem or decorative print. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Oak

[Texture](../assets/surfaces/oak.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing a wide single uninterrupted raw nineteenth century freshly hand planed oak beam side, pale golden beige, subtle rough sawn score marks, small radial checks, tight horizontal annual growth grain, visible open pores and straw coloured flecks, occasional tiny pin knot. 60 cm wide, no joins. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Parquet

[Texture](../assets/surfaces/parquet.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing rich period hand waxed walnut parquet floor, orthogonal field of classic narrow French herringbone slats laid 45 degrees left/right in V pattern, 7 full repeats across width, warm medium chestnut, beautiful real aged grain with lighter planed high spots, narrow dark mitres, trace scratches, subtle value changes between slats. No border, inlay or other pattern. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Pave

[Texture](../assets/surfaces/pave.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing the exposed grey blue granite setts of a Paris street in 1873 viewed from straight above. An orderly horizontal running bond of exactly twelve straight courses of broad granite rectangular blocks with softened edges, subtle old wheel ruts and dark narrow gritty joints. Stone pieces on average twice as wide as tall, weathered and lightly scuffed, some split corners. Muted grey tones in fine aggregate, individually distinct low grey variations, no puddles, no greenery. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Plaster

[Texture](../assets/surfaces/plaster.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing fire damaged thin pale stone-grey lime plaster, roughly one metre across, dark ashy smoke smudges, cinnamon brick underlayer barely visible through small fractures, patches of delamination, small spalled edges and chipped corners, a few dark scorched veins. Irregular, no divisions. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Pores

[Texture](../assets/surfaces/pores.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing the natural fine surface microrelief of the back of an adult carpenter’s left hand in macro, light brown warm peach colour with cool flecks, occasional fine hair and a few natural freckles, sun weathered mature skin, fine short wrinkles varying in depth and angle. Exactly the equivalent of a 6 cm x 6 cm skin sample cropped to fill the entire square, no composition, no anatomy or outline, no veins, fingernails, edge or knuckles, solely the fine texture of the skin area between knuckles and wrist. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Ring gold

[Texture](../assets/surfaces/ringGold.webp)

> Create one original game texture of an antique French Empire ormolu molding, exact frontal orthographic material scan, engraved gilded bronze. Square canvas filled edge to edge with FOUR identical horizontal strips one above the other, no gap. EACH strip spans the whole width and is exactly four times wider than its height. Each is a perfectly seamless 1D repeat of exquisite small neoclassical laurel sprays linked by a single round floral rosette, bead and reel milled edges top and bottom, very crisp raking gold relief against warm dark tarnished recesses. Hand chased mellow burnished brass, extremely delicate foliate engraving, faint wear only high points. Straight and level, centered, fills every edge, same repeated ornament in all strips, low dark gloss, even neutral museum lighting, no huge highlights. Absolutely no words, numbers, letters or figures, frames, shadows or borders. Albedo and relief texture source for the brass rim of a period theatre chandelier.

### Rubble

[Texture](../assets/surfaces/rubble.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing a bed of wet sooty demolition rubble seen directly down. Small angular fragments of chalky Paris limestone and shattered grey plaster moulding, broken slate roof tiles, charcoal black cinders, broken terracotta, grey dusty fines with few scraps of charred black wood. All tones smoke grey, umber and bone, irregular small chips 1–9 cm, field 1.5m wide. No large object or empty spaces. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Rug

[Texture](../assets/surfaces/rug.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing meticulously woven antique French Empire dark oxblood red and golden ochre wool carpet field with a tight geometric repeating diamond pattern of tiny symmetrical gold palmettes alternating with small leaf clusters. Deep warm Bordeaux predominant colour, slightly threadbare with dusty irregularities. Repeat the pattern 6 times across a width of 100 cm, no border. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Ruin wall

[Texture](../assets/surfaces/ruinWall.webp)

> A flat, rectified and edge to edge conservation scan 3 metres wide of the actual surface of a heavily burned but still upright Parisian indoor stone wall of 1873. Cracked irregular remnants of old pearl grey stucco curl up and fall away to expose pale, calcined limestone blocks and a little sooty mellow brick with pale spalling mortar in some patches. Vertical soot streaks and sudden wispy chalk traces under the cracks on pitted dark matte grey limewash. Authentic fire decay in a Parisian opera house the morning after the catastrophe. Subdued cold neutral slate grey and charcoal, flecks of light chalk and dusty pale brown, tactile detail from broad to microscopic, realistic varied patches, neither ruined overgrown nor ancient. Orthographic photoreal scanner shot. Exact seamless tiling in both directions, square, even light, no glare, no objects, no heaps, no perspective, no room, no window, no floor, no graffiti, repeated obvious shapes, text or frame.

### Scald

[Texture](../assets/surfaces/scald.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing a close macro of one side of a solid dark walnut wooden rail after an intense local fire in a Paris opera house. Top surface only. Fully burned yet still structurally intact black anthracite lacquered timber. Long straight bold horizontal grain checking and fracturing into irregular small rectangular scales of carbonised wood. Old ash-grey salt flecks and silvery dark grey loose ash in deep black grain. Delicate real wood fibres and a few dark brown streaks. Coverage area 25 cm wide. Cold and wet, no glowing ember or fire. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Slate

[Texture](../assets/surfaces/slate.webp)

> Create a photoreal seamless tiling square PBR albedo material for a full-scale 3D opera house. One surface fills edge to edge. Exact perpendicular orthographic scan under neutral diffuse illumination, no perspective, no horizon, no exterior, no cast shadow or hot spots. No text nor symbols. Match opposite edges. Slate roof of 19th century Paris. Natural antique blue graphite slightly irregular overlapping thin slate rectangles in staggered eleven courses. Deep slate blue, silver grey worn slate edges with minute scratches, slight moss in corners, tiny pale chips, fine natural stone striations, uneven and rough weathered texture.

### Smoke paint

[Texture](../assets/surfaces/smokePaint.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing a flat fragment of warm grey lime plaster that has suffered a long soot-blackening from a fire and the water of the rescuers. Grey, cream, mineral charcoal, long irregular dark vertical soot streaks and globular flecked cracking, chipped thick old paint. 1.8 m square. Large areas of the plaster should still be visible. No bricks, blocks, structural features or intact trim. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Soot wood

[Texture](../assets/surfaces/sootWood.webp)

> A single square photograph perfectly flat, seamless high resolution photogrammetry albedo of boards in a real timber barn just after a fire with irregular patches of ashes, and charred edge. Horizontal old decking of wide oak boards, original brown wood shows through in the centre of some boards, other areas have deep black burned crocodile charcoal, smaller hairline cracks running with the grain, edge nails, scorched iron nailheads. Thin cold white-grey ash, dark grey and wisps of dry cinder powder settle over the planks. Small amounts of pale ash speckles naturally. Twelve wide planks run side to side. Genuine varied fire damage but flat and almost level. No still-burning areas, no glows, no holes or piles, no room props or sky. Soft even neutral cross-polarized light facing square to the surface. Seamless tileable projection that wraps vertically and horizontally, no borders, no words or marks.

### Tuft

[Texture](../assets/surfaces/tuft.webp)

> Flawlessly rectified square albedo texture of one continuous expanse of rich aged dark pomegranate garnet red woven silk velvet for a French opera stage in the 19th century. Extreme macro of FLAT cloth only in perfectly soft uniform diffuse light, fine plush dense nap with extremely subtle areas of direction changes in fibres, visible fuzz, dark rich pile, gentle scuffs on individual threads, very realistic. Seamless in every direction. Not draped. Absolutely no patterns, folds, discernible designs, strong value change, buttons, background, edges, text, shadows or light streaks. Preserve the depth of deep muted crimson and real cloth, colour conservation scan.

### Velvet

[Texture](../assets/surfaces/velvet.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing rich oxblood red silk velvet from a Paris opera box c. 1870, tone-on-tone small woven repeating French floral damask sprigs and fleurons at low contrast. Mottled direction of closely shorn nap at curves subtly catches the light, tiny wear. Deep ruby reds, textile only, no borders, folds, tassels or gold. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Walnut

[Texture](../assets/surfaces/walnut.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing an old polished mahogany opera box handrail timber sample, one uninterrupted single piece, grain running exactly horizontally edge to edge, a flamed feather of deeper brown, rubbed raised fibres, deep cognac and amber brown shellac, marks of cabinet scraper, occasional tiny nicks and pin scratches. Field width about 50 cm. No joints, no edges, no big knots. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

### Wet pave

[Texture](../assets/surfaces/wetPave.webp)

> Create a photoreal seamless tiling square PBR albedo material for a full-scale 3D opera house. One surface fills edge to edge. Exact perpendicular orthographic scan under neutral diffuse illumination, no perspective, no horizon, no exterior, no cast shadow or hot spots. No text nor symbols. Match opposite edges. Nineteenth century old Paris street underfoot. An area of 155 cm by 155 cm, hand-laid worn dark granite rectangular cobbles. Nine slightly uneven staggered courses running horizontally. Each block has curved, worn and polished edges. Subtle muddy charcoal and blue grey variation. Very thin black gaps with small deposits of sand. Restrained color. No moss, no plants. Just the stone, no water baked in.

### Wing leaf

[Texture](../assets/surfaces/wingLeaf.webp)

> A perfectly rectified high definition photograph of the actual painted linen scenery canvas in a Paris opera, year 1821. This is a texture for a historical simulation. Show the painted surface from edge to edge and nothing else. No frame, fabric folds, words, letters or people, no stage view, no border, no curtains. Painted in the Italian Romantic illusionist theatre style with delicate but visible dry brush handling and scumbled casein. The depicted scene is strongly backlit silver moonlight and diffuse Prussian blue shadows with pale rose on the horizon. Cornices gilded in ochre, dark laurel foliage, architectural capriccio. Print on softly textured canvas, softly aged varnish with fine cracks. A very tall single theatrical wing. One monumental weathered Corinthian column with a floral gold acanthus capital supports a decorative entablature, an ancient Roman marble balustrade at the bottom crossed by ivy. The column is to the RIGHT of centre and extends all the way down. Stone lion at its foot. At its left is a glimpse of a distant mountain lake and cypresses. A canopy of dark leafy branches hangs from the upper left. The lower quarter has spectacular detail in warm amber reflected light on the broken marble pedestal.

### Yard clay

[Texture](../assets/surfaces/yardClay.webp)

> Original seamless square material texture, perfectly vertical ortho aerial scan. A patch of hand worked ground on a Paris building site in 1821. Ash brown earth, compact sandy loam with yellow clay and darkish damp patches, fine gravel, a handful of slivers of chalk, splinters of sawdust and wood shavings. Faint crossed cart-wheel ruts in tracks, irregular muddied boot marks. Occasional slightly lighter drier areas, cohesive warm dark taupe color. Natural falloff across rough details, quiet value range. Scale covers 9 metres square. Tiles equally well in both directions. Flat diffuse albedo, no strong lighting, vignetting, pebbles over 5cm, leaves, grass, plants, grass, rocks, buildings, vehicles, people, letters, logos or visible backdrop. No border, edge to edge ground texture only.

### Zinc

[Texture](../assets/surfaces/zinc.webp)

> A seamless square material scan for a high-end physically based real-time 3D game, representing a single large flat lightly patinated weathered sheet of nineteenth century dull gunmetal zinc, quiet cloudy patches of silvery oxidation, fine parallel rolled metal micro scratches, a few tiny specks of dark brown corrosion and black soot, subtle fine dings. Midtone smoky grey. No divisions, bolts, seams or edges. Perfectly flat orthographic photograph facing surface square on. Museum conservation scan in neutral even diffuse cross-polarized lighting. Detailed tactile wear at true scale. Natural colour, sharply resolved fibres, pores, grain. Continuous seamless tileable across all four edges, consistent even value, no vignette, no lens distortion. Strictly material only, fills entire image wall to wall. No backdrop, perspective, frame, dramatic light, cast shadows, reflections, text, watermark or graphic. Single full bleed base colour map only, no other maps.

## Image studies with 3D adaptations

### Allegory

[Texture](../assets/surfaces/allegory.webp) · [Adapted geometry](../src/surfaces/allegory.generated.ts)

> Single white Carrara marble theatrical caryatid corbel, classical figure of a muse in an antique pleated peplos, head slightly bowed, symmetric folded wings gathered to the shoulder, fully clothed female bust sculpted into a tall vertically tapered gilt acanthus console which culminates in a flat voluted shelf above her head. Entire support is one unified solid piece with flat back against wall. Width to height ratio about 1 : 2 and depth one third the width. Late French Empire decorative architecture for a royal Parisian opera theatre, bespoke 1821 style. Heavy mass, robust sculptural high relief. Beautiful authentic pale cream veined marble and aged gold leaf drapery and filleted edges. Serious expression. Orthographic photograph from straight on at mid height. Object alone completely in view with a small margin. Diffuse bright soft light, simple mid-grey neutral seamless background including below sculpture, no surface or room, no other objects, shadows, writing, words, brands or labels.

### Applique

[Texture](../assets/surfaces/applique.webp) · [Adapted geometry](../src/surfaces/applique.generated.ts)

> A precise object reference photograph for 3D scan of an extraordinarily elegant 1820s Paris Opera wall-mounted gilt bronze double candle sconce, unlit, all parts vertically symmetric and no wire. Flaring twin arms emerge directly from a single sculpted slender vertical neoclassical torch and finely chased acanthus leaves, laurel festoons and ribbon bow, symmetrically placed candle sockets with round cups holding two perfectly upright stubby short plain ivory wax candles with black wicks on top. Heavy connected bronze arms with sculpted curls, no dangling chain and no needle-thin rods. One solid cast object, height about 55 cm, width 42 cm, matching candle heights. Bright worn high points, deep brown recesses, small spots of verdegris. Photographed straight on as for a museum catalogue, camera at mid height, orthographic front, clear light diffuse fill, no flame, no dramatic reflections. Isolated on plain pale dove grey seamless studio background, portrait filling an entire square photograph with a small 4 per cent margin all around. No lettering, people, screws, floor, wall, shadow or marks.

### Aria

[Texture](../assets/surfaces/aria.webp) · [Adapted geometry](../src/surfaces/aria.generated.ts)

> One high-end historically researched digital character head study of an entirely fictional adult in France in 1821. Shown alone as a beautifully made full colour, photorealistic artist's portrait maquette for 3D scanning. Show a single complete head including all hair and ONLY a very SHORT stub of neck ending just below the jaw. NO shoulders, no bust, no pedestal, no collar. It is a solid model of a head like a sculptor's anatomy reference, clean flat bottom. Front view exactly looking into camera, vertical and unturned, undistorted orthographic view. Crisp detailed features, lifelike texture and natural asymmetry. Complex but tidy masses of period hair, smooth continuous surfaces, no stray filaments. Natural unretouched skin with pores and unobtrusive freckles, warm natural complexion. Neutral diffuse studio light soft enough to keep the eyes open without glare, plain mid-grey seamless field. Fill a square image with head alone and only 4 percent margin. No slogans, text or logos, no clothing, no other props or objects. The singer is an original female opera singer aged around 30 in 1821 with a chestnut-brown wavy centre part, large secured elegant curls framing both ears and a gathered crown in an intricately braided bun. A single small deep red rose in her hair on her right. Tall graceful forehead, strong Roman nose, soft arched dark brows, rich hazel eyes. Colour in her cheeks from the warmth of stage lighting, deep carmine lips parted naturally on a sustained round vowel. She is singing, thoughtful, looking over the distance, no grin. No earrings, hat, glasses or feathers.

### Capital

[Texture](../assets/surfaces/capital.webp) · [Adapted geometry](../src/surfaces/capital.generated.ts)

> Single physical relic, a three-dimensional photogrammetry object for a museum inventory, centred and fully visible on a seamless flat grey background. Almost orthographic front view slightly from above. No other props, no shadow, no letters or inscriptions. Leave a 4% border. Bright even lighting and sharply resolved real materials. One ruined ornate pilaster capital of French Empire architecture from a burned auditorium in Paris. Crowning a rectangular wall column, a roughly square capital with a projecting lintel, two scroll volutes, acanthus leaves, small partially peeled gold highlights on black-brown and ash grey carved plaster. Part on right cracked away with daylight grey rubble showing through the fractures. Fire damage, soot darker above and mottled smoky marble plaster. Short fluted section below. All connected into one object. Authentic patina, no active fire.

### Cartouche

[Texture](../assets/surfaces/cartouche.webp) · [Adapted geometry](../src/surfaces/cartouche.generated.ts)

> A single intact physical artifact from a Paris theatre circa 1821, photographed for a 3D museum scan. Seamless medium grey studio background. Soft bounce illumination from all around. Entire isolated three-dimensional artifact fills the square with a little margin, clear silhouette. No writing, no numbers, no stand, no additional scenery, no cropping. Very high detail and tactile materials, subtle tool marks and signs of wear. Frontal close view of a symmetrical WIDE horizontal overdoor panel. Finely carved honey-coloured limestone bas relief of two reclining winged muses holding between them an antique lyre. Sculpted in shallow relief on a thin plain rectangular limestone backing slab integrated with the sculpture. Strong interlocking silhouettes, pale worn Paris stone, fine intricate draped folds. Long side horizontal. 3:1 width to height.

### Companion

[Texture](../assets/surfaces/companion.webp) · [Adapted geometry](../src/surfaces/companion.generated.ts)

> For a French historical costume department in a 3D opera game, a single front-facing polychrome portrait bust of an original adult fictional character, Paris 1821. Sculpted, realistic, lifelike colours and natural skin. Compact painted plaster bust with the curve of the dressed shoulders and the top of the collar just visible. Studio photograph, completely neutral grey background, bright diffuse light, no cast shadow or inscription, near orthographic front view centred, whole hairstyle to base, tidy strands. A single object occupying nearly the entire square. An architect in a dark midnight navy coat with a silk ivory cravat, aged about 42 with swept-back dark mahogany hair, a tiny wave at the temple, strong, mature and thoughtful features, slight hollows under the cheek bones, a small moustache with side-whiskers a little darker than his hair. Warm light olive skin and deep-set intelligent brown eyes, no hat or glasses.

### Corbel

[Texture](../assets/surfaces/corbel.webp) · [Adapted geometry](../src/surfaces/corbel.generated.ts)

> Studio reference photo for 3D scanning of one ornate heavy, compact and deeply modelled antique architectural carved corbel from the 1820s Paris Opera: warmly patinated gilded hardwood, a scrolled volute top over a single curving acanthus leaf swept vertically down the front, realistic delicate chisel tracks, brown recessed leaf veins, several tiny chips in the antique gold leaf over red clay. Flat straight back to sit against a vertical wall, wider rectangular flat ledge at top, narrower rounded foot. Solid unbroken single form; sculptural detail in relief, robust attachment, not openwork. Tall 3:2 proportion object, three-quarter view slightly to left and from below to see depth. Plain neutral light grey backdrop, one complete object fills frame with slim margins, sharp focus and diffused illumination, no shadow on floor, no wall, no text or logo.

### Finial

[Texture](../assets/surfaces/finial.webp) · [Adapted geometry](../src/surfaces/finial.generated.ts)

> Single large French ceremonial stage marshal's staff bronze finial, small antique ornately cast hollow cylindrical ferrule for the end of a black ebony theatre cane of 1821, slender vertical shape two and a quarter times taller than wide. Round continuous rim of polished old brass at both ends. Heavy embossed shallow relief of fitted overlapping acanthus leaves, elegant classic flutes and tiny central ring of finely beaded pearls. Bronze in engravings is dark from hands while raised areas are golden and worn bright from use. Rounded delicate decorative lip encircles the foot, otherwise perfectly flat circular base that rests upright. Unbroken symmetrical lathe turned object. Isolated on plain soft neutral grey with no shadows, photographed orthographically head on from the side, not from above or below. A complete object filling the entire square with small blank margins. Sharp museum catalogue photo. No staff attached, patterns in relief only, no engraving of text, no letters, logo or modern parts.

### Iron console

[Texture](../assets/surfaces/ironConsole.webp) · [Adapted geometry](../src/surfaces/ironConsole.generated.ts)

> A single intact physical artifact from a Paris theatre circa 1821, photographed for a 3D museum scan. Seamless medium grey studio background. Soft bounce illumination from all around. Entire isolated three-dimensional artifact fills the square with a little margin, clear silhouette. No writing, no numbers, no stand, no additional scenery, no cropping. Very high detail and tactile materials, subtle tool marks and signs of wear. Side elevation of a strong wrought iron supporting bracket for an ornate Paris marquee. Side view, a right triangle with straight horizontal beam along top edge and vertical wall mount on the RIGHT side. Graceful large DARK iron S scrolls and palmettes fill the triangle with ample negative spaces. Thick robust curved sections, worn old black patina with sparse bronze leaf edges, square bolt heads, elegant curled shapes. Not connected to a wall. No architecture.

### Labour

[Texture](../assets/surfaces/labour.webp) · [Adapted geometry](../src/surfaces/labour.generated.ts)

> Single authentic 1820s French hand tool chest for an apprentice joiner in a Parisian theatre, rectangular heavy aged oak boards with dovetail joints, iron nails, cleats and a rusty hasp. Its wooden lid is open almost vertical, revealing a compact row of hand-cut pockets with ash handles of chisels, a small block plane and a woodworker's mallet sticking out, neatly fitted and connected parts. The aged dark chest has a subtle painted oxblood double line, rapier scratches, marcasite inclusion, shiny rubbed corners and pale wood shavings resting inside. One object, full three-quarter studio catalogue photograph c. 30 degrees from above, isolated on solid neutral grey ground, entire thing in frame, no other objects, no shadow, no printed markings, letters or modern components. Precise photoreal material relief with soft cross-lighting and no motion blur.

### Lace

[Texture](../assets/surfaces/lace.webp) · [Adapted geometry](../src/surfaces/lace.generated.ts)

> A single intact physical artifact from a Paris theatre circa 1821, photographed for a 3D museum scan. Seamless medium grey studio background. Soft bounce illumination from all around. Entire isolated three-dimensional artifact fills the square with a little margin, clear silhouette. No writing, no numbers, no stand, no additional scenery, no cropping. Very high detail and tactile materials, subtle tool marks and signs of wear. A hanging pair of heavy French passementerie tassels tied together above at a single tight loop, one hanging slightly higher than the other. Rich old gold threaded silk fringes fall down in two full clumps. Wine-red ropes twisted with gold braid, gilded carved wooden crowns, small dark ruby inset details. Generous voluminous lower skirts with realistic fine fibre ends. Front camera, long axis vertical.

### Lantern

[Texture](../assets/surfaces/lantern.webp) · [Adapted geometry](../src/surfaces/lantern.generated.ts)

> Studio reference photo for a 3D reconstruction, one real exceptionally ornate antique Paris gas lantern from an 1870 theatre. The entire standing lantern body viewed at a shallow three-quarter turn from the front, camera at mid-height, essentially orthographic. Its tapered hexagonal enclosure is taller than wide, six slightly smoky pale grey unlit frosted glass panels bounded by dark bronze mullions, widening towards the top. Very clearly separated frosted white panels contrast with nearly black metal. Fine brass leaf edging and a finial at the top. The dark cast iron roof is a short, stepped, grooved, faceted curved dome with punched ventilation holes and acanthus filigree. Deep hexagonal base with a small solid turned knob on its bottom for attachment. Historic nineteenth century antique with moderate patina, precise symmetrical proportions, true metal surface. Full item isolated on a plain light grey studio seamless, silver grey front fill, no hanging chain, no pole, no bracket, no scene, no cast shadow, no light emitted, no words, no labels, no watermark.

### Lyre

[Texture](../assets/surfaces/lyre.webp) · [Adapted geometry](../src/surfaces/lyre.generated.ts)

> One single museum catalogue product photo of an original late French Empire gilt carved wood architectural appliqué, Paris opera c. 1821. A front-facing shallow, coherent high-relief medallion, a beautiful small classical LYRE with five individual strings enclosed in a sturdy circular sculpted laurel wreath, paired swags and a tied riband knot below, slightly wider than tall. Continuous relief with deep matte blackened bronze recessed back plate shaped to follow the contour of the wreath. Fine engraved leaf veins, tooth mould, softly worn gold leaf over red bole, small flecks of exposed darker wood. Clearly sculpted beveled edges, very deep form and cast contact shade, no holes in the backing. Refined period style. Museum object isolated on plain light grey, photographed orthographically straight from the front with diffused cross light, all edges in frame, one object with a tiny border. Nothing else, no inscriptions, no lettering, no modern screws.

### Pulley

[Texture](../assets/surfaces/pulley.webp) · [Adapted geometry](../src/surfaces/pulley.generated.ts)

> Photogrammetry object study from a historic Parisian theatre, 1821. Single vertically oriented heavy single-sheave stage rigging block carved out of honey oak. Scuffed heavy oval cheek plates with a brass central round axle wound tight by a tarred rope strop and a sturdy closed forged wrought iron ring at the top. An open central slot where the large worn timber wheel can be seen turning. This one heavy pulley block is unmoving, straight and mostly facing front, just slightly turned to show the slot, no hanging lines or long rope. Worn practical timber, broad knots, dark rope fibres and subtle metal oxidation. Rectified full front view neutral studio photo in bright diffuse light, perfectly vertical, fully visible from eye to base, isolated on soft grey without any props or shadow. Frame padded by 4% at every side. No letters, labels, inscriptions, watermark.

### Recruit

[Texture](../assets/surfaces/recruit.webp) · [Adapted geometry](../src/surfaces/recruit.generated.ts)

> Photorealistic, full-colour individual museum sculpt portrait of a fictional adult Paris fire service worker in 1873. Completely bald on top with just a little close-cropped dark hair at the sides because a separate period brass fire helmet will fit over it. NO HELMET OR HAT in this image. Head and the short upper part of his bare neck ONLY. No clothing, collar, base or shoulders. Head upright and looking straight at camera, eyes open and alert looking straight ahead intently concentrating, mouth closed. Nearly frontal view very slightly towards viewer's right, complete with both ears. Realistic flesh surface, charcoal soot in forehead creases and streak across one cheek, pores, damp temple, smudges of ash. Even studio light neutral colours, no dramatic cast shadows. Centred on seamless plain cool grey, full silhouette contained inside the frame, photograph fills 90 percent of the page. No writing. A lean and wiry young man of 25, clean shaven, pale warm freckled complexion, brown eyes, prominent jawline, dark auburn eyebrows, straight nose. He furrows his brow with effort and determination, lips tightly pressed, no smile.

### Shell arm

[Texture](../assets/surfaces/shellArm.webp) · [Adapted geometry](../src/surfaces/shellArm.generated.ts)

> Single physical relic, a three-dimensional photogrammetry object for a museum inventory, centred and fully visible on a seamless flat grey background. Almost orthographic front view slightly from above. No other props, no shadow, no letters or inscriptions. Leave a 4% border. Bright even lighting and sharply resolved real materials. One decorative applied gilt bronze anthemion from the centre band of a French Empire gas chandelier, symmetrical with a five lobed upright palmette, a small rosette at centre, two scrolls curling out to the sides and a bead at the base. Compact horizontal ornament relief, twice as wide as tall. Museum quality. Gleaming burnished warm brass highlights over dark umber recessed chiselling, sharp edges. No backing panel, no plaque visible. One compact accessory, not a whole chandelier. Flat on the back, isolated.

### Smoulder

[Texture](../assets/surfaces/smoulder.webp) · [Adapted geometry](../src/surfaces/smoulder.generated.ts)

> Single physical relic, a three-dimensional photogrammetry object for a museum inventory, centred and fully visible on a seamless flat grey background. Almost orthographic front view slightly from above. No other props, no shadow, no letters or inscriptions. Leave a 4% border. Bright even lighting and sharply resolved real materials. One compact fallen timber joint salvaged from a nineteenth century opera roof fire. A hefty scorched black oak mortise and tenon rafter split and savagely snapped at the ends exposing many very sharp parallel splinters, one smaller roof lath splintered away at a slight angle but joined to the beam by an irregular S-shaped warped wrought iron strap and three iron nails. A little grey-white ash and fragmentary ripped plaster caught between fibres, deep charcoal checking, exquisite details of real burned timber. Cross section about a fifth of the length. Lying on its side left to right with a low profile. One connected object, not scattered. Completely cold.

### Spandrel

[Texture](../assets/surfaces/spandrel.webp) · [Adapted geometry](../src/surfaces/spandrel.generated.ts)

> Photogrammetry object for three-dimensional scanning. One large fractured ceiling ornament of the 1821 Parisian theatre, the morning after the fire of 1873. A heavy chunk of elaborately moulded French Empire plaster cornice shaped as a shallow C arc, about three times as wide as high, lying low on the floor. The ornament has a broken row of sculpted acanthus leaves, an egg-and-dart row, a torn rosette, cornice scrolls with tiny residues of brown old gold leaf beneath very dark charcoal and gunmetal smoke deposits. Deep jagged edges exposing chalky pale broken lath-and-plaster cross section. Two short wooden stubs sticking out, black char on attachment, heavy substantial relief at different scales. A single connected object, no ground debris, no other objects or detached pieces. Very high resolution natural realism, winter morning neutral white fill, sharp detail and weathering. Isolated on middle grey with no other objects, no shadows, letters, frame, ground plane, flames, sparks or glow. Show full object in close 3/4 view slightly from above, whole shape within the square with small margin.

### Spectator

[Texture](../assets/surfaces/spectator.webp) · [Adapted geometry](../src/surfaces/spectator.generated.ts)

> For a French historical costume department in a 3D opera game, a single front-facing polychrome portrait bust of an original adult fictional character, Paris 1821. Sculpted, realistic, lifelike colours and natural skin. Compact painted plaster bust with the curve of the dressed shoulders and the top of the collar just visible. Studio photograph, completely neutral grey background, bright diffuse light, no cast shadow or inscription, near orthographic front view centred, whole hairstyle to base, tidy strands. A single object occupying nearly the entire square. A lady in the audience in a green silk dress, about 36 years old, upswept auburn hair and two curls at the temples, a couple of small pearl hairpins, high cheekbones, alert hazel eyes, restrained peach lipstick, small smile. No hat or glasses.

### Swag

[Texture](../assets/surfaces/swag.webp) · [Adapted geometry](../src/surfaces/swag.generated.ts)

> Museum catalogue photograph, exact front orthographic face of a single architectural gilded relief from an elite Parisian theatre of the French Restoration around 1821. This one sculpted, extremely detailed wood bas relief is a wide, horizontal, bilaterally symmetrical festoon ornament two and a half times as wide as high with an oval central raised opulent cameo of an ancient theatrical comedy mask amid acanthus leaves and a rich bow, gracefully drooping on both sides to linked sculpted bands of olive and laurel leaves, flanking curling symmetrical scrolls tipped in rosettes. All solid high-relief sculpted parts join up into a robust single unit mounted on a shallow dark burgundy sculpted plaque precisely following the contour. Carved grooves, black shadow in the recesses, gilding worn at corners. Diffused white light reveals every plane. At least 4 percent blank margin around the silhouette. Isolated on plain soft silver-grey ground with no walls or room, no inscription, no rods, frame, chain, crop, text or labels.

### Veteran

[Texture](../assets/surfaces/veteran.webp) · [Adapted geometry](../src/surfaces/veteran.generated.ts)

> Photorealistic, full-colour individual museum sculpt portrait of a fictional adult Paris fire service worker in 1873. Completely bald on top with just a little close-cropped dark hair at the sides because a separate period brass fire helmet will fit over it. NO HELMET OR HAT in this image. Head and the short upper part of his bare neck ONLY. No clothing, collar, base or shoulders. Head upright and looking straight at camera, eyes open and alert looking straight ahead intently concentrating, mouth closed. Nearly frontal view very slightly towards viewer's right, complete with both ears. Realistic flesh surface, charcoal soot in forehead creases and streak across one cheek, pores, damp temple, smudges of ash. Even studio light neutral colours, no dramatic cast shadows. Centred on seamless plain cool grey, full silhouette contained inside the frame, photograph fills 90 percent of the page. No writing. A tired, weathered, muscular 46-year-old French man with a broad plump face, tan skin, a long and slightly broken Roman nose, bushy dark eyebrows, a very full short salt-and-pepper beard and thick moustache curling into his sideburns. Wrinkles and well-defined cheekbones.

