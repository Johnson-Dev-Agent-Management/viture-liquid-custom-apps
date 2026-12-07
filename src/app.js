import { tableFrame, handSamples, pointsAtExit } from './geometry.js';
import { Workbench } from './workbench.js';
import { Hands } from './hands.js';
import { desktop } from './desktop.js';
import { createRenderer } from './renderer.js';

const bench = new Workbench();
const desk = desktop(bench);
const button = document.querySelector('#xr');
const status = document.querySelector('#status');
const picker = document.querySelector('#mode-picker');
const mode = document.querySelector('#mode');
const modeNames = { 'immersive-vr': 'VR', 'immersive-ar': 'AR' };
let busy = false;
let current = null;
let generation = 0;
let probe = 0;

function idle(message) {
  busy = false;
  desk.setEnabled(true);
  mode.disabled = false;
  button.disabled = !mode.value;
  button.textContent = 'Enter XR';
  status.textContent = message;
}

async function detectModes() {
  const attempt = ++probe;
  const supported = await Promise.all(Object.keys(modeNames).map(async (name) => {
    try {
      return isSecureContext && await navigator.xr?.isSessionSupported(name) ? name : null;
    } catch {
      return null;
    }
  }));
  if (attempt !== probe || busy || current) return;
  const previous = mode.value;
  mode.replaceChildren(...supported.filter(Boolean).map(name => new Option(modeNames[name], name)));
  if (supported.includes(previous)) mode.value = previous;
  picker.hidden = mode.options.length < 2;
  idle(mode.value ? 'Ready for ' + supported.filter(Boolean).map(name => modeNames[name]).join(' or ') + '.'
    : 'XR unavailable here. Use the desktop workbench above.');
}

async function leave(state) {
  if (state !== current || state.ending) return;
  state.ending = true;
  button.disabled = true;
  try {
    await state.session.end();
  } catch {
    if (state !== current) return;
    state.ending = false;
    button.disabled = false;
    status.textContent = 'Use Exit XR in the Liquid status row, or try again.';
  }
}

async function enter() {
  if (busy || !mode.value) return;
  busy = true;
  desk.setEnabled(false);
  mode.disabled = true;
  button.disabled = true;
  status.textContent = 'Starting immersive view…';
  const attempt = ++generation;
  let state;
  try {
    const session = await navigator.xr.requestSession(mode.value, {
      requiredFeatures: ['local'], optionalFeatures: ['hand-tracking'],
    });
    if (generation !== attempt) {
      await session.end();
      return;
    }
    const hands = new Hands(bench);
    const canvas = document.createElement('canvas');
    const events = new AbortController();
    state = { session, frameId: null, gl: null, ending: false, message: 'XR ended. You can enter again.' };
    current = state;
    const options = { signal: events.signal };
    session.addEventListener('end', () => {
      events.abort();
      hands.reset();
      if (state.frameId !== null) session.cancelAnimationFrame(state.frameId);
      state.gl?.getExtension('WEBGL_lose_context')?.loseContext();
      if (current === state) {
        current = null;
        idle(state.message);
      }
    }, { once: true });
    canvas.addEventListener('webglcontextlost', () => {
      state.message = 'Graphics context lost. You can try XR again.';
      void leave(state);
    }, options);
    const space = await session.requestReferenceSpace('local');
    if (current !== state || state.ending) return;
    const gl = canvas.getContext('webgl', { alpha: true, xrCompatible: true });
    if (!gl) throw new Error('WebGL unavailable.');
    state.gl = gl;
    const layer = new XRWebGLLayer(session, gl);
    const draw = createRenderer(gl);
    session.updateRenderState({ baseLayer: layer });
    let anchor = null;
    let lastStatus = '';
    let displayedAction;
    function resetTracking() { hands.reset(); anchor = null; }
    function render(time, frame) {
      if (current !== state) return;
      const viewer = frame.getViewerPose(space);
      if (viewer && session.visibilityState === 'visible') {
        anchor ??= tableFrame(viewer.transform.matrix);
        const samples = handSamples(frame, space, anchor, session.inputSources);
        hands.frame(samples, time);
        if (displayedAction !== bench.lastMessage) {
          displayedAction = bench.lastMessage;
          desk.draw();
        }
        const cue = hands.gripCue(samples);
        const help = cue?.text ?? (samples.size ? 'Open your hands, then pinch a block.'
          : 'Show open hands. If hand joints are unavailable, exit XR to use the desktop workbench.');
        if (lastStatus !== help) {
          lastStatus = help;
          status.textContent = modeNames[mode.value] + ' active. ' + help;
        }
        draw(layer, viewer, anchor, bench, samples, cue);
      } else {
        hands.reset();
      }
      state.frameId = session.requestAnimationFrame(render);
    }
    space.addEventListener('reset', resetTracking, options);
    session.addEventListener('visibilitychange', () => {
      if (session.visibilityState !== 'visible') hands.reset();
    }, options);
    session.addEventListener('select', event => {
      if (!anchor || state.ending || bench.active) return;
      const ray = event.frame.getPose(event.inputSource.targetRaySpace, space);
      if (ray && pointsAtExit(anchor, ray.transform.matrix)) void leave(state);
    }, options);
    state.frameId = session.requestAnimationFrame(render);
    button.disabled = false;
    button.textContent = 'Exit XR';
    status.textContent = modeNames[mode.value] + ' active. Show open hands near the tabletop.';
  } catch {
    const message = 'XR could not start. Check Liquid is Ready, then try again.';
    if (state && current === state) {
      state.message = message;
      button.textContent = 'Exit XR';
      await leave(state);
    } else if (generation === attempt && !current) {
      idle(message);
    }
  }
}
button.addEventListener('click', () => current ? leave(current) : enter());
navigator.xr?.addEventListener('devicechange', detectModes);
window.addEventListener('pagehide', () => {
  generation++;
  if (current) void leave(current);
  else busy = false;
});
window.addEventListener('pageshow', detectModes);
void detectModes();
