# SpaceFit
A browser-based AR app to preview a study table at real size in your room. Built with HTML, CSS, JavaScript, Three.js and WebXR.
# SpaceFit AR

See how a study table fits in your room before you buy or move one.

**Status:** work in progress

## Features
- [x] Landing page
- [x] 3D study table (100 × 60 × 75 cm)
- [ ] AR support check
- [ ] Start and exit AR
- [ ] Floor detection
- [ ] Tap to place the table

## Built with
- HTML, CSS and JavaScript
- [Three.js](https://threejs.org/) for 3D
- WebXR for AR (uses ARCore on Android)
- GitHub Pages for hosting

## Run locally
    python3 -m http.server 8000

Then open `http://localhost:8000`.

## Requirements for AR
An ARCore-supported Android phone, Chrome and an https link.
