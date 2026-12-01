# Car models

The `.glb` files here are loaded by the game at runtime; nothing is fetched from a CDN. Every model below asks for
attribution (CC BY 4.0), so its author and source are listed here.

| File | Car | Loader | Author | Licence | Source |
|---|---|---|---|---|---|
| `vaz-2101.glb` | VAZ-2101 Zhiguli | `vaz-model.js` | source not recorded in this repository | — | — |
| `skoda-octavia.glb` | 2000 Škoda Octavia | `sketchfab-car.js` | [tonielpro520](https://sketchfab.com/tonielpro520) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Sketchfab](https://sketchfab.com/3d-models/2000-skoda-octavia-892e152237fa4e8bbeb6afb20169f0c2) |
| `mazda-cx-5.glb` | 2020 Mazda CX-5 | `sketchfab-car.js` | [ItsDiyor](https://sketchfab.com/ItsDiyor) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Sketchfab](https://sketchfab.com/3d-models/mazda-cx-5-2020-ea176c6ebe814be3b06641bf038f8642) |
| `volvo-s60r.glb` | Volvo S60 R | `sketchfab-car.js` | [シRuletăシ](https://sketchfab.com/romanian_guy_0069) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Sketchfab](https://sketchfab.com/3d-models/volvo-s60-r-b86a8ca935f14eb6807e95832b766b96) |
| `dacia-logan-mcv.glb` | Dacia Logan MCV | `sketchfab-car.js` | [シRuletăシ](https://sketchfab.com/romanian_guy_0069) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Sketchfab](https://sketchfab.com/3d-models/dacia-logan-mcv-d4362de23bde44acac1cc8fec52c1375) |

`car-catalog.js` lists the cars the picker offers. A new model goes in this folder, gets an entry there, and (because
these licences ask for it) a row above. `sketchfab-car.js` reads a model's shape, and its catalog entry can name the
materials for the paint, glass and lamps when the model's own names don't say (`paint`, `glass`, `head`, `tail`,
`reverse`, or `brakeRev` for one lens shared by both), tell it which way is front (`front`), or how to find its four
wheels (`wheels`). A model that puts every lamp lens in one material (the Mazda) names that material for both `head`
and `tail`: the loader splits it across the middle and by side, so the head and tail lamps each glow where they are.
When both ends are named (the Volvo), the lamps light by the end each mesh is on, so they still follow the driving nose
if an entry turns a model round. The Dacia's exporter calls its right brake lens `MaterialReverse`; `brakeRev` lets that
one lens glow red under braking and white in reverse. A car with no usable cabin (the Mazda) sets `noInside`, so C cycles
past the driver's view.
