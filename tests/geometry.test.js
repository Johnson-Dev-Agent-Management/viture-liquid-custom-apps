import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mat4 } from 'gl-matrix';
import { Workbench, boundedSize, corners, initialBlocks, restingPosition } from '../src/workbench.js';
import { Hands } from '../src/hands.js';
import { pointsAtExit, tableFrame } from '../src/geometry.js';

function close(a, b) {
  assert.ok(a.every((v,i) => Math.abs(v-b[i]) < 1e-6), a + ' differs from ' + b);
}
test('direct grab retains the contact offset, cancel restores the prior pose and size', () => {
  const w = new Workbench();
  const block = w.blocks[0];
  assert.equal(w.begin('a', [-0.3, 0, 0]), false);
  assert.ok(w.begin('a', [-0.14, 0.08, 0]));
  w.move('a', [-0.04, 0.18, 0.05]);
  close(block.pos, [-0.05, 0.15, 0.05]);
  w.cancel();
  close(block.pos, initialBlocks()[0].pos);
  assert.equal(w.active, null);
});
test('release settles on the highest full support and prevents removal of an occupied support', () => {
  const w = new Workbench();
  const [base, child] = w.blocks;
  w.begin('a', child.pos);
  w.move('a', [base.pos[0], 0.21, base.pos[2]]);
  w.release('a');
  close(child.pos, [-0.15, 0.135, 0]);
  assert.equal(w.begin('a', base.pos), false);
  assert.equal(w.begin('a', child.pos), true);
  w.move('a', [0.1, 0.25, 0.15]);
  w.release('a');
  close(child.pos, [0.1, 0.035, 0.15]);
});
test('overhanging and off-table drops roll back, touching edges may rest side by side', () => {
  const w = new Workbench();
  const b = w.blocks[1], original = [...b.pos];
  for (const p of [[-0.1,0.2,0],[1,0,0]]) {
    w.begin('a', b.pos);
    w.move('a', p);
    w.release('a');
    close(b.pos, original);
  }
  b.pos = [-0.055,0.035,0];
  close(restingPosition(b,w.blocks), b.pos);
});
test('a face grip accepts separated points on the same face and the opposite face', () => {
  const w = new Workbench(), block = w.blocks[0];
  const first = [-0.15, 0.10, 0];
  assert.ok(w.begin('one', first));
  assert.equal(w.canJoin('one', [-0.1, 0.1, 0]), false);
  assert.equal(w.canJoin('two', [-0.121, 0.1, 0]), false);
  assert.ok(w.canJoin('two', [-0.12, 0.1, 0])); // 3 cm apart
  assert.ok(w.canJoin('two', [-0.09, 0.115, 0.06])); // 1.5 cm above a corner
  assert.equal(w.canJoin('two', [-0.09, 0.125, 0.06]), false);
  assert.equal(w.canJoin('two', w.blocks[1].pos), false);
  assert.ok(w.canJoin('two', [-0.15, 0, 0]));
  assert.ok(w.begin('two', [-0.10, 0.10, 0]));
  close(block.pos, [-0.15,0.05,0]);
  close(block.size, [0.12,0.10,0.12]);
  assert.equal(w.begin('three', first), false);
});
test('uniform resize about an off-center midpoint scales depth and hands off without a jump', () => {
  const w = new Workbench(), b = w.blocks[0];
  const first = [-0.175,0.1,0.03], second = [-0.125,0.1,0.03];
  w.begin('a', first); w.begin('b', second);
  w.move('b', [-0.10,0.1,0.03]);
  close(b.size, [0.18,0.15,0.18]);
  close(b.pos, [-0.1375,0.025,-0.015]);
  w.move('b', [-0.15,0.1,0.03]);
  close(b.size, [0.06,0.05,0.06]);
  close(b.pos, [-0.1625,0.075,0.015]);
  w.release('a');
  w.move('b', [-0.15,0.1,0.03]);
  close(b.pos, [-0.1625,0.075,0.015]);
  w.move('b', [-0.14,0.15,0.04]);
  close(b.pos, [-0.1525,0.125,0.025]);
  w.release('b');
  close(b.pos, [-0.1525,0.025,0.025]);
});
test('visible-face corners scale uniformly while the original diagonal gesture stretches by axis', () => {
  const w = new Workbench(), b = w.blocks[0], c = corners(b);
  w.begin('a', c[0]);
  assert.ok(w.begin('b', c[3]));
  assert.equal(w.active.resize.diagonalSpan, null);
  w.move('b', [1,1,1]);
  close(b.size, [0.18,0.15,0.18]);
  w.move('b', c[0]);
  close(b.size, [0.054,0.045,0.054]);
  w.cancel();

  w.begin('a', c[0]);
  assert.ok(w.begin('b', c[7]));
  w.move('b', c[7].map((v,i) => v + [0.03,0.01,0][i]));
  close(b.size, [0.15,0.11,0.12]);
  close(b.pos, [-0.135,0.055,0]);
  w.move('b', c[0].map(v => v-0.1));
  close(b.size, [0.045,0.045,0.045]);
  w.cancel();
  close(b.size, initialBlocks()[0].size);
  close(b.pos, initialBlocks()[0].pos);
  close(boundedSize([0,0.5,0.08]), [0.045,0.135,0.08]);
});
test('a rejected second pinch needs a fresh open/pinch and the cue follows the held block', () => {
  const w = new Workbench(), h = new Hands(w);
  const first = [-0.15,0.10,0], near = [-0.14,0.10,0], far = [-0.10,0.10,0];
  function frame(t, firstGap, point, gap) {
    const samples = new Map([['second', { point, gap }], ['first', { point: first, gap: firstGap }]]);
    h.frame(samples,t);
    return h.gripCue(samples);
  }
  frame(0,.04,near,.04); frame(10,.01,near,.04); frame(60,.01,near,.04);
  frame(70,.01,near,.01); frame(120,.01,near,.01);
  assert.equal(frame(130,.01,far,.01).text,'Open hand to try again');
  assert.equal(w.active.hands.size,1);
  frame(140,.01,far,.04);
  assert.equal(frame(190,.01,far,.04).readyHand,'second');
  frame(200,.01,far,.01);
  assert.ok(frame(250,.01,far,.01).text.startsWith('Resizing'));
  assert.equal(w.active.hands.size,2);
});
test('pinch hysteresis debounces jitter, tracking loss cancels and reacquisition requires opening', () => {
  const w = new Workbench(), h = new Hands(w), b = w.blocks[1];
  const frame = (gap,t,point=b.pos) => h.frame(new Map([['hand',{gap,point}]]),t);
  frame(0.01,0); frame(0.01,60);
  assert.equal(w.active,null);
  frame(0.04,70); frame(0.016,80); frame(0.02,110); frame(0.01,120); frame(0.01,161);
  assert.equal(w.active,null);
  frame(0.01,166); frame(0.023,190,[0.03,0.15,0.12]);
  close(b.pos,[0.03,0.15,0.12]);
  h.frame(new Map(),200);
  close(b.pos, initialBlocks()[1].pos);
  frame(0.01,260); frame(0.01,320);
  assert.equal(w.active,null);
  frame(0.04,360); frame(0.015,370); frame(0.015,420);
  assert.ok(w.active);
  frame(0.035,440); frame(0.035,490);
  assert.equal(w.active,null);
});
test('losing either hand during a resize restores both dimensions and position', () => {
  const w = new Workbench(), h = new Hands(w), b = w.blocks[0], c = corners(b);
  const sample = (gap,t) => h.frame(new Map([['a',{gap,point:c[0]}],['b',{gap,point:c[7]}]]),t);
  sample(0.04,0); sample(0.01,10); sample(0.01,60);
  assert.equal(w.active.hands.size,2);
  h.frame(new Map([['b',{gap:0.01,point:[0,0,0]}]]),70);
  assert.equal(w.active,null);
  close(b.pos,initialBlocks()[0].pos);
});
test('session select must point forward at the exit sign', () => {
  const frame = tableFrame(mat4.create());
  const ray = mat4.fromTranslation(mat4.create(), [0,-0.16,0]);
  assert.ok(pointsAtExit(frame,ray));
  assert.equal(pointsAtExit(frame,mat4.create()),false);
  mat4.rotateY(ray,ray,Math.PI);
  assert.equal(pointsAtExit(frame,ray),false);
});
