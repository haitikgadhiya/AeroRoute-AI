import test from "node:test";
import assert from "node:assert/strict";
import { perturbWind, toThree } from "../src/utils/geo.js";
import { prepare, sample, totalTime } from "../src/utils/sim.js";

test("weather changes stay within input limits", () => {
  for (let i = 0; i < 500; i++) {
    const wind = perturbWind({ speed: 30, from_deg: 359, turbulence: 1 }, 1, i);
    assert.ok(wind.speed <= 30 && wind.from_deg < 360 && wind.from_deg >= 0);
  }
});
test("playback reaches delivery and accounts for route energy", () => {
  const p = prepare({ points: [[0,0,0],[5,10,2]], metrics: { time_s: 10, energy_wh: 3 } });
  assert.equal(sample(p, 0, 80).state, "PICKUP");
  const end = sample(p, totalTime(p), 80);
  assert.deepEqual(toThree(end.pos), [5,2,-10]);
  assert.equal(end.battery, 77);
  assert.equal(end.state, "COMPLETED");
});
