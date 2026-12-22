/* STARWEFT store.js - what outlives a tab: the current run, the Chronicle and
   the player's settings. Every storage call is guarded, and saves from before
   version 4 are left exactly as they were found. */
// @ts-check

const Store = (() => {
  const KEY = { run: 'starweft.v4.run', aside: 'starweft.v4.aside', chronicle: 'starweft.v4.chronicle', prefs: 'starweft.v4.prefs' };
  /** @returns {Storage | null} */
  function box() { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }
  /** @param {string} k @returns {any} */
  function read(k) { try { const raw = box()?.getItem(k); return raw ? JSON.parse(raw) : null; } catch { return null; } }
  /** @param {string} k @param {unknown} v @returns {boolean} */
  function write(k, v) { try { const b = box(); if (!b) return false; b.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }

  // ---- the run ----
  /** @param {State} s @returns {boolean} */
  function saveRun(s) { return write(KEY.run, s); }
  /** @returns {State | null} a run this build can really continue, or nothing */
  function loadRun() {
    const s = read(KEY.run);
    try { if (s && s.v === D.VERSION && !Game.validate(s).length) return s; } catch { /* not a run */ }
    try { // whatever that was, the next save must not write over it
      const b = box(), raw = b?.getItem(KEY.run);
      if (b && raw) { b.setItem(KEY.aside, raw); b.removeItem(KEY.run); aside = true; }
    } catch { /* storage is full or shut; leave it where it is */ }
    return null;
  }
  let aside = false;
  /** @returns {boolean} whether a run that would not open was put to one side just now */
  function setAside() { return aside; }
  /** @returns {void} */
  function clearRun() { try { box()?.removeItem(KEY.run); } catch { /* nothing to clear */ } }
  /** @returns {boolean} whether a save from the old game is sitting here, untouched */
  function hasOld() { try { const b = box(); return !!b && Object.keys(b).some(k => /^starweft_/.test(k)); } catch { return false; } }

  // ---- the chronicle: wider, never stronger ----
  /** @returns {Chronicle} */
  function chronicle() {
    const c = read(KEY.chronicle);
    return c && c.v === 1 ? c : { v: 1, runs: [], endings: [], critters: [], fragments: [], daily: {}, tutorialDone: false };
  }
  /** Write a finished run into the book. @param {State} s @returns {Chronicle} */
  function record(s) {
    const c = chronicle(), score = Story.score(s), date = new Date().toISOString().slice(0, 10);
    // a run carried on after its ending is still one run: its first entry goes, its victory stays
    const at = s.flags.carried ? c.runs.findIndex(r => r.won && r.seed === s.launch.seed && r.mode === s.launch.mode) : -1, first = at < 0 ? null : c.runs.splice(at, 1)[0];
    if (s.over) c.runs.unshift({ seed: s.launch.seed, mode: s.launch.mode, archetype: s.launch.archetype, pressure: s.launch.pressure, t: s.t, score: Math.max(score, first?.score || 0), won: !!first || s.over.won, cause: first?.cause || s.over.cause, ending: s.story.ending, ship: s.ships[0]?.name || s.launch.shipName, date, tapestry: s.tapestry.slice(-240) });
    c.runs = c.runs.slice(0, 24);
    if (s.story.ending && !c.endings.includes(s.story.ending)) c.endings.push(s.story.ending);
    for (const f of Atlas.FRAGMENTS) if (s.flags['frag_' + f.id] && !c.fragments.includes(f.id)) c.fragments.push(f.id);
    for (const p of s.pets) if (!c.critters.some(o => o.seed === p.seed)) c.critters.push(p);
    c.critters = c.critters.slice(-60);
    if (s.launch.mode === 'daily') c.daily[s.launch.seed] = Math.max(c.daily[s.launch.seed] || 0, score);
    write(KEY.chronicle, c);
    return c;
  }
  /** @returns {void} */
  function learned() { const c = chronicle(); if (!c.tutorialDone) { c.tutorialDone = true; write(KEY.chronicle, c); } }

  // ---- settings ----
  /** @returns {Prefs} */
  function prefs() {
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return Object.assign({ music: 0.5, sfx: 0.7, scale: 1, contrast: false, motion: !calm, arrive: true }, read(KEY.prefs) || {});
  }
  /** @param {Prefs} p @returns {void} */
  function setPrefs(p) { write(KEY.prefs, p); }

  // ---- share codes ----
  const FIELDS = /** @type {const} */ (['mode', 'archetype', 'pressure', 'size', 'shape', 'home']);
  /** One line that rebuilds the same galaxy with the same rules. @param {Launch} l @returns {string} */
  function code(l) { return [l.seed.replace(/[^\w-]/g, ''), ...FIELDS.map(f => l[f]), l.fray ? 'fray' : 'calm', ...l.conditions].join('.'); }
  /** @param {string} text @returns {Partial<Launch> | null} */
  function decode(text) {
    const [seed, mode, archetype, pressure, size, shape, home, fray, ...conditions] = text.trim().split('.');
    if (!seed || !/^[\w-]{1,32}$/.test(seed) || !['campaign', 'free', 'daily'].includes(mode) || !Object.hasOwn(D.ARCHETYPES, archetype) || !Object.hasOwn(D.PRESSURES, pressure) || !Object.hasOwn(D.SIZES, size) || !['spiral', 'ring', 'clusters', 'disc'].includes(shape) || !['sol', 'wild'].includes(home)) return null;
    if (mode === 'daily' && !/^day-\d{4}-\d\d-\d\d$/.test(seed)) return null;
    return /** @type {Partial<Launch>} */ ({ seed, mode, archetype, pressure, size, shape, home, fray: fray !== 'calm' || mode !== 'free', conditions: conditions.filter(c => Object.hasOwn(D.CONDITIONS, c)).slice(0, 3) });
  }

  return { KEY, saveRun, loadRun, setAside, clearRun, hasOld, chronicle, record, learned, prefs, setPrefs, code, decode };
})();
