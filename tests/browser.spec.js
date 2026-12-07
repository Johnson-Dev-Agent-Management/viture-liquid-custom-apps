import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error; });
});

test('desktop pointer drag and keyboard can stack, place, resize and cancel', async ({ page }) => {
  const remoteRequests = [];
  page.on('request', req => {
    if (new URL(req.url()).hostname !== '127.0.0.1') remoteRequests.push(req.url());
  });
  await page.addInitScript(() => Object.defineProperty(navigator, 'xr', { value: undefined }));
  await page.goto('/');
  await expect(page.locator('#status')).toContainText('XR unavailable');
  const canvas = page.locator('#table');
  const r = await page.locator('#table').boundingBox();
  const at = (x,y) => [r.x+x*r.width/900, r.y+y*r.height/370];
  // Drag the small Iris block onto the middle of Jade's footprint.
  await page.mouse.move(...at(453,157));
  await page.mouse.down();
  await expect(page.locator('#note')).toHaveText('Holding Iris.');
  await page.mouse.move(...at(325,122), { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#note')).toHaveText('Iris placed.');
  await page.locator('#block').selectOption('Jade');
  await page.getByRole('button', {name:'Grab block'}).click();
  await expect(page.locator('#note')).toHaveText('Move the top block first.');
  await page.locator('#block').selectOption('Iris');
  await canvas.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page.locator('#note')).toContainText('restored');
  await page.getByRole('button', { name: 'Shrink block' }).click();
  await expect(page.locator('#note')).toHaveText('Iris placed.');
  expect(remoteRequests).toEqual([]);
});

test('AR-only runtime and denied permission keep desktop controls usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'xr', { value: Object.assign(new EventTarget(), {
      isSessionSupported: async mode => mode === 'immersive-ar',
      requestSession: async mode => {
        window.requestedMode = mode;
        throw new DOMException('Not allowed', 'NotAllowedError');
      },
    }) });
  });
  await page.goto('/');
  const enter = page.getByRole('button', { name: 'Enter XR' });
  await enter.click();
  await expect(page.locator('#status')).toContainText('could not start');
  expect(await page.evaluate(() => window.requestedMode)).toBe('immersive-ar');
  await expect(enter).toBeEnabled();
  await expect(page.getByRole('button', {name: 'Grab block'})).toBeEnabled();
});

async function emulateHands(page) {
  const runtime = await readFile('node_modules/iwer/build/iwer.min.js', 'utf8');
  await page.addInitScript({ content: runtime + '\n(' + (() => {
    const device = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true });
    device.installRuntime({ forceInstall: true });
    device.primaryInputMode = 'hand';
    window.testDevice = device;
    const request = navigator.xr.requestSession.bind(navigator.xr);
    navigator.xr.requestSession = async (...args) => {
      const session = await request(...args);
      window.testSession = session;
      return session;
    };
  }).toString() + ')();' });
}

async function poseHand(page, side, point, pinch) {
  await page.evaluate(({side,point,pinch}) => {
    const hand = testDevice.hands[side];
    const head = testDevice.position;
    hand.poseId = 'open';
    hand.setPin({ anchor: 'grasp', target: [head.x+point[0], head.y-0.32+point[1], head.z-0.42+point[2]], graspPinch: pinch });
    hand.updatePinchValue(pinch);
  }, {side,point,pinch});
}

// Inspect the real WebGL output submitted to IWER's stereo framebuffer.
async function cubePixels(page, amber) {
  return page.evaluate(async amber => {
    const space = await testSession.requestReferenceSpace('local');
    return new Promise(resolve => {
      testSession.requestAnimationFrame((time, frame) => {
        const layer = testSession.renderState.baseLayer;
        const gl = layer.context;
        const hits = [];
        const views = frame.getViewerPose(space)?.views ?? [];
        for (const view of views) {
          const vp = layer.getViewport(view);
          const pixels = new Uint8Array(vp.width * vp.height * 4);
          gl.readPixels(vp.x, vp.y, vp.width, vp.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          let count = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
            if (amber ? r > g && g > b + 20 : b > r + 15 && r > g + 8) count++;
          }
          hits.push(count);
        }
        resolve(hits.length === 2 ? hits : [0]);
      });
    });
  }, amber);
}

test('IWER stereo rendering, two joint-tracked hands, loss, exit and AR re-entry', async ({ page }) => {
  await emulateHands(page);
  await page.goto('/');
  const enter = page.getByRole('button', { name: 'Enter XR' });
  await enter.click();
  await expect(page.locator('#status')).toContainText('VR active');
  await page.evaluate(() => testDevice.quaternion.set(-Math.sin(0.3),0,0,Math.cos(0.3)));
  await expect.poll(async () => Math.min(...await cubePixels(page, false))).toBeGreaterThan(100);
  await expect.poll(async () => Math.min(...await cubePixels(page, true))).toBeGreaterThan(100);
  const first = [-0.21,0,-0.06], opposite = [-0.09,0.1,0.06];
  await poseHand(page, 'right', first, 0);
  await poseHand(page, 'left', opposite, 0);
  await expect(page.locator('#status')).toContainText('Open your hands');
  await poseHand(page, 'right', first, 1);
  await expect(page.locator('#note')).toHaveText('Holding Jade.');
  await poseHand(page, 'left', opposite, 1);
  await expect(page.locator('#note')).toHaveText('Resizing Jade.');
  await expect(page.locator('#status')).toContainText('Stretching · move a corner');
  await poseHand(page, 'left', [-0.06,0.13,0.08], 1);
  // Give the changed joint positions a presented simulation frame.
  await page.evaluate(() => new Promise(resolve => testSession.requestAnimationFrame(resolve)));
  await page.evaluate(() => { testDevice.hands.left.connected = false; });
  await expect(page.locator('#note')).toContainText('restored');
  await page.evaluate(() => { testDevice.hands.right.connected = false; });
  await expect(page.locator('#status')).toContainText('exit XR to use the desktop');
  await page.evaluate(async () => {
    testDevice.quaternion.set(0,0,0,1);
    await new Promise(resolve => testSession.requestAnimationFrame(resolve));
  });
  await page.getByRole('button', { name: 'Exit XR' }).press('Enter');
  await expect(enter).toBeEnabled();
  await page.evaluate(() => testDevice.quaternion.set(0,0,0,1));
  await page.locator('#mode').selectOption('immersive-ar');
  await enter.click();
  await expect(page.locator('#status')).toContainText('AR active');
  await page.evaluate(() => testDevice.quaternion.set(-Math.sin(0.3),0,0,Math.cos(0.3)));
  await expect.poll(async () => Math.min(...await cubePixels(page, true))).toBeGreaterThan(100);
  // A tracked ray can still select the in-scene Exit XR sign without joints.
  await page.evaluate(async () => {
    testDevice.primaryInputMode = 'controller';
    const input = testDevice.controllers.right;
    input.position.set(testDevice.position.x, testDevice.position.y - 0.16, testDevice.position.z);
    input.quaternion.set(0, 0, 0, 1);
    const frame = () => new Promise(resolve => testSession.requestAnimationFrame(resolve));
    await frame();
    input.updateButtonValue('trigger', 1);
    await frame();
    input.updateButtonValue('trigger', 0);
  });
  await expect(enter).toBeEnabled();
});
test('IWER same-face resize shows a retry and valid cue, scales both ways and returns to carry', async ({ page }) => {
  await emulateHands(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Enter XR' }).click();
  await expect(page.locator('#status')).toContainText('VR active');
  await page.evaluate(() => testDevice.quaternion.set(-Math.sin(0.3),0,0,Math.cos(0.3)));
  const first = [0.015,0.035,0.065], near = [0.025,0.035,0.065], far = [0.055,0.035,0.065];
  await poseHand(page, 'left', first, 0);
  await poseHand(page, 'right', near, 0);
  await poseHand(page, 'left', first, 1);
  await expect(page.locator('#note')).toHaveText('Holding Iris.');
  await poseHand(page, 'right', near, 1);
  await expect(page.locator('#status')).toContainText('Open hand to try again');
  await poseHand(page, 'right', far, 1);
  await expect(page.locator('#note')).toHaveText('Holding Iris.');
  await poseHand(page, 'right', far, 0);
  await expect(page.locator('#status')).toContainText('Pinch to resize');
  await poseHand(page, 'right', far, 1);
  await expect(page.locator('#note')).toHaveText('Resizing Iris.');
  await expect(page.locator('#status')).toContainText('Resizing · spread or close');
  const irisPixels = async () => Math.min(...await cubePixels(page, false));
  const baseline = await irisPixels();
  expect(baseline).toBeGreaterThan(100);
  await poseHand(page, 'right', [0.085,0.035,0.065], 1);
  await expect.poll(irisPixels).toBeGreaterThan(baseline * 1.4);
  await poseHand(page, 'right', [0.040,0.035,0.065], 1);
  await expect.poll(irisPixels).toBeLessThan(baseline * 0.75);
  await poseHand(page, 'left', first, 0);
  await expect(page.locator('#note')).toHaveText('Holding Iris.');
  await poseHand(page, 'right', [0.11,0.035,0.16], 1);
  await poseHand(page, 'right', [0.11,0.035,0.16], 0);
  await expect(page.locator('#note')).toHaveText('Iris placed.');
});

test('partial setup ends the session and the page Exit XR control works on retry', async ({ page }) => {
  await emulateHands(page);
  await page.goto('/');
  await page.evaluate(() => {
    const original = XRSession.prototype.requestReferenceSpace;
    XRSession.prototype.requestReferenceSpace = function () {
      XRSession.prototype.requestReferenceSpace = original;
      return Promise.reject(new DOMException('Space unavailable', 'NotSupportedError'));
    };
  });
  const enter = page.getByRole('button', { name: 'Enter XR' });
  await enter.click();
  await expect(page.locator('#status')).toContainText('could not start');
  await expect(enter).toBeEnabled();
  await enter.click();
  await expect(page.locator('#status')).toContainText('VR active');
  await page.getByRole('button', { name: 'Exit XR' }).press('Enter');
  await expect(enter).toBeEnabled();
});
