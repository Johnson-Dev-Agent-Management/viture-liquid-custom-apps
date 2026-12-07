// IDs are XRInputSource objects. Either hand can lead and no handedness
// label is required. New or reacquired hands must first be observed open.
export class Hands {
  states = new Map();
  constructor(bench) { this.bench = bench; }

  reset() {
    this.bench.cancel('Tracking interrupted. Block restored.');
    this.states.clear();
  }

  frame(samples, time) {
    for (const id of this.states.keys()) {
      if (!samples.has(id) && this.bench.active?.hands.has(id)) {
        this.reset();
        break;
      }
      if (!samples.has(id)) this.states.delete(id);
    }
    for (const [id, sample] of samples) {
      const { gap, point } = sample;
      const s = this.states.get(id) ?? { armed: false, down: false, since: null };
      this.states.set(id, s);
      if (!s.armed) {
        if (gap >= 0.030) s.armed = true;
        continue;
      }
      const transition = s.down ? gap >= 0.030 : gap <= 0.018;
      if (transition) {
        s.since ??= time;
        if (time - s.since >= 45) {
          s.down = !s.down;
          s.since = null;
          if (s.down) this.bench.begin(id, point);
          else this.bench.release(id);
        }
      } else {
        s.since = null;
      }
      if (s.down && s.since === null) this.bench.move(id, point);
    }
  }
}
