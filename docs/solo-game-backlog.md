# Driving game backlog

Our goal is an interesting, beautiful driving game set in real places. Keep at least **six distinct open tasks** in priority order. The list can cover any part of development, including driving feel, world art, sound, activities, multiplayer, accessibility, performance and tools that help deliver those experiences.

## Keeping the backlog current

When a backlog task meets its acceptance criteria, use the same PR to move it out of the open list, link its completion in the changelog or PR, and propose one new task for **each** task completed. Do this even when more than six tasks are open. Update the scope and asset notes to match. In the PR summary, name the replacement and explain why it belongs at that priority now.

Choose the next idea by asking what the player would notice on their next drive. Use playtest feedback, a gap in the current game or an opportunity the completed work unlocked. Weigh that benefit against effort and dependencies, then insert it where it belongs. A frame-rate fix on a busy street can take priority over a new activity.

## Open tasks in priority order

- [ ] **Taxi shifts** — Give experienced couriers a new way to earn money. Unlock passenger fares at Senior courier, after 12 deliveries. A smooth ride earns a better tip.
- [ ] **Recognizable shopfronts** — Give drivers visual destinations they can recognize from a taxi or delivery route. World artists can start this independently.
- [ ] **Neighborhood photo journal** — Turn exploration into a collection. It can start with existing landmarks and gain storefront subjects as they ship.
- [ ] **Garage handling tests** — Measure what a car or upgrade changes. Set the reference surface after road handling has been tuned.
- [ ] **Park and streetside ambience** — Let drivers hear a neighborhood change as they leave a busy road and pass a mapped park. This can be tuned independently of taxi work.
- [ ] **Curbside delivery bonus** — Reuse the parking score at suitable delivery stops. Rank it after the broader improvements because only some destinations have a usable bay.
- [ ] **Route surface preview** — Give drivers advance notice of gravel and cobbled sections when taking a delivery. It ranks seventh because it helps only routed jobs where surface tags are available.
- [ ] **Driver passport** — Give solo drivers a goal for their next outing. Earn a first result, master a maneuver, then take it to another part of the real map. The passport comes last so it can draw on the activities above as they ship.

## Player progression and unlock order

| When | What the player can do |
| --- | --- |
| First drive | Choose the free sedan or VAZ-2101. Take parcel jobs to earn garage money. |
| As cash builds | Buy cars in the garage. The Dacia Logan MCV costs $400, the Škoda Octavia $1,500, the Mazda CX-5 $4,500 and the Volvo S60 R $10,000. Ownership is already in the game. [Car catalog](../car-catalog.js) |
| Senior courier · 12 completed deliveries | Proposed taxi unlock. Take a first passenger in any owned car, including either starter. A player who spends cash on upgrades or map squares reaches this milestone on the same terms. [Delivery ranks](../delivery.js) |

## Playable scope and acceptance

1. **Taxi shifts.** Show the remaining deliveries on the locked taxi action. On reaching Senior courier, offer the first shift. Start with one waiting passenger and a reachable named destination. Stop at the curb to board and unload. Use braking, cornering and collisions to calculate a comfort tip and itemize it alongside the base fare. **Done when** a driver at 11 completed deliveries can see the requirement, the 12th enables a fare in their starter car, and a returning driver who already qualifies can start immediately. Two runs on the same route can earn different tips, and retrying a handoff credits the fare only once. [Delivery jobs](../delivery.js) · [Pedestrian figures](../pedestrian-figures.js) · [Wallet](../player-progress.js)
2. **Recognizable shopfronts.** Add a bakery, pharmacy and café sign to the existing shopfront bays. Match a mapped business to its street-facing entrance and use its recorded name when available. **Done when** all three categories are recognizable from the driving camera, signs face the street, and an ambiguous business-to-building match keeps the existing generic frontage. [Building fronts](../building-fronts.js) · [Signs](../sign-mesh.js)
3. **Neighborhood photo journal.** Offer up to three named, reachable subjects in the current area, such as a station, park entrance or shop. At the shutter press check distance, framing and visibility, then save a small postcard with the place and street when known. **Done when** a correctly framed shot survives a reload, looking away or through a wall earns nothing, and revisiting a place updates its postcard without duplicating the entry. [Photo Mode](../photo-mode.js) · [Landmark placement](../sign-layout.js)
4. **Garage handling tests.** Give the selected car and installed upgrades a dry reference lane with a 50-to-0 km/h braking test and a short timed slalom. Record stopping distance, slalom time and cone contacts against car and upgrade setup. **Done when** the driver can repeat the same start, compare stock and upgraded brakes side by side, and see separate results for two cars. The current closed track uses the stock sedan. Supporting selected cars and garage tuning in the test is part of this item. [Car catalog](../car-catalog.js) · [Garage](../garage.js) · [Test track](../drive-track.js)
5. **Park and streetside ambience.** Start with one daytime bird ambience near a mapped park edge. Let it fade with distance so the existing traffic audio takes over naturally. **Done when** a driver can hear the transition in both directions, the driving-sound mute silences it, and an area with no mapped park stays quiet between traffic sounds. [Driving audio](../driving-audio.js)
6. **Curbside delivery bonus.** Offer optional precision parking at a delivery destination with a verified clear bay. **Done when** an ordinary handoff still pays its usual fare, and a well-parked drop-off adds the bonus exactly once.
7. **Route surface preview.** Show the approximate distance on known gravel and cobbles on the delivery offer or pickup card. **Done when** a mixed route reports only the tagged portions it actually traverses, partial first and last streets count correctly, and routes with no known rough surface have no extra callout.
8. **Driver passport.** Put a three-stamp passport in the City panel. Each stamp records where the player earned it. Show the next stamp on return and update it on the activity’s results screen. Alongside it, show the savings still needed for the next car the player wants and the deliveries remaining until taxi work opens. Keep the existing delivery levels and payouts. The first edition uses activities already playable.

   | Stamp | How to earn it | What the driver gets |
   | --- | --- | --- |
   | First outing | Deliver a parcel, park in a marked bay, or finish a solo sprint. | A dated stamp with the place name and a choice of skill goals. |
   | Skilled driver | Earn three stars on a delivery, earn three stars for parking, or beat a saved solo sprint time. | A second stamp showing the achievement and a prompt to try another area. |
   | Further afield | Finish any of those activities in a second map area. | A stamp naming both places and an exclusive garage paint the player can equip immediately. |

   **Done when** a new driver can find their first goal, a returning driver sees their next one, and a driver can finish the passport in areas without a marked parking bay. Credit milestones an existing save can verify. Stamps and paint survive reloads, and replaying a result grants each reward once. [City panel](../city-panel.js) · [Player progress](../player-progress.js) · [Garage](../garage.js)

## Model and asset plan

| Release | Reuse | Prepare for the first release |
| --- | --- | --- |
| Taxi | Current car fleet and pedestrian figures | A waiting pose or idle loop and a pickup marker. A roof light made from simple geometry is optional. |
| Shopfronts | Procedural doors, window bays and sign rendering | Three original sign faces or icons and one reusable signboard mesh. Add an awning only if the signs alone are hard to read at driving speed. |
| Photo journal | Existing landmark geometry and camera | A postcard thumbnail generated from the player's photo, plus a collection view. |
| Handling tests | Catalog cars, cones made from simple geometry, garage tuning | A cone layout, braking lines and start/finish gates. One set serves every car. |
| Delivery parking bonus | Existing marked bay and delivery receipt | A bonus line in the receipt. |
| Park ambience | Mapped park boundaries and the driving audio mixer | One synthesized daytime bird layer with distance-based volume. |
| Route surface preview | Surface profiles and the delivery route geometry | One short text line in the existing job panel. |
| Driver passport | City panel, activity results, player save and garage paint system | One reusable stamp design with three captions and one new paint swatch. |

**Art priority.** Pose the waiting passenger next so taxi pickups are easy to spot from the car. The first releases can use the existing vehicle and pedestrian models. The first bespoke art worth commissioning is the three shop signs. Keep any new external 3D asset's source and licence with the existing credits. [Model credits](../models/README.md)

**AI model choice.** These activities can run locally with game rules, map tags and geometry. For implementation assistance, GPT-6.2 Sol is a reasonable default for UI, procedural props and tests. Reserve GPT-6.2 Astra for a focused review if parking reachability, wet-surface physics or wallet consistency proves difficult. These are development-tool suggestions. The game can ship each item without an AI service.

Precision parking is complete in the [v0.58.0 changelog](../CHANGELOG.md#0580--2026-12-04).

Road surfaces are complete in the [v0.59.0 changelog](../CHANGELOG.md#0590--2026-12-04).
