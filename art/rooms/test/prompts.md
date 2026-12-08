# Test room: painting prompts

Each screen is a square image (1:1) painted over its blockout guide. Screen 0 is painted from its guide alone; every
later screen gets two reference images, in this order:

1. `seeds/screen_<k>.png`: the guide for screen k, with its left quarter already replaced by the right edge of screen
   k-1 (build it with `python3 tools/room-paint.py seed test <k>`)
2. `paint/screen_<k-1>.png`: the previous painting in full

Save the result as `paint/screen_<k>.png`, then run `python3 tools/room-paint.py stitch test`.

## Look

High-end painterly matte painting (concept art, not a photo, not pixel art). Night, heavy rain, the city in lockdown.
Teal and cyan shadows, sodium-amber street lamps, cold fluorescent bars, small magenta and cyan neon accents. Grimy,
stained, rain-streaked concrete. Wet black asphalt with puddles and long vertical light reflections. Thin rain streaks
and low mist. A strict straight-on side view, the same as the guide.

## Continuation prompt (screens 1 to 4)

Paste this, then add the screen's own "In this screen" paragraph and the closing line.

> Paint the next screen of a 2.5D side-scrolling game background. Image 1 is the layout for this screen: a flat-colour
> 3D blockout render, except its left quarter, which is ALREADY PAINTED - it is the right edge of the previous screen,
> shown in full as image 2. Keep that painted left part as it is and continue the same painting seamlessly to the right
> so the two screens join with no visible seam: same style, colours, lighting, rain, expressway, ticker, buildings and
> wet ground, at the same heights. Over the blockout part keep EVERY shape exactly where it is - same silhouettes,
> edges, sizes, horizon and ground line, every block in the same position; do not move, resize, add or remove any
> object and do not add anything in front of the road. Only replace the flat colours with rich painted materials,
> texture, grime and lighting.
>
> Setting: rain-soaked cyberpunk city at night under a massive elevated concrete expressway; a long amber LED
> dot-matrix ticker on the expressway fascia; grimy concrete high-rises behind with scattered warm and cold lit
> windows; sodium-orange street lamps and cold fluorescent light bars under the expressway; neon glow; wet black asphalt
> with puddles and long glossy vertical reflections of every light; rain haze and low mist; deep shadows, high-contrast
> noir, teal and amber; cinematic matte-painting quality, painterly yet detailed. Strict straight-on side view exactly
> like the reference.

Closing line:

> Square 1:1 image. No people, no characters, no extra vehicles or objects beyond the reference, no extra text, no UI,
> no watermark, no black outlines.

## Screen 4: the end gate

> In this screen, left to right: the left edge of a tall closed industrial roller-shutter gate with yellow-black hazard
> stripes, already painted; the rest of that gate (the tall grey block with horizontal slats), heavy corrugated steel,
> rusted and rain-streaked, closing off the street; an expressway support pillar just behind its right edge (the narrow
> grey vertical block); the elevated concrete expressway continuing to the right, its amber LED dot-matrix ticker
> showing the letters "ACTIVE ·" exactly where they are in image 1, with dark unlit LEDs after them; grimy concrete
> high-rises behind with lit windows only where image 1 has light squares (tan squares are warm windows, pale blue
> squares are cold windows); at street level on the right, a low building whose three large shop windows (the three tan
> rectangles) glow warm behind half-closed security grilles; low concrete jersey barriers along the far curb (the long
> light grey blocks); a dark concrete planter in the near foreground at the bottom centre; wet black asphalt with faint
> lane dashes.
