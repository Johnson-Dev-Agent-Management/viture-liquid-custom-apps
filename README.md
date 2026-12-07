# VITURE Liquid Custom Apps

A home for WebXR experiments targeting VITURE Liquid. Implementation is reviewed in pull requests before it lands on `main`.

## Hologram workbench

A stationary 68 × 46 cm tabletop holds three blocks. Look slightly down after entering XR. The table starts 42 cm ahead and 32 cm below your initial head position, and stays in place as you move. A small cursor shows the midpoint of each tracked thumb and index finger.

- **Carry and place.** Start with an open hand. Bring thumb and index to a block, pinch, move, then open your hand. The contact offset is preserved. The last release drops the block vertically onto the table or the highest overlapping block. The whole base must fit. Overhangs and out-of-bounds drops restore the prior pose and size. Move the top block before moving its support.
- **Resize.** Hold the block anywhere on a face, edge or corner. Bring your other open hand to a second spot on that same block, at least 3 cm from the first pinch. Two spots on the visible face work. When its cursor turns lime and **Pinch to resize** appears above the block, pinch there. **Resizing · spread or close** confirms both grips. Spread your hands to grow the whole block, including its depth, or bring them closer to shrink it. The block scales proportionally about the midpoint. To stretch individual dimensions, pinch two diagonally opposite corners. **Stretching · move a corner** confirms the original directional gesture. The mapping stays fixed until you release a grip. Both gestures keep edges within 4.5–18 cm and a maximum 3:1 aspect ratio. Open either hand to continue carrying with the other. If the second pinch misses, open that hand, move it to the lime cue, and pinch again. A held block may overlap solids until you place it.
- **Exit.** Release the block and aim a selection at the **Exit XR** sign, use the page’s **Exit XR** button on the PC, or use Liquid’s status-row exit. You can re-enter with the same arrangement. Reloading resets the table.
- **Desktop.** Drag blocks with the mouse. Choose a block in the selector and focus the tabletop. Use Space or Enter to grab/place, arrows to move 1 cm, Esc to cancel, and the Shrink/Grow buttons for uniform resizing. Desktop and XR share the placement rules.

## Build and check

Use Node 24.22.3 and its bundled npm 11.19.1. The only production dependency is gl-matrix. esbuild bundles the browser entry and includes the dependency license. Playwright and Meta’s IWER emulator are development dependencies. The static page loads all assets locally and keeps scene state in memory. There is no analytics, account, recording or publishing code.

```sh
npm ci --ignore-scripts
npm run build
npm test
npx --no-install playwright install --only-shell chromium
npm run test:browser
npm run preview
```

Open `http://127.0.0.1:4173/` on the same computer as the server. The smoke suite starts its own copy of the production server. Stop a manual preview before running it. On Linux, Playwright’s installer supports `--with-deps` if system libraries are missing. CI runs the production build, deterministic interaction tests and Chromium smoke on Windows and Linux, then aggregates both jobs into `repository-checks`.

## Try the exact build on Liquid for Windows

Open the green **Check demo** run for the PR revision you want. The Windows job summary links its production ZIP and lists its SHA-256, source head and tested checkout. On a pull request, the tested checkout is GitHub’s temporary merge of the source into the base. The ZIP contains that checkout ID in `BUILD-REVISION.txt`. CI retains the ZIP for 30 days. In PowerShell, run `Get-FileHash .\<downloaded-filename>.zip -Algorithm SHA256` using the downloaded filename and compare it with the Windows job summary. Extract the ZIP to an empty folder. From the extracted folder containing `scripts` and `dist`, run `node scripts/serve.js` with the pinned Node version. The prebuilt files need no package install. Alternatively build from the specific reviewed Git commit above the PR checks using the commands in the previous section.

Connect the glasses using your working adapter, wait for **Ready**, then enter `http://127.0.0.1:4173/` in Liquid **Browse on that Windows PC**. Loopback provides a trustworthy origin for WebXR. A different host requires a secure origin such as trusted HTTPS. Open the workbench as a top-level page. Select an offered mode and click **Enter XR**. The app probes VR and AR independently, offers a choice when both succeed, and requests a session only after that click. [VITURE’s Windows guide](https://www.viture.com/academy/liquid/windows) · [WebXR session requirements](https://developer.mozilla.org/en-US/docs/Web/API/XRSystem/requestSession) · [Trustworthy local origins](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)

**Hardware acceptance.** Record the ZIP digest or commit, Liquid/runtime versions, offered mode(s), and the observed result. Check that each hand can grab, carry and release. Stack Iris on Jade, try a partial overhang, resize a block from two separated spots on one visible face, then hide one hand mid-resize and show it again while still pinched. Confirm the original block is restored and a fresh open/pinch is required. Exit via the sign and via Liquid, re-enter and check that the desktop controls still work. Stop the loopback server with Ctrl+C when finished.

**First physical run.** On source `0663b98` (Windows artifact `16032331808`), Josh ran the workbench in Liquid and moved and stacked blocks. After an initial missed latch, Josh followed the opposite-corner instructions and successfully resized a block with both hands on that same ZIP (SHA-256 `fd0500b60811feebefc3bce48965348224808c1829a3de451d0be362864a860d`). This confirms moving, stacking and diagonal resizing on the original build. The additional same-face grip and its in-scene cues still need a Liquid hardware run.

Josh has confirmed that the adapter supports hand interaction in existing Liquid apps. VITURE's beta guide describes hand interaction in the glasses and PC mouse/keyboard access for compatible pages. It does not specify which immersive session modes or per-joint poses this adapter exposes to arbitrary pages. The app requests optional `hand-tracking` and reads only `thumb-tip` and `index-finger-tip` poses. A ray and primary select can operate the exit sign even without joint poses. Direct manipulation needs both tracked tips for each participating hand. If they are unavailable, use the desktop workbench. The app neither uses camera frames nor requests microphone access. [WebXR Hand Input](https://immersive-web.github.io/webxr-hand-input/) · [VITURE Windows guide](https://www.viture.com/academy/liquid/windows)

Pinch closes at 18 mm and opens at 30 mm after 45 ms of stable input. A missing joint, lost participating hand, session interruption or reference-space reset cancels an active grab and restores the block. Physical thresholds, reachable placement, comfort, optical appearance, and the Liquid runtime's hand-to-select mapping need verification on the actual system. Automated tests use synthetic hands and software-rendered stereo frames. Access is by URL. Discover is curated by VITURE.

For owner review, repository permissions, and the post-merge readback, see [repository setup](docs/repository-setup.md).
