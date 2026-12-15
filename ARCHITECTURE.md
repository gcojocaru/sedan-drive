# Architecture

Where the code is today, where it is going, and the rules every PR follows to get there. CLAUDE.md has the detail on
how each part works; this file says how the parts may fit together.

## Decisions

- **No build step.** Plain HTML + native ES modules, libraries vendored under `vendor/<name>-<version>/` and loaded
  through each page's import map with SRI hashes. GitHub Pages serves the repo root as it is. No bundler, no
  TypeScript, no runtime CDN, no npm dependencies. One exception: Cloudflare Turnstile's script (the CAPTCHA for a
  browser's first online sign-up, `player-progress.js`) must load from Cloudflare, which doesn't allow copies.
- **Assets are files in the repo.** Models in `models/`, photo textures in `textures/` (CC0, each credited in
  `textures/README.md`), loaded by the module that uses them. Nothing third-party that isn't freely licensed.
- **Tests run on Node's built-in runner** (`node --test`, Node 22+), with no test dependencies. They cover pure code;
  rendering is checked in the browser.
- **Refactor first, in short PRs.** The steps under [Migration](#migration) land as behaviour-neutral PRs, in order.
  Feature PRs written meanwhile already follow the [rules](#rules-for-every-pr) for the code they add.

## Today (Nov 2026)

| File | Lines | What it is |
|---|---|---|
| `drive-map.js` | 812 | Real-map page: loading screen, time of day and weather choice, car, game loop, HUD |
| `run-page.js`, `run-scene.js` | — | City Run controls, course map, results, shared city and cameras |
| `run-course.js`, `run-park.js`, `run-session.js`, `runner-model.js` | — | Course selection, training park, effort model and articulated runner |
| `map-picker.js` | 141 | The real-map page's title menu and map picker (search, GPS, featured and recent places, the car) |
| `region-build.js` | — | Everything built for one region: the world, the lane graph and lights, traffic, pedestrians, trams, buses, trolleybuses and cyclists |
| `other-drivers.js` | 117 | Other players wired to the real-map page: the car link, their cars drawn and crashed into, the Drivers panel and its HUD button |
| `progress-panels.js` | 158 | The player's save on the real-map page: wallet line, every save, and the Garage, City and Profile panels it feeds |
| `race-control.js` | 294 | The races wired to the real-map page: courses here, the grid, countdown, solo ghost, shared heats, the Race panel and status |
| `sky.js` | — | `createSky()`: the real sun position, sky canvas, drifting cloud dome, sun/moon/sky lights, shadow box, fog (warmer towards a low sun) and exposure for a time of day and weather; rain, snow and lightning |
| `atmosphere.js` | — | Height and distance haze for streets and skyline |
| `window-glass.js` | — | Window tint, angle response and shared street reflections |
| `cloud-layer.js` | — | The photographed cloud layer, tinted for the light (`drawClouds`) |
| `far-shadow.js` | — | The far sun shadow past the near shadow box: a coarse map of what stands still, blended in the sun's shader (Medium, High) |
| `weather.js` | 48 | `weatherNow()` (Open-Meteo: current weather, snow depth, recent rain and UTC offset, real-map page), WMO code table, `WEATHERS` presets, `groundOf()` (wet, snow, grip), `solarHour()` |
| `world.js` | 323 | Area tag table and `buildWorld()`, which runs one builder per feature: its own (`parseElements`, `groundLayers`, `areaLookup`) and those in the two below |
| `road-paint.js` | — | Bus lane lettering, stop bays, cycle crossings and breaks in lane markings (pure) |
| `world-roads.js` | — | Road and path tag tables; `layRoads`, `roadLookup`, `paintCrossings`, `layRailways` |
| `world-street.js` | 155 | `buildWalls`, `plantTrees`, `streetLamps`, `signClearance`, `camPosts` |
| `buildings.js` | 364 | `buildBuildings()`: building tag tables, walls and roofs per footprint (parapets, eaves), building parts, shopfronts, the facade shader and roof textures, `inBuilding` |
| `shopfronts.js` | — | Match business tags and points to a ground-floor footprint and street door |
| `shopfront-mesh.js` | — | Draw facade signs with category icons and names in a shared texture atlas |
| `entrances.js` | — | Window bays cleared by doors, entrance trim and steps down to pavement height |
| `public-spaces.js` | — | Tree rows along urban streets and seating along promenades and park paths |
| `planting.js` | — | Hedges, gardens, flower beds, residential borders, grass and tree pits |
| `planting-mesh.js` | — | Tiled shrubs, seasonal foliage, flowers, grass and tree grates |
| `building-relief.js` | — | Packing wall and roof normals and applying them to the shared building materials |
| `facade-parts.js` | — | Facade depth: balconies, railings, sills, shutters and loggia balconies on the window bays, by style and region, and what the walls weather from (pure) |
| `facade-mesh.js` | — | The facade parts on screen: instanced boxes and wrought-iron panels per square, shown near the camera |
| `world-kit.js` | 87 | three.js and tag helpers shared by the two above: `fillPoly`, `makeTex`, `tagColor`, `num`, …, and `weatherLook(shadeUniforms, roadReflections)`, the wet and snowy surface shader |
| `terrain.js` | — | Decode Mapzen Terrarium tiles and sample a centre-relative height grid |
| `bridge-decks.js`, `bridge-mesh.js` | — | Grade the approaches and banks of bridges over water; decks over land as a second level (`dryDecks`, `onLevel`, which also takes a tunnel's floor); the deck structure, piers and railings |
| `water-levels.js` | — | Estimate a shared level for adjoining water polygons |
| `terrain-surface.js` | — | Fit mapped surfaces to the triangles of the terrain grid |
| `car-ground.js` | — | Wheelbase grade and cross-slope for the player and traffic |
| `map-data.js` | — | `loadArea()`: the grid squares round a place, from the IndexedDB cache or `area-fetch.js`, saved per square |
| `area-tiles.js` | — | The map's fixed grid of squares (zoom 15): bounds, squares round a box, split, merge and clip |
| `area-fetch.js` | — | Racing download: proxy and Overpass servers two at a time, the simplified map meanwhile when they're slow |
| `places.js` | — | Featured places, Surprise me and recent places for the picker |
| `hints.js` | — | Just-in-time hints on the real-map page |
| `rooftops.js` | — | What stands on the roofs: chimney stacks and pots, AC units, vents, lift housings, aerials (pure) |
| `church-fronts.js` | — | Arched windows, entrance and belfry artwork, clock hands |
| `utilities.js` | — | Placement of traffic cabinets, utility poles and wires |
| `utility-mesh.js` | — | Instanced street fittings and cable spans |
| `church-towers.js` | — | Churches and bell towers: their spires, pyramids and onion domes by country, and a tower for a church mapped without one (pure) |
| `ground-detail.js` | — | Local contact shadows, wheel paths, roadside dirt and drain splashes in a moving texture (pure) |
| `canyon-shade.js` | — | `shadeGrid()`: how much sky the ground sees, from the building footprints (baked canyon shade); `builtUp()`: how built-up the area is; `directShare()`, `aoKeep()`: the sun's share of the light, which ambient occlusion spares |
| `geom.js` | 204 | Pure geometry: strips, polygons, oriented boxes, roof clipping, coastline → sea |
| `drive-track.js` | 249 | Test-track page (`Drive.html`): track, surface, lap timing, sky |
| `drive-core.js` | 256 | Driving shared by both drive pages: `readKeys`, `rigCar`, physics `step` (with grip and sliding), `syncCar`, `chaseCamera`, speed/gear readouts (`kmhOf`, `gearOf`) |
| `speedo.js` | 164 | The speedometer on both drive pages: a larger round LED dial on a desktop, a compact pill under the touch controls; two looks, `modern` and `retro`, `setStyle()` picks and stores; `gaugeAt()` is pure |
| `sedan-viewer.js` | 108 | Viewer page (`Sedan.html`): studio lights, contact shadows, light toggles, views |
| `sedan-model.js` | 662 | `buildCar()` and the axle constants `FA`, `RA`: the one procedural car, used by the drive pages and model viewer |
| `vaz-model.js` | 46 | `loadVaz()`: VAZ-2101 from `models/vaz-2101.glb` in `buildCar()`'s shape |
| `car-catalog.js` | 62 | The cars the real-map picker offers (sedan, VAZ and four Sketchfab models), their colours, their driving props, rated figures and engine voices (`carProps`, `carSpec`, `carStats`, `carVoice`), and which one a stored id or design number names |
| `sketchfab-car.js` | 282 | `loadGlbCar()`: a downloaded `.glb` fitted to `buildCar()`'s shape (axes, wheels, paint, glass, lamps, collision outline) |
| `wheel-corners.js` | 18 | `cornerHubs()`: which wheel-named hub is the wheel of each corner, so a steering wheel or spare named one too stays put |
| `three-d-stage.js` | 412 | Viewer web component (renderer, orbit, GLB/OBJ export) |
| `area-travel.js` | — | The next region when crossing an edge, boundary confirmation and cooldown |
| `driving-audio.js` | — | Shared engine, tyre, crash, horn, traffic and tuning synthesis, per-tab mute, and `park`/`hold` suspension (parked radio mode, photo mode) |
| `gearbox.js` | — | The automatic gearbox and engine revs of the driven car (pure) |
| `street-furniture.js` | — | Outdoor parking rows, mapped furniture, café terraces, the places people stop, and static collision geometry |
| `lamp-posts.js` | — | Street lamps where the map has them: mount, size, light colour, and the arm towards the street |
| `kerb-parking.js` | — | Which streets have cars parked along their kerbs and painted bike lanes, widening a street for those strips, the rows of cars in them and the bike lanes' symbols |
| `tree-kinds.js` | — | What each mapped tree is: kind, height, crown width and whether it's bare, turning or in leaf on today's date |
| `area-props.js` | — | What furnishes mapped areas: pitch markings with goals, hoops or a net, playground equipment, market stalls, cemetery headstones (pure) |
| `furniture-mesh.js` | — | Instanced street furniture, parked cars, area props and pitch lines |
| `sign-layout.js` | — | Street and landmark names and curbside placement |
| `sign-mesh.js` | — | Sign atlas, two-sided boards and instanced posts; the traffic signs' faces per region |
| `road-signs.js` | — | Stop, give-way, one-way, no-entry and speed signs and where they stand; give-way lines and turn arrows on the lanes (pure) |
| `wall-ads.js` | — | Painted ads on bare gables and flags on town halls and embassies: where they go (pure) |
| `ad-mesh.js` | — | The posters, gable ads and waving flags on screen |
| `street-covers.js` | — | Where manhole covers and drain grates lie along the streets (pure) |
| `cover-mesh.js` | — | The manhole covers and drain grates on screen: instanced iron decals |
| `road-layout.js` | — | Pure lane, junction and spawn geometry, and the country the map data lies in |
| `traffic.js` | — | Traffic on the real map: lane graph, traffic lights, car following, junction claims (stopping and giving way at the signs), spawning around the player |
| `traffic-signs.js` | — | The signs as traffic minds them: speed limits from the tags, which lanes have a stop or give-way line, the lines a car ran (a red light's, a stop sign's) (pure) |
| `traffic-cars.js` | — | The traffic cars on screen: instanced bodies, paint, brake lights and night glows |
| `fleet.js` | — | The street fleet's body styles (saloon, hatchback, estate, van, taxi) and how common each is (pure) |
| `player-cars.js` | — | Other players' cars on screen as they are: username labels and the full model for the nearest few |
| `multiplayer.js` | — | Other drivers on the real map: the car server's username-capable wire format, the shared frame, timestamped snapshot interpolation with bounded velocity prediction, the connection (pure) |
| `profile-panel.js` | — | The Profile panel (Y): driver name, level, where the save is kept and the record |
| `drivers-panel.js` | — | The Drivers panel: connection state, who's nearby, driver name and an invite link (pure helpers, tested) |
| `safely.js` | — | Run a part of the frame so an error in it is reported, not fatal (pure) |
| `app-version.js` | — | Shared release label from the local package manifest |
| `storage.js` | — | Browser storage that never throws (`stored`, `keep`, `storedKeys`, `forget`), for all four pages |
| `time-choice.js` | — | Time of day and weather choice on the real-map page: the T/E cycle, the hour and weather to show, the status line, the minute tick |
| `delivery.js` | — | Parcel stops on connected, directed lanes, pickup/drop-off state, the clock, damage, fines and pay |
| `delivery-hud.js` | — | Current job prompt, countdown, receipt, road marker, and the route to the stop (minimap line, arrows on the road) |
| `online-store.js` | — | The player's save online in Supabase: anonymous sign-in, GitHub sign-in linked to it (PKCE), one row per player, compare-and-swap writes |
| `garage.js` | — | What delivery money buys (upgrades, paint), the wallet, and what the upgrades do to the car |
| `areas.js` | — | Owning squares of the map: free start squares, prices, buying the squares ahead |
| `delivery-log.js` | — | The last 200 deliveries and the dashboard's numbers |
| `skill.js` | — | The skill layer's combo: near misses, drifts and clean corners, what a combo pays (pure) |
| `skill-hud.js` | — | The combo on screen: the strip, the banked or lost toast, the best combo per area |
| `city-panel.js` | — | The City panel: the delivery dashboard (with the last taxi rides), and the map of squares (buy, fast travel) |
| `garage-panel.js` | — | The garage dialog: the selected car and its stats (with the live stat bars, their next-level ghosts and the stock tick), ownership, upgrade levels and prices, paint swatches |
| `minimap-labels.js` | — | Nearby street and address labels, footprint anchors and label spacing |
| `traffic-lights.js` | — | Traffic light poles and signal heads on screen, the lamp that's on |
| `pedestrians.js` | — | Pedestrians on the real map: the walk network (sidewalks, crosswalks, corners, footways, crossings, zebras), people who walk it, wait to cross (at a zebra, holding the traffic) and step out of the way |
| `pedestrian-figures.js` | — | The pedestrians on screen: instanced figures, clothes colours, swinging limbs |
| `minimap.js` | — | North-up driving minimap and car marker, drawn on supplied canvases |
| `building-fronts.js` | — | Which buildings are underground, facade layout (style by region, monuments, storeys, window bays, doors, shop windows, mansards), atlas drawing on a supplied canvas context, and the photo surfaces: which a building's walls and roofs take (`wallLayer`, `roofLayer`), the drawn zinc (`zincSheet`) |
| `vector-fallback.js` | 150 | OpenFreeMap vector tiles → Overpass-shaped elements (monuments from the poi layer, the country from Nominatim); far building outlines and heights for the skyline |
| `skyline.js` | — | Which far buildings the skyline draws: thinned outlines, the most prominent within a budget (pure) |
| `skyline-mesh.js` | — | The far skyline on screen: plain blocks, hazed, windows by day and lit at night |
| `flyover.js` | — | The intro flight over the area's landmark down to the car (pure) |
| `radio.js` | — | Car radio for both drive pages: `stationsNear()` (radio-browser.info, real-map page), presets (test track), `radio()` player with station list selection, volume control and static fade, `radioHud()` HUD & banner |
| `parked.js` | — | Parked radio mode (K) on both drive pages: stops the render loop, engine and world, and shows a full-screen station list wired to the radio (`stationLine()` is pure) |
| `quality.js` | — | Graphics tiers, the device's default, pixel budget and dynamic resolution (pure) |
| `car-fx.js` | — | Tyre smoke, skid marks, spray and sparks |
| `weather-fx.js` | — | How dirty the car gets, how much the beams show in the air, which manholes steam in the cold (pure) |
| `car-grime.js` | — | Rain beads and dirt on the car's paint, the headlight beams in fog and rain |
| `street-steam.js` | — | Steam from the manholes in the cold |
| `rail-traffic.js` | — | Trams and trains on the mapped rails: routes, timetable, bodies to keep clear of (pure) |
| `rail-cars.js` | — | The trams, trains and buses on screen: instanced cars in their line's livery |
| `transit-models.js` | — | The shapes of the trams, trains and buses: rounded bodies, cab ends, doors, windows, roof gear, bogies and the bus's wheels |
| `trolleybus.js` | — | Directed kerbside runs, wire supports and contacts (pure) |
| `trolley-mesh.js` | — | Trolleybus wire spans, suspension brackets, poles and moving collectors |
| `buses.js` | — | Buses on the mapped bus lines: their stops in order, the way by road, stops, lights and the car ahead (pure) |
| `cyclists.js` | — | Cyclists in the bike lanes and on cycle paths: the network, riders who wait at lights and stop for the car (pure) |
| `cyclist-figures.js` | — | The cyclists on screen: instanced bikes (spoked wheels and the crank turning) and riders, legs on the pedals |
| `road-tunnels.js` | — | Road tunnels as a lower level: ramps, the floor's depth, open cutting or covered tube, the ground cut away over the cutting (pure) |
| `tunnel-mesh.js` | — | Road tunnels on screen: retaining walls and coping, the tube's walls, ceiling and lights, headwalls |
| `post-fx.js` | — | Glow, tone mapping, colour grade and FXAA (Medium, High) |
| `wet-roads.js` | — | Half-resolution reflections on wet roads (High, reversed depth) |
| `screen-depth.js` | — | Shared view-space reconstruction for ambient occlusion and reflections |
| `screen-ao.js` | — | Small-scale ambient occlusion from the reversed depth buffer, sparing direct sunlight (Medium, High) |
| `car-probe.js` | — | Live street reflections on the car and nearby windows |
| `car-lamps.js` | — | Glows on the driven car's lamps and their light on the road behind |
| `car-merge.js` | — | The driven car's still parts merged into a few meshes |
| `perf-hud.js` | — | Performance readout for both drive pages (`?perf`, Shift+P) |
| `gamepad.js` | — | Gamepad for both drive pages: analogue steer, gas and brake, buttons that press keys, rumble |
| `photo-mode.js` | — | Photo mode on both drive pages: the game held still and silent, the HUD hidden, an orbit camera, Save picture |
| `toast.js` | — | Short messages (toasts) on both drive pages |
| `hud-menu.js` | — | The real-map HUD's Menu button: secondary actions behind one toggle |
| `result-card.js` | — | The results card after a delivery: receipt, pay, stars, level progress |
| `touch.js` | — | On-screen driving controls for touch screens, both drive pages: `touchControls(extras)` sends the keydown/keyup each button's key would, and returns `steer()`, the analogue steering zone |
| `osm-query.js` | 37 | Overpass query, cache key, start-point grid, servers; shared with the proxy |
| `proxy/worker.js` | 69 | Cloudflare Worker that caches map downloads |

What already works well and stays: the Overpass-shaped `elements` list as the single contract between map sources
and the world builder; `osm-query.js` shared by browser and Worker so the proxy only runs the game's query; I/O passed
in (`fetchVectorArea(lat, lon, fetchFn)`); named meshes; versioned storage keys.

Every module is under ~600 lines except `sedan-model.js` (`buildCar`, the whole car) and `drive-map.js` (its `startGame`, being split
along its jobs: the picker, the region's build, the other drivers and the progress panels are out), and three functions are past
~150 lines: `buildCar`, `startGame` in `drive-map.js` and `finishCorner` in `russian-hill.js`. Split those along their
jobs in refactor PRs, as `time-choice.js` came out of `startGame`; keep everything else inside the limits.

## Target

Pages hold markup, CSS, the import map and one `<script type="module" src>`. All logic lives in modules at the repo
root, one copy each. Page URLs don't change.

| Module | Owns | May import |
|---|---|---|
| `drive-map.js` | Real-map page entry: loading screen, time of day, game loop wiring | everything below |
| `run-page.js` | City Run page entry, inputs, results and course map | `run-scene`, `run-course`, `run-session`, `app-version`, `storage` |
| `run-scene.js` | Region loading, street simulation, route markers, cameras and renderer | `three`, `map-data`, `area-tiles`, `terrain`, `region-build`, `world-kit`, `sky`, `cloud-layer`, `post-fx`, `quality`, `storage`, `run-park`, `run-course`, `runner-model` |
| `run-course.js` | Walking graph to a repeatable course, position, direction and grade | `geom`, `traffic` |
| `run-park.js` | Local park elements and elevation | `area-tiles`, `geom`, `terrain` |
| `run-session.js` | Effort, stamina, distance, time and splits | nothing |
| `runner-model.js` | Runner mesh and stride animation | `three`, `world-kit` |
| `map-picker.js` | `showPicker()`, `reverseName(lat, lon)`, `LS_CAR`: the title menu and the map picker; Drive stores the place and reloads on its address | `car-catalog`, `delivery`, `player-progress`, `area-tiles`, `osm-query`, `places`, `storage` |
| `region-build.js` | `buildRegion(world, data, region, terrain, { Q, say, corner, frustum })` → `buildWorld()`'s map plus `graph`, `lightsView`, `props`, `traffic`, `trafficView`, `onlineView`, `walks`, `people`, `figures`, `bayMarker`, `steam`, `railNet`, `railView`, `buses`, `busView`, `riders`, `riderFigures`, `DRIVERS`. `stepStreet()` advances street traffic for both modes | `world`, `geom`, `traffic`, `traffic-cars`, `traffic-lights`, `pedestrians`, `pedestrian-figures`, `street-furniture`, `parking-marker`, `street-steam`, `rail-traffic`, `rail-cars`, `buses`, `road-layout`, `trolleybus`, `trolley-mesh`, `cyclists`, `cyclist-figures`, `kerb-parking`, `far-shadow`, three |
| `other-drivers.js` | `otherDrivers(c)` → `net`: `{ drivers, bodies, solid, cars, link, linkState, username, bumped, slowing, remote }` and `frame(t)`, `clear()`, `sync(dim, eye)`, `goOnline()`, `update()`, `redraw()`, `rename(name)`, `repaint()`, `copyText(text, message, key)`: our pose out over `carLink`, theirs in as cars to draw (`player-cars`) and bodies to hit, the Drivers panel and its HUD dot; `c` hands in the page's live state by getters | `multiplayer`, `drivers-panel`, `player-cars`, `car-catalog`, `garage`, `drive-core`, `traffic`, `race`, `area-tiles`, `region-build`, `storage`, three |
| `progress-panels.js` | `progressPanels(c)` → `pp`: the save as last read (`wallet`, `garage`, `squares`, `log`, `cars`, `taxiRides`) and `tuning` (`carTuning`), `save(action, label)`, `refresh()`, `status(message)`, `showWallet()`, `cheapest()`, `openGarage()`, `openCity()`, `openProfile()`, `listen()` (other tabs' saves); `c.applied({ state, paintChanged, tyresChanged, mapChanged })` lets the page update the car, the name online and the edge's offer | `delivery`, `delivery-log`, `city-panel`, `area-tiles`, `car-catalog`, `garage`, `garage-studio`, `garage-panel`, `profile-panel`, `map-picker`, `storage` |
| `drive-track.js` | Test-track page entry: track geometry, lap timing | `drive-core`, `speedo`, `sedan-model`, `radio`, `parked`, `touch`, `photo-mode`, `toast`, `gamepad`, `world-kit`, `quality`, `perf-hud`, `car-merge`, `post-fx`, `car-probe`, `car-fx`, `app-version`, `storage` |
| `sedan-viewer.js` | Viewer page entry: studio environment, light toggles, views, export | `three-d-stage`, `car-studio`, `sedan-model`, `app-version`, `storage` |
| `race-control.js` | `raceControl(g)` → `{ race, session, tick, follow, status, view, draw, open, leave, tryInvite, newRegion, openInvite }`: the real-map page's races (courses per region, grid, countdown, solo ghost, shared heats through the car link, the Race panel, status strip and best times). `g` is the page: what it changes (region, map, link, car level, delivery…) as getters, the rest as callbacks. Touches the DOM only when called | `race`, `race-ghost`, `race-session`, `race-hud`, `race-panel`, `delivery`, `traffic`, `multiplayer`, `area-tiles`, `car-catalog`, `storage` |
| `sedan-viewer.js` | Viewer page entry: studio environment, light toggles, views, export | `three-d-stage`, `sedan-model`, `app-version`, `storage` |
| `race-control.js` | `raceControl(g)` → `{ race, session, tick, follow, status, view, draw, open, leave, tryInvite, newRegion, openInvite, reset }` (`reset()`: R in a race, back on the route; false when not racing): the real-map page's races (courses per region, grid, countdown, solo ghost, shared heats through the car link, the Race panel, status strip and best times). `g` is the page: what it changes (region, map, link, car level, delivery…) as getters, the rest as callbacks. Touches the DOM only when called | `race`, `race-ghost`, `race-session`, `race-hud`, `race-panel`, `delivery`, `traffic`, `multiplayer`, `area-tiles`, `car-catalog`, `storage` |
| `drive-core.js` | Driving shared by both drive pages: keys, physics step, the body on its springs (`lean`, also for other players' cars, with `steerFor`), wheel/steering/lamp sync, chase camera, speed/gear readouts (`kmhOf`, `gearOf`). Pages pass in their tuning (`power`, `idle`, `vtop`, `brake`, and the car's handling `grip`, `steer`, `roll`, 1 when left out), and `repaint(C, hex)` colours the car's `paint`; `setBeams(C, low, high)` switches the headlight beams and `syncCar` lights the lamps (`LAMPS`); the ground under the car (`vmax`, `drag`, `rough`, `grip`, optional `height(x,z)`) and collisions; the gearbox and the brakes' build-up run inside `step()`; the car's outline (`BODY`, `bodyHit`), `roomAhead` (room to drive off) and `rearGap` (the parking sensors' gap behind the car, `SENSE`); `stopCar(st)` (a reset); `attitude` (the tail stepping out near the limit, `ATT`, drawn by `syncCar`), `LOCK` and `steerGeo` (the steering's reach); `chaseCamera` → `kick(speed)` (a crash), `rear` (looking back over the boot while backing slower than `REVERSE_LOOK`), a yaw on a critically damped spring (`FOLLOW`) that leans into corners (`LEAN`) and shakes on a rough road (`update(…, bumps)`); `fovFor(fov, aspect)` (each camera's field of view for the screen's shape, set on 16:10, `FOV_ASPECT`); `orbitPose` (the camera round the car before the start) and `nextCamera(mode, inside)` (C's cycle, skipping the
driver's seat when a car has no cabin) | `car-ground`, `gearbox` |
| `speedo.js` | `speedometer()` → `update(st, s)`, `setStyle('modern'|'retro')`, `style`: the round speed and gear dial on both drive pages, a pill under the touch controls; `gaugeAt(kmh)`, `MAX_KMH`, `SEGMENTS`, `SWEEP`, `START`, `speedoStyle(v)`, `SPEEDO_KEY` (`sedan-speedo-style-v1`) | `drive-core`, `storage` |
| `flyover.js` | `pickLandmark(blds, x, z, ground)`, `flyover(car, end, landmark, solid)` → `{ seconds, at(u) }`: the intro flight | nothing |
| `app-version.js` | Show the current release on all four game pages | nothing |
| `safely.js` | `safely(report, limit)` → `run(name, fn)`: a part of the frame that may fail without stopping the game | nothing |
| `storage.js` | `stored(key)` (parsed JSON, else the text, else null), `keep(key, value)`, `storedKeys(prefix)` and `forget(key)`: localStorage that never throws, for every page | nothing |
| `time-choice.js` | `nextChoice`, `hourIn`, `weatherIn`, `clock`, `civilHour`, `timeText`, `minuteTick`: the real-map page's time and weather choice | `weather` |
| `profile-panel.js` | `profileView(state, { saved, bests, now, account })` (pure, tested) → the driver's name, level and the way to the next, where the save is kept, since when, and the record; `profilePanel(root, { rename })` → `draw(view)`: the Profile dialog | `delivery`, `delivery-log`, `car-catalog`, `drivers-panel` |
| `delivery.js` | Select reachable stops and advance an area-local job, a round of drop-offs; `JOB_LEVELS`, `levelOf`, `levelText`, `CARGO`; `allowedTime`, `afterCrash` (with the padding's cushion), `deliveryPay`, `receiptText`; fines for red lights and knocking into pedestrians (`FINE`, `KNOCK_FINE`) | nothing |
| `result-card.js` | `resultCard(chime)` → `show(receipt, jobs, levelUp)`, `hide`: the results card after a delivery | `delivery` |
| `delivery-hud.js` | Drive the HUD (job, countdown, damage and fines, the stop's ring and beam) and place the active stop in the scene; the way there (`routeTo`, planned again when the car strays) as `route` for the minimap and arrows on the road (`delivery_route`); `paid(receipt)` hands the pay to the page, `level()` says what level to plan jobs at, `cargo` is what's aboard | `delivery`, `traffic`, `geom`, three |
| `race.js` | Deterministic street courses, swept finish gate, solo timing, shared countdown, grid, invite links and personal bests; `routePose` (where R puts a racing car back on the route) | `traffic`, `geom` |
| `race-ghost.js` | Samples and interpolates solo drives, measures the halfway split and saves the fastest replay per route on the device, the newest `GHOSTS` (20) of them | `race`, `geom`, `storage` |
| `race-session.js` | Connection-scoped heat membership and projection of the finish gate to shared coordinates | — |
| `race-hud.js` | The start ring, checkered finish ring and its beam, the route chevrons and the collision-free solo ghost, made per region | `race`, `geom`, `traffic`, `traffic-models`, three |
| `race-panel.js` | The Races panel (courses with bests, ready screen with Start race and Copy race invite, live standings, Race again/Leave, custom A→B set with the car) and the finish card | `race` |
| `garage-studio.js` | Loads and releases the selected preview model and applies the fitted paint. The garage and standalone viewer share the stage and studio lighting. | `car-catalog`, `drive-core`, `three-d-stage`, `car-studio` |
| `garage-panel.js` | `garagePanel(root, choose, carId)` → `draw(garage, wallet, cars, selected)` (cars: the ids owned; the selected car can be bought or driven, `car:<id>`): the shop in the garage dialog, with the selected car's `carSpec`/`carStats` lines and six stat bars in Specifications (props × `carTuning`, the next level ghosted, the stock car ticked; cornering and steering from the car alone) | `garage`, `car-catalog` |
| `delivery-log.js` | `readLog`, `logDelivery`, `logStats`, `dayOf`, `LOG`: the delivery log and its statistics | nothing |
| `city-panel.js` | `cityPanel(root, { buy, travel })` → `draw(view)`: the City panel's dashboard and map (Leaflet, the page's global `L`) | `delivery`, `area-tiles`, `areas` |
| `skill-hud.js` | `comboHud({ flash, bank, chime, area })` → `frame(dt, car, cars, ctx)`, `best`, `hide()`: runs the combo each driving frame, draws the strip, toasts the outcome, banks the pay through `bank(pay)` and keeps the best combo per area (`sedan-skill-best-v1`) | `skill`, `storage` |
| `player-progress.js` | Migrates existing progress and commits each delivery, garage purchase, car purchase, square purchase, taxi fare (paid once, kept in `taxiRides`, the last `TAXI_RIDES`) or banked combo (`combo(pay)`, capped at `MAX_PAY`) in one IndexedDB transaction, and after the first one asks the browser to keep the save (`navigator.storage.persist()`). Cleans every record it opens. With `SUPABASE` set, the online row is the save and IndexedDB its copy. `finishSignIn()` completes a GitHub sign-in when the page comes back from it; `progress.account()`, `progress.signIn()`. | `garage`, `areas`, `delivery-log`, `car-catalog`, `skill`, `storage`, `online-store`, `multiplayer` (`validUsername`) |
| `online-store.js` | `onlineStore({ url, key }, { fetch, load, save, captcha, trip })` → `{ signedIn, account, signIn(provider, back, link), finish(query), transact(change) }`: anonymous Supabase sign-in, GitHub linked to it or signed in to on another device (PKCE; `trip` keeps the round trip), and one `progress` row per player, changed by compare-and-swap on `version`; `SUPABASE` (null: off) | nothing |
| `skill.js` | `comboTracker({ budget })` → `step(dt, car, cars, { on, road, limit, hb, foul })` → `{ banked: { points, mult, pay } }` or `{ lost }`, `combo` (for the strip), `budget`; `nearPoints`, `comboPay`, `MAX_PAY`, `WINDOW`, `NEAR`, `CORNER`: near misses with traffic, drifts and clean corners, the multiplier, and the capped pay | nothing |
| `areas.js` | `readSquares`, `missing`, `priceOf`, `grant`, `buySquares`, `forSale`, `ownedBlock`, `PRICE0`, `RISE`: the map squares owned and what the next cost | nothing |
| `garage.js` | `UPGRADES`, `PAINTS`, `readGarage`, `readWallet`, `earn`, `price`, `buy`, `carTuning`: what delivery money buys and what it does to the car | nothing |
| `minimap.js` | Cached raster of real-map geometry, car and goal markers, the route to the stop as a line, traffic as dots | `minimap-labels`, `delivery` |
| `minimap-labels.js` | Nearby names and address numbers on the supplied canvas | `geom` |
| `multiplayer.js` | Buffered binary car snapshots placed by each car's send time (v5), v4 race controls, relay clock synchronization, reconnect and v4/v3 fallback; `softBump(me, other)`: this car's half of a soft bump between two players | — |
| `drivers-panel.js` | `driversPanel(root, { toggle, rename, invite })` → `draw(view)` (view: `{ online, started, status, name, cars, x, z }`); `driverStatus({ online, started, status, nearby })` → `{ tone, title, detail }`; `nearbyDrivers(cars, x, z, max)` → nearest first; `nameField(name, rename)`: the driver-name box, shared with the Profile panel | `multiplayer` |
| `player-cars.js` | `playerCars(scene, make, { max, height })` → `sync(cars, lit, eye, look)` → the Set of cars drawn with the full model; `max` may be a number or a function (a race keeps at least four racers in their real cars); `make(type)` is a `car-catalog.js` index, kept per type | `drive-core`, `car-merge`, `world-kit`, three |
| `fleet.js` | `FLEET` (each body style's shape, side windows, roof sign and `share` of the traffic), `fleetType(n)` → the style for a car's number | nothing |
| `traffic-cars.js` | `trafficCars(scene, max, glowTex, height)` → `sync(cars, lit)`, `level(car)` (the height a car was last drawn at): instanced car bodies posed from `traffic.js` cars (and other players' from `multiplayer.js`; a car's `y` is the level it's on, its `color` its own paint; its body style from `fleetType`) | `car-ground`, `world-kit`, `traffic-models`, `fleet`, three |
| `traffic-lights.js` | `trafficLights(scene, signals, glowTex)` → `sync(lit)`: the signal heads in `graph.signals`, showing their `state`, and the pedestrian signals their `walk` | three |
| `pedestrian-figures.js` | `pedestrianFigures(scene, max)` → `sync(people)`: instanced figures posed from `pedestrians.js` people; `SKIN`, `SHIRT`, `PANTS`, `HAIR` (the colour sets the cyclists share) | `world-kit`, three |
| `pedestrians.js` | `walkGraph(roads, paths, junctions, { armBack, roadAt, crossings })` → `{ nodes, edges }` (crossings marked `zebra` make zebras), `createPedestrians(walks, { rand, max, radius, half, seen, seats })` → `people`, `setMood`, `crossing`, `held` (the zebras traffic stops for), `ranZebra(held, ax, az, bx, bz)`, `step(dt, player, cars, signals)`, `hit`, `bump`, `clear`, `setLevel`; `PEOPLE`, `crowdFor(kind, hour)`, `SIDEWALK`, `CROSSWALK` | `road-layout`, `geom` |
| `traffic.js` | `laneGraph(roads, junctions, half, signals, lines)` → lanes, nodes, `signals` (light heads), `signs` (the stop and give-way lines, for the buses), `stops` (the stop lines; `lines`: `roadRules().lines`, which set each lane's `sign`) and `armBack(road, i, direction)` (how far each junction's stop lines stand back), `lightAt(signal, t)`, `walkLeft(ctrl, t)`, `GAP` (the gap in the main road's traffic that one giving way waits for), `ranRed(signals, ax, az, bx, bz, stop)` (`stop(state)`: which lights count, red by default) and `ranStop(stops, ax, az, bx, bz, halted)` (re-exported from `traffic-signs`), `roadLights(cars, signals, x, z, n, height)` (the lights traffic shows in a wet road), `headPools(cars, x, z, n, level)`, `POOL_REACH` (the pools their headlights throw on the road), `routeTo(graph, x, z, h, tx, tz)` (the way by road to a stop), `turn(E, k, F, kF)` (lane connector) and `nearestOn(L, x, z)`, `createTraffic(graph, { rand, max, seen })` → `step(dt, player, others)`, `hit`, `clear`, `setLevel`; `carAt(cars, x, z, h)`; `signalOf(c)` (indicators); `LEVELS` | `road-layout`, `traffic-signs`, `geom` |
| `sky.js` | `createSky(renderer, scene, lat, { shadow, drops, farShadow, post }, now, height)` (`post`: the page draws with post-processing: clearer air, a bluer distance, darker nights between the lamps) → `TIMES`, `sunAt`, `set(h, forceNight, weather, snow, city)` (city: the night sky's glow), `update(dt, cameraPosition, look)`, `placeShadow(x, z)`, `refreshShadow()` (redraw the far shadow): sun, sky, moving clouds, lights, the near and far shadows, fog, exposure, rain and snow; `set()`'s `post` carries the sun (`light`) and its share of the light (`direct`) | `atmosphere`, `cloud-layer`, `far-shadow`, `canyon-shade`, `world-kit`, `geom`, three |
| `atmosphere.js` | `airRange(elevation, night, haze)` → `{ near, far }`, `installAir(chunks, clear)` installs the fog shader once (`clear`: the thinner haze of clear air, `CLEAR_AIR`, on Medium and High) | nothing |
| `window-glass.js` | `windowGlass()` → `{ uniforms, begin, finish }` tracks cube faces for one region, `applyGlass(shader, glass)` shades the glass mask | nothing |
| `cloud-layer.js` | `cloudReady`, `drawClouds(ctx, sun, cover, haze, shadow, bright)` → `{ image, alpha, at }` or null: the cloud photo tinted for the light | nothing |
| `far-shadow.js` | `farShadow(renderer, scene, sun, { r, map })` → `{ light, fit, place, due, update }` or null: the far sun shadow, drawn when due from `FAR_LAYER` only; `staticShadows(group)` puts a region's still shadow casters on that layer (not those with `userData.nearOnly`); patches the light chunk so the sun blends near and far maps; `FAR_LAYER`, `BLEND`, `STEP` | three |
| `world.js` | `buildWorld(elements, lat0, lon0, scene, say, terrain, { lampLights, facadeDepth, aniso, roadReflections, planting, streetDensity, facadeParts })` → meshes plus lookups, the manholes (`manholes`) and rails (`rails`) (`roadAt`, `areaAt`, `inBuilding`), lamps (`setLamps`, `lamps`), `busStops` and `reservePole(x,z)`, lit windows (`wallMat`, `frontMat`), mapped traffic signals and crossings (`signalPts`, `crossPts`), the stop and give-way lines (`stopLines`), wet and snowy surfaces (`setGround(wet, snow)`, `reflectLamps(x, z)`, `reflectTraffic(on, pick)`). One builder function per feature, called in order (the roads' in `world-roads`, the walls', trees' and lamps' in `world-street`); the area tag table; `TYPE_LABEL` re-exported | `ground-detail`, `canyon-shade`, `terrain-surface`, `street-covers`, `cover-mesh`, `buildings`, `building-fronts`, `shopfronts`, `world-kit`, `geom`, `road-layout`, `sign-layout`, `sign-mesh`, `road-signs`, `street-furniture`, `public-spaces`, `furniture-mesh`, `roadside-trees`, `tree-kinds`, `planting`, `planting-mesh`, `utility-mesh`, `tunnel-mesh`, `ad-mesh`, `world-roads`, `world-street`, three |
| `road-paint.js` | `busOffsets`, `busMarks`, `stopBays`, `cycleCrossings`, `clearCrossings` | `geom`, `traffic`, `road-layout` |
| `world-roads.js` | `layRoads`, `roadLookup` (`roadAt`, `onDrive`, `onOther`, `nearRail`), `paintCrossings`, `layRailways`, `isBridge`, `TYPE_LABEL`: the road and path tag tables and the roads' builders for `buildWorld()` | `road-surfaces`, `road-paint`, `geom`, `world-kit`, `road-layout`, `road-signs`, `road-tunnels`, `curb-block`, `kerb-parking` |
| `world-street.js` | `buildWalls`, `plantTrees`, `streetLamps`, `signClearance`, `camPosts`: walls, trees, street lamps, room for signs and the chase camera's posts, for `buildWorld()` | `geom`, `world-kit`, `lamp-posts`, `tree-kinds`, `world-roads`, `osm-query`, three |
| `street-furniture.js` | Reserve a bay and approach on eligible outdoor lots, place parked cars, furnishings and café terraces, provide the collision lookup, and `restSpots(objects)`: the seats and standing places people stop at; mapped fountains, statues, bins, post boxes, bike racks, bus shelters, advertising, Wallace fountains and flagpoles; returns `borders` from `pathSeats`, `pitches` from `area-props` and `reserve(object, halfLength, halfWidth)` for extra collision footprints | `geom`, `osm-query`, `parking-challenge`, `area-props`, `kerb-parking`, `public-spaces` |
| `area-props.js` | `areaProps(polys, clear, add)` → pitches (`{ x, z, h, l, w, sport }`, the markings), placing goals, hoops, tennis nets, swings, slides, climbers, stalls, headstones and crosses through `add`; `sportOf(t)` | `geom` |
| `parking-challenge.js` | Bay coordinates, reverse entry, whole-car containment, alignment and contact scoring; the clock, the live guide (`parkingGuide`, `guideText`), bests per bay and their pay (`readParkBests`, `withParkBest`, `PAY_STAR`) and the result's words (`resultText`) | `drive-core` |
| `parking-marker.js` | Draw a terrain-following bay and reverse arrow in the region scene | `parking-challenge`, three |
| `furniture-mesh.js` | Draw static parking and street furniture, area props and the pitches' line markings (`addFurniture(scene, objects, height, pitches)`) | `traffic-cars`, `world-kit`, three |
| `sign-layout.js` | Choose sign positions at named junctions and near mapped landmarks | `geom`, `osm-query` |
| `sign-mesh.js` | Draw street and landmark signs for the current area; `addRoadSigns(scene, signs, height, style)`: the traffic signs (group `road_signs`) | `road-signs`, `world-kit`, three |
| `ad-mesh.js` | `addStreetAds(scene, { objects, blds, civic, roadAt, country, seed }, height)` → `{ lit(on) }`: posters in poster boxes, on billboards, boards and Morris columns, painted gable ads and waving flags | `wall-ads`, `geom`, `world-kit`, three |
| `wall-ads.js` | `gableAds(blds, rnd)`, `civicFlags(blds, civic, roadAt, country)`, `flagCode`, `EU`: where painted ads and civic flags go | `geom` |
| `skyline-mesh.js` | `farSkyline(scene, plan, height)` → `{ group, far, night(k) }`: the far skyline's blocks | `geom`, `world-kit`, three |
| `skyline.js` | `planSkyline(blds, { budget, step, near, taken })`, `thinRing`: which far buildings to draw | `geom` |
| `road-signs.js` | `roadRules(roads, junctions, { stops, signals, style })` → `{ signs, lines, arrows, controlled }`, `crossingSigns(points, roadAt)`, `placeSigns(signs, free, taken)`, `isZebra(tags)` (a crossing that gives people priority), `lineTris`, `arrowShape`, `turnLanes`, `speedOf`, `rankOf`, `signStyle`, `SIGN_H`: traffic signs and the lines and arrows painted with them | `road-layout` |
| `traffic-signs.js` | `tagSpeed(r, dir)` (a street's limit for traffic going `dir`, m/s, or null), `signRules(edges, lines)` (the lanes into a junction that stop or give way; → every line, with its `kind`), `ranRed`, `ranStop`, `HALT` | `geom` |
| `road-layout.js` | `streetProfile` chooses lane counts and widths, `pathLayer` the walking surface and `cityCountry` the local fallback. `outsideJunctions(road, margin)` splits marking sections. `junctionGuides(junctions)` gives paint segments. `prepareRoads(roads, side)` → lanes per road, junction arms and corners, spawn segments; `laneSpawn`, `mappedStops`, `drivingSide`, `countryCode`, `nodeKey`; `signalled(junctions, signals)`, `MAIN`: which junctions have traffic lights | nothing |
| `taxi.js` | Selects reachable curbside stops, tracks boarding, satisfaction and comfort tips | `delivery`, `geom`, `traffic` |
| `taxi-hud.js` | Passenger figure, pickup and destination markers, live satisfaction meter, navigation and fare receipt | `taxi`, `geom`, `traffic`, `pedestrian-figures`, three |
| `road-surfaces.js` | Maps a road’s surface tag to its material layer, grip, rolling resistance and tire sound. Used by the world builder, driving loop and audio mixer | nothing |
| `curb-block.js` | Fit a mapped block between junctions to ground-level footprints and return the road layout, sidewalk profiles and preview pose; `planKerbs` (the raised kerbs of every other street with sidewalks) and `cornerKerbs(corners, crossings, paths)` for curved sections. `kerbRise(blocks)` → `(x, z)` (how far they raise the ground) | `road-layout`, `geom` |
| `street-covers.js` | `planCovers(roads, rand)` → `{ manholes, drains }` (`[x, z, angle]`): covers across the lanes and grates in the gutters, outside junctions | `geom` |
| `cover-mesh.js` | `addCovers(scene, covers, height, wear, y)`: instanced manhole covers and drain grates from one canvas atlas (group `street_covers`) | `world-kit`, three |
| `curb-mesh.js` | Draw the fitted curbs, sidewalk panels, gutters and tactile paving (`addCurbBlock`), and every street's kerbs, one mesh per tile (`addKerbs`, group `kerbs`), in one `kerbMaterial` | `geom`, `world-kit`, three |
| `buildings.js` | `buildingFootprints(polys, country, clocks, latitude)` (with `church-towers.js`'s towers among the parts, `roofs` and `nave`), `buildBuildings(footprints, entranceNodes, roadAt, mkMesh, wear, height, country, depth, roads, shadeUniforms, businesses, aniso, rooftops, scene, pavement)` → `{ blds, inBuilding, frontMat, wallMat, shopLabels, nearParts, normals, yards, feet }` (`scene`: where the facade parts go, none without it; `nearParts(x, z, reach)`); building tag tables, `roofPlanes`, parapets and eaves, mansards and party walls, shopfronts, the facade material; `photoTex(key, aniso)`, `photoNormal(key, aniso)`: a photo surface and its bump map for uv in metres (the ground in `world.js`; walls and roofs share colour photos in `surfaceArray` and a compact RG8 normal array on Medium and High); `litUniforms` (how many windows are lit at the hour) and `wallFilm` (rain retained across region changes) | `world-kit`, `geom`, `building-fronts`, `building-relief`, `entrances`, `window-glass`, `weather`, `church-fronts`, `church-towers`, `shopfronts`, `shopfront-mesh`, `facade-parts`, `facade-mesh`, three |
| `entrances.js` | `displayFrames` lays out shop trim. `doorBays` and `entranceParts` fit the threshold, step run and trim to the wall and street | nothing |
| `public-spaces.js` | `avenueTrees` adds seasonal rows where clear. `pathSeats` registers benches and bins and returns planting positions. `publicWay` excludes elevated, indoor and restricted paths | `geom`, `tree-kinds` |
| `planting.js` | `planPlanting(hedges, polys, lookups, limit)` places low foliage clear of paths. `planLandscape(trees, plants, lookups, limit)` → `{ pits, grass }` | `geom`, `public-spaces` |
| `planting-mesh.js` | `addPlanting(scene, plants, height, wear, reach, season)` batches plants and grates and returns the nearby tile updater | `geom`, `world-kit`, `roadside-trees`, three |
| `building-relief.js` | `RELIEF`, `packNormals`, `applyRelief` for the wall and roof shaders | `building-fronts` |
| `facade-parts.js` | `coolingRate(tags, latitude)`, `facadeParts({ cooling, drainage, fronts, ring, k, party, U, style, region, y0, v0, top, floorH, rnd })` → `{ boxes, rails }`: what stands out from a building's outer walls (sills, ledges, balcony slabs, panel-block parapets, shutters, window heads, gutters, downpipes and railings), on its window bays and pitched roof edges; `SILL`, `SLAB`, `RAIL`, `PANEL`; `facadePlan(style, region, top, v0, rnd)` (what a building has, decided once), `weathering(plan, cap, age)`, `buildingAge(t, rnd)`, `WEATHER_PATTERN`, `WEATHER_CAP`: how its walls weather, for the facade shader | `building-fronts` |
| `facade-mesh.js` | `facadeInstances(tile)` → `{ feet, add(parts, wall, region, lift), build(scene, surf, wallFilm) → near(x, z, reach) }`: the facade parts as instanced boxes and railing panels per square (groups `facade_parts`, `facade_rails`), with shared concrete and rain shading on balcony parapets | `geom`, `world-kit`, `building-fronts`, `facade-parts`, three |
| `shopfronts.js` | Ground-floor business classification, regional labels, footprint matching, commercial footprints and selection of a street-facing door | `geom` |
| `shopfront-mesh.js` | Draw one named or category sign above each matched door | `shopfronts`, `world-kit`, `geom`, three |
| `world-kit.js` | three.js and tag helpers shared by `world.js`, `buildings.js`, both drive pages, `traffic-cars` and `pedestrian-figures`: `fillPoly`/`eachTri`, `makeTex`, `speckle`, `num`, `tagColor`, `matColor`, `blobTex(inner, a)` (contact-shadow texture), `carContact()` (underbody and tyre shadow geometry and material), `weatherLook(shadeUniforms, roadReflections)` → `{ wear, set(wet, snow, wind), tick(dt), lamps, lit, follow, moving, beams }` (`beams`: traffic's headlight pools on the road), `ripple(material)` (moving water), `flowUniforms`/`SWAY_GLSL` (trees in the wind), `detectSoftwareGl()`, `startRenderLoop()` | `geom`, three |
| `region-transition.js` | Prepares a candidate region in the scene. Restores the previous group on build failure and disposes resources unique to the removed group. | scene and groups supplied by the caller |
| `map-data.js` | `loadArea(region, status)`, `haveTiles`, `fetchTiles(region)`: the squares round the place, from IndexedDB → `area-fetch` (racing the proxy's squares and one Overpass query, the simplified map when slow); returns `{ data, fallback, err, full, cacheReady }`. The page can render `data` immediately. Prefetch awaits `cacheReady`, which confirms all tiles are in IndexedDB. A simplified map exposes that promise as `full`. | `osm-query`, `area-tiles`, `area-fetch` |
| `sedan-model.js` | `buildCar()` and the axle constants: the procedural car | three |
| `vaz-model.js` | `loadVaz()`: the VAZ-2101 model file, returned in `buildCar()`'s shape | three (GLTFLoader) |
| `car-catalog.js` | `CARS`, `carOf(id)`, `carType(id)`, `colourOf(type)`, `carProps(id)`, `carSpec(id)`, `carStats(id)`, `carVoice(id)`, `loadCar(id)`, `carPrice`, `STARTER`, `readCars`, `ownedCar`, `buyCar`: which car a stored id or design number names, its driving character (power, top speed clamp, brakes, and handling: grip, steer, roll — the sedan stock at all 1), the picker's plain-words line for it, its figures (the real engine, hp, Nm, and the game's own 0–100 — display only), its engine voice (cylinders, diesel clatter, roughness, exhaust tone, turbo — the stock sedan's four without one), and how to load it (the model modules imported lazily, so the catalog is Node-testable) | `sedan-model`, `vaz-model`, `sketchfab-car` (lazily) |
| `sketchfab-car.js` | `loadGlbCar(url, def)`: a `.glb` measured rather than trusted (long axis, wheel nodes or split wheel meshes, scale, paint, glass, lamps, a material covering both ends split into head and tail, own collision outline), returned in `buildCar()`'s shape | three (GLTFLoader) |
| `wheel-corners.js` | `cornerHubs(centres)` → the hub index for each corner (`front_R` …), or null unless all four are there | nothing |
| `area-travel.js` | Boundary dialog, the next region and the arrival pose in it, cooldown (skipped when the next region is downloaded) | `osm-query`, `area-tiles` |
| `driving-audio.js` | Synthesized engine, tyre (`tyreSound`), crash (`impactSound`, `impact`), horn, parking sensor beeps (`sensor(gap)`, `sensorPeriod`) and fading radio tuning static (`tuningStatic.start/stop/setVolume`) on both driving pages, and the traffic around the camera (`trafficVoices`, `traffic(cars, ear)`, `honkAt`); the engine from `firingPulses` and `engineTone(rpm, load, voice)` — the driven car's own (`drivingAudio(voice)`, `carVoice` in the catalog: five cylinders, a diesel's clatter, a turbo whistle; the stock four without one); the city around the car (`ambienceMix`, `ambience(state)`: far traffic, birds, rain, sirens) | `gearbox`, `car-catalog` (voice only), `road-surfaces` |
| `gearbox.js` | `gearbox(st, thr, dt)` → the drive's share; `rpmAt`, `settledGear`, `engineDrag`, `GEARS`, `WHEEL`, `IDLE`, `REDLINE` | nothing |
| `radio.js` | `stationsNear(lat, lon, fetch)`, presets, `radio(show, find, tuningStatic, opts)` → `tune(step)` + `.select/.load/.setVolume/.volume/.state/.subscribe`, `radioHud()` (now playing, volume, station list) | nothing |
| `parked.js` | `parkedMode({ tune, place, clock, can, onEnter, onLeave })` → `{ on, enter, leave, toggle }`: the parked radio panel and its keys; `stationLine(state)` (pure) | nothing |
| `weather.js` | `weatherNow(lat, lon, fetch)` → `{ kind, label, amount, temp, offset, snowDepth?, recent?, wind? }`, `weatherOf(code)`, `WEATHERS`, `groundOf(w)` → `{ wet, snow, grip }`, `windOf(w)`, `wallRain()` → `{ value, set(w, ground), tick(dt) }`, `solarHour(ms, lon)` | nothing |
| `perf-hud.js` | `perfHud(renderer, extra, on)` → `frame(start)` with `lap`, `begin`, `show`, `onToggle`: the performance readout; `percentile` | nothing |
| `car-fx.js` | `carFx(scene, { particles, marks })` → `frame`, `spark`; `pool(scene, n, blending, height)`: a particle pool | `driving-audio`, three |
| `car-grime.js` | `carGrime(C)` → `set(wet, dirt)`: beads and dirt on the paint; `beamCones(C)` → `set(low, high, haze)`: the beams in the air | three |
| `street-steam.js` | `streetSteam(group, manholes, height, n)` → `update(dt, x, z, k, wind)`: manhole steam | `car-fx`, `weather-fx`, three |
| `weather-fx.js` | `dirtStep`, `DIRT`, `beamHaze`, `steamOf`, `steams`, `steamFrom` | nothing |
| `rail-cars.js` | `railCarsView(group, lines, height, kinds, name)` → `sync(cars, lit)`: trams, trains and (with `{ bus: BUS, trolleybus: BUS }`) buses on screen, a driver's cab on each end car (the last turned round) | `rail-traffic`, `transit-models`, three |
| `transit-models.js` | `transitModel(kind, k, cab)` → geometries `{ body, trim, glass, head, tail, sign }` (a part null when the kind has none) for a tram, train or bus car of `k`'s size, with a driver's end at +x when `cab`; `interiorTexture()`, `signTexture()`, `destinationTexture(lines)` | `traffic-models`, `world-kit`, three |
| `trolleybus.js` | `trolleyLines(graph, stops, country)`, `GAUGE`, `contactWire(line, lamps, height, reserve)`, `contactAt(wire, s)` | `geom`, `traffic` |
| `trolley-mesh.js` | `trolleyView(world, lines, wires, lamps, height, reserve)` → update collectors from the bus positions | `trolleybus`, `buses`, three |
| `buses.js` | `BUS`, `busRoutes(elements, region, half)`, `busLines(routes, graph, most)`, `createBuses(lines, { seen, every, signs })` → `{ buses, step(dt, player, cars, signals, people, traffic) }` | `area-tiles`, `traffic`, `geom` |
| `cyclists.js` | `RIDERS`, `RIDE` (the bike's and rider's measurements), `pedalLeg(phase, s)` (a leg from the hip to the pedal), `cycleNet(lanes, paths, side)`, `createCyclists(net, { rand, max, radius, seen })` → `riders`, `crossing`, `step(dt, player, signals, cars)`, `setLevel(level, x, z)`, `hit`, `bump`, `clear` | `traffic`, `geom` |
| `cyclist-figures.js` | `cyclistFigures(scene, max, height)` → `sync(riders)`: instanced bikes and riders | `cyclists`, `pedestrian-figures`, three |
| `rail-traffic.js` | `KINDS`, `kindOf`, `railLines(rails)`, `railCars(lines, t)`, `railBodies(cars)`, `railHit(cars, x, z)`, `nearer(car, ax, az, bx, bz)`, `carEnd(car, cars)` (1 the leading car, -1 the last, 0 between) | `geom` |
| `road-tunnels.js` | `roadTunnels(roads, over, ground, built)` → `{ drop, segs, low(x, z), cut(half, n) }`, `isTunnel`, `GRADE`, `DEPTH`, `CLEAR`, `ROOF` | `geom`, `bridge-decks` |
| `tunnel-mesh.js` | `addTunnels(scene, tunnels, ground)`: group `road_tunnels` | `road-tunnels`, three |
| `post-fx.js` | `reversedDepthOk(q)` (can the page use a reversed float depth buffer), `postFx(renderer, scene, camera, q)` → `render`, `setSize`, `look({ night, low, cover, sun, rain, wet, light, direct })` (sun shafts and glare, rain on the lens, wet roads, what the ambient occlusion spares), `speed(v)` (the speed blur), `target` (or null) | `screen-depth`, `screen-ao`, `wet-roads`, three, three addons |
| `wet-roads.js` | `wetRoads(renderer, camera, hdr, output, steps)` → `{ look(wet), render() }` traces wet road pixels before bloom and blends them in the output pass | `screen-depth`, three, three addons |
| `screen-depth.js` | `VERT`, `DEPTH` GLSL for position and normal reconstruction from reversed float depth | — |
| `screen-ao.js` | `screenAo(renderer, camera, depth, { samples })` → `{ render(), setSize(w, h), output(pass), look(light, direct) }`: half-resolution ambient occlusion from a reversed float depth texture, blurred by depth, multiplied in by the Output pass it patches; `AO_R`, `AO_FAR` | `screen-depth`, three, three addons |
| `car-probe.js` | `carProbe(renderer, scene, car, size, hide)` → `update(wallMat?)` | three |
| `car-lamps.js` | `carLamps(car, C, glowTex)` → `update(s, head, dark, post)`: head, tail, brake and reverse glows and the light on the road behind (real-map page) | three |
| `car-merge.js` | `mergeStatic(car, keep)`: bake the driven car's still parts into one mesh per material | three |
| `quality.js` | `QUALITY` (with each tier's `streetDensity`, `farShadow`, `ao` and `facadeParts`), `autoQuality`, `pickQuality`, `pixelRatio`, `dynamicRes`, `frameVerdict` | nothing |
| `photo-mode.js` | `photoMode(canvas, around, can, height, onToggle)` → `{ on, update(camera), shot() }`: photo mode (P) | nothing |
| `toast.js` | `toasts()` → `show(text, tone, key)`: readable short messages on both drive pages | nothing |
| `hud-menu.js` | `hudMenu(toggle, panel, within)` → `set(open)`: the Menu button and its panel on the real-map page (Esc, an outside tap or an item closes it) | nothing |
| `camera-look.js` | Captures drags on the driving canvas, combines them with glance keys and right-stick input, and eases the view back on release; holding X (a pad's right-stick click) cuts to looking straight back, and back again on release | nothing |
| `gamepad.js` | `gamepad()` → `poll()` (analogue controls for `readKeys`; buttons press keys), `crash(speed)`, `feel(speed, braking, ride)`: rumble; `padControls(gp)` | `driving-audio` |
| `touch.js` | `touchControls(extras)` → `steer()`: on-screen buttons for touch screens that press keys (synthetic keydown/keyup), so pages handle touch and keyboard the same way; steering is the one analogue control, a drag zone whose `steer()` (`steerAt(dx, half)`, pure) the page passes to `readKeys(keys, pad, touch)` each frame, the way a pad's stick goes in | nothing |
| `lamp-posts.js` | `lampKind(tags)`, `mappedLamps(pts, roads, ok)`, `nearLamp(lamps)`, `LAMP_H`, `NEAR`: the map's street lamps as `streetLamps()` draws them | `geom` |
| `kerb-parking.js` | `parkingSides(tags)`, `bikeSides(tags, one, side)`, `widenForParking(roads, footprints, side)` (sets `road.bike` and `road.park`, may widen `road.hw`), `kerbRows(roads, avoid, add, max)`, `bikeMarks(roads)`, `bikeLanes(roads)` (the bike lanes' middle lines, the way they're ridden), `PARK`, `BIKE`: parking strips and painted bike lanes along the kerbs, the cars in them and the bike symbols | `geom` |
| `tree-kinds.js` | `treeShape(tags, lat)`, `leafSeason(lat, date)`, `treeAt(x, z, shape, season, fallback)`, `TREE_H`: a tree's model, size, crown and season from its tags | nothing |
| `building-fronts.js` | Facade styles, wall atlas, floor and bay layouts, entrances, `apartmentSlab`, `STAIR_DOOR` and `loadingBay` | `church-fronts`, `geom` |
| `church-fronts.js` | `churchPortal(faces, style)`, `churchCell(ctx, size, color, tower, upper, lit)`, `clockHands(hour, out)` | nothing |
| `utility-mesh.js` | `addUtilities(scene, roads, controlled, look, limit)` draws tiles and returns camera obstacles | `utilities`, `geom`, three |
| `utilities.js` | `planUtilities(roads, controlled, look, limit)` → `{poles, cabinets, spans, posts}` and `wirePoint(a,b,offset,t)` | `geom` |
| `church-towers.js` | `isChurch(t)`, `isBellTower(t, parent)`, `roofFor(t, parent, country, capped, id)` → the roof the map leaves out (`{ shape, k, material, tower }`), `churchTower(outer, t)` → `{ ring, top, nave }`, `churchTowers(bPolys, hidden, parentOutline, country, inner)` → `{ roofs, towers, nave }` | `geom` |
| `rooftops.js` | `roofClutter(roof)` → boxes `{ kind, x, z, y, w, d, h, a }`: chimney stacks along party walls and through pitched roofs, pots, AC units, vents, housings, aerials | `geom` |
| `ground-detail.js` | `groundDetail({ blds, trees, plants, lamps, objects, feet, roads }, density)` → `{ n, data, follow(x, z) }`. RGBA samples over ±`DETAIL_HALF` metres. Returns a new origin on a refresh, otherwise null. | `geom` |
| `canyon-shade.js` | `shadeGrid(blds, half, n)`: the canyon shade grid from building footprints and heights; `builtUp(blds, half)` (0–1, for the city's night glow and sound); `directShare(sun, hemi, env)`, `aoKeep(direct, sunlit, ao)`: the sun's share of the light and what small-scale occlusion leaves | nothing |
| `geom.js` | Pure geometry on plain arrays (`ribbon`, `obb`, `clipHalf`, `offsetRing`, `joinRings`, `seaPolys`, `trimLine`, `pointAt`, …). Triangulating polygons needs three.js, so `fillPoly` is in `world-kit.js` | nothing |
| `area-fetch.js` | `fetchArea(lat, lon, opts)` → `{ first, full }`: racing download through a passed-in `fetch` | `osm-query`, `vector-fallback` |
| `places.js` | `FEATURED`, `readRecent`, `addRecent`, `surprise` | nothing |
| `hints.js` | `HINTS`, `nextHint(state, shown, since)`, `readShown` | nothing |
| `area-tiles.js` | `tileX`, `tileY`, `tileBounds`, `validTile`, `boxAround`, `tilesIn`, `boundsOf`, `extentOf`, `splitTiles`, `mergeTiles`, `clipTo`: the map's grid of squares; `regionAround(lat, lon)` → `{ lat, lon, half, tiles }`, `toLocal`, `toLatLon`: the region a drive happens in | nothing |
| `osm-query.js` | Query (a place's, a box's), cache keys (a place's, a square's), grid, servers, proxy address | nothing |
| `vector-fallback.js` | Vector tiles → Overpass-shaped elements (and the country, `COUNTRY_LOOKUP`); `fetchSkyline(lat, lon, radius, fetch)`: far building outlines and heights | `osm-query`, `road-layout` |
| `three-d-stage.js` | Viewer component | three |
| `proxy/worker.js` | Caching proxy: `/tile` (a square), `/area` (a place) | `osm-query`, `area-tiles` |

Dependencies point down the table only. Page entries are the only modules that touch the page's DOM at import time.
`geom.js`, `church-fronts.js`, `utilities.js`, `road-signs.js`, `entrances.js`, `public-spaces.js`, `planting.js`, `facade-parts.js`, `church-towers.js`, `weather-fx.js`, `rail-traffic.js`, `buses.js`, `trolleybus.js`, `road-paint.js`, `cyclists.js`, `road-tunnels.js`, `wall-ads.js`, `area-tiles.js`, `area-props.js`, `tree-kinds.js`, `kerb-parking.js`, `lamp-posts.js`, `canyon-shade.js`, `rooftops.js`, `curb-block.js`, `fleet.js`, `street-covers.js`, `drive-core.js`, `gearbox.js`, `flyover.js`, `road-layout.js`, `traffic.js`, `traffic-signs.js`, `pedestrians.js`, `garage.js`, `areas.js`, `delivery-log.js`, `skill.js`, `race.js`, `quality.js`, `area-fetch.js`, `places.js`, `hints.js`, `osm-query.js`, `vector-fallback.js`, `skyline.js`, `time-choice.js`, `multiplayer.js`, `online-store.js`, `safely.js` and `weather.js` stay importable in Node: no three, no DOM, no storage, and network
only through a passed-in `fetch` (`multiplayer.js`: a passed-in `WebSocket`, the browser's by default). `radio.js` follows the same rules, except that calling `radio()` creates an `<audio>` and `radioHud()` its on-screen station display. The travel controller reads browser history and the cooldown at runtime. The driving audio factory reads the tab’s mute preference and initializes Web Audio on a driving gesture.

Tests live in `test/*.test.js` and run with `npm test`. Tests build their own fixtures (the vector-fallback test
encodes its own tile) and never touch the network. `test/pages.test.js` checks that the three import maps are identical
and every `integrity` hash matches its file in `vendor/`.

## Rules for every PR

1. **One copy.** Never paste code from one page or module into another. Code two places need goes in a module both
   import. Where they need slightly different behaviour, pass the difference in (an argument, a callback such as
   `surface(x, z)` or `blocked(x, z, h)`); don't fork the code.
2. **Respect the dependency table.** No upward imports, no new DOM or three.js use in the Node-importable modules, no
   network or storage calls outside `app-version.js` (local package metadata), `map-data.js`, `player-progress.js` (transactional saves, and the online save through `online-store.js`'s passed-in `fetch`), `terrain.js` (Terrarium tiles), `vector-fallback.js`, `weather.js` (through a passed-in `fetch`), `radio.js` (station search through a passed-in
   `fetch`, and the stream itself), `vaz-model.js` (its own model file), `buildings.js` (its own photo textures in `textures/`), `storage.js` (localStorage, for the pages), `multiplayer.js` (the car server's WebSocket), the proxy and the page entries.
3. **New logic goes in its module, not in a page and not in `startGame()`.** A new world feature is its own function
   in `world.js` (or `world-roads.js` / `world-street.js`) that `buildWorld()` calls, not more lines inside `buildWorld()`. No new inline
   `<script type="module">` logic in pages.
4. **Map data enters through the elements contract.** A new map source converts its data into Overpass-shaped
   `elements` (nodes with `lat`/`lon`, ways with `geometry`, relations with `members`). The world builder never
   branches on where data came from; the `fallback` flag only drives the on-screen note.
5. **Query changes ship together.** Changing `overpassQuery` means bumping `CACHE_V` and redeploying the Worker in the
   same release.
6. **Stored data is versioned.** localStorage keys and IndexedDB entries carry a version (`-v1`, `osm3:`); changing
   their shape bumps it. New keys are added to the list in CLAUDE.md.
7. **Names are API.** Mesh, group and material names are looked up by other code. Grep before renaming.
8. **Pure logic gets a test.** A PR that adds or changes logic in a Node-importable module (including
   `drive-core.js`) adds or updates a `node --test` test. `npm test` passes before merge.
9. **Size is a signal.** A module growing past ~600 lines or a function past ~150 gets split along a seam in its own
   refactor PR, not grown further.
10. **Refactors and features are separate PRs.** A refactor PR changes no behaviour, says so in its description, and
    is checked by driving both drive pages and opening the viewer.
11. **No new dependencies.** A library is vendored as an exact version with its licence and added to all three import
    maps with its hash (the import-map test checks them). Prefer the platform and code already here.
12. **Docs move with the code.** A PR that changes the module layout, a contract or a storage key updates this file
    and CLAUDE.md in the same PR.

## Migration

Behaviour-neutral PRs, in this order. Tick them off here as they merge.

- [x] **1. Test harness.** `npm test` runs `node --test`. First tests: `osm-query.js` (`snap`, `onGrid`, `areaKey`),
  `vector-fallback.js` (`decodeTile` and the tag mapping on a fixture tile), and a check that the pages' import
  maps are identical and every `integrity` hash matches the file in `vendor/`. `npm run build` copies `*.html`, `*.js`,
  `vendor/` and `models/` instead of a list.
- [x] **2. One car.** `Drive.html` and `Sedan.html` import `buildCar` from `sedan-model.js` (export `FA`, `RA` for the
  viewer's contact shadows) and their inline scripts move to `drive-track.js` and `sedan-viewer.js`. Delete the inline
  copies.
- [x] **3. Shared driving.** Extract `drive-core.js` from the two drive pages. Per-page differences (top speed by
  surface, collisions, lap logic) become parameters or callbacks. Keep each page's current feel. Test the physics step.
- [x] **4. Split `drive-map.js`.** Move the cache and download into `map-data.js`, the pure helpers into `geom.js`
  (with tests), and the world build into `world.js`. `drive-map.js` keeps the picker, loading screen, time of day and
  game loop.
- [x] **5. Cleanup.** Drop `notifyExport()` from `three-d-stage.js`; drop anything the steps above left unused (the
  never-read `st.a`; `buildCar()` returns `drlMat` instead of setting `window.__drl`).
- [x] **6. Split `buildWorld()` per feature.** One builder function per feature in `world.js`; buildings and their tag
  tables in `buildings.js`; shared three.js/tag helpers in `world-kit.js`.
