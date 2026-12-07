import { table, corners, boundedSize, restingPosition } from './workbench.js';

export function desktop(bench) {
  const canvas = document.querySelector('#table');
  const ctx = canvas.getContext('2d');
  const selector = document.querySelector('#block');
  const note = document.querySelector('#note');
  const grab = document.querySelector('#grab');
  const smaller = document.querySelector('#smaller');
  const larger = document.querySelector('#larger');
  for (const b of bench.blocks) selector.add(new Option(b.name, b.name));
  const selected = () => bench.blocks[selector.selectedIndex];
  const id = 'desktop';
  const scale = 830;
  const project = ([x,y,z]) => [450 + scale * (x - 0.53*z), 197 + scale * (0.15*x + 0.55*z - y)];
  const ground = ([u,v]) => {
    const x = ((u-450)*0.55 + (v-197)*0.53) / (scale*0.6295);
    return [x, 0, ((v-197)/scale - 0.15*x) / 0.55];
  };
  const paths = [];
  let pointer = null;
  let enabled = true;

  function polygon(points, fill, stroke) {
    const path = new Path2D();
    const [first, ...rest] = points.map(project);
    path.moveTo(...first);
    for (const point of rest) path.lineTo(...point);
    path.closePath();
    ctx.fillStyle = fill;
    ctx.fill(path);
    ctx.strokeStyle = stroke;
    ctx.stroke(path);
    return path;
  }

  function line(a, b) {
    ctx.beginPath();
    ctx.moveTo(...project(a));
    ctx.lineTo(...project(b));
    ctx.strokeStyle = '#376363';
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const x = table.halfX, z = table.halfZ;
    polygon([[-x,0,-z],[x,0,-z],[x,0,z],[-x,0,z]], '#19373b', '#7ca8a0');
    for (let i = -8; i <= 8; i++) line([i*.04,0,-z],[i*.04,0,z]);
    for (let i = -5; i <= 5; i++) line([-x,0,i*.04],[x,0,i*.04]);
    paths.length = 0;
    const depth = b => 0.53*b.pos[0] + b.pos[1] + b.pos[2];
    for (const b of [...bench.blocks].sort((a,b) => depth(a)-depth(b))) {
      const verts = corners(b);
      const active = bench.active?.block === b;
      const edge = active && !restingPosition(b, bench.blocks) ? '#ff8383' : '#e4ffff';
      for (const [indices, brightness] of [[[4,5,7,6],.68], [[1,5,7,3],.52], [[2,3,7,6],.94]]) {
        const rgb = b.color.map(v => Math.round(v*255*brightness));
        const path = polygon(indices.map(i => verts[i]), 'rgb(' + rgb.join(',') + ')', edge);
        paths.push({ block: b, path });
      }
      if (b === selected() || active) {
        ctx.fillStyle = '#efffff';
        for (const i of [2,3,5,6,7]) {
          const [u,v] = project(verts[i]);
          ctx.fillRect(u-2.5,v-2.5,5,5);
        }
      }
    }
    note.textContent = bench.lastMessage;
    grab.textContent = bench.active ? 'Place block' : 'Grab block';
    selector.disabled = !enabled || Boolean(bench.active);
    for (const el of [grab, smaller, larger]) el.disabled = !enabled;
  }

  function hold() {
    if (bench.active) return true;
    return bench.begin(id, selected().pos, selected());
  }
  function resize(factor) {
    if (!enabled) return;
    const held = Boolean(bench.active);
    if (hold()) {
      selected().size = boundedSize(selected().size.map(v => v * factor));
      if (!held) bench.release(id);
    }
    draw();
  }
  function toggle() {
    if (!enabled) return;
    if (bench.active) bench.release(id);
    else hold();
    draw();
  }
  selector.addEventListener('change', draw);
  grab.addEventListener('click', toggle);
  smaller.addEventListener('click', () => resize(1/1.15));
  larger.addEventListener('click', () => resize(1.15));

  const pointerAt = event => {
    const r = canvas.getBoundingClientRect();
    return [(event.clientX-r.left)*canvas.width/r.width,(event.clientY-r.top)*canvas.height/r.height];
  };
  canvas.addEventListener('pointerdown', event => {
    if (!enabled || pointer || bench.active || event.button !== 0) return;
    const p = pointerAt(event);
    const hit = paths.findLast(({path}) => ctx.isPointInPath(path,...p));
    if (!hit) return;
    selector.value = hit.block.name;
    if (hold()) {
      pointer = { id: event.pointerId, start: ground(p), pos: [...selected().pos] };
      canvas.setPointerCapture(event.pointerId);
    }
    draw();
  });
  function drag(event) {
    if (pointer?.id !== event.pointerId) return;
    const p = ground(pointerAt(event));
    bench.move(id, [pointer.pos[0]+p[0]-pointer.start[0],pointer.pos[1],pointer.pos[2]+p[2]-pointer.start[2]]);
    draw();
  }
  canvas.addEventListener('pointermove', drag);
  canvas.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    drag(event);
    pointer = null;
    bench.release(id);
    draw();
  });
  function cancel() {
    pointer = null;
    if (bench.active?.hands.has(id)) bench.cancel();
    draw();
  }
  canvas.addEventListener('lostpointercapture', () => { if (pointer) cancel(); });
  canvas.addEventListener('pointercancel', cancel);
  window.addEventListener('blur', cancel);

  document.querySelector('#desktop').addEventListener('keydown', event => {
    if (!enabled || event.target === selector) return;
    const move = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
    if (event.key === 'Escape') cancel();
    else if (event.target === canvas && ['Enter',' '].includes(event.key)) toggle();
    else if (move && bench.active) {
      const p = [...selected().pos];
      p[0] += move[0]*0.01;
      p[2] += move[1]*0.01;
      bench.move(id, p);
      draw();
    } else return;
    event.preventDefault();
  });
  draw();
  return { draw, setEnabled(value) { enabled = value; cancel(); } };
}
