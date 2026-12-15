# Changelog

What changed in each release of the game. Every pull request bumps the version in `package.json` (minor for features,
patch for fixes) and adds its entry at the top. Versions before 0.4.0 are in the git history.

## 0.124.0 — 2026-12-15

- **City Run.** Choose a city or try the 400 m training park. Follow a guided course, switch between chase and top views, and balance pace against stamina on hills. Run 100 m, 400 m, 1 km or 5 km and compare your time with your personal best on that course.
- **Quick start.** Choose Chișinău from the city list for a run or a drive.

## 0.123.0 — 2026-12-15

- **Trolleybuses.** Blue and white trolleybuses follow street lanes and call at mapped stops. Their roof poles follow twin overhead wires around bends and up hills. Where the map lacks electrical tags in Moldova, the game estimates service on wide streets with several stops. The display uses local names.
- **Apartment blocks.** Long blocks can have plain end walls, repeated stairwell entrances and patches of fresh plaster. On Medium and High, neighbours can have different balcony frames, enclosed windows and panel colours. The generator uses the footprint, building tags and regional style.
- **Street markings.** Look for BUS lettering in designated lanes, yellow zigzags at Moldovan stops, green cycle crossings and bright pedestrian signs at mapped zebras. Lane paint breaks at crossings.

## 0.122.0 — 2026-12-15

- **A sun you can feel.** On Medium and High, looking towards a clear sun now shows it blazing: a hot halo, a faint starburst and soft lens reflections across the picture, strongest at golden hour. A building, tree or cloud in front of it hides the glare.
- **A more filmic picture.** A fine film grain and a slight colour fringe towards the edges of the screen, which also smooth away banding in the sky and haze.
- Low graphics look the same as before.

## 0.121.0 — 2026-12-15

- **Clearer, richer daylight.** On Medium and High, clear days keep the street ahead crisp instead of fading it to milky white, and the distance turns a deeper blue. Colours have more depth and contrast, and the shade at golden hour picks up the warm sky around the sun.
- **Night streets.** Street lamps glow as a small warm light with a soft halo instead of a bright white disc, and a far street still shows its line of lamps. The walls between lamps are darker, so each pool of light stands out.
- **Rain.** Drops on the lens are smaller and look like water: each shows a tiny upside-down view, a dark edge and a glint. Rainy and overcast days look greyer and cooler instead of sunny with drops.
- Low graphics look the same as before.

## 0.120.0 — 2026-12-14

- **Streets in Chișinău.** The simplified map now matches names to individual streets and trims overlapping road segments where map tiles meet. Ștefan cel Mare keeps its name across the join. Wide one-way main roads and primary boulevards named “Bulevardul” get estimated lane markings when counts are missing. Mapped widths take priority, including driveways.
- **Public spaces.** Look for tree rows along main streets and benches with bins beside park paths and pedestrian streets. Paved promenades have cobbled edges, and unpaved paths show bare ground. Medium and High add low shrubs and seasonal flower beds.
- **Ground floors.** More mapped businesses have signs and displays, including flowers, books and restaurant tables. Shared shopfronts get windows without guessing which tenant owns a door. Medium and High add projecting frames and sills. Moldova has a lighter mix of stone, plaster and panel façades, with Romanian category signs when a name is missing.

## 0.119.0 — 2026-12-14

- **Intersections.** Asphalt now follows circular arcs where two streets meet. Short white dashes guide drivers between matching lanes on the main route through a junction. On Medium and High, raised curbs and gutters follow the bend and slope down at crossings.
- **Landmarks.** Churches have tall arched windows, a rose window over the main entrance where it fits, and louvred bell towers. The clock hands follow local game time. Look for ribbed loading doors with small windows and striped jambs on warehouses and factories.
- **Street utilities.** On Medium and High, overhead lines sag between poles on suitable residential streets. Vented control cabinets sit by traffic lights. Some apartment windows have an outdoor air conditioner with a fan grille, supports and a short conduit.
- Supermarket entrances replace church fronts at number two in the [backlog](docs/solo-game-backlog.md). A recognizable public entrance would help drivers find shops from the road. Driveway ramps replace wall-mounted air conditioners at number three because the new curb profiles can also serve garages and private entrances.

## 0.118.0 — 2026-12-14

- **Window reflections.** Look across a row of windows as you drive past. The glass catches more light at shallow angles. On Medium and High, nearby windows reflect trees and buildings across the street using the car's existing reflection camera. Low and software rendering use the sky.
- **Trees and landscaping.** Sunlight filters through more varied foliage, and roots spread at the base of trunks. On Medium and High, round iron grates follow the slope of wide sidewalks. Seasonal grass grows around trees, shrubs and garden walls and moves in the wind.
- **Atmospheric depth.** Haze settles along the street and thins toward the tops of tall buildings on clear days. The distant skyline fades with the weather and the light.
- Windblown leaves replace street tree pits at number seven in the [backlog](docs/solo-game-backlog.md). The existing wind and tree positions make this practical, and its autumn setting puts it behind changes visible throughout the year.

## 0.117.0 — 2026-12-14

- **Street lighting and shadows.** Sunlight picks out projecting trim, with cooler sky light in shade and a warmer bounce from sunlit streets. Look for softer grounding under cars, along walls and around steps, trees and street furniture.
- **Building exteriors.** On Medium and High, gutters follow the low sides of pitched roofs. Downpipes run past windows and doors and leave a damp patch in rain. Window heads project from selected facades, with pleated curtains and partially drawn blinds behind the glass.
- **Worn asphalt.** Pairs of darker, smoother wheel paths follow traffic lanes around bends and break at junctions. Dust and loose grit collect along road edges. Raised curbs show chips and pockets of gravel.
- Wall-mounted air conditioners replace gutters at number three in the [backlog](docs/solo-game-backlog.md). They would add depth to the many flat-roofed apartment blocks that have no sloping eaves, using the same nearby facade parts.

## 0.116.0 — 2026-12-14

- **Planted streets.** On Medium and High, clipped hedges have leafy tops and gardens and park edges grow low shrubs. Look for flower beds and small planted borders beside houses. The foliage moves with the wind and changes with the season.
- **Doorsteps and pavements.** On Medium and High, residential entrances gain frames, projecting caps and short flights of steps where the ground drops away. Slabs have varied finishes, worn edges and occasional hairline cracks. Windows stay level with their sills on hills.
- **House styles.** Timber siding with sash windows and broader dark-framed casements break up rows of identical house fronts. Local building materials and the region guide the choice.
- The [backlog](docs/solo-game-backlog.md) adds street tree pits at number seven for busy paved streets and entrance handrails at number eight for the smaller set of sloping streets.

## 0.115.0 — 2026-12-14

- **Wet-road reflections.** In High graphics on supported devices, wet streets now reflect passing cars, shop windows and the sky. Puddles give a clearer reflection than rough asphalt. Reflections fade near the edge of the view and as the road dries. Other devices and lower settings keep the existing lamp and traffic glints.
- Raindrop ripples join the [backlog](docs/solo-game-backlog.md) at number six. They can build on the new puddle reflections, with a smaller audience than details visible in every weather.

## 0.114.0 — 2026-12-14

- **Wall and roof relief.** Low sun now picks out brickwork, stone, plaster and individual rows of slate and clay tiles on Medium and High.
- **Wet facades.** Rain darkens exposed walls from the roof down. Water catches the light along joints and below window sills. Walls dry over a few minutes of driving after the rain stops. Concrete balconies now have visible joints and a dark cap along the top. Snow leaves the walls dry.
- **Street entrances.** Timber doors have framed glass, inset panels and a brass handle. Projecting window sills and shutters clear doors and shop displays.
- The next building details on the [backlog](docs/solo-game-backlog.md) are roof drainage and entrance steps.

## 0.113.0 — 2026-12-13

- **Buses keep the street rules.** Buses now stop for people on a crossing, stop at a zebra when someone is waiting or crossing (unless they're too close to stop), come to a halt at stop signs, and wait at give-way lines for the cars (or you) on the main road. Before, they drove their lines as if the street were empty.
- The to-do list swaps this task for buses in the traffic: queuing behind the cars ahead instead of driving through them, and letting cars pass a bus at its stop.

## 0.112.0 — 2026-12-12

- **Zebra crossings.** At a crossing the map marks as a zebra (or a marked crossing without lights), people no longer wait for a gap in the traffic. They step out as soon as the coming cars can stop in time, and the cars stop for them and drive on once they're over. A car too close to stop drives on, and they wait for it. On a busy street, people and cars take turns: once a zebra has held the cars for about 10 seconds, people let a few go by. Ordinary crossings and crossings at lights work as before.
- **Zebra fines.** On a delivery, driving over a zebra while someone is on it or waiting at it costs $10, and the receipt says "zebra crossing".
- The to-do list swaps zebra crossings for buses that keep the street rules: stopping for people on crossings, at zebras and at stop signs.

## 0.111.0 — 2026-12-12

- **Traffic minds the signs.** Cars on a side street now stop at a stop sign, come to a full halt at the line, then pull out. At a give-way line they wait for a real gap in the main road's traffic, instead of taking turns with it. Cars on the main road no longer stop to let a side street's cars out. Cars also keep to a street's speed limit where the map gives it for each direction or as a zone (such as a German 30 zone), so a 30 zone drives visibly slower than a 50. Junctions with lights, or without signs, work as before.
- **Stop sign fines.** On a delivery, driving over a stop line without stopping first costs $10, the same as a red light, and the receipt says what the fine was for.
- The to-do list swaps traffic that minds the signs for zebra crossings: traffic that stops for people waiting to cross.

## 0.110.0 — 2026-12-11

- **Church towers and spires.** Churches now rise over the rooftops. A church mapped as one outline gets a square stone tower at its west end, well above the nave, with a slate or green copper spire. In Russia, Ukraine, Austria, Czechia and their neighbours it gets an onion dome instead, and in Italy, Spain, Greece and around the Mediterranean a bell tower with a low pyramid roof. Bell towers mapped on their own keep their mapped height and get the same roofs, unless the map draws the spire separately. Where a church's height is really the height of its spire, the spire gets that height and the nave stays lower. Naves without a mapped roof get a pitched roof instead of a flat one. Towers are dressed stone and floodlit at night, and the opening flight can pick a church as its landmark.
- Fixed: a building mapped with only a few small parts (such as the Église Saint-Laurent in Paris) no longer disappears, leaving just those parts. It is drawn whole unless its parts cover at least half of it.
- The to-do list swaps church spires for church fronts: arched windows, rose windows, belfries and clock faces.

## 0.109.0 — 2026-12-11

- **Weathered buildings.** On Medium and High, walls now show their age. Rain has left dark streaks running down from under each window sill, ledge and balcony, heaviest at the ends of the sills. Paris blocks streak under their long balconies, and Mediterranean blocks under their small ones. There is grime and splash along the foot of every wall, soot under cornices, runoff stains from parapets, and cleaner wall under deep eaves. Older buildings are dirtier (by their mapped construction date where there is one), glass towers stay clean and offices nearly so. Far off, the streaks soften into an even tone instead of flickering. Low is unchanged.
- The to-do list gains wet facades: walls that darken in the rain and dry after it.

## 0.108.1 — 2026-12-11

- Fixed: since 0.108.0, no windows lit up at night and monuments lost their floodlights.

## 0.108.0 — 2026-12-11

- **More kinds of wall.** Buildings no longer all share one plaster and one brick. Most of the old blocks in Paris are now dressed stone, as the real ones are. Monuments and buildings mapped as stone are stone too. Half of the plastered buildings get a second plaster, and some brick buildings are yellow brick (more of them in Britain). Neighbouring buildings mix them, so one photo no longer repeats down a whole street.
- **Slate and zinc roofs.** Grey pitched roofs, and roofs mapped as slate, are slate instead of red clay tiles painted grey. Mansard roofs, the flat tops above them and roofs mapped as zinc are standing-seam zinc. Roofs mapped as metal stay corrugated metal.
- **Cobbled streets.** Streets mapped as setts or cobblestones are photographed stone setts with a bumpy surface, replacing the drawn pattern. They still feel and sound like cobbles.
- The new photos come from Poly Haven and are public domain (CC0). They add about 5 MB of graphics memory, or 8 MB with cobbled streets in view. Draw calls stay the same.
- The to-do list gains wall and roof relief: mortar joints and roof courses that catch a low sun.

## 0.107.0 — 2026-12-11

- **Traffic signs.** Streets now have the signs real ones do: stop and give-way signs where the map has them, and give way on side streets at junctions without lights and on the roads into roundabouts (stop signs in North America). A one-way street shows a one-way sign where you may turn into it and no-entry signs at the end you may not. Where the speed limit changes, a sign tells you the new one. Signs look like the country's own: European, British (GIVE WAY in the triangle, limits in mph) or North American (STOP, YIELD, DO NOT ENTER, ONE WAY, SPEED LIMIT).
- **Road markings to match.** A dashed give-way line goes across the lanes at each give-way sign, and lanes mapped with turning lanes get painted arrows before the junction (left, straight on, right, or several on one lane). They wear with the rain and snow like the other markings.
- Signs stand at the kerb on the sidewalk, clear of the road, the walking line, trees, lamps and other signs.
- The to-do list gains traffic that minds the signs: traffic cars stopping at stop signs, waiting at give-way lines and keeping to the speed limit.
- The map download now asks for give-way points too, so map squares saved before this version are downloaded again once.

## 0.106.0 — 2026-12-11

- **Buildings stand out from their walls.** On Medium and High, Paris-style blocks get the balcony that runs along the second storey and the one under the roof, with wrought-iron railings, and railed balconettes at the windows between. Windows get stone sills. Houses in France and around the Mediterranean get open shutters, Mediterranean blocks a small balcony at each window, and concrete housing blocks balconies in front of their loggias. They catch the sun and cast shadows. Party walls stay bare, and Low is unchanged.
- The to-do list gains facade weathering: rain streaks under the new sills and balconies, and grime at street level.

## 0.105.0 — 2026-12-11

- **Things sit on the ground.** On Medium and High, the ground darkens softly under cars, round people's feet and benches, along the foot of kerbs and walls, and in the nooks of the cars themselves, so nothing looks pasted onto the street. It only takes away the light from the sky, so sunlit tarmac next to a car doesn't get a grey halo; in shade, under cloud and at night it shows the most.
- The to-do list gains photo mode depth of field: focusing on your car or a landmark and blurring the rest.

## 0.104.0 — 2026-12-11

- **Shadows reach down the street.** Buildings and trees now cast shadows out to about 480 m round the car on High (320 m on Medium), not just the first 90 m or so. Long avenues keep their shade into the distance, and low evening sun throws shadows across whole blocks. This is on the Medium and High graphics settings; Low is unchanged.
- The game's to-do list now puts realism, graphics and the look of the world first: ambient occlusion, balconies and shutters, traffic signs, more surface textures, church spires, tram wires, petrol stations, reflections in wet roads, and hedges and flower beds.

## 0.103.0 — 2026-12-08

- **A guided first delivery:** new players are dropped straight into their first job. Follow the on-screen prompts to get moving, slow down, use the handbrake, follow the route to the pickup and drop-off, then open the garage to see what you earned.
- **Hints only when you're stuck:** the old pop-up tips no longer appear during normal driving. If you get stuck or end up off the road, you'll still get a hint about how to get back.

## 0.102.0 — 2026-12-07

- The cars in traffic look less boxy. Their noses and tails are rounded off at the corners and slope back over the bonnet and boot, and the lamps wrap round with them.
- Trams and trains wear two-tone colours: the line's livery below the windows and a pale upper body. Their headlamps, red marker lamps and amber indicators sit in dark lamp clusters.
- Buses have a lower windscreen over a black front panel, with headlamps and indicators beside each other, tall tail lamps and a louvred engine grille at the back.
- Cyclists without a helmet now have hair.

## 0.101.0 — 2026-12-07

- Trams, trains and buses are no longer boxes. They have rounded bodies, a sloping nose with a framed windscreen, a lit amber destination sign, and doors and windows you can see into. Seats glow warm inside at night.
- The front of a tram or train shows white headlamps and the back shows red tail lamps. Trams carry roof gear and a pantograph, trains sit on bogies, and between cars there are flexible gangways.
- Buses have wheel arches with proper wheels, bumpers, mirrors and a roof air-conditioning pod. Their doors are on the kerb side.
- Cyclists ride real-looking bikes: a tube frame, spoked wheels that turn as they roll, mudguards and turning pedals. The rider's legs bend at the knee and follow the pedals round, their arms reach the bars, and about half wear a helmet.
- The cars in traffic gained wipers, side indicator repeaters, a tail pipe and a roof aerial.

## 0.100.0 — 2026-12-07

- The cars feel less stiff. Holding a key turns the wheels in about a third quicker, and the cars turn tighter at town speeds and a little harder at the limit.
- Near the limit the tail now steps out a little while the tyres still hold, more when you lift off or brake mid-corner and less with the power on. Lifting off in a corner tucks the nose in more than before.
- The body leans further in corners and dives and squats more under the brakes and the throttle, on softer springs that settle a little slower.
- The tyres start to squeal a touch later, so a fast corner held on the keys stays quiet.
- The test track's best lap starts afresh, as the new handling changes lap times.

## 0.99.4 — 2026-12-07

- Nothing changes in the game. Behind the scenes, your wallet, saves and the Garage, City and Profile panels moved out of the page's main file into their own.

## 0.99.3 — 2026-12-07

- Nothing changes in the game. Behind the scenes, the code for other drivers (their cars, the connection and the Drivers panel) moved out of the page's main file into its own.

## 0.99.2 — 2026-12-06

- Nothing changes in the game. Behind the scenes, the start screens and the building of each area moved out of the page's main file into their own files.

## 0.99.1 — 2026-12-06

- Nothing changes in the game. Behind the scenes, the code that builds the city was split into smaller files, so the next features are easier to add.

## 0.99.0 — 2026-12-06

- Buses and cyclists join the traffic. Buses run the real bus lines of the place, in each line's own colour, calling at the line's mapped stops in order: they pull up at each stop for a while, wait at red lights, keep their distance from the car ahead and come along every few minutes. Cyclists ride in the painted bike lanes and along the cycle paths, each at their own pace, wait at red lights, stop for your car and count as pedestrians if you hit one. How many cyclists there are follows the pedestrians setting.

## 0.98.0 — 2026-12-06

- The streets now carry advertising and flags. Poster boxes, billboards, boards and Paris's green Morris columns stand where the map has them, with made-up posters that light up at night. Tall bare side walls above a lower neighbour sometimes carry a big faded painted ad, as in Paris. Wallace drinking fountains stand where they're mapped, flagpoles fly their country's flag, and town halls hang their national flag (plus the EU's in the EU) over the street, while embassies hang their own country's. The flags wave harder as the wind picks up.

## 0.97.0 — 2026-12-06

- Road tunnels and underpasses are back on the map. Where a road was mapped as a tunnel it used to just stop; now it dips down a ramp into an open cutting between concrete retaining walls and into a lit tube under the streets, then climbs back out. Traffic drives through them, the street above carries on over the top, and inside, the buildings and the traffic overhead don't get in your way. Short underpasses that can't be dug deep enough now stay ordinary streets, so the way through is no longer cut off.

## 0.96.0 — 2026-12-06

- Trams and trains now run on the rails. Trams of three linked cars run along the tram tracks in the streets, and six-car trains run the railway lines. Each line has its own livery, and the windows glow warm at night. They keep to a timetable, coming along every couple of minutes, and they don't stop for anyone: traffic and pedestrians wait for them at crossings, and your car is stopped if you drive into one (one that runs into you never traps you).

## 0.95.0 — 2026-12-06

- The weather now reaches your car and the street. In the rain, water beads on the roof and bonnet and runs down the doors in streaks. Drive off the road, through slush or along wet streets and dirt builds up the sills and round the wheel arches; a good shower of rain washes it off again. At night or at dusk in fog, rain or snow you can see your headlight beams as shafts of light in the air. Below about 5 °C some of the manholes steam.

## 0.94.0 — 2026-12-06

- The streets look lived on. Asphalt has patches of newer, darker tar with their sealed edges, wavy lines of sealed cracks and dark oil drips; lane lines and zebra crossings are worn thin in streaks, the asphalt showing through. Manhole covers sit in the lanes and drain grates in the gutters along every kerb. All of it gets wet and snowed on like the rest of the road.

## 0.93.0 — 2026-12-06

- The traffic isn't all family cars any more: small delivery vans, tall with a panelled load area, now make up about one car in eight, and taxis with their roof sign about one in fourteen. The taxi signs light up after dark along with the headlamps. You'll see both driving around and parked along the kerbs.

## 0.92.0 — 2026-12-06

- Every street with sidewalks now has real kerbs: the pavement stands a step above the road, with a stone kerb face and a gutter along it, so streets no longer look painted on at eye level. The kerb drops flush at junction corners and crosswalks, at mapped zebra crossings and where a side road or driveway cuts across, and ramps down at dead ends. Drive onto the pavement and the car bumps up the kerb; people, benches, signs and street trees stand on top of it. On Low graphics the kerbs are left out.

## 0.91.0 — 2026-12-06

- The roofs aren't bare any more. Paris-style blocks have their long chimney stacks along the walls they share with their neighbours, each topped with a row of terracotta pots; houses have a chimney or two through the roof and now and then a TV aerial; flat roofs carry air-conditioning units, vents and the boxes over the lifts and stairs, offices and big blocks the most. Snow settles on them too. Seen best from the flight in at the start. On Low graphics they're left out.

## 0.90.0 — 2026-12-06

- Windows light up the way people live: flats fill with light in the evening and go dark after midnight, until only a few are lit in the small hours; offices are lit through the working day and empty after it; shop windows dim once the shops close. The clock is the place's own local time.
- A city's night sky glows: the haze over the rooftops turns a warm orange-grey, low clouds are lit from below by the streets, and only a few stars show. The bigger and denser the city, the stronger the glow; out in the country the sky stays dark and starry.
- The city sounds alive: a far rumble of traffic that quiets in the small hours, birds by day (loudest at dawn, fewer in a dense centre, none in the rain), the hiss of rain, and now and then a siren somewhere across town. Snow muffles it all, and at speed the wind and the road cover most of it.

## 0.89.1 — 2026-12-06

- Race replays (ghosts) no longer fill up the browser's storage: only the 20 most recent are kept. Once that storage was full, the game could no longer keep you signed in online and quietly lost your profile.
- A delivery paid while the connection dropped is paid once: trying again after "could not be saved" no longer pays it, and counts it, a second time.
- Taxi players' saves no longer grow without end: after several thousand fares, every online save would have been turned away.
- For developers: the local dev server no longer shares hidden folders such as `.git` with the rest of the network.

## 0.89.0 — 2026-12-06

- Street lamps stand where the city really has them. Where the map has its lamp posts (Paris has most of them), each is drawn on its own spot, its arm reaching over the nearest street, and the evenly spaced lamps only fill in on streets with none mapped. Lamps in squares and along footpaths, which used to be dark, now light them too.
- Where the map says more, a lamp sits on a wall bracket instead of a post, stands at its real height, and glows cool white (LED) or sodium orange instead of the usual warm light.
- The map download asks for the lamp posts now, so each map square downloads afresh once.

## 0.88.0 — 2026-12-06

- Streets the map gives painted bike lanes now have them: a strip by the kerb, or between the parked cars and the traffic, edged with a white line, with a white bike and an arrow painted every 50 m pointing the way it runs. On one-way streets where bikes may ride both ways (common in Paris), the bike lane on the far side runs against the traffic, and its arrows say so. The traffic lanes move over to make room, and where the buildings leave space, the street is widened for the bike lanes instead.

## 0.87.0 — 2026-12-06

- Cars are parked along the kerbs of city streets, as they are in a real city: rows of them with the odd empty bay, facing the way the traffic beside them runs, and never across a junction, a crosswalk or a bus stop. Streets the map tags with their parking get it where the map says; other side streets get a row on each side where the buildings leave room.
- Narrow one-way streets park on one side only, and their lane moves over so there's still room to drive past. Traffic follows the moved lane, and edge lines mark where the parked cars stand.

## 0.86.0 — 2026-12-05

- Trees take their shape from the map. Where a city maps its trees (Paris maps nearly every street tree), each one stands at its real height, and its kind shapes the crown: plane trees spread wide, upright hornbeams and Italian cypresses stand narrow, cherries and apples stay small.
- Trees follow the seasons on today's date. In autumn the leaves turn yellow and rust. In winter the trees that lose their leaves stand bare, a haze of grey-brown twigs from a distance. Evergreens like olives, holm oaks and pines stay green, trees the map doesn't describe stay green in warm places like Los Angeles or Sydney, the seasons are reversed south of the equator, and the tropics stay in leaf all year.

## 0.85.0 — 2026-12-05

- The streets follow the weather and the clock: fewer people are out late at night, in the rain and above all in a storm, and they thin out where you can't see them, so nobody vanishes in front of you.
- In rain and snow people walk under umbrellas, mostly black with the odd red, yellow or blue one. Nobody sits on an open bench or at a café table while it rains, and anyone already sitting gets up. Bus shelters keep their seats in use, and people under a shelter's roof put their umbrella down.

## 0.84.0 — 2026-12-05

- People now stop for a while: some sit down on the benches they pass, wait at bus stops facing the street, or take a chair at a café table, then get up and walk on. A car coming at them still sends them out of the way.
- Cafés, restaurants, bars and pubs with room in front now have a terrace: round tables with two chairs each under a parasol in the place's own colour, between it and the street, clear of the sidewalk.
- Sports pitches now have their white lines, and goals, basketball hoops or a tennis net to match the sport. Hard courts are drawn as paving instead of grass.
- Playgrounds get swings, slides and climbing frames; marketplaces get rows of stalls under coloured awnings; cemeteries get rows of headstones and the odd cross.
- More of the street from the map: fountains, statues, litter bins, post boxes, bike racks with bikes in them, and shelters at the bus stops that have one, with a bench people sit on while they wait.
- To bring these in, the map squares you've already visited download again once, the first time you drive there after the update.
- Traffic cars blink their amber indicators on the side they're about to turn, from about 30 m before a junction until they're through it.
- People turn round corners and onto crossings smoothly instead of spinning on the spot.
- People's shadows now lie on the ground on hills and bridges, instead of floating above it or sinking under it.

## 0.83.1 — 2026-12-05

- Big buildings with a lane or driveway mapped up to their wall (like MallDova in Chișinău) are drawn again. Before, the whole building was left out.
- A sidewalk mapped as its own bridge beside a viaduct (like Bulevardul Dacia's) now runs level with the road. It no longer rises into a sloped wall with a railing next to the lanes.

## 0.83.0 — 2026-12-05

- Sign in with GitHub from the Profile panel to keep your profile on all your devices. Your money, cars, squares and deliveries stay as they are, and signing in with the same GitHub account on a phone or another computer opens them there. If that GitHub account already has a profile, signing in on a new device opens it instead of the one that browser had.

## 0.82.0 — 2026-12-05

- A Profile panel (Y, or Menu → Profile): your driver name, level and how many deliveries to the next, where your progress is saved, when you started, and your record: cash, earnings, deliveries, on-time share, average stars, best pay, longest round, taxi fares, cars, map squares and course records.
- Your driver name is now saved with your progress, so it follows your online profile. Change it in the Profile or the Drivers panel.

## 0.81.0 — 2026-12-05

- Your money, garage, cars, map squares and deliveries are now saved online, with no account to make. The first time you play online, the progress already on this browser is uploaded. Without a connection the drive starts from the last save this browser has, but what you earn on that drive isn't kept. A browser's first online start runs a quick check against bots (Cloudflare Turnstile): a small spinner in the corner for a moment, nothing to click.
- A save from an older or newer version, or one that's partly damaged, now opens with everything still valid in it instead of losing the whole drive's progress.

## 0.80.0 — 2026-12-05

- At night, other cars' headlights now throw pools of light on the road ahead of them, on dry roads as well as wet ones. Up to eight of the nearest cars do it, and the pools fade in and out smoothly as cars come and go. They are fainter at dusk and in murky weather. A car on a bridge lights the deck it's driving on, not the street underneath.

## 0.79.0 — 2026-12-05

- Cobblestones and gravel now shake the chase camera, even at a crawl, and the faster you go the harder it shakes. Cobbles rattle the most, gravel a little less, and grass and dirt off the road shake hardest. Smooth asphalt is as before.

## 0.78.0 — 2026-12-05

- On High graphics, roads, pavements, grass, roofs and walls stay sharp into the distance instead of blurring a few dozen metres ahead.
- Your saved game (cash, garage, cars, map squares and delivery history) is safer: after your first delivery or purchase, the game asks the browser to keep it even when the device runs low on space. Some browsers, such as Firefox, show you a prompt for this. If you say no, your save keeps working as before.

## 0.77.1 — 2026-12-05

- On a first visit, with no last place to go back to, the title screen no longer shows **Continue** (pressing it did nothing but raise an error). Enter there opens **Choose a city**.

## 0.77.0 — 2026-12-05

- The chase camera feels smoother. It no longer jerks the moment you turn the wheel: it swings round gently into a corner and settles behind the car without wobbling, at any frame rate.
- The camera now leans into corners a little, so a fast bend feels like one.
- On a phone held upright you now see much more of the road to either side, and a wide phone on its side no longer stretches the edges of the picture like a fisheye. Windows and desktop screens look the same as before.
- Hold **X** to look straight back (on a gamepad, click the right stick). Let go and you're looking ahead again.

## 0.76.0 — 2026-12-05

- The game now opens on a title screen: a big **Sedan Drive** logo over the map, your level, cash, deliveries and cars, and three choices: **Continue** (straight back to the last place you drove), **Choose a city** (the map picker) and **🎲 Random city** (off to a surprise city at once). Enter continues.
- The map picker is its own second screen, with **‹ Menu** to go back. Its **Start driving** button glows once you've picked a place, and Enter presses it.
- The Russian Hill prototype levels are folded away under **Prototype levels**.

## 0.75.0 — 2026-12-05

- Bumping into another driver is now a soft bump instead of a dead stop. Both cars are pushed apart the way two real cars would be: nudge someone from behind and they get shoved forward while you slow down, and hit someone from the side and they slide sideways a little. It works whichever of you did the hitting.
- A bump still makes a crash sound and still dents a parcel you are carrying, but only once per bump, not on every frame the cars touch.

## 0.74.0 — 2026-12-05

- Other drivers move more smoothly. Each car's position now carries the moment it was sent, so a message that arrives a little late no longer makes the car lurch forward and then hang back.
- Other drivers' cars look driven: their front wheels turn into corners, and their bodies lean through bends and dip their noses when they brake.

## 0.73.0 — 2026-12-05

- Precision parking is now a proper little game. The attempt is timed, and while you back in the panel tells you how far you are off centre, how far the nose is turned and how much room is left behind, with a tick once each is good enough for the alignment star.
- When you stop, the result shows the exact numbers: centimetres off centre, degrees off straight, your time, and which mistake cost which star.
- Each bay remembers your best (more stars first, then the quicker time) and shows it when you start. Beat it and you see **New best!**
- Parking pays a little: $5 for every star above your best on that bay, so a first three-star park earns $15, once.

## 0.72.0 — 2026-12-05

- The City panel (L) now lists your last five taxi rides under your deliveries: where you took the passenger, how satisfied they were, the base fare and the tip. Fares paid from now on show there.

## 0.71.0 — 2026-12-05

- Steering on a touch screen is no longer all or nothing. The two arrow buttons are now one steering pad: put your thumb on it and slide left or right, and the car steers as far as your thumb is from the middle, like a gamepad's stick. Near the middle it is gentle, for small corrections, and the full lock is a little short of the ends. Lift your thumb, or keep it in the middle, and the car still catches its own slides.
- The keyboard and gamepads drive as before; a held steering key wins over the pad.

## 0.70.0 — 2026-12-05

- Backing up slowly now shows you where you are going. In the chase view the camera swings round over about a second to look back over the boot, a little higher, so you can see the bay, the kerb or the car behind. Drive forward, or back up fast, and it comes round behind again.
- Parking sensors: while you back up on the real map, beeps quicken as you close on a wall, a parked car, a post or a person behind you, and are at their fastest inside 30 cm.

## 0.69.0 — 2026-12-05

- Driving with style now earns a little. Near misses with traffic, drifts and clean corners build a combo, counted in a new strip above the speedometer. Each trick keeps the combo alive for three more seconds, and mixing different tricks raises the multiplier, up to ×5.
- When the combo runs out, or you stop, it is banked into your cash: $1 for every 100 points, at most $15 a combo. The money comes a little at a time, so deliveries stay the way to earn a living.
- A crash, a scrape, running a red light or knocking into a pedestrian loses the whole combo. Combos are off during races and while a taxi passenger is aboard, who want a smooth ride.
- The City panel's record shows your best combo in each area.

## 0.68.0 — 2026-12-05

- Drifts are no longer stuck at one angle. Before, every slide stopped dead at the same angle whatever you did. Now the throttle and the steering set it: full power holds the tail out wide, part throttle tightens the drift, and lifting off lets the car straighten up. Let go of the steering and the car still catches itself.
- The handbrake no longer stops the car. A second of handbrake from 60 km/h now leaves about 40 km/h (it used to leave 26), so a quick pull into a corner throws the tail out and you keep the speed for the drift.
- Each car drifts like itself. The Volvo swings out widest and holds it easily, the VAZ needs full power to keep one going, and the others fall in between.
- On dry roads, holding the keys round a corner still never slides.

## 0.67.1 — 2026-12-05

- The garage opens on a closer three-quarter view of your car. Paint and upgrade controls sit beside the studio, and Specifications opens the detailed handling figures.

## 0.67.0 — 2026-12-04

- Each car now handles like itself, not only in how it pulls and stops. The Volvo grips hardest and turns in sharpest. The Mazda SUV leans over in corners and lets go a little sooner. The old VAZ is soft and slow to turn, with a wider turning circle. The Škoda corners a touch tidier than the sedan, and the Dacia sits between the sedan and the Mazda. The sedan, and the test track, drive exactly as before.
- The garage and the car picker say how each car handles ("sharp handling", "leans in corners", "slow steering"…). The garage adds Cornering and Steering bars, and its wet-grip bar now starts from the car's own tyres.
- The 0–100 km/h times shown are now what each car really does in the game. Before, they were the real cars' figures, about twice as slow. The cars are no slower: the game's cars have always pulled harder than real ones, which keeps pulling away from a light lively. The Škoda now pulls a little harder, so it really is quicker than the sedan, as its engine says.

## 0.66.0 — 2026-12-04

- Open the garage with G to see your car in the model viewer’s studio. Rotate and zoom any catalog car before buying it, or fit paint and upgrades with your delivery earnings.
- Corners in the rain and on gravel or snow no longer snap the car sideways. Before, holding a corner on a wet or loose road suddenly swung the car to a full 37° slide and kept it there. Now the car slides wide a little at a time: a few degrees in the rain, more on snow. Let go of the steering and it straightens up. The handbrake still throws the car into a slide, and the throttle still holds a drift.
- With the keyboard or the touch buttons, the steering now turns in smoothly instead of jumping to full lock. A quick tap nudges the car, which makes it easier to stay in your lane. Holding the key turns the car fully in about half a second, or a little longer at speed. Steering against a slide still turns at once, and a gamepad's stick is unchanged.
- During a race, Reset (R) puts the car back on the race route where you left it, facing the right way. The clock keeps running. Before, R ended the race.

## 0.65.0 — 2026-12-04

- Look for a loaf above the bakery door, a green cross at the pharmacy and a cup at the café. The sign carries the mapped business name when available. A shared footprint or uncertain entrance keeps its generic frontage.

## 0.64.0 — 2026-12-04

- Braking to a stop now holds the car there, with the brake lights on. Before, holding the brake started reversing straight away, so waiting at a light rolled you back towards the car behind. To back up, let go of the brake and press it again, or keep holding it for half a second.
- Ordinary corners are quiet again. Before, every corner over about 35 km/h squealed and left a trail of tyre smoke, even though the car wasn't sliding. Now the tyres squeal and smoke only near the limit: when you brake into a corner, slide, or pull the handbrake.
- Crashes hit harder. The camera is thrown towards the car and springs back, instead of jittering. The car's nose dips into what it hit, or its tail when you back into something. Glancing off a wall rocks the car sideways, and scraping along it now makes a grinding sound, with rumble on a gamepad. Sparks fly from the bumper that hit, front or rear.
- The chase camera drops back a little when you accelerate and closes in when you brake, so you can feel both. An upshift gives the car a small nod.
- Reset (R) now puts the car back in first gear, so it pulls away briskly. It also clears the traffic just ahead, so you don't land nose to tail with a queue.
- On a gamepad, the car now catches a slide by itself when the stick is near the middle, as it does with the keyboard. Before, a connected pad turned this help off, even if you were driving with the keyboard.

## 0.63.1 — 2026-12-04

- When the map servers are slow and you start on the simplified map, it now covers the whole area you can drive, the same ground as the full map. Before, it stopped about 560 m from the middle: the outer part of the area (about 800 m out in Paris or London, 1.2 km near the equator) had no streets or buildings until the full map arrived.

## 0.63.0 — 2026-12-04

- Tail lights are red again. Before, they looked pale salmon pink, and brake lights looked almost white. At night every lamp now has a soft red halo, and the brakes glow brighter and wider. Traffic cars got the same fix.
- At dusk and at night, braking throws a red glow on the road behind your car. Reversing lights the road white, and the reversing lamps now glow too.
- The Škoda, Mazda, Volvo and Dacia now light their tail lights at night, not only when braking.
- The sedan's daytime running lights are on whenever you drive on a real map. The rear reflectors no longer light up like lamps.

## 0.62.0 — 2026-12-04

- After 12 deliveries, choose **Menu → Taxi shift** to take a passenger to a named street. Stop inside the curbside ring to board and unload. The live passenger satisfaction bar shows how hard braking, sharp turns and collisions affect the comfort tip. The receipt shows the base fare and tip separately.

## 0.60.4 — 2026-12-04

- The [solo backlog](docs/solo-game-backlog.md) connects the existing garage purchases to a proposed taxi unlock at Senior courier, after 12 deliveries.

## 0.60.3 — 2026-12-04

- The city draws much faster on Medium and High: the depth buffer no longer stops the graphics chip from skipping hidden surfaces. On an M4 the same view of the Étoile took about half the GPU time it did, by day and at night.
- The car's live reflections leave out far trees, the far skyline, people and small street furniture, and reach 250 m: about a third fewer draw calls for each reflection face.
- Each wheel is drawn as a few pieces instead of a dozen (lug nuts, rim parts), about 80 fewer draw calls a frame with the shadows.

## 0.60.1 — 2026-12-04
## 0.61.1 — 2026-12-04

- Nothing changes in the game: the race code moved out of the real-map page's start-up function into its own module, the first step in splitting that function up.

## 0.61.0 — 2026-12-04

- Cars are now something to work towards. Everyone starts with the sedan and the old VAZ; the Dacia Logan MCV ($400), Škoda Octavia ($1,500), Mazda CX-5 ($4,500) and Volvo S60 R ($10,000) are bought with delivery money in the garage (G), which now lists every car. Switch between the cars you own there, too. The map picker shows the cars you haven't bought yet with their price.
- If you were already driving one of those cars, it's yours to keep.
- Engine, brake, tyre and padding upgrades and your paint go with you into whichever car you drive.
- Two more delivery levels after Logistics ace: Fleet captain at 45 deliveries and City legend at 75, with longer rounds and better pay, so the bigger cars stay within reach.
- A calmer screen while you drive. The top right now shows only the button that fits the moment: Start delivery (or Cancel delivery and the job card once one runs), Full map ready when the full map arrives, Precision parking by a free bay, and Start race in a race. Change place, Race, Garage, City, Drivers and Park & radio sit behind one **Menu** button, still with their keys (M, F, G, L, O, K), and every key works as before. Esc or a tap elsewhere closes the menu. Phones get the same menu.
- The radio is a slim "Radio off · Q" chip until a station plays; tap it to open the station list and volume.
- Messages such as hints and race splits now appear at the bottom centre, no longer on top of the buttons.
## 0.60.3 — 2026-12-04

- Nothing changes in the game. For people running it locally: `npm run dev` works again straight after cloning, with no `npm install`, on http://localhost:5173 as the README says.

## 0.60.2 — 2026-12-04

- When the map servers are slow and you start on the simplified map, the city now looks like its own country: Paris gets its pale stone apartment blocks and London its brick terraces instead of generic concrete panel blocks, and London, Tokyo and every other left-hand-traffic place drive on the left from the first second. Before, the simplified map didn't know which country it was in.

## 0.60.0 — 2026-12-04

- Look around while driving on the real map and the test track. Drag or swipe to orbit the chase camera or turn your view from the driver’s seat and bumper. A controller’s right stick also moves the view. Hold **[** or **]** for a quick side glance and release to face the road again.

## 0.59.0 — 2026-12-04

- Mapped gravel roads crunch under the tires and take more distance to stop on. Cobblestones and setts have a staggered stone pattern and a rhythmic rumble that speeds up with the car.
- Rain, snow and tire upgrades affect grip on each surface. Streets without a recognized surface tag use the familiar asphalt handling.

## 0.58.0 — 2026-12-04

- Try precision parking at a mapped outdoor lot with a clear approach. Reverse into the marked bay, earn up to three stars and retry the same maneuver with **I**.
- The driving game backlog keeps at least six distinct open tasks and proposes a ranked replacement with each completion.

## 0.57.0 — 2026-12-03

- The minimap now turns with the car, keeping the road ahead at the top while routes, nearby cars and the north marker rotate around the centred player.

## 0.56.1 — 2026-12-03

- The [solo game backlog](docs/solo-game-backlog.md) lists six proposed activities and improvements, their build order and the assets each needs.

## 0.56.0 — 2026-12-03

- Review both halves of a solo sprint on the finish card or in the Races panel. Rematches show where you gained or lost time against the ghost you chased.

## 0.55.1 — 2026-12-03

- Remote cars keep their smooth 100 ms visual buffer without leaving an old collision body in the local car's path. Local acceleration and traffic avoidance use the remote car's current predicted position instead.

## 0.55.0 — 2026-12-03

- Other drivers now move through a short timeline of recent positions instead of following each network packet directly. Turns, hills and delayed updates stay smoother, while brief interruptions still carry a car forward before it safely holds.

## 0.54.0 — 2026-12-03

- Race your fastest recorded solo run on the same sprint. The translucent ghost follows your previous drive from GO, passes through traffic, and gives you a time gap when you cross halfway.

## 0.53.0 — 2026-12-03

- See each driver's car and rated top speed on the starting grid. Shared heats compare your speed with the fastest rival, and your own row shows the power boost from your garage engine tune.
- In Photo Mode on both drive pages, save two or three views and play a smooth camera move between them.

## 0.52.0 — 2026-12-03

- The delivery HUD shows the remaining road distance and compass bearing to the next stop. If GPS loses the road, it shows direct distance until it can route you again.
- Hold the car still for 1.5 seconds to load or unload each parcel. The job sets its base pay and deadline from the planned roads at pickup, including one-way detours.

## 0.51.0 — 2026-12-03

- Host a six-driver street race and send friends one invite. Everyone gets a grid slot, a shared countdown and the same finishing times, even when the field spreads out.
- Cross the checkered line in the direction of the route to finish. Afterward, choose **Ready for rematch** to line up with the same group and rotate starting places.

## 0.50.3 — 2026-12-02

- If the next area fails to load, you can keep driving in your current area and try the crossing again.
- The game offers a saved area or a full-detail map once all its map squares are available on your device.
- Garage purchases, land purchases and delivery payouts now save together with your balance, including when two tabs are open. Existing progress carries over.
- Resuming a drive after changing graphics settings reconnects you to multiplayer when you have other drivers enabled.

## 0.50.2 — 2026-12-02

- **Everyone can pull away at GO:** the start grid rows are now a full car length apart, and the racers pass through each other for the first three seconds of the race, so a car still waiting on the line can no longer box in the cars behind it. Before this only one car could get away.

## 0.50.1 — 2026-12-02

- **Races with friends work again:** a missing import made the racers list throw as soon as another driver was near, which left the host stuck on the Ready screen and hid everyone who had joined. The finish check now lives in one tested helper and the panel updates normally, so joined drivers appear at the line and Start race runs the countdown.
- **Your own car, and your own spot:** racers now wait in a small start grid behind the line instead of sitting inside one another, so two cars no longer overlap and look like one wrong model. Up to four nearby drivers also use their real car model during a race, even on the lower graphics tiers (before, they could show as generic traffic stand-ins).

## 0.50.0 — 2026-12-02

- **Invite your friends to the race:** a race now has a **Copy race invite** button. The link opens the same streets, the same course and the same start line for a friend. They wait at the line with you, and their name appears in the racers list.
- **Start when you are ready:** the automatic 20-second heats are gone. You wait on the start line, see who has arrived, and press **Start race** (or the new HUD button) when you are ready. A 3-2-1 runs and the car is held until GO; the clock starts at GO.
- **Go together:** friends who joined from your invite watch your car; when you press Start they run the same 3-2-1 and go with you. If someone is out of range they can still start on their own, and anyone joining an already-running race drops straight onto the course.

## 0.49.0 — 2026-12-02

- **Races from A to B:** press **F** (or the new Race button) to see three sprints planned around you, each with a start line, a checkered finish line and the way between them drawn on the road and the minimap. Pick one and the car waits on the starting line; at the heat's second the lights go and the clock runs until you cross the finish. Your best time is saved for every course in that area.
- **Make your own course:** in the same panel, set the start where the car is, drive across the city, then set the finish and start the race. The way is found by road, so it follows one-way streets and turns just like a delivery route.
- **Race other drivers:** races start on 20-second "heats", so anyone nearby who picks the same course at the same moment starts with you. While you race, the HUD and panel show the live order and how far each driver has got; a finished racer is marked with their time. No new server message was needed — the course and its state travel in the flag byte the car server already relays.
- **One job at a time:** starting a race cancels a delivery, and starting a delivery leaves a race, so the minimap and the status box only ever guide you to one place.

## 0.48.0 — 2026-12-02

- **Other drivers are one button away:** a new **Drivers** button sits in the top-right HUD with a dot for your connection and a count of the drivers around you. Press **O** or tap it to open the panel: it says whether you're online, lists the drivers near you by name and distance, lets you change your name, and can switch other drivers off. Esc, O or **Back to driving** closes it.
- **Invite a friend to your streets:** the panel has a **Copy invite link** button. Paste the link to a friend and they can start driving the same place; you'll see each other when you're within a few hundred metres.
- **No more digging:** your driver name and the online switch have moved out of Settings into the Drivers panel. Settings now has a **Drivers & invite** shortcut, and the start card mentions O.

## 0.47.2 — 2026-12-02

- **The Škoda can be painted now:** buying a paint in the garage used to recolour only its black bumpers and trim, leaving the body in the factory colour. The paint now goes where it should — the whole body — on every Škoda.
- **Photo mode goes quiet:** pressing **P** to line up a picture now silences the engine and the traffic (the radio keeps playing) instead of leaving the engine note frozen under the view. Closing photo mode brings the driving sounds back.

## 0.47.1 — 2026-12-02

- **The squares you buy really open the way:** buying map squares from the City map (L) now unlocks the road ahead. If you had already pressed **Stay** at the edge, the "Continue east?" prompt comes back as soon as the squares are yours, instead of leaving the car walled in until you reversed away first.
- **The City map draws every time:** reopening the City panel on its Map tab used to show the city with none of your squares or the ones for sale. It now draws them as the panel opens, so you can buy without first switching tabs.

## 0.47.0 — 2026-12-02

- **Park the car and listen to the radio:** press **K** on either driving page (or use the new Park & radio button, or ••• → Park on a phone). The car stops, the engine and the traffic fall silent, and the city settles back behind a big radio panel that rises into place. Pick any station from the list, skip with the arrows or Q, change the volume or mute it — the stream keeps playing the whole time. A little live equalizer dances beside the station name while it's on air, and the bar turns wild and amber while tuning. K, Esc or **Drive on** puts you back on the road.
- **Lighter on the battery:** while parked, the game stops drawing frames entirely instead of rendering the frozen city, and the engine and traffic sounds are suspended. Only the radio keeps running, so leaving the car to listen costs a fraction of what driving does.

## 0.46.0 — 2026-12-01

- **See what your money did to the car:** every stat bar now carries a white tick marking where the stock car sits — buy and watch the fill grow away from it (hover a bar for its stock figure). And buying a part now tells you it worked: a toast confirms what was fitted — "Engine tune fitted — 12% more power" — the cash drops and the bars move the moment you tap Buy.

## 0.45.0 — 2026-12-01

- **A garage that plays like a game:** your car's card now carries four stat bars — power, brakes, top speed and wet grip — showing what the fitted upgrades have already done, with the next level ghosted on the end of each bar so you can see exactly what your money buys before you spend it. The bars move the moment you buy, each part sits behind its own coloured badge (engine, brakes, tyres, padding), and the whole shop slides in beside your circling car.

## 0.44.0 — 2026-12-01

- **Every engine sounds like its own:** the car you drive has its engine's voice now, not one sound for all. The Volvo S60 R warbles on five cylinders with a turbo whistle as it spools; both diesels clatter — the old Škoda TDI hard, the Dacia's modern dCi softer; the VAZ's tired four rattles like a 1970s thing should; the Mazda hums refined and even. The sedan keeps the sound it always had, and the test track is unchanged.

## 0.43.0 — 2026-12-01

- **A garage with a view:** the shop now opens beside your car instead of over it: the camera circles the car slowly while you browse, and a paint you buy shows on the body the moment you tap it. The parts sit on cards under clear **Upgrades** and **Paint** headings, your car heads the panel on its own card wearing a chip of the paint it's in, a part bought right out says ✓ Fitted, and with no deliveries yet a line reminds you to deliver parcels (J) for the money.
- **Top speeds that mean something:** the speed on each car's spec sheet is true now. The engine used to give up at about 120 km/h no matter what you drove; now a flat straight gets the Volvo to nearly 190, the VAZ honestly dies at about 136, and the speedo's red zone is somewhere you can actually go (downhill touches the rating itself).

## 0.42.0 — 2026-12-01

- **Cars with character:** the cars on the map screen now drive differently, not just look differently. The Volvo S60 R pulls hard and stops on a sixpence, the Mazda CX-5 is peppy for an SUV, the Škoda is a brisk diesel and the Logan MCV is modest — and the VAZ-2101 is a tired old thing with soft brakes that runs out of breath at 140 km/h. The sedan stays the stock car, so lap times on the test track are comparable as before.
- **Know before you drive:** under the car choice each car now says what it's like in one line — how the engine feels, how the brakes bite and its rated top speed — plus the maker's own figures below it: the engine, horsepower, torque and 0–100 km/h. Both follow whichever car you pick, and the Garage shows the same lines for the car you're driving, at the top of the shop.

## 0.41.0 — 2026-12-01

- **Start from where you are:** on the map screen there's a **Use my location** button. It finds where you are with GPS, drops a pin on the map and picks that spot to drive, so you can jump straight into your own neighbourhood.
- **A more game-like map screen:** the place picker looks more like a game menu, with a darker panel, clearer buttons, a glowing start-point marker and a big Drive here button.

## 0.40.0 — 2026-12-01

- **A proper speedometer:** both driving pages now show a round dial with a glowing arc that fills as you speed up, the speed in numbers in the middle and the gear beside it. It turns from teal towards red when you're really moving.
- **Bigger and retro:** the dial is bigger everywhere, and Settings on the real-map page has a **Speedometer** choice between the modern LED dial and a retro analogue dial (cream face, chrome ring, tick numbers, red needle, amber digits); your choice sticks on both pages.
- **A tidier drive screen:** the place and time sit together in one panel, the buttons along the top right are bigger and show the key that does the same thing, and your delivery and money now have their own panel with a progress bar to the next level.
- **A game-like start:** the opening card on both pages is a matching dark panel with a small title, the place you're about to drive and the controls you need. The test track has its own lap panel and top bar to match.
- **Phone layout:** on touch screens the speedometer becomes a small pill that keeps out of the way of your thumbs, the minimap and the top panels.

## 0.39.0 — 2026-12-01

- **The car handles more like a real one:** the tyres now share one lot of grip. Cornering leaves less for the engine, so planting the throttle mid-bend can push the nose wide; braking into a bend turns the car in a little more while its path washes wide, and lifting off helps it rotate. It still feels nimble on dry roads, and the handbrake slide and catch still work.
- **Online driving is unchanged:** other players still see your car in the same way, with the same driving information sent over the same connection.

## 0.38.1 — 2026-12-01

- **Buildings no longer sit on top of roads:** a building whose outline covers a road (a road line runs through it,
  not just touches its edge) is no longer drawn as a normal solid building over the road, and it no longer leaves an
  invisible wall that blocks you. (`geom.js` `buildingOnRoad`, used in `buildings.js`.)
- **Lat/long in the performance readout:** the debug view (`?perf`, Shift+P, Settings → Performance stats) now
  also shows your current `lat` / `long`, read off the car's position. (Real-map page.)
- **Roof-only buildings:** `building=roof` renders as just the roof — no walls, parapet or cornice — instead of a
  whole solid building. Collision is unchanged.
- **Buildings on a higher floor still render:** a building occupying only a higher floor (`min_height` /
  `building:min_level>0`, e.g. just the third floor with a road or floor underneath) keeps its walls; it isn't
  treated as roof-only, and a road on the floor below doesn't count as sitting on top of a road.

## 0.38.0 — 2026-11-30

- **More cars to drive:** before setting off on the real map, pick from the sedan, the VAZ-2101, a 2000 Škoda
  Octavia, a 2020 Mazda CX-5, a Volvo S60 R or a Dacia Logan MCV. Each is a real 3D model with its own paint, glass,
  wheels and working headlights, brake lights and reverse lights. The garage's paint colours and collisions fit
  whichever car you choose, and each car remembers your last choice.
- **Other drivers see the right car:** your online car now sends which model you drive as well as its colour, so the
  cars on screen match. Players on older versions still show the sedan or the VAZ-2101.
- **Lights where they belong:** the Mazda's headlights and brake lights glow on the model's own lenses, and its
  driver's-seat camera is skipped. The Volvo's grille and headlights lead the way it drives, with its brake lights at
  the back. The Dacia's headlight glow no longer floats past its bumper, and its right rear lamp now glows when you
  brake. White and silver paint show a smaller sun reflection; Factory gets the original shine back.

## 0.37.0 — 2026-11-30

- **Drivers have names:** choose the name shown with your online car in Settings. It is remembered for later drives,
  sent with your car, and displayed above nearby players so you can tell who is who.

## 0.36.1 — 2026-11-30

- **Traffic lights change again:** since 0.36.0 the lamps on the traffic lights stayed as they were when you arrived,
  though traffic still obeyed the real phase. They show the right light again.
- **Other players can't freeze your game:** if something another player's car sends, or the sound made from it, ever
  goes wrong, the game now carries on without that part and shows a red message naming the problem, instead of
  stopping dead.

## 0.36.0 — 2026-11-30

- **Other drivers in their own cars:** another player used to look like a random traffic car. You now see the car they
  actually drive, the sedan or the VAZ-2101, in the paint they bought in the garage, with wheels that turn and brake
  lights that work. The nearest few are drawn in full; further away they keep a simpler body in the right colour.
  Repaint your car in the garage and the others see the new colour.

## 0.35.1 — 2026-11-30

- **The game no longer freezes near another driver:** when another player reversed close to you (as people do after
  bumping into each other), the game stopped dead: the picture froze and the car wouldn't respond. The sound of a
  reversing car broke the game's loop. Fixed.

## 0.35.0 — 2026-11-30

- **Other drivers move as they really are:** another player's car used to be shown a moment behind where it was, with
  its speed guessed. Each car now sends its speed and direction, so it's carried forward between updates and shown
  where it is now, a late update bends its path instead of jerking it, and its brake lights come on when that player
  brakes. Cars end up inside each other far less often.

## 0.34.1 — 2026-11-30

- **No more getting stuck on another driver:** when a second player joined or drove close, the two cars could end up
  partly inside each other (each sees the other a moment late) and neither could move. You can now always back or
  steer away from another player's car, and cars that overlap pass through each other until they part.

## 0.34.0 — 2026-11-30

- **Other drivers on the real map:** when someone else is driving near you, in the same city, you now see their car on
  the street, as an amber dot on the minimap, and hear it go by. You can bump into each other, and traffic and people
  give way to them as they do to you. Two players who start on the same spot pass through each other until they part.
  It's on by default; turn it off in Settings → Other drivers online. Only your car's position, direction and car type
  are sent, with no name or account.

## 0.33.0 — 2026-11-30

- **Radio HUD, station list and volume:** both drive pages now show a compact radio bar with what's playing (or tuning), previous/next buttons, and an expandable list of nearby stations (presets on the test track) so you can pick a station straight away or turn the radio off. Your volume slider and mute button are remembered between drives, and FM static fades smoothly into each new station as it connects.

## 0.32.1 — 2026-11-29

- **Bridges clear the streets under them:** the bridge on Bulevardul Dacia north of MallDova hung only a metre or two
  over Strada Valea Podului, too low for the street to pass under, because the elevation data smooths out the dip the
  street runs through. A bridge now rises over whatever crosses under it, enough for a car (or a person, on a path)
  to fit, climbing gently from both ends.

## 0.32.0 — 2026-11-29

- **Viaducts stand above the valley:** a bridge over a road, a railway or a valley used to lie flat on the ground, so
  a long viaduct like Chișinău's Bulevardul Dacia ran along the valley floor, through the street below it. It now
  runs straight from one end to the other, high over the valley on piers, and you can drive along the top or along the
  street underneath. Traffic, people and street lamps keep to their own level, and the railing stops you going over
  the edge.
- **Bridges at the far side of a big map:** in a 2×2 map region, bridges over water more than 640 m from the middle
  stayed flat, and once any bridge was lifted the roads and grass out there no longer followed the hills, so grass
  could cover the road. Both now work across the whole region.

## 0.31.2 — 2026-11-29

- **The lamp above you no longer flickers:** the glow round a street lamp vanished whenever its middle left the top of
  the screen, so the lamp you drove under blinked. It now fades off the edge like everything else. The light that
  follows the nearest lamps also hung just under the lamp and lit its underside bright white, which shimmered as you
  drove; it now shines from inside the lamp, onto the street only.
- **No more dazzle at night:** white cars lit by your headlights and the headlights of oncoming cars glowed into white
  blobs. Only lights glow at night now, oncoming headlights are a little softer, and your high beams dip by
  themselves when there's a car ahead, as automatic high beams do, and come back once it's gone.

## 0.31.1 — 2026-11-29

- **No more flickering street lamps at night:** the few lamps that really light the street round you used to switch
  off and on as you drove past them, and their reflections in a wet road popped in and out. They now brighten
  smoothly as you come near and fade before they're handed on. Far-off lamps no longer twinkle in their glow either.
- **Clouds at night:** they thin out towards the horizon instead of ending in a hard line across the sky.
- **Square prices explained:** the map shows the price of the next square you'd buy and the one after; the edge of an
  area shows what each square it needs costs ($91 + $105), so the two always add up.

## 0.31.0 — 2026-11-29

- **The City map:** the City panel (L) has a Map tab: the real city with the squares you own in green, the area
  you're in, where you are, and every square next to yours that's for sale with its price. Tap a square for sale to
  buy it right there, without driving to the edge. Tap one of your squares to drive there: wherever you own a whole
  2×2 block, the game builds that part of the city round you in a few seconds and puts you on the nearest street.

## 0.30.0 — 2026-11-29

- **The City panel (L, or the City button):** your delivery dashboard. Cash, money earned, deliveries and squares of
  map at the top, your level and how far to the next, a chart of what you earned each day for the last two weeks
  (point at a bar for that day), your record (on time, average stars, best pay, longest round, 3-star streak) and
  your last 20 deliveries with their load, time, stars and pay. The game now keeps your last 200 deliveries for it;
  deliveries made before this version only count in the totals.
## 0.29.1 — 2026-11-29

- **Minimap fixed after crossing:** driving into a new area left the minimap zoomed in twice as far, and further
  with every crossing, with the car off its middle. It now looks the same in every area.

## 0.29.0 — 2026-11-29

- **Buy the city square by square:** the four map squares round a place you pick are yours for free. To drive on
  past them, buy the squares ahead with your delivery money when you reach the edge: the first costs $60 and each
  one you buy makes the next 15% dearer, so crossing into a new area costs about $130 at first. Squares you own stay
  yours, and driving back into them is free. Short of cash? The edge tells you how much more to earn. Your wallet
  line shows how many squares you own.

## 0.28.0 — 2026-11-29

- **Drive on without the page reloading:** crossing into the next area now builds it in place, behind the loading view,
  in a few seconds when it's already downloaded. The radio keeps playing, the engine keeps running, the time and
  weather stay as they were, and the car carries on along the road at the speed it crossed at. A delivery in progress
  still ends at the edge.

## 0.27.0 — 2026-11-29

- **A bigger city to drive:** you now drive four map squares at once, about 1.6 km across in Paris (2.4 km nearer the
  equator) instead of 1 km, with the place you picked near the middle. Loading takes a little longer for it.
- **Crossing into the next area:** as you get near the edge, the next area quietly downloads in the background. When
  you cross, it opens around where you are, so you arrive in the middle of it, and it shares half its streets with the
  area you left. If it's already downloaded there's no wait any more, just "Drive on".

## 0.26.0 — 2026-11-29

- **Maps in squares:** the map is now downloaded and kept in fixed squares, about 0.8 km across in Paris, instead of
  one piece cut round wherever you clicked. Places near each other share their squares, so driving somewhere close to
  where you've been before starts at once, and once anyone has driven a square the map proxy hands it to everyone else
  straight away. Your browser keeps the 60 squares you used most recently. This is the groundwork for buying new
  areas and driving them as one city; the area you drive in is the same as before.

## 0.25.0 — 2026-11-29

- **Watch the city arrive:** once the map has downloaded, the loading card moves down into a strip and you see the
  place from high above, slowly circling, as it's built: the streets first, then the buildings, trees, lamps and
  cars, lit for the time and weather you'll drive in. It then cuts straight to the flight in.
## 0.24.0 — 2026-11-29

- **The low sun:** facing a low sun, its warm light spills round whatever stands in front of it, and breaks into shafts
  through the gaps between buildings and trees. It's strongest at golden hour, weaker under cloud, and gone at night.
- **Rain on the lens:** in the rain, drops gather on the camera. Each shows the street behind it turned over and
  magnified, sits a while, then dries away. The heavier the rain, the more drops. (Medium and High graphics.)

## 0.23.0 — 2026-11-29

- **Water that moves:** rivers, lakes and the sea ripple, so the sky, the sun and the clouds shimmer in them instead of
  lying on a flat sheet. They're choppier in the wind and calm in fog.
- **Trees in the wind:** treetops sway and their leaves flutter, all leaning the same way, gently on a calm day and
  hard in a thunderstorm. With live weather they follow the real wind at the place. Both hold still while the game is
  paused.

## 0.22.0 — 2026-11-29

- **More cameras:** C now goes through four views: behind the car, the driver's seat, low on the front bumper, and a
  cinematic camera that stands by the road ahead, turns to follow you past it and then moves on ahead (it finds a new
  spot if a building or a tree gets in the way). The view's name shows as you switch.
- **Photo mode (P):** the game holds still and everything but the picture disappears. Drag (or use the arrow keys) to
  go round the car and up or down, and the mouse wheel (or + and −) to come closer or go further. Save picture downloads
  a PNG of the scene. Done, P or Esc goes back to driving. On touch screens it's under ••• → Photo.

## 0.21.0 — 2026-11-29

- **Streets with depth:** the ground is darker where buildings hide the sky: along the foot of every wall, in narrow
  streets and in courtyards, and the lower storeys of walls in a narrow street are in shade too. Only the light from the
  sky is dimmed, so patches of direct sun stay bright. It shows most on overcast days, when buildings used to look
  pasted onto evenly lit ground.

## 0.20.1 — 2026-11-29

- **No more white haze at night in the rain:** a tree, wall or post just in front of the car was lit brighter than a
  street lamp by your own headlights, and it glowed into a white haze over half the windscreen. The headlights now
  light the road far ahead as before but no longer blaze on things right in front of the bumper.
- **Lamps in wet roads:** street lamps and car lights reflected in the wet road were brighter than the lamps
  themselves and spread into glowing white pools. They now show as streaks of reflected light, brightest in puddles,
  as they do on a real wet street.

## 0.20.0 — 2026-11-29

- **The sky moves:** clouds drift slowly across the sky (faster in a thunderstorm) and pass in front of the sun, so
  the sky is never a still picture. They're a little crisper than before, too.
- **Golden haze:** when the sun is low, the haze over the far end of the street glows in the sunset's colours as you
  look towards the sun, and stays cool when you turn away from it, so distant buildings fade into the same light as
  the sky behind them.

## 0.19.0 — 2026-11-29

- **You can feel the speed:** above about 50 km/h the edges of the picture streak away from the middle, more the
  faster you go (on Medium and High graphics, in the chase view), while the car and the road ahead stay sharp. The
  camera trembles a little at speed, the wind rushes past louder and louder, in slow gusts, and rain no longer falls
  straight down while you drive: it rakes back towards you as it would on a real windscreen.
## 0.18.0 — 2026-11-29

- **Real road and pavement surfaces:** roads and car parks are now weathered asphalt with grit and fine tar cracks,
  sidewalks are square concrete slabs, and lawns and parks are real grass, all from photos at their true size, with
  bumps that catch low sun and shine in the rain. Big squares and parks have light and dark patches instead of one
  pattern repeated over and over.

## 0.17.1 — 2026-11-29

- **No more stations standing in the street:** buildings that are mapped underground, such as the Métro and RER halls
  under the Place Charles de Gaulle, were drawn as blocks on the road, where cars hit them and traffic drove through
  them. They're left out now.

## 0.17.0 — 2026-11-28

- **Fly in:** a new drive opens with the camera high over the place's landmark (the tallest building nearby, or a
  monument such as the Arc de Triomphe), sweeping across the streets and dropping down to your car, before it starts
  circling it as before. Press any key or tap to skip straight to driving. It only plays when you choose a place, not
  after a reset or when you drive into the next area.
- On High and Medium graphics the far skyline is now ready in time for the flight, instead of appearing a few
  seconds after the start.

## 0.16.1 — 2026-11-28

- **No more starting stuck:** the car could start (or reset with R) half inside a building beside a road, such as on
  the Place Charles de Gaulle round the Arc de Triomphe, and then couldn't drive forward. It now always starts where it
  has room to drive off.

## 0.16.0 — 2026-11-28

- **It sounds like a car now:** the engine is a four-cylinder with an uneven, throaty beat instead of a buzz, louder
  and rougher when you press on and quieter when you lift off, and you can hear road noise grow with speed.
- **A real automatic gearbox:** the car changes up through five gears as it gathers speed (late when you floor it,
  early otherwise), drops the revs at each change, kicks down when you put your foot down, and changes down as you
  slow. The speed display shows the gear (D1–D5). Lifting off, the engine brakes the car, more in the low gears.
- **Brakes that feel real:** a tap slows you gently and holding the brake builds to full stopping power. Ordinary
  braking no longer squeals; only a full stop from speed makes the tyres groan, with the ABS chattering, and the car
  settles with a soft thunk when it stops. Stopping distances are a little longer than before.
- The test track's best lap starts afresh, as the gearbox and brakes change lap times.

## 0.15.0 — 2026-11-28

- **The city goes on past the edge:** on High and Medium graphics, the buildings beyond the drivable square are drawn
  out to 3 km (1.8 km on Medium), softened by the haze, so streets no longer end in an empty plain and tall towers show
  on the horizon. Their windows light up at night. They appear a few seconds after the drive starts, and haze, rain and
  fog hide them as they would a real city.

## 0.14.0 — 2026-11-28

- **Monuments look like monuments:** the Arc de Triomphe and other triumphal arches, obelisks and memorials are built of
  dressed stone, with no windows, doors or shop fronts, and they are floodlit in warm light at night. This works on the
  simplified map too, which used to draw the Arc as a block of flats.
- Walls mapped as having no windows are drawn without them.

## 0.13.0 — 2026-11-28

- One mapped block can now have raised sidewalks, concrete gutters and curb cuts at crossings. Sidewalks follow the building fronts, and tight residential blocks can reclaim space from an estimated road width. Drive the Russell Street block in Russian Hill at midday or wet dusk from the map picker.

## 0.12.0 — 2026-11-28

- **The way to the stop:** during a delivery the minimap draws the shortest way there by road, and arrows on the road
  show it for the next 100 m (amber on the way to collect, teal on the way to deliver). It keeps to one-way streets and
  only turns round at a dead end. Take another way and it works out a new one from where you are.

## 0.11.2 — 2026-11-28

- **Faster maps for everyone:** the game downloads places through its own caching proxy again. Once anyone has driven a
  place, the next player gets it in under a second instead of waiting for the public map servers (a big city centre
  took 75 s the first time and 0.4 s after that).

## 0.11.1 — 2026-11-28

- **Works with site data blocked:** if your browser blocks this site's storage, the map picker, the test track and the
  car viewer now open normally (they used to show an empty page). Settings and progress just aren't remembered.
- **Two tabs no longer lose your money:** with the game open in two tabs, a delivery in one and a purchase in the other
  used to overwrite each other's cash and upgrades. Each tab now picks up the other's changes before saving.
- **Map proxy:** the caching proxy limits how many new places it downloads a minute, so it can't be used to flood the
  public map servers (for when it is deployed again).

## 0.11.0 — 2026-11-28

- **Wet nights that shine:** on wet roads at dusk, at night and in murky weather, the cars around you now leave their
  lights in the road: white streaks from the headlights of oncoming cars, red ones from the tail lights ahead (brighter
  when they brake), and the red, amber or green of the traffic signals facing you.

## 0.10.0 — 2026-11-28

- **Windows with depth:** on Medium and High graphics, windows sit back in the walls, so from an angle you see the
  sides of each opening, and behind the glass there's a room: walls, floor, ceiling, furniture, sometimes a blind half
  down. By day the rooms are dim behind the reflections; at night the lit ones glow in their own colours instead of
  as flat yellow panels.
- **Cornices:** older flat-roofed buildings get a stone cornice under the roof line, like the mansard blocks.

## 0.9.0 — 2026-11-28

- **Cities that look like themselves:** buildings now take the look of the country you drive in. Paris is cream stone
  with grey zinc mansard roofs and dormer windows, London is brick under slate, Rome, Barcelona and Lisbon are ochre
  plaster under terracotta, and New York and San Francisco get brick, glass and painted houses. Everywhere else,
  Bucharest included, keeps the mix of styles it had.
- **Mansard roofs:** a mansard (tagged on the map, or the usual roof of a Paris apartment block) is a stone cornice,
  then a steep zinc slope with a dormer over each column of windows, lit at night like the windows below.
- **Party walls:** where two buildings share a wall, that wall has no windows, so a taller building's exposed side
  is blank, as it is in a real terrace.

## 0.8.0 — 2026-11-27

- **Faster first drive:** the map servers are now asked two at a time, and if they're slow you start driving on the
  simplified map after about 15 seconds instead of waiting up to three minutes. The full map keeps downloading in the
  background; when it's ready, a **Full map ready** button (or U) switches to it right where you are.
- **Pick a place in one click:** featured cities (Bucharest, Paris, London, New York, Tokyo, Rome, San Francisco,
  Barcelona), **Surprise me**, and your recent places.
- **Hints instead of a key list:** the start card shows just four controls; the game suggests the rest when you need
  them (headlights when it gets dark, R when you're stuck, deliveries when you're idle, the garage when you can afford
  something, and more), each once.
- **Cleaner screen:** the line of keys at the top and the model viewer link are gone; the map stats and the viewer link
  are in Settings, and your cash is easier to read.

## 0.7.1 — 2026-11-27

- **Less glare:** only real lights glow now. Sunlit walls, white road lines and markings caught in your headlights no
  longer bloom into a haze, the glow is softer at night, and the car's lamp glows are dimmer. The paint and windows
  reflect lamps and the sun as soft highlights instead of blinding points, and the street lamps near you are a little
  softer.

## 0.7.0 — 2026-11-27

- **Handling:** the tyres now have a real grip limit. Held keys corner just inside it, so you won't slide by accident
  on dry roads, but the handbrake throws the car into a slide, holding the throttle keeps a drift going, and letting
  go of the steering catches it. Too fast on wet or snowy roads and the car slides wide.
- **Crashes:** brushing a wall or a car at an angle glances off and scrapes along it instead of stopping dead and
  bouncing back; only head-on hits stop the car. A scrape counts once, not every frame, so it does less parcel damage.
- **Tyres you can see:** tyre smoke and black skid marks when the tyres squeal, spray on wet roads, dirt or snow
  thrown up off the road, and sparks from crashes and scrapes.
- **A car with weight:** the body dips under braking, squats when accelerating, leans in corners and rocks back as it
  settles.
- **Arrival:** before you start, the camera circles the car so you see the place; the start card sits in the corner.
- **Test track:** best laps start fresh, because the new handling changes lap times.

## 0.6.0 — 2026-11-27

- **Glow and colour:** street lamps, headlights, brake lights, lit windows and the delivery beam now glow, and the picture
  gets a gentle colour grade (warmer highlights, cooler shadows, a soft vignette) on Medium and High.
- **Reflections:** your car reflects the street, buildings and trees around it, not just the sky.
- **Night:** the street lamps near you really light your car and the road, so the car is no longer a black silhouette.
- **Trees:** crowns are built from clumps with shaded undersides instead of single lumpy spheres.
- **Fixes:** the test track now uses the same shadow type as the real map; dynamic resolution no longer drops the
  sharpness while the game window isn't in focus.

## 0.5.0 — 2026-11-27

- **Graphics quality:** Settings → Graphics: Auto, Low, Medium or High. Auto picks for your device; each level sets the
  sharpness, antialiasing, shadow detail and how many cars, people and raindrops there are. The resolution drops a
  little when frames get slow and comes back when they're smooth again.
- **Smoother driving:** the city is drawn in tiles, so what's out of sight is skipped (a fifth fewer triangles in a
  city centre), and your car is drawn in a few dozen draw calls instead of hundreds (half the draw calls overall).
  Nothing past the fog is drawn.
- **No more freeze on headlights:** switching headlights or night on no longer stalls the game the first time.
- **Faster VAZ:** the VAZ-2101 downloads 7.8 MB instead of 17.7 MB and uses a quarter of the graphics memory.
- **Settings:** a Controls list (keyboard, gamepad, touch) and a Performance stats switch (also Shift+P) that shows
  frame rate, frame times and draw calls.

## 0.4.0 — 2026-11-27

- **Hills:** the real map follows the real terrain. Roads, ground, buildings and trees sit on the hills, and the car slows
  going up and picks up speed going down. Bridges over water are raised on decks with ramps, girders and railings. If
  the elevation can't load, the area opens flat and the status line says so.
- **Camera:** the chase camera stays close behind the car at any speed, swings out to show a slide, and moves in front
  of poles, signs and tree trunks instead of sitting behind them.
- **Start:** the car starts on a lane with a long straight road ahead; R no longer faces you into a junction.
- **Light:** warmer low sun with cooler shade, so long shadows show; soft shadows on overcast days. Traffic, parked cars
  and pedestrians have soft shadows under them, and traffic never wears your car's paint.
- **Messages:** readable pop-ups with coloured edges, and every new delivery job is announced.
- **Deliveries:** a results card after each delivery: the pay line by line, counting up, 1–3 stars, progress to the next
  level and a level-up banner, with chimes. A beam of light marks the stop (amber for pickup, teal for drop-off).
- **Gamepad:** analogue steering, throttle and brake, buttons for horn, camera, reset, radio, delivery and lights, and
  rumble on crashes, slides and rough ground.
