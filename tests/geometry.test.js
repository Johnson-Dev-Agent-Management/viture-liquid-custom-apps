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
test('opposite corners scale by axis around the moving midpoint and handoff preserves offset', () => {
  const w = new Workbench();
  const b = w.blocks[1];
  const c = corners(b);
  assert.ok(w.begin('right', c[0]));
  assert.equal(w.begin('left', c[3]), false);
  assert.equal(w.begin('left', w.blocks[0].pos), false);
  assert.ok(w.begin('left', c[7]));
  w.move('left', c[7].map((v,i) => v+[0.02,0.04,0][i]));
  close(b.size, [0.09,0.11,0.07]);
  close(b.pos,[0.03,0.055,0.03]);
  w.release('right');
  const remaining = w.active.hands.get('left');
  w.move('left', remaining.map((v,i) => v+(i===0?0.02:0)));
  close(b.pos,[0.05,0.055,0.03]);
  w.release('left');
  close(b.pos,[0.05,0.055,0.03]);
});
test('size and aspect limits hold for expansion, crossed fingers and contraction', () => {
  close(boundedSize([100,1,1]), [0.18,0.18,0.18]);
  close(boundedSize([0,0.5,0.08]), [0.045,0.135,0.08]);
  const w = new Workbench();
  const b = w.blocks[1], c = corners(b);
  w.begin('a', c[0]); w.begin('b', c[7]);
  w.move('b', c[0].map(v=>v-0.1));
  close(b.size, [0.045,0.045,0.045]);
  w.cancel();
  close(b.size, [0.07,0.07,0.07]);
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
