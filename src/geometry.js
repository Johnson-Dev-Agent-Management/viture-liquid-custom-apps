import { mat4, vec3 } from 'gl-matrix';

// The tabletop stays fixed in local space after the first tracked viewer pose.
export function tableFrame(viewer) {
  const matrix = mat4.fromTranslation(mat4.create(), viewer.slice(12, 15));
  mat4.rotateY(matrix, matrix, Math.atan2(viewer[8], viewer[10]));
  mat4.translate(matrix, matrix, [0, -0.32, -0.42]);
  return { matrix, inverse: mat4.invert(mat4.create(), matrix) };
}

export function boxModel(frame, pos, size) {
  const model = mat4.translate(mat4.create(), frame.matrix, pos);
  return mat4.scale(model, model, size.map(v => v / 2));
}

export const exitPos = [0, 0.16, -0.22];
export const exitSize = [0.17, 0.055, 0.009];

export function pointsAtExit(frame, ray) {
  const local = mat4.multiply(mat4.create(), frame.inverse, ray);
  if (local[10] <= 0.00001) return false;
  const t = (local[14] - exitPos[2]) / local[10];
  return t >= 0 && [0, 1].every(i => Math.abs(local[12 + i] - t * local[8 + i] - exitPos[i]) <= exitSize[i] / 2);
}

export function handSamples(frame, space, anchor, inputs) {
  const samples = new Map();
  for (const input of inputs) {
    if (!input.hand || !frame.getJointPose) continue;
    const read = name => {
      const joint = input.hand.get(name);
      const pose = joint && frame.getJointPose(joint, space);
      if (!pose) return null;
      const { x, y, z } = pose.transform.position;
      return vec3.transformMat4(vec3.create(), [x, y, z], anchor.inverse);
    };
    const thumb = read('thumb-tip');
    const index = read('index-finger-tip');
    if (!thumb || !index) continue;
    samples.set(input, {
      gap: vec3.distance(thumb, index),
      point: Array.from(vec3.lerp(vec3.create(), thumb, index, 0.5)),
    });
  }
  return samples;
}
