# Sedan Drive

Drive or run through a 3D city generated from OpenStreetMap in three.js.

| Page | What it does |
|---|---|
| `Drive Real Map.html` | **Main page.** Pick any spot on a world map; the 1 km square around it is built in 3D from OpenStreetMap (roads, buildings, parks, water) and you drive a car of your choice through it. |
| `Run.html` | **City Run.** Run in a training park or follow a course on the same city paths and sidewalks used by pedestrians. |
| `Drive.html` | Drive the sedan around a closed test track with lap timing (best lap saved in `localStorage`). |
| `Sedan.html` | Studio model viewer: orbit the car, toggle every light (headlights, fog, indicators, hazards, brake, reverse, cabin), night scene, underside and interior views, export to GLB / OBJ. |

No build step, no dependencies to install: plain HTML + ES modules. three.js 0.184.0 and Leaflet 1.9.4 are served from `vendor/` (copies of the published files, checked with SRI hashes), so the game needs no CDN.

See the next six or more open tasks, their priority and asset needs in the [driving game backlog](docs/solo-game-backlog.md).

## Run it

ES modules don't load over `file://`, so serve the folder:

```bash
npm run dev        # http://localhost:5173  (node server.js, no install needed; PORT=3000 npm run dev for another port)
# or
python3 -m http.server 5173
```

`npm test` runs the tests (`node --test`, Node 22+).

Then open http://localhost:5173 — it redirects to the real-map drive.

While driving on a real map, the minimap shows 240 metres across with north at the top. Nearby streets and mapped house numbers are labeled as space allows. The amber arrow shows where your car is and which way it faces. During a delivery, the mint marker points toward the stop, including when it is beyond the map edge. A dashed line marks the edge of the playable area. When you reach it, choose **Load next area** to continue in that direction or **Stay here** to turn back. Neighboring map loads have a 30-second cooldown. The car resumes at rest, facing the same way.

## City Run

Choose **City Run** from the main menu. Try **Chișinău** under Quick start or pick a point on the map, then choose **Preview run**. The game looks for a connected loop near your pin and uses an out-and-back course if needed. If the area has too few paths, choose a different spot. Open [the training park](Run.html) for a 400 m loop that needs no map download.

Choose 100 m, 400 m, 1 km or 5 km. The runner follows the course automatically and repeats it as needed. Control effort with the buttons or **1–4**. Hold **Shift** to sprint. Hills slow you down and cost stamina. Switch to **Easy** to recover. **Space** starts, pauses or resumes, and **C** switches between chase and top views. Your browser keeps a personal best for each course and distance. Running leaves your driving progress alone.

## Release version

On the real map, open **Settings** with Esc or the touch menu and look for **Game version**. City Run, the test track and the model viewer also display the version from `package.json`. Use `npm version patch --no-git-tag-version` for a fix, or replace `patch` with `minor` for a feature or `major` for a breaking change. Every pull request bumps the version and adds its entry at the top of [CHANGELOG.md](CHANGELOG.md). Both the repository-root site and the production build read the same file.

## Deploy

It's a static site. GitHub Pages publishes the repo root from `main` (Settings → Pages → Deploy from a branch: `main`, `/ (root)`); `.nojekyll` makes it serve the files as they are. Any other static host works too: `npm run build` copies just the site files into `dist/` (`npm run preview` builds and serves it on :5174).

Before sharing the site widely, deploy the map data proxy: [proxy/README.md](proxy/README.md).

## Controls (driving pages)

| Key | Action |
|---|---|
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse |
| A D / ← → | Steer (on a touch screen, slide your thumb along the steering pad: the further from its middle, the harder it steers) |
| Drag the driving view / right stick | Orbit and tilt the chase camera or look around from the driver and bumper views. Release to face forward again. On touchscreens, swipe the scene while holding the driving controls |
| [ / ] · X | Hold to glance left / right · hold to look back (a gamepad: click the right stick) |
| Space | Handbrake |
| H · C | Headlights · camera |
| B | Horn (hold it down for a long blast) |
| T · N | Next time of day · night on/off (real-map page: starts at the place's real local time, with the sun where it really is; T goes through the presets and back to live) |
| E | Next weather (real-map page: starts with the real weather there now; then clear, partly cloudy, overcast, fog, rain, snow, thunderstorm, and back to live). Rain leaves the roads wet and shiny and snow lies on the ground and roofs; both cost grip, so the car takes longer to stop and slides wide in fast corners |
| Esc | Settings (real-map page): the time of day, the weather, how much traffic (off, light, normal, heavy) and how many people (off, few, normal, busy), graphics and the speedometer, with a shortcut to the Drivers panel. Driving pauses while it is open |
| V | Mute or unmute the driving sounds (your engine, the traffic, tuning static). The radio has its own off position. |
| Q · Shift+Q | Radio: next / previous station, last one is off (real-map page: up to 30 stations from around the chosen place; test track: Romanian stations) |
| K | Park and listen to the radio: the car stops, the engine and the world hold still, the render loop stops, and a full-screen radio panel lets you pick stations and change the volume. K, Esc or Drive on goes back to driving |
| P | Photo Mode. Save a picture, or use **Add view** at two or three angles and **Play path** to glide between them. |
| O | Other drivers (real-map page): whether you're online, who is near enough to see, your driver name, and a button that copies an invite link to these streets. The Drivers button on screen carries a dot and a count |
| R | Reset / back on the road |
| I | Start or retry precision parking when the current real-map area has a suitable bay. |
| J | Start or cancel a parcel delivery (real-map page). You can also use the Start delivery button. |
| F | Races (real-map page): pick an A→B sprint, set your own start and finish, copy an invite link for friends, and start when you are ready. The car waits on the line until you press Start, then a 3-2-1 runs; friends who open the invite go when you do |
| G | Garage (real-map page): spend delivery money on upgrades and paint. Driving pauses while it's open |
| M | Choose another place (real-map page) |
| U | Switch to the full-detail map when it has finished downloading (real-map page, after starting on the simplified one) |

Gamepad: left stick steers, RT gas, LT brake/reverse, A handbrake, B horn, X camera, Y reset, LB/RB radio, Back delivery, d-pad up lights. Pads that support it rumble on crashes, slides and rough ground.

On phones and tablets only the driving controls appear on screen: steer on the left, gas and brake/reverse on the right. The ••• button above the brake opens the rest (handbrake, lights, time of day or night, weather, settings, drivers, garage, camera, horn, radio, park, reset). The parked radio panel is a big, thumb-friendly station list.

In a delivery job, follow the minimap marker or the beam of light over the stop (amber to collect, teal to deliver) and hold still inside the road ring for 1.5 seconds to load or unload. The HUD shows the remaining distance by road and the compass bearing to the stop. Off the road it can show a direct distance until it finds a route again. The marker then moves to the drop-off, and the clock starts: the time you have depends on the planned road distance, and the status box counts it down. The pay is more the farther the drop-off, up to 40% more for arriving early and less the later you are. Crashes damage the parcel (a knock is fine, a hard crash ruins it) and cut the pay by as much; running a red light costs $10 and knocking into a pedestrian $25. When you deliver, a results card shows the receipt line by line, the pay and up to three stars (two for on time with no fines and little damage, three for early and nearly unscathed), and your cash and deliveries are kept under it from one drive to the next. Each job stays in the current area.

Deliveries come in levels, shown with your cash. The first jobs are easy: one parcel, a short way, with time to spare. As you deliver more (3, 7, 12, 18 and 26 deliveries), you move up a level. Each level brings bigger groups of parcels to drop off in turn (up to five a round), longer legs and harder cargo, and pays more:

- **Fragile parcels** take twice the damage in a crash.
- **Heavy crates** make the car slower to pick up speed and to stop.
- **Express letters** give you much less time.

Open the garage (G) to rotate and zoom your current car in the studio. Choose **Preview car** to inspect any catalog model, including cars for sale. Pick **Back to driving** to resume. Spend delivery money on a stronger engine, better brakes, all-weather tyres that lose less grip in rain and snow, and cargo padding so crashes damage parcels less, each bought a level at a time, plus paint colours for any car (Factory puts its own colours back). Upgrades and paint are kept from one drive to the next; the test track keeps the stock car.

## Skill combos (real-map page)

Driving with style pays a little. Pass close to a traffic car at speed (a near miss), hold a drift, or take a hard turn cleanly without sliding (a clean corner), and the combo strip above the speedometer counts the points. Each trick keeps the combo going for three more seconds, and mixing tricks raises the multiplier up to ×5. When the bar runs out, or you stop, the combo is banked: $1 for every 100 points, at most $15 a combo, a little at a time so deliveries stay the real living. A crash, a scrape, a red light or knocking into a pedestrian loses the whole combo. Combos are off during races and while a taxi passenger is aboard. Your best combo in each area shows in the City panel's record.

## Taxi shifts

After 12 completed deliveries, open **Menu → Taxi shift** in any owned car. Follow the minimap to the waiting passenger and stop inside the amber curbside ring for 1.5 seconds. Once the passenger boards, the marker turns teal and the **Passenger satisfaction** bar starts at 100%. Hard braking, sharp turns at speed and collisions lower it. Stop at the destination to earn the base fare plus a tip worth up to 40% of that fare. The receipt shows both amounts.

## Precision parking

Select **Precision parking** or press **I** to start at the approach to a marked outdoor bay. When you back up slowly, anywhere on the map, the camera swings round to look over the boot and parking sensors beep faster as you near whatever is behind you, at their fastest within 30 cm. Reverse through the open end and hold still with the whole car inside. Earn a star for parking, a second for stopping straight and centered, and a third for a contact-free attempt. **Retry parking** puts you back at the same approach. **Leave challenge** returns you to free driving. The button appears in areas with a clear approach from a mapped local road.

## Races (real-map page)

Press **F** or use the Race button for three A→B sprints planned on the streets around you. Each shows its length, the streets at either end and your best time there. Pick one and the car is put on the start line facing the course, with the finish marked by a checkered line and a beam of light; the route is drawn as chevrons on the road and a teal line on the minimap.

Cars wait in a small grid behind the line, each driver in a different slot, so two friends on the same race do not sit inside one another. The rows are a car length apart, and for the first three seconds after GO the racers pass through each other, so a car still waiting at the line cannot box in the rest. Up to four nearby drivers keep their real car model during a race, even on lower graphics settings.

Choose **Start solo** to race the clock. Your first completed solo run records a ghost on this device. Race the same course again to chase its translucent car from GO and compare your times at halfway. The finish card shows your time for each half and how much you gained or lost against that ghost. Reopen **Races** to review the splits before racing again. A faster solo finish replaces the recording. To race friends, select **Host shared race**, then **Copy race invite**. Up to six drivers can join the grid. Before the start, the grid lists each known car and its rated top speed. It compares yours with the fastest rival once all cars are known and shows the extra engine power from your own tune. The host starts a shared countdown and the race panel closes at GO.

Cross the checkered line in the direction of the route to finish. Everyone receives the same results, even when another car is too far away to see. Open the Race panel after finishing and select **Ready for rematch**. When everyone still in the group is ready, the group returns to the grid with rotated slots. Best times are saved on your device. Leaving or disconnecting gives up your place in the heat.

To make your own course, open the panel, press **Set start here**, drive to where you want to finish, then **Set finish here**; the road route between them is planned for you and follows one-way streets.

## What gets built from the map (real-map page)

- **Elevation** comes from Mapzen Terrain Tiles. Roads follow local hills and the car responds to the grade. If terrain cannot load, the area opens flat and the HUD shows “elevation unavailable”.
- **Roads** at their tagged width, sidewalks, lane markings (centre line, edge lines, lane dividers from `lanes=*`), zebra crossings, and raised water crossings with graded approaches, deck slabs, girders, and railings.
- On roads tagged as **gravel**, listen for loose stones and leave more room to brake. **Cobblestones and setts** have a visible stone pattern and a rhythmic tire rumble that quickens with speed. Roads without a recognized surface tag use asphalt.
- Teal street signs mark junctions where named roads meet. Brown roadside signs identify nearby mapped parks, stations and shops by name.
- Mapped ground-floor bakeries, pharmacies and cafés have a sign over the street entrance when the map identifies a single business and door. Look for the loaf, cross or coffee cup and the shop’s name.
- Cars start and reset in a travel lane. Connected junctions have rounded corners, gaps in the lane markings and stop lines at mapped stops.
- **Buildings** from footprints and height/level tags, with `roof:shape` roofs (gabled, hipped, pyramidal, skillion, dome, onion). Untagged houses get a pitched roof unless mappers in the area mostly tag flat roofs. `building:part` pieces replace their outline, so landmarks with 3D tagging come out properly. `building:colour`/`material` and `roof:colour`/`material` are used.
- Ground-floor doors follow mapped entrances, with a street-facing doorway inferred when a building has none mapped. Retail frontages have framed display windows and a few softly lit bays at night.
- **Ground**: residential, commercial and industrial land, parking lots, plazas, parks, forests, farmland, beaches, rivers, lakes, and the **sea**, which is built from coastlines.
- **Railways** (ballast, sleepers, rails), **tram tracks**, **walls, fences and hedges**, piers and breakwaters, trees (mapped trees, tree rows, parks and forests, scattered garden trees).
- Outdoor parking lots contain parked cars with gaps for driving aisles. Benches, bollards and bus-stop poles appear at mapped locations.
- Parking lots and plazas count as hard ground, so the car keeps its road speed there.
- **Weather on the ground**: in rain the roads, sidewalks and roofs turn dark and glossy, with puddles, and at night the street lamps glint in the wet asphalt. Snow whitens the ground, roofs, wall tops and tree crowns, and leaves grey slush on the roads. Live weather goes by the real snow depth and the last few hours of rain, so snow stays after it stops falling and roads stay wet after a shower (the clock line then says e.g. "20 cm on the ground" or "wet roads"). Wet roads cost about a third of the grip and full snow over half: the car takes longer to stop, pulls away slower on snow, and slides wide in fast corners.
- **Traffic**: other cars drive the streets around you in their lanes, on the side of the road the place drives on, at each road's speed limit (`maxspeed`, or a typical speed for the road type), slowing for bends. They keep their distance, stop for you if you're in their way, and take junctions in turn without blocking them. One-way streets are respected, and service roads and private roads stay empty. Their lights come on at dusk and their brake lights as they slow. Bumping into one is like hitting a wall. New cars appear out of sight 150 to 260 m away; set the amount in the settings (Esc). They show on the minimap as dots. You hear the nearest ones: engines that rise in pitch as they come and drop as they pass, tyres hissing louder on wet roads, a horn if you sit in their way (and a long one if you hit them), and a screech when one has to stop hard. Your own car squeals braking hard, on the handbrake, cornering at the limit and sliding (not on grass or snow, less on wet roads), rumbles off the road and swishes through the wet; hitting a wall thuds, a post clangs, and a car crunches, with breaking glass in a hard hit.
- **Pedestrians** walk the sidewalks (most town streets have them, unless OpenStreetMap says a street has none or maps them as separate footways), mapped footways, paths and pedestrian streets, keeping to one side so people pass each other. They cross only at crossings: at every junction arm, just in front of the traffic's stop line, and at mapped zebra crossings. At traffic lights they cross only in the walk phase, while every car there has red, and only if there's time to get across. Elsewhere they wait for a gap, and traffic stops for anyone on a crossing. They step out of the way of your car (and round it where it's parked across their way); drive into someone anyway and they stumble back with a thud, and the car pulls up. Set how many in the settings (Esc).
- **Traffic lights** where OpenStreetMap has them (`highway=traffic_signals`), on every road into the junction; the simplified map has none, so there they stand where main roads cross. Traffic stops at red and goes in turns, one direction at a time. Where the streets have sidewalks, each cycle ends with a walk phase: every light shows red while people cross, and the pedestrian signals on the poles turn green (flashing near the end). Nobody stops you running a red.

## External services (real-map page)

- Map tiles: OpenStreetMap, Esri World Imagery (satellite toggle)
- Geocoding: Nominatim. Searches run on submit and are cached in the browser, at most one request a second; a clicked spot is named once, when you press Drive.
- Map data: The game requests Overpass servers directly, one at a time. The optional shared cache is disabled (`AREA_PROXY` is empty). A server that answers HTTP 429 is left alone for 30 s. Each browser also keeps the places it loaded in IndexedDB (`sedan-map-cache`).
- Weather: [Open-Meteo](https://open-meteo.com), free and keyless. Asked for the current weather, snow depth, the last 3 hours of precipitation and the local time zone once while the place loads, and again every 15 minutes while live weather is on.
- Radio: [radio-browser.info](https://www.radio-browser.info), the free community station directory. Asked once, on the first press of Q, for stations near the chosen place; the streams then play straight from each broadcaster.
- Fallback map data: when every Overpass server (or the proxy) refuses, the place is built from [OpenFreeMap](https://openfreemap.org)'s vector tiles, which have no request limits. That map is simpler (no roof shapes, walls, crossings or single trees), says so on screen, and isn't saved, so the next visit tries for full detail.

These are free community services with usage policies that count all of a site's players together. Deploy the proxy before sharing the site widely: see [proxy/README.md](proxy/README.md).

## Files

Contributing: [ARCHITECTURE.md](ARCHITECTURE.md) has the target module layout and the rules every PR follows.

```
Drive Real Map.html   real-map page (markup + styles; logic in drive-map.js)
Run.html              City Run page (controls and timing in run-page.js and run-session.js)
run-scene.js          city or training park, cameras, route markers and runner-model.js
run-course.js         loops and out-and-back routes on the walking graph
run-park.js           training park elements and synthetic elevation
drive-map.js          real-map page: map picker, loading screen, time of day and weather choice, car, game loop, HUD
sky.js                real-map sky: the sun where it really is, sky canvas, lights, shadows, fog, clouds, rain and snow
weather.js            the weather and local time right now at a place (Open-Meteo), the weather presets, and what they leave on the ground
map-data.js           map data: browser cache, proxy, Overpass servers, vector-tile fallback
world.js              buildWorld(): the 3D place from OpenStreetMap elements, one builder per feature, plus road/area lookups
buildings.js          buildBuildings(): walls and roofs per footprint, building parts, shopfronts, lit windows
world-kit.js          three.js and tag helpers shared by world.js and buildings.js, and the wet and snowy surface shader
geom.js               pure geometry helpers (strips, polygons, roofs, coastline → sea)
drive-core.js         driving shared by both drive pages: physics (with grip and sliding), car posing, chase camera, speed HUD
building-fronts.js    ground-floor entrance placement and retail window layouts
shopfronts.js          match ground-floor businesses to building footprints and doors
shopfront-mesh.js      draw named signs above matched entrances
street-furniture.js   outdoor parking rows, furniture placement and collision footprints
furniture-mesh.js     instanced benches, bollards and bus-stop poles
sign-layout.js        curbside placement of named street and landmark signs
sign-mesh.js          sign lettering, two-sided boards and posts
road-layout.js        directional lanes, junction corners, stop lines and spawn positions
area-travel.js        adjacent map areas, boundary prompts and load cooldown
driving-audio.js      synthesized engine, tyre, crash, horn, traffic and radio tuning sounds for both drive pages
minimap.js            north-up driving minimap drawn from the loaded world geometry
traffic.js            traffic: lanes and junctions from the road layout, cars that follow them and take turns at junctions
traffic-cars.js       instanced moving and parked fleets, distance-based wheel detail, brake lights and night glows
traffic-models.js     exterior geometry for the sedan, hatchback and estate, alloy wheels and tinted glazing
traffic-lights.js     traffic light poles and signal heads on screen
pedestrians.js        pedestrians: sidewalks, crossings and footways as a walk network, people who walk it and cross with care
pedestrian-figures.js the pedestrians on screen (simple instanced figures with swinging arms and legs)
garage.js             what delivery money buys (upgrades, paint) and what it does to the car
garage-panel.js       the garage dialog
race.js               shared A→B race courses, manual start, invites, standings and best times (pure)
race-hud.js           start and checkered finish lines, the finish beam and route chevrons
race-panel.js         the Races panel and the finish card
osm-query.js          the Overpass query, cache key, start-point grid and proxy address (shared with proxy/)
vector-fallback.js    OpenFreeMap vector tiles → the same element list as an Overpass reply (fallback map data)
radio.js              car radio: stations near the chosen place from radio-browser.info, Romanian presets on the test track
parked.js             parked radio mode (K): the world and render loop stop, the engine falls silent, and a full-screen station list keeps the radio playing
touch.js              on-screen driving buttons for touch screens (both drive pages)
proxy/                Cloudflare Worker that caches map downloads for all players (see proxy/README.md)
vendor/               three.js 0.184.0 and Leaflet 1.9.4, served by the site
sedan-model.js        buildCar(): the procedural car, used by the drive pages and model viewer
vaz-model.js          loadVaz(): the VAZ-2101 from models/vaz-2101.glb
sketchfab-car.js      loadGlbCar(): a downloaded .glb fitted to the game's car shape (axes, wheels, paint, lamps)
wheel-corners.js      cornerHubs(): which wheel-named hub is the wheel at each corner (not a steering wheel named one)
car-catalog.js        the cars the real-map picker offers, and which one a stored id or design number names
Drive.html            test-track page (markup + styles; logic in drive-track.js)
Sedan.html            model viewer (markup + styles; logic in sedan-viewer.js)
three-d-stage.js      <three-d-stage> web component: renderer, studio lights, orbit, GLB/OBJ export
```

The model was matched against third-party reference photos (Logan front 3/4, front, interior, wheel, underbody). They aren't in the repo for copyright reasons; keep local copies in `reference/`, which git ignores.

Originally made in Claude Design; moved here to keep developing it as code.

### Russian Hill graphics prototype

On the real-map picker, **Russian Hill prototype** opens a drivable study of Lombard and Larkin. **Midday** and **Wet dusk** start at the same position. **Park side** starts uphill beside the roadside trees. Esc opens the usual weather and time controls. The preview includes a local map and elevation snapshot, photographed asphalt, and a detailed southwest curb and residential frontage. [Prototype data and asset credits](prototype/README.md).
