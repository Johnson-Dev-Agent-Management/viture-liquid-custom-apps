export const table = { halfX: 0.34, halfZ: 0.23 };
export const minSize = 0.045;
export const maxSize = 0.18;
export const maxAspect = 3;
const minGripSeparation = 0.03;
const secondGripReach = 0.024;
const epsilon = 0.00001;
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const midpoint = (a, b) => a.map((v, i) => (v + b[i]) / 2);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

export function initialBlocks() {
  return [
    { name: 'Jade', color: [0.42, 0.91, 0.8], pos: [-0.15, 0.05, 0], size: [0.12, 0.10, 0.12] },
    { name: 'Iris', color: [0.72, 0.64, 1], pos: [0.02, 0.035, 0.03], size: [0.07, 0.07, 0.07] },
    { name: 'Amber', color: [1, 0.74, 0.41], pos: [0.17, 0.04, -0.04], size: [0.09, 0.08, 0.09] },
  ];
}

export function corners(block) {
  return Array.from({ length: 8 }, (_, index) => block.pos.map((v, axis) =>
    v + ((index & (1 << axis)) ? 1 : -1) * block.size[axis] / 2));
}

function nearestCorner(block, point) {
  const distances = corners(block).map(corner => Math.hypot(...sub(corner, point)));
  const closest = Math.min(...distances);
  return closest <= 0.024 ? distances.indexOf(closest) : -1;
}

function distanceToBlock(block, point) {
  return Math.hypot(...point.map((v, i) =>
    Math.max(0, Math.abs(v - block.pos[i]) - block.size[i] / 2)));
}

function overlaps(a, b, axis) {
  return Math.abs(a.pos[axis] - b.pos[axis]) < (a.size[axis] + b.size[axis]) / 2 - epsilon;
}

export function isSupporting(block, blocks) {
  const top = block.pos[1] + block.size[1] / 2;
  return blocks.some(b => b !== block && Math.abs(b.pos[1] - b.size[1] / 2 - top) < epsilon
    && overlaps(block, b, 0) && overlaps(block, b, 2));
}

// A drop falls vertically onto the highest overlapping footprint. Require
// full support on that face. Solid blocks never settle through each other.
export function restingPosition(block, blocks) {
  for (const [axis, half] of [[0, table.halfX], [2, table.halfZ]]) {
    if (Math.abs(block.pos[axis]) + block.size[axis] / 2 > half + epsilon) return null;
  }
  let support = null;
  let height = 0;
  for (const other of blocks) {
    if (other === block || !overlaps(block, other, 0) || !overlaps(block, other, 2)) continue;
    const top = other.pos[1] + other.size[1] / 2;
    if (top > height) { height = top; support = other; }
  }
  if (support && [0, 2].some(i =>
    Math.abs(block.pos[i] - support.pos[i]) + block.size[i] / 2 > support.size[i] / 2 + epsilon)) return null;
  return [block.pos[0], height + block.size[1] / 2, block.pos[2]];
}

export function boundedSize(raw) {
  const limited = raw.map(v => clamp(v, minSize, maxSize));
  const ceiling = Math.min(...limited) * maxAspect;
  return limited.map(v => Math.min(v, ceiling));
}

export class Workbench {
  blocks = initialBlocks();
  active = null;
  lastMessage = 'Ready to build.';

  begin(id, point, chosen) {
    if (this.active) return this.join(id, point);
    const nearby = this.blocks.filter(b => b.pos.every((v, i) =>
      Math.abs(v - point[i]) <= b.size[i] / 2 + 0.012));
    const block = chosen ?? nearby.sort((a, b) =>
      Math.hypot(...sub(a.pos, point)) - Math.hypot(...sub(b.pos, point)))[0];
    if (!block) return false;
    if (isSupporting(block, this.blocks)) {
      this.lastMessage = 'Move the top block first.';
      return false;
    }
    this.active = { block, original: { pos: [...block.pos], size: [...block.size] },
      hands: new Map([[id, [...point]]]), offset: sub(block.pos, point), resize: null };
    this.lastMessage = 'Holding ' + block.name + '.';
    return true;
  }

  canJoin(id, point) {
    const a = this.active;
    if (!a || a.hands.size !== 1 || a.hands.has(id)) return false;
    const first = a.hands.values().next().value;
    if (Math.hypot(...sub(point, first)) + epsilon < minGripSeparation) return false;
    const distance = distanceToBlock(a.block, point);
    return distance <= secondGripReach + epsilon && !this.blocks.some(other =>
      other !== a.block && distanceToBlock(other, point) + epsilon < distance);
  }

  join(id, point) {
    if (!this.canJoin(id, point)) return false;
    const a = this.active;
    const first = a.hands.values().next().value;
    a.hands.set(id, [...point]);
    const firstCorner = nearestCorner(a.block, first);
    const diagonal = firstCorner >= 0 && nearestCorner(a.block, point) === (firstCorner ^ 7);
    a.resize = {
      diagonalSpan: diagonal ? sub(point, first) : null,
      span: Math.hypot(...sub(point, first)),
      size: [...a.block.size],
      offset: sub(a.block.pos, midpoint(first, point)),
    };
    this.lastMessage = 'Resizing ' + a.block.name + '.';
    return true;
  }

  move(id, point) {
    const a = this.active;
    if (!a?.hands.has(id)) return;
    a.hands.set(id, [...point]);
    if (a.resize) {
      const [first, second] = a.hands.values();
      const { span, diagonalSpan, size, offset } = a.resize;
      const separation = sub(second, first);
      const center = midpoint(first, second);
      if (diagonalSpan) {
        // Preserve directional stretching for the original opposite-corner gesture.
        a.block.size = boundedSize(separation.map((v, i) =>
          size[i] + Math.sign(diagonalSpan[i]) * (v - diagonalSpan[i])));
        a.block.pos = add(center, offset);
      } else {
        const scale = clamp(Math.hypot(...separation) / span,
          minSize / Math.min(...size), maxSize / Math.max(...size));
        a.block.size = size.map(edge => edge * scale);
        a.block.pos = add(center, offset.map(v => v * scale));
      }
    } else {
      a.block.pos = add(point, a.offset);
    }
  }

  release(id) {
    const a = this.active;
    if (!a?.hands.delete(id)) return;
    if (a.hands.size) {
      const remaining = [...a.hands.values()][0];
      a.resize = null;
      a.offset = sub(a.block.pos, remaining);
      this.lastMessage = 'Holding ' + a.block.name + '.';
      return;
    }
    const position = restingPosition(a.block, this.blocks);
    if (!position) return this.cancel('Unsupported drop. Block restored.');
    a.block.pos = position;
    this.active = null;
    this.lastMessage = a.block.name + ' placed.';
  }

  cancel(message = 'Grab cancelled. Block restored.') {
    if (!this.active) return;
    Object.assign(this.active.block, this.active.original);
    this.active = null;
    this.lastMessage = message;
  }
}
