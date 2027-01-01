# Plan: Topographic View (preview page built, not in the game yet)

Try it: `previews/topographic/`. What the user decided on 2026-12-31:

- **Look:** one colour, darkest at the lowest ground to brightest at the highest, with contour lines. Settings: how round the corners are
  (up to a circle), the lines' colour (pale cyan first) and thickness, and a thicker line every so many. Water: one even tone, perhaps with
  a simple repeated mark.
- **Button:** an icon of its own beside the thermometer: simple lines like a contour map.
- **Auto view:** a switch in the build menu. Choosing a building that depends on height or temperature switches to that view; placing or
  cancelling goes back. A view the player picks meanwhile stays.
- **Bonus marks:** only for the building being placed, and only in the sectors round the pointer that show valid and invalid now
  (`buildRange.hintTiles`). Colours, numbers or both: to be chosen on the page. They're a Telemetry upgrade in Survey, before the one that
  gives a choice of landing sites.

Speed (it has to cost no more than Thermal View):
- Made once and kept, like Thermal View's picture, which is only made again when its stamp changes. Heights never change during play, so
  this one only changes with the planet, a setting or the zoom.
- Off: nothing made, nothing drawn, and freed after a while like other big pictures (`freeWhenIdle`).
- Like Thermal View it hides the haze, so that isn't drawn either.
- Lines need more than Thermal View's one pixel a tile, so close up they go into pictures of 16 x 16 tiles made a few a frame, the way
  the land's are. On the globe: one colour a tile, mixed in like Thermal View's.
- The contour loops are worked out in the background (`jobs.ts`).
- Bonus marks: at most 25 sectors, worked out again only when the pointer reaches another sector.
- Before and after with the framerate tools, at every zoom, next to Thermal View.
