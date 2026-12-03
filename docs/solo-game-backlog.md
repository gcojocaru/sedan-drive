# Solo game backlog

Proposed build order, based on the features in v0.56.0. Each item describes one playable release. The first three give the driver a new maneuver, a reason to feel the road, and a job that rewards both.

| Order | Release | Why here |
| --- | --- | --- |
| 1 | Precision parking | One bay, one maneuver and instant retry make a complete activity in a single parking lot. |
| 2 | Road surfaces | A change to steering grip, stopping distance and tire sound benefits free driving, deliveries and later jobs. Can start alongside parking. |
| 3 | Taxi shifts | Reuse delivery routing and handoffs for a passenger who cares about a smooth ride. Parking provides a natural later bonus. |
| 4 | Recognizable shopfronts | Give drivers visual destinations they can recognize from a taxi or delivery route. World artists can start this independently. |
| 5 | Neighborhood photo journal | Turn exploration into a collection. It can start with existing landmarks and gain storefront subjects as they ship. |
| 6 | Garage handling tests | Measure what a car or upgrade changes. Set the reference surface after road handling has been tuned. |

## Playable scope and acceptance

1. **Precision parking.** Offer a reverse-in challenge at a mapped outdoor lot. Reserve one empty bay before placing parked cars, check the approach and the car's whole footprint, and put the driver at a repeatable starting pose. Award a star for stopping fully inside after reversing in, another for alignment, and another for a contact-free attempt. **Done when** a driver can earn three stars, clip a neighbor and lose the clean star, and retry the same bay immediately. An area without a reachable clear bay offers no challenge. Start with the existing parking planner and collision geometry. [Street furniture](../street-furniture.js)
2. **Road surfaces.** Read the mapped road's `surface` tag and start with asphalt, gravel and cobblestone or setts. Give each a tire sound and a calibrated grip or vibration response. Layer these over weather and tires. **Done when** the same car braking from the same speed travels farther before stopping on gravel than on dry asphalt, cobbles are audible without a controller, and an untagged road keeps today's paved-road handling. [Driving physics](../drive-core.js) · [Audio](../driving-audio.js) · [Gamepad](../gamepad.js)
3. **Taxi shifts.** Start with one waiting passenger, one reachable named destination and one fare. Stop at the curb to board and unload. Use braking, cornering and collisions to calculate a comfort tip. Show the base fare and tip separately. **Done when** two runs on the same route can earn different tips and completing or retrying a handoff credits the wallet only once. A standard curb stop works anywhere the router can find one. Scoring a precision stop can follow once parking is proven. [Delivery jobs](../delivery.js) · [Pedestrian figures](../pedestrian-figures.js) · [Wallet](../player-progress.js)
4. **Recognizable shopfronts.** Add a bakery, pharmacy and café sign to the existing shopfront bays. Match a mapped business to its street-facing entrance and use its recorded name when available. **Done when** all three categories are recognizable from the driving camera, signs face the street, and an ambiguous business-to-building match keeps the existing generic frontage. [Building fronts](../building-fronts.js) · [Signs](../sign-mesh.js)
5. **Neighborhood photo journal.** Offer up to three named, reachable subjects in the current area, such as a station, park entrance or shop. At the shutter press check distance, framing and visibility, then save a small postcard with the place and street when known. **Done when** a correctly framed shot survives a reload, looking away or through a wall earns nothing, and revisiting a place updates its postcard without duplicating the entry. [Photo Mode](../photo-mode.js) · [Landmark placement](../sign-layout.js)
6. **Garage handling tests.** Give the selected car and installed upgrades a dry reference lane with a 50-to-0 km/h braking test and a short timed slalom. Record stopping distance, slalom time and cone contacts against car and upgrade setup. **Done when** the driver can repeat the same start, compare stock and upgraded brakes side by side, and see separate results for two cars. The current closed track uses the stock sedan. Supporting selected cars and garage tuning in the test is part of this item. [Car catalog](../car-catalog.js) · [Garage](../garage.js) · [Test track](../drive-track.js)

## Model and asset plan

| Release | Reuse | Prepare for the first release |
| --- | --- | --- |
| Parking | Player car, parked fleet and outdoor lot geometry | A terrain-following bay outline and a reverse-entry arrow, both drawn in game. |
| Surfaces | Road mesh, weather shading, audio and rumble | Three surface profiles and distinct tire sounds. Start with synthesized audio and existing materials. Assess gravel and cobble textures on the same test street. |
| Taxi | Current car fleet and pedestrian figures | A waiting pose or idle loop and a pickup marker. A roof light made from simple geometry is optional. |
| Shopfronts | Procedural doors, window bays and sign rendering | Three original sign faces or icons and one reusable signboard mesh. Add an awning only if the signs alone are hard to read at driving speed. |
| Photo journal | Existing landmark geometry and camera | A postcard thumbnail generated from the player's photo, plus a collection view. |
| Handling tests | Catalog cars, cones made from simple geometry, garage tuning | A cone layout, braking lines and start/finish gates. One set serves every car. |

**Art priority.** Build the bay markings first, tune road feedback second, then pose the passenger. The six first releases can use the existing vehicle and pedestrian models. The first bespoke art worth commissioning is the three shop signs. Keep any new external 3D asset's source and licence with the existing credits. [Model credits](../models/README.md)

**AI model choice.** All six activities can run locally with game rules, map tags and geometry. For implementation assistance, GPT-6.2 Sol is a reasonable default for UI, procedural props and tests. Reserve GPT-6.2 Astra for a focused review if parking reachability, wet-surface physics or wallet consistency proves difficult. These are development-tool suggestions. The game can ship each item without an AI service.
