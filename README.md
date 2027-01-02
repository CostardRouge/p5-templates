<div align="center">

<img src="public/assets/images/icon-192x192.png" width="88" alt="">

# Sketchbook

**A studio for generative art, in your browser.**<br>
Pick one of more than 300 animated sketches, move its sliders until it is yours, and export it as a video or an image.

[**Open the studio**](https://p5.steeve.website) · [**Browse the sketches**](https://p5.steeve.website/sketches) · [**Timeline**](https://p5.steeve.website/timeline) · [**Run it yourself**](#run-it-yourself)

<a href="https://p5.steeve.website/sketches"><img src=".github/readme/wall.webp" width="100%" alt="Twelve sketches playing side by side: an iridescent tunnel, ribbons, an ice crystal, tree rings, lava, sand, a flower of petals and a braid"></a>

</div>

## How does it work?

A **sketch** is a small program that draws an animation. Changing one normally means changing its code.

**Sketchbook gives every sketch its own controls.** You turn the knobs, and the picture follows as you drag.
There is nothing to install, no account to create and no code to write.

<table>
  <tr>
    <td width="33%"><a href="https://p5.steeve.website/sketches"><img src=".github/readme/step-pick.webp" alt="The gallery, with its rows of sketches"></a></td>
    <td width="33%"><img src=".github/readme/step-tune.webp" alt="The controls beside a flower of iridescent petals"></td>
    <td width="33%"><img src=".github/readme/step-export.webp" alt="The export list: a post, a reel, a square and a still image"></td>
  </tr>
  <tr>
    <td valign="top"><b>1. Pick.</b> Choose a sketch in the gallery.</td>
    <td valign="top"><b>2. Tune.</b> Move the sliders, or let chance decide.</td>
    <td valign="top"><b>3. Export.</b> Get a video or an image, in the sizes you need.</td>
  </tr>
</table>

## See it in action

<a href="https://p5.steeve.website/sketches/p5/iridescent/iridescent-v5-spiral-bloom"><img src=".github/readme/demo.webp" width="100%" alt="Recording of the studio: sliders add petals to a flower and twist it, a button draws its shape at random, then the export list opens"></a>

<div align="center">

[**Try this flower yourself**](https://p5.steeve.website/sketches/p5/iridescent/iridescent-v5-spiral-bloom)

</div>

## What you can do

### Make it move with something live

Any slider can follow a source instead of your hand: your microphone, your webcam, a MIDI controller, your phone's
tilt, or a simple wave. Here, a wave makes the petals grow and shrink.

<img src=".github/readme/react.webp" width="100%" alt="The Modulation panel: an oscillator drives the length of the petals, which fill the canvas">

### Turn it into a carousel

*Make a carousel* writes the slides for you, titles included: the sketch built step by step, one slider moved, its
palettes, a contact sheet or a panorama. Everything stays editable.

<img src=".github/readme/carousel.webp" width="640" alt="The Make a carousel window: five kinds to choose from, and a preview of the slides">

### And also

- **Add words and pictures** over a sketch: titles, photos, a QR code, live gauges.
- **Export several formats at once**: post, reel, square, landscape, still image.
- **Pick up where you left off**: undo, save a piece in your gallery, or send it to someone as a file.
- **Let Claude drive it**: connect an AI assistant to the tab you have open, and watch it work ([how](docs/mcp.md)).

## Run it yourself

You need [Node.js](https://nodejs.org) 24.

```bash
git clone https://github.com/CostardRouge/p5-templates.git
cd p5-templates
npm ci
INTERACTION_BINDINGS=true npm run dev
```

Then open `http://localhost:3000` (the variable turns on the live sources: microphone, webcam, MIDI…). The gallery, the studio and exports in the browser need nothing else. Recording on
a server is optional, and needs Docker: see [Contributing](CONTRIBUTING.md#run-everything).

Sketches are written with [p5.js](https://p5js.org), [GSAP](https://gsap.com) and [Three.js](https://threejs.org).
To add your own, follow the [sketch creation guide](docs/SKETCH_CREATION_GUIDE.md).

## Go further

- [**Changelog**](CHANGELOG.md): what each release brings
- [**Contributing**](CONTRIBUTING.md): the code, the full setup, the checks
- [**Driving it from Claude**](docs/mcp.md): the two MCP servers and their commands
- [**Issues**](https://github.com/CostardRouge/p5-templates/issues): a question, a bug or an idea
- [**Generative art, 2021–2025**](https://art.steeve.website): the archive of the sketches made before Sketchbook

## License

[MIT](LICENSE) © [Steeve Pommier](https://steevepommier.com)
