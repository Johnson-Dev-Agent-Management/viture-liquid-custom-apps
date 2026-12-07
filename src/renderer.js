import { mat4 } from 'gl-matrix';
import { boxModel, exitPos, exitSize } from './geometry.js';
import { table } from './workbench.js';

const vertex = `
  attribute vec3 position;
  attribute vec2 uv;
  attribute float shade;
  uniform mat4 transform;
  varying vec2 texCoord;
  varying float light;
  void main() {
    gl_Position = transform * vec4(position, 1.0);
    texCoord = uv;
    light = shade;
  }`;
const fragment = `
  precision mediump float;
  uniform vec3 color;
  uniform sampler2D label;
  uniform int kind;
  uniform float highlight;
  varying vec2 texCoord;
  varying float light;
  void main() {
    vec3 surface = color;
    vec2 edge = min(texCoord, 1.0 - texCoord);
    if (kind == 1) {
      surface = texture2D(label, texCoord).rgb;
    } else if (kind == 2) {
      vec2 grid = abs(fract(texCoord * vec2(16.0, 10.0) + 0.5) - 0.5);
      if (min(grid.x, grid.y) < 0.018) surface += vec3(0.06, 0.20, 0.19);
    } else if (kind == 0) {
      if (min(edge.x, edge.y) < 0.018) surface = min(color + 0.30, 1.0);
      if (length(edge) < 0.095) surface = vec3(1.0);
    }
    gl_FragColor = vec4(surface * light * highlight, 1.0);
  }`;

function shader(gl, program, type, source) {
  const object = gl.createShader(type);
  gl.shaderSource(object, source);
  gl.compileShader(object);
  if (!gl.getShaderParameter(object, gl.COMPILE_STATUS)) throw new Error('Shader compilation failed.');
  gl.attachShader(program, object);
  gl.deleteShader(object);
}

function boxVertices() {
  const vertices = [];
  function face(a, b, c, d, light) {
    const corners = [a, b, c, d];
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) vertices.push(...corners[i], ...uv[i], light);
  }
  face([-1,-1,1], [1,-1,1], [1,1,1], [-1,1,1], 0.88);
  face([1,-1,-1], [-1,-1,-1], [-1,1,-1], [1,1,-1], 0.7);
  face([1,-1,1], [1,-1,-1], [1,1,-1], [1,1,1], 0.68);
  face([-1,-1,-1], [-1,-1,1], [-1,1,1], [-1,1,-1], 0.64);
  face([-1,1,1], [1,1,1], [1,1,-1], [-1,1,-1], 1);
  face([-1,-1,-1], [1,-1,-1], [1,-1,1], [-1,-1,1], 0.56);
  return new Float32Array(vertices);
}

export function createRenderer(gl) {
  const program = gl.createProgram();
  shader(gl, program, gl.VERTEX_SHADER, vertex);
  shader(gl, program, gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader linking failed.');
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, boxVertices(), gl.STATIC_DRAW);
  for (const [name, size, offset] of [['position', 3, 0], ['uv', 2, 12], ['shade', 1, 20]]) {
    const attribute = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 24, offset);
  }
  const sign = document.createElement('canvas');
  sign.width = 256;
  sign.height = 96;
  const pen = sign.getContext('2d');
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let previousHands;
  function updateSign(hasHands) {
    if (hasHands === previousHands) return;
    previousHands = hasHands;
    pen.fillStyle = '#24333a';
    pen.fillRect(0, 0, sign.width, sign.height);
    pen.fillStyle = '#ffffff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = 'bold 45px sans-serif';
    pen.fillText('Exit XR', 128, 33);
    pen.font = '21px sans-serif';
    pen.fillText(hasHands ? 'Aim here and pinch' : 'Show hands or exit', 128, 74);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sign);
  }
  const transform = gl.getUniformLocation(program, 'transform');
  const highlight = gl.getUniformLocation(program, 'highlight');
  const color = gl.getUniformLocation(program, 'color');
  const kind = gl.getUniformLocation(program, 'kind');
  const viewProjection = mat4.create();
  const projected = mat4.create();
  return (layer, pose, anchor, bench, samples) => {
    updateSign(samples.size > 0);
    const models = [];
    function box(pos, size, color, kind, selected = false) {
      models.push({ model: boxModel(anchor, pos, size), color, kind, selected });
    }
    box([0, -0.009, 0], [table.halfX * 2, 0.018, table.halfZ * 2], [0.09, 0.17, 0.19], 2);
    for (const block of bench.blocks) {
      box(block.pos, block.size, block.color, 0, bench.active?.block === block);
    }
    box(exitPos, exitSize, [1, 1, 1], 1);
    for (const {point, gap} of samples.values()) {
      box(point, [0.009, 0.009, 0.009], gap < 0.018 ? [1, 0.85, 0.42] : [0.75, 1, 1], 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const view of pose.views) {
      const vp = layer.getViewport(view);
      gl.viewport(vp.x, vp.y, vp.width, vp.height);
      mat4.multiply(viewProjection, view.projectionMatrix, view.transform.inverse.matrix);
      for (const target of models) {
        mat4.multiply(projected, viewProjection, target.model);
        gl.uniformMatrix4fv(transform, false, projected);
        gl.uniform1f(highlight, target.selected ? 1.18 : 1);
        gl.uniform3fv(color, target.color);
        gl.uniform1i(kind, target.kind);
        gl.drawArrays(gl.TRIANGLES, 0, 36);
      }
    }
  };
}
