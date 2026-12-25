// Draws a frame only when it would look different from the last one: a still screen then costs
// almost nothing. The game sums up everything the picture depends on in a "signature" (a text
// with the camera, the zoom, the animation step ...). The same signature = the same picture.
//
//   if (redraw.needed(signature)) redraw.drawn(draw());

export class Redraw {
  private last: string | null = null;
  private again = true;

  /** Draw the next frame whatever its signature is (something it doesn't cover has changed). */
  ask() {
    this.again = true;
  }

  /** Whether to draw this frame. `signature`: null while something moves all the time (always drawn). Call it once a frame. */
  needed(signature: string | null): boolean {
    if (!this.again && signature !== null && signature === this.last) return false;
    this.last = signature;
    // (Until it's drawn: a drawing that failed is tried again.)
    this.again = true;
    return true;
  }

  /** It was drawn. `unfinished`: part of the picture is still being made, so the next frame is drawn too. */
  drawn(unfinished = false) {
    this.again = unfinished;
  }
}
