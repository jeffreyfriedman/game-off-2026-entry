/* Focused regression check for the 2026-11-22 audit defect:
 * at 960x540, in the full-ask Rook questioning state, the rook_done
 * button ("Send him back up the hill") sat at bottom 544 against a
 * 540px viewport — clipped 4px below the fold.
 *
 * Drives run A's policy (full-ask, rook ending) exactly as audit.js
 * does, and at EVERY state where rook_done is on screen checks all
 * choice buttons for the audit's own criteria: fully inside the
 * viewport, and elementFromPoint at the button's center hits the
 * button itself. Run at 960x540 (the defect size) and 960x600 (the
 * real embed size, which must stay correct).
 *
 * Run: node media-src/check-rook-clip.js   (from the game folder)
 * Exit 0 = rook_done fully visible and hittable at both sizes.
 */
'use strict';
const { launch, GAME_URL } = require('./harness');

const SIZES = [[960, 540], [960, 600]];
const RUN = { asks: 'all', maren: 'open', vane: 'bar',
  write: ['bell_rung_admission', 'ask_begged', 'cart_favor_admission'] };
const ASK_IDS = ['maren_pell', 'maren_debt', 'maren_horse', 'sella_bell', 'sella_rook',
  'sella_causeway', 'vane_debt', 'vane_pell', 'vane_tally', 'rook_boy', 'rook_bell',
  'rook_asking', 'rook_cart', 'wick_bell', 'wick_asking', 'wick_cart'];

async function measureState(page) {
  return page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('#choices .choice'));
    return {
      ending: !!document.querySelector('.endingtitle'),
      buttons: btns.map((b) => {
        const r = b.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        return {
          id: b.dataset.opt, disabled: b.disabled,
          top: Math.round(r.top), bottom: Math.round(r.bottom),
          vh: window.innerHeight,
          inside: r.top >= -1 && r.left >= -1 &&
            r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth + 1,
          hitOk: hit === b || b.contains(hit)
        };
      })
    };
  });
}

async function runSize(w, h, failures, report) {
  const { browser, page, errors } = await launch(w, h);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const label = w + 'x' + h;
  try {
    await page.goto(GAME_URL, { waitUntil: 'load' });
    await sleep(350);
    const clickedStay = new Set();
    let rookStates = 0, worstBottom = -1, finished = false;
    for (let step = 0; step < 300 && !finished; step++) {
      const st = await measureState(page);
      if (st.ending) { finished = true; break; }
      const ids = st.buttons.map((b) => b.id).filter((x) => x);
      if (ids.includes('restart')) { finished = true; break; }
      if (ids.includes('rook_done')) {
        rookStates++;
        for (const b of st.buttons) {
          if (b.id === 'rook_done') worstBottom = Math.max(worstBottom, b.bottom);
          if (!b.inside) failures.push(label + ' button ' + b.id +
            ' outside viewport (top ' + b.top + ', bottom ' + b.bottom + ', vh ' + b.vh +
            ') in a rook_done state (' + ids.join('|') + ')');
          if (!b.disabled && !b.hitOk) failures.push(label + ' button ' + b.id +
            ' covered at its center in a rook_done state (' + ids.join('|') + ')');
        }
      }
      if (!ids.length) { failures.push(label + ' no choices on screen at step ' + step); break; }
      let pick = null;
      if (ids.includes('continue')) pick = 'continue';
      else {
        const stay = ids.find((b) => !clickedStay.has(b) && (b.startsWith('doc_') || ASK_IDS.includes(b)));
        if (RUN.asks === 'all' && stay) { pick = stay; clickedStay.add(stay); }
        else if (ids.includes('desk_done')) pick = 'desk_done';
        else if (ids.includes('maren_open')) pick = RUN.maren === 'open' ? 'maren_open' : 'maren_bar';
        else if (ids.includes('vane_open')) pick = RUN.vane === 'open' ? 'vane_open' : 'vane_bar';
        else {
          const go = ids.find((b) => b.endsWith('_done'));
          if (go) pick = go;
          else pick = RUN.write.find((x) => ids.includes(x)) || ids[0];
        }
      }
      await page.click('[data-opt="' + pick + '"]');
      await sleep(90);
    }
    if (!finished) failures.push(label + ' playthrough did not finish in 300 steps');
    if (rookStates === 0) failures.push(label + ' rook_done state never reached — check did not test the defect state');
    // Console resource errors are telemetry sends the local Chrome
    // cannot route (documented VM egress limit; the 2026-11-22 audit
    // classified them the same way). Real JS errors fail the check.
    const jsErrors = errors.filter((e) => !e.startsWith('console: Failed to load resource'));
    const resErrors = errors.length - jsErrors.length;
    if (jsErrors.length) failures.push(label + ' page errors: ' + jsErrors.join('; '));
    if (resErrors) report.push(label + ': ' + resErrors + ' telemetry resource errors (egress limit, not a game defect)');
    report.push(label + ': rook_done seen in ' + rookStates + ' states, worst bottom ' +
      worstBottom + ' vs viewport height ' + h);
  } finally {
    await browser.close();
  }
}

(async () => {
  const failures = [], report = [];
  for (const [w, h] of SIZES) await runSize(w, h, failures, report);
  report.forEach((r) => console.log(r));
  if (failures.length) {
    console.log('ROOK-CLIP CHECK FAIL (' + failures.length + '):');
    failures.slice(0, 20).forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('ROOK-CLIP CHECK PASS: rook_done fully in frame and hittable at 960x540 and 960x600');
})().catch((e) => { console.error('CHECK ERROR:', e.message); process.exit(2); });
