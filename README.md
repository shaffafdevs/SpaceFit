# SpaceFit

SpaceFit combines a local room-layout workspace with a browser furniture preview and WebXR AR flow.

## Included in this demo

- Manual room dimensions, door/window markers, top-down 2D planning, and a 3D solid-shape view of the same plan.
- Multiple furniture definitions and placements, editable dimensions, colour tints, compact/standard/wide size variants, separate tabletop/leg tinting for the procedural table, comparison copies, saved group membership in the plan, grid/wall snapping, and undo/redo.
- Rotated rectangle overlap detection, room bounds checks, wall/item clearance warnings below 5 cm, and nearest-clearance measurements.
- A local geometry layout helper and a small set of text commands. These use ordinary search/rules, not a hosted AI model.
- Versioned JSON import/export, placement notes, a temporary wishlist and device share/copy. Data is only kept in the current page session unless the user downloads or shares it.
- The existing Three.js preview and WebXR hit-test placement flow.

## Try it

1. Open `index.html` from a static HTTPS host. AR needs a compatible Android browser with WebXR/ARCore support; the plan editor works without AR.
2. Enter room measurements, choose a furniture item and dimensions, then add it to the plan.
3. Drag items or use the movement, rotation, group, grid and wall controls. The plan reports overlaps and gaps under 5 cm; edge contact is allowed.
4. Add door/window markers, try the local layout helper, and switch between the 2D plan and solid-shape 3D view.
5. Export or import a schema v1 JSON file, or use the device share sheet for a file-based handoff.
6. Start the existing AR preview separately. AR poses are session-local and are not claimed to be aligned to the room-plan coordinates.

## Data and geometry

Lengths in schema v1 are metres and yaw is radians. The origin is the floor centre; X and Z lie on the floor, Y is up. Width runs along X and depth along Z at zero yaw. Placement position is the centre of the furniture base and must have `y = 0`.

The screen uses centimetres. `js/app.js` converts them at the screen-to-data edge by calling `cmToMetres()`; plan/domain functions consume metres. Conversion helpers cannot infer whether a caller already converted a number. `positionCmToMetres()` preserves signed X/Z coordinates.

This demo keeps schema v1 backward-compatible and adds optional `coordinateFrame`, `openings`, placement `groupId`, and `notes` fields. Older v1 plans without these fields remain valid. Openings store a wall side, width, height and signed metre offset from that wall's centre.

`js/room-plan.js` validates room, furniture, placement and optional opening-marker data. Room bounds use a rotated bounding box, which can conservatively reject a rotated item whose actual corners might fit. Item overlap uses rotated rectangles: any positive-area intersection is an error, while edge/corner contact is allowed. A positive gap under 0.05 m to another item or room wall is a warning. Door/window markers are descriptive; wall-clearance checks still treat the wall as continuous. These are 2D footprint checks, not full 3D collision or room-sensing results.

## What this demo does not connect

- No backend, account, database, real-time collaboration, public gallery, or saved AR anchors.
- No photo-based room scanning, general object recognition, or AI image/design service. The layout helper is a local geometric prototype.
- No live product prices, stock, manufacturer catalogue or checkout. The session wishlist is temporary and contains only the existing demo furniture.
- The 3D plan view uses simple boxes to reflect the plan layout and does not render component or upholstery materials; the separate AR preview uses the available sample furniture models and applies simple colour tints.
- AR plane detection, anchors, occlusion and lighting estimation are not verified as supported or implemented end-to-end.

## External dependencies and assets

- Three.js 0.180.0 and GLTFLoader load from jsDelivr CDN through the import map in `index.html`.
- Chair, sofa and pouf models load at runtime from the Khronos glTF Sample Assets GitHub repository. Their source and license details appear below.

| Model | Copyright | Licence |
|---|---|---|
| [Glam Velvet Sofa](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/GlamVelvetSofa) | © 2021 Wayfair, LLC | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Specular Silk Pouf](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SpecularSilkPouf) | © 2023 Wayfair, LLC | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Sheen Chair](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SheenChair) | © 2020 Wayfair, LLC | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Project code uses the MIT License in `LICENSE`.
