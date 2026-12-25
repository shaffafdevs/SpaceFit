# SpaceFit AR

Preview furniture in your own room, at real-world size, using your phone's browser. No app to install.

**Live demo:** https://shaffafdevs.github.io/SpaceFit/

## Features
- Study table, chair, sofa and pouf
- Change width, depth and height in cm
- Floor placement using WebXR hit testing
- Rotate items and cast shadows
- Keep an item in place and add more
- On-screen hints while AR finds the floor

## How to use
1. Open the link in Chrome on an ARCore-supported Android phone.
2. Tap **Get started**, pick furniture and set its size.
3. Tap **Start AR** and point at the floor.
4. When the ring appears, tap to place the item.
5. Use **Keep**, **Table / Chair** (cycles through items), **Rotate** and **Exit AR**.

## Built with
HTML, CSS, JavaScript, [Three.js](https://threejs.org/) (MIT), WebXR, ARCore and GitHub Pages.

## Limitations
- Android with ARCore only, and in-app browsers (such as Instagram's) may not work.
- Placement accuracy depends on lighting and floor texture.
- Placed items are not saved after leaving AR.

## Future improvements
- WebXR plane detection and anchors for steadier placement
- Measurement labels in AR
- More furniture models

## Credits
3D models from [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets), by Eric Chadwick:

| Model | Copyright | Licence |
|---|---|---|
| [Glam Velvet Sofa](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/GlamVelvetSofa) | © 2021 Wayfair, LLC | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Specular Silk Pouf](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SpecularSilkPouf) | © 2023 Wayfair, LLC | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Sheen Chair](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SheenChair) | © 2020 Wayfair, LLC | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Models are scaled in the app when you change dimensions.

## Development
Built with guidance from my professor and help of AI, then assembled and tested on a phone. This is a project I made to learn about Google's AR libraries and WEBXR.
## Licence
The project code is under the MIT License (see `LICENSE`). The 3D models keep their own licences, listed above.
