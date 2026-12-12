# Driving game backlog

Our goal is an interesting, beautiful driving game set in real places. Keep at least **six distinct open tasks** in priority order. The list can cover any part of development, including driving feel, world art, sound, activities, multiplayer, accessibility, performance and tools that help deliver those experiences.

## Keeping the backlog current

When a backlog task meets its acceptance criteria, use the same PR to move it out of the open list, link its completion in the changelog or PR, and propose one new task for **each** task completed. Do this even when more than six tasks are open. Update the scope and asset notes to match. In the PR summary, name the replacement and explain why it belongs at that priority now.

Choose the next idea by asking what the player would notice on their next drive. Use playtest feedback, a gap in the current game or an opportunity the completed work unlocked. Weigh that benefit against effort and dependencies, then insert it where it belongs. A frame-rate fix on a busy street can take priority over a new activity.

## Open tasks in priority order

Realism, graphics and world building lead the list for now: the streets, light and buildings are what every drive shows, so they come before new activities.

- [ ] **Buses keep the street rules** — Make buses stop for people on a crossing or waiting at a zebra, halt at stop signs and wait at give-way lines, as the cars now do, instead of driving their lines as if the street were empty.
- [ ] **Wall and roof relief** — Give the brick, stone, slate and tile photos their bump maps, so mortar joints and roof courses catch a low sun and the rain instead of lying flat on the wall.
- [ ] **Wet facades** — Let rain darken the walls from the top down and turn the streaks dark and glossy, then dry them slowly after the rain, so a wet street looks wet above the pavement too.
- [ ] **Church fronts** — Give churches tall arched windows, a rose window over the door and open belfries with a clock face, instead of a block of flats' windows on a nave under a spire.
- [ ] **Overhead wires for trams and trains** — Add catenary poles and wires along electrified lines, and station platforms with canopies.
- [ ] **Petrol stations** — Show mapped fuel stations as a canopy and pumps, lit at night: a common roadside landmark.
- [ ] **Wet-road reflections** — Reflect the buildings and the sky in wet roads, not only the lamps and traffic lights. It extends the wet shader that already glints with them.
- [ ] **Hedges, shrubs and flower beds** — Give gardens, parks and verges low, solid planting instead of flat grass and trees alone.
- [ ] **Photo mode depth of field** — Let a photo focus on the car or a landmark and soften what lies nearer and further, from the depth buffer the ambient occlusion now reads.
- [ ] **Neighborhood photo journal** — Turn exploration into a collection. Players can now photograph shop signs as well as landmarks.
- [ ] **Garage handling tests** — Measure what a car or upgrade changes. Set the reference surface after road handling has been tuned.
- [ ] **Shopfront taxi destinations** — Give passengers a named shop to ask for and drivers a sign to look for on the approach. The shop signs make this possible.
- [ ] **Park and streetside ambience** — Let drivers hear a neighborhood change as they leave a busy road and pass a mapped park. This can be tuned independently of taxi work.
- [ ] **Curbside delivery bonus** — Reuse the parking score at suitable delivery stops. Rank it after the broader improvements because only some destinations have a usable bay.
- [ ] **Route surface preview** — Give drivers advance notice of gravel and cobbled sections when taking a delivery. It helps routed jobs where surface tags are available.
- [ ] **Driver passport** — Give solo drivers a goal for their next outing. Earn a first result, master a maneuver, then take it to another part of the real map. The passport comes last so it can draw on the activities above as they ship.

## Player progression and unlock order

| When | What the player can do |
| --- | --- |
| First drive | Choose the free sedan or VAZ-2101. Take parcel jobs to earn garage money. |
| As cash builds | Buy cars in the garage. The Dacia Logan MCV costs $400, the Škoda Octavia $1,500, the Mazda CX-5 $4,500 and the Volvo S60 R $10,000. Ownership is already in the game. [Car catalog](../car-catalog.js) |
| Senior courier · 12 completed deliveries | Taxi shifts unlock. Take a first passenger in any owned car, including either starter. A player who spends cash on upgrades or map squares reaches this milestone on the same terms. [Delivery ranks](../delivery.js) |

## Playable scope and acceptance

1. **Buses keep the street rules.** `buses.js` steps each bus with the cars and the player ahead in its lane and the lights; it should also take the people in the road (`pedestrians.js` `crossing`, which includes the bodies held across a zebra with someone waiting, as traffic stops for them only when it can at 4.5 m/s²), and on a leg into a junction whose way in has a stop or give-way line (`traffic.js` edges' `sign`), halt at the line or wait for a gap in the main road's cars as `traffic.js` does (`coming`). **Done when** a bus never drives into someone on a crossing, waits at zebras with the cars, stops at stop signs, gives way on a side street, still keeps its timetable's spacing on lines without them, and the bus tests still pass. [Buses](../buses.js) · [Traffic](../traffic.js) · [Pedestrians](../pedestrians.js)
2. **Wall and roof relief.** The photo surfaces' OpenGL normal maps (`_nor`, 512 px, for the bricks, stone, plasters, slate and tiles) as a second texture array beside the colour one (`surfaceArray`), read by the facade shader on the wall areas only (not the glass or trim, by the atlas alpha) and by `roofMaterial`, in the surface's own frame from the screen derivatives the window depth already uses, on Medium and High. **Done when** a low sun picks out the mortar of a brick or stone wall and the courses of a slate roof, rain darkens the joints first, the draw calls and programs per tier are unchanged and the extra texture memory is measured in the PR.
3. **Wet facades.** While it rains (`groundOf`'s `wet`, and how hard from the weather), the facade shader darkens the wall areas from the top and the windward side down, the weathering streaks darken further and take a sheen (lower roughness), and they dry over some minutes after the rain stops, glass and trim unchanged. **Done when** a street in the rain reads as wet on the walls as well as the road, it dries visibly after the rain ends, snow leaves the walls dry, and the building programs and draw calls stay as they are.
4. **Church fronts.** Churches (`isChurch` in `church-towers.js`) and their towers take a church facade instead of the classic block's window grid and balconies: tall round-headed windows along the nave, a rose window over the main door on the front facing the street, louvred belfry openings near the top of each tower and a clock face below them (on every side where an `amenity=clock` point lies within the tower, else on the side facing the street). **Done when** a church reads as a church from the street with no balconies or flats' windows, its towers have openings and a clock, the floodlight at night still shows them, and the building programs and draw calls stay as they are. [Buildings](../buildings.js) · [Church towers](../church-towers.js) · [Facade parts](../facade-parts.js)
5. **Overhead wires for trams and trains.** Poles every 30–40 m along electrified rails (`electrified=contact_line`, and every tram line), with the contact wire and the span wires, and platforms with canopies at mapped stations. **Done when** the wire follows each curve of the line, poles stay off the carriageway and the sidewalk's walking line, and the pantographs of the trams already drawn touch it. [Rail traffic](../rail-traffic.js) · [Rail cars](../rail-cars.js)
6. **Petrol stations.** A canopy over mapped `amenity=fuel` areas (or round the point), pumps in rows under it, a price board by the street and a lit canopy at night. **Done when** a fuel station in the map shows from the street with its pumps reachable by car, and one inside a building's outline stays out. [Street furniture](../street-furniture.js)
7. **Wet-road reflections.** On High, screen-space reflections of the buildings, sky and cars in wet roads and puddles, fading where the reflected ray leaves the screen, beside the lamp and traffic glints that stay. **Done when** a rainy evening street mirrors its lit shopfronts and facades, dry roads look as they do now, and Medium keeps today's glints only. [Post-processing](../post-fx.js) · [Wet surfaces](../world-kit.js)
8. **Hedges, shrubs and flower beds.** Instanced shrubs along `barrier=hedge` (today a plain green wall), clumps in gardens and parks near their edges, and flower beds in the colours of the season. **Done when** a park's edge reads as planted from the street, nothing grows on paths or pitches, and Low draws them as today. [Trees](../world-street.js) · [Tree kinds](../tree-kinds.js)
9. **Photo mode depth of field.** On Medium and High, photo mode gets a focus point (a click or tap on the picture, the car by default) and an aperture slider; a half-resolution blur from the reversed depth texture softens what lies nearer and further than the focus, more with a wider aperture, with bright lamps blooming into discs. **Done when** a car in the foreground stays sharp while the street behind it softens, the focus follows a click on a landmark, the saved picture has the blur, driving costs nothing extra, and Low shows no aperture control. [Photo mode](../photo-mode.js)
10. **Neighborhood photo journal.** Offer up to three named, reachable subjects in the current area, such as a station, park entrance or shop. At the shutter press check distance, framing and visibility, then save a small postcard with the place and street when known. **Done when** a correctly framed shot survives a reload, looking away or through a wall earns nothing, and revisiting a place updates its postcard without duplicating the entry. [Photo Mode](../photo-mode.js) · [Landmark placement](../sign-layout.js)
11. **Garage handling tests.** Give the selected car and installed upgrades a dry reference lane with a 50-to-0 km/h braking test and a short timed slalom. Record stopping distance, slalom time and cone contacts against car and upgrade setup. **Done when** the driver can repeat the same start, compare stock and upgraded brakes side by side, and see separate results for two cars. The current closed track uses the stock sedan. Supporting selected cars and garage tuning in the test is part of this item. [Car catalog](../car-catalog.js) · [Garage](../garage.js) · [Test track](../drive-track.js)
12. **Shopfront taxi destinations.** Offer a named shop as a drop-off when its signed entrance has a reachable stopping place along the taxi route. **Done when** the ride card names the shop, the goal leads to its curb, and areas without an eligible shop still offer ordinary fares.
13. **Park and streetside ambience.** Start with one daytime bird ambience near a mapped park edge. Let it fade with distance so the existing traffic audio takes over naturally. **Done when** a driver can hear the transition in both directions, the driving-sound mute silences it, and an area with no mapped park stays quiet between traffic sounds. [Driving audio](../driving-audio.js)
14. **Curbside delivery bonus.** Offer optional precision parking at a delivery destination with a verified clear bay. **Done when** an ordinary handoff still pays its usual fare, and a well-parked drop-off adds the bonus exactly once.
15. **Route surface preview.** Show the approximate distance on known gravel and cobbles on the delivery offer or pickup card. **Done when** a mixed route reports only the tagged portions it actually traverses, partial first and last streets count correctly, and routes with no known rough surface have no extra callout.
16. **Driver passport.** Put a three-stamp passport in the City panel. Each stamp records where the player earned it. Show the next stamp on return and update it on the activity’s results screen. Alongside it, show the savings still needed for the next car the player wants and the deliveries remaining until taxi work opens. Keep the existing delivery levels and payouts. The first edition uses activities already playable.

   | Stamp | How to earn it | What the driver gets |
   | --- | --- | --- |
   | First outing | Deliver a parcel, park in a marked bay, or finish a solo sprint. | A dated stamp with the place name and a choice of skill goals. |
   | Skilled driver | Earn three stars on a delivery, earn three stars for parking, or beat a saved solo sprint time. | A second stamp showing the achievement and a prompt to try another area. |
   | Further afield | Finish any of those activities in a second map area. | A stamp naming both places and an exclusive garage paint the player can equip immediately. |

   **Done when** a new driver can find their first goal, a returning driver sees their next one, and a driver can finish the passport in areas without a marked parking bay. Credit milestones an existing save can verify. Stamps and paint survive reloads, and replaying a result grants each reward once. [City panel](../city-panel.js) · [Player progress](../player-progress.js) · [Garage](../garage.js)

## Model and asset plan

| Release | Reuse | Prepare for the first release |
| --- | --- | --- |
| Buses keep the street rules | The people in the road, the zebras' held bodies, the lanes' stop and give-way `sign`, `coming` | No new art: rules in the bus step. |
| Wall and roof relief | The buildings' texture array and the facade shader's derivative frame | The `_nor` maps of the wall and roof photos (CC0, Poly Haven), credited in `textures/README.md`. |
| Wet facades | The facade shader's weathering, the weather's wetness | A wetness uniform that rises with rain and dries after it, no new textures. |
| Church fronts | The wall atlas and facade shader, `isChurch` and the towers | A church column in the wall atlas (arched windows, rose window, belfry louvres) and a clock face. |
| Overhead wires | Rail lines and the tram and train models | Poles, brackets and wires along a line, a platform canopy. |
| Petrol stations | Street furniture placement and night lighting | A canopy, a pump and a price board. |
| Wet-road reflections | The wet-surface shader and post-processing | One screen-space reflection pass for wet surfaces. |
| Hedges and shrubs | Tree instancing, wind sway and seasons | Shrub and flower-bed models. |
| Photo depth of field | Photo mode, the post-processing chain and the depth texture | One half-resolution blur by depth and the focus and aperture controls. |
| Photo journal | Existing landmark geometry and camera | A postcard thumbnail generated from the player's photo, plus a collection view. |
| Handling tests | Catalog cars, cones made from simple geometry, garage tuning | A cone layout, braking lines and start/finish gates. One set serves every car. |
| Shopfront taxi destinations | Shop signs, taxi route selection and fare card | A name and curb target for each eligible signed entrance. |
| Delivery parking bonus | Existing marked bay and delivery receipt | A bonus line in the receipt. |
| Park ambience | Mapped park boundaries and the driving audio mixer | One synthesized daytime bird layer with distance-based volume. |
| Route surface preview | Surface profiles and the delivery route geometry | One short text line in the existing job panel. |
| Driver passport | City panel, activity results, player save and garage paint system | One reusable stamp design with three captions and one new paint swatch. |

**Art priority.** The first releases can use the existing vehicle and pedestrian models. Use the player's own photos for the journal postcards. Keep any new external 3D asset's source and licence with the existing credits. [Model credits](../models/README.md)

**AI model choice.** These activities can run locally with game rules, map tags and geometry. For implementation assistance, GPT-6.2 Sol is a reasonable default for UI, procedural props and tests. Reserve GPT-6.2 Astra for a focused review if parking reachability, wet-surface physics or wallet consistency proves difficult. These are development-tool suggestions. The game can ship each item without an AI service.

Precision parking is complete in the [v0.58.0 changelog](../CHANGELOG.md#0580--2026-12-04).

Road surfaces are complete in the [v0.59.0 changelog](../CHANGELOG.md#0590--2026-12-04).

Taxi shifts and passenger satisfaction are complete in the [v0.62.0 changelog](../CHANGELOG.md#0620--2026-12-04).

Recognizable shopfronts are complete in the [v0.65.0 changelog](../CHANGELOG.md#0650--2026-12-04).

Taxi ride history is complete in the [v0.72.0 changelog](../CHANGELOG.md#0720--2026-12-05).

Far shadows are complete in the [v0.104.0 changelog](../CHANGELOG.md#01040--2026-12-11).

Small-scale ambient occlusion is complete in the [v0.105.0 changelog](../CHANGELOG.md#01050--2026-12-11).

Facade depth is complete in the [v0.106.0 changelog](../CHANGELOG.md#01060--2026-12-11).

Traffic signs and road markings are complete in the [v0.107.0 changelog](../CHANGELOG.md#01070--2026-12-11).

Traffic that minds the signs is complete in the [v0.111.0 changelog](../CHANGELOG.md#01110--2026-12-12).

Zebra crossings are complete in the [v0.112.0 changelog](../CHANGELOG.md#01120--2026-12-12).

More photo surfaces are complete in the [v0.108.0 changelog](../CHANGELOG.md#01080--2026-12-11).

Facade weathering is complete in the [v0.109.0 changelog](../CHANGELOG.md#01090--2026-12-11).
