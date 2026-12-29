// src/core/events.js — tiny synchronous event bus for WEB-AC.
//
// Pure JS, no imports (in particular no three.js), so it is usable from
// every layer (core, race, UI, audio) and from node tests.
//
// Usage:
//   import { events, EVENTS } from './events.js';
//   const unsubscribe = events.on(EVENTS.RACE_LAP, ({ lapTimeMs }) => { ... });
//   events.emit(EVENTS.RACE_LAP, { carIndex: 0, lap: 2, lapTimeMs: 83412 });
//   unsubscribe();                       // or events.off(EVENTS.RACE_LAP, fn)
//
// Semantics:
//   - Listeners run synchronously, in registration order, with the single
//     payload argument (treat payloads as read-only; emitters may add
//     extra fields beyond those documented below).
//   - emit() iterates a snapshot copy: listeners added during an emit are
//     not called for that emit, and unsubscribing mid-emit does not skip
//     the remaining snapshot listeners.
//   - A throwing listener never breaks emit() or the other listeners:
//     the error is caught and reported via console.error.
//   - once() listeners are removed *before* they run, so a listener that
//     re-emits its own event cannot recurse into itself.
//   - Registering the same function twice registers it twice (it runs
//     twice per emit); off(name, fn) removes every registration of fn for
//     that name, while the unsubscribe function from on()/once() removes
//     only that one registration. off() also removes once() registrations
//     made with the same function.
//   - Event names are plain strings; using the EVENTS constants below is
//     preferred so typos fail loudly at import/use sites. Custom names
//     are allowed for local experiments.

/**
 * Canonical event names used across the game, with their payload shapes.
 * All payload fields are advisory: emitters should include at least the
 * listed fields where they have the data; listeners must tolerate extras.
 *
 *   RACE_COUNTDOWN   'race:countdown'   { count }                 count: 3|2|1|0 (0 = go)
 *   RACE_START       'race:start'       { config }                race config used to start
 *   RACE_LAP         'race:lap'         { carIndex, lap, lapTimeMs, totalTimeMs, isBest }
 *   RACE_SECTOR      'race:sector'      { carIndex, lap, sector, sectorTimeMs }
 *   RACE_FINISH      'race:finish'      { carIndex, position, totalTimeMs, bestLapMs }
 *   RACE_RESULTS     'race:results'     { standings }             [{ carIndex, position, laps, totalTimeMs, bestLapMs }]
 *   CAR_COLLISION    'car:collision'    { carIndex, otherIndex, impactKmh, x, z }
 *                                         otherIndex: null/undefined for barrier/world hits
 *   CAR_OFFTRACK     'car:offtrack'     { carIndex, surface, x, z }
 *                                         surface: 'grass'|'gravel'|... (see CONTRACT.md)
 *   UI_CLICK         'ui:click'         { id }                    id/action of the control activated
 *   UI_SCREEN        'ui:screen'        { screen, previous }      e.g. 'menu'|'select'|'race'|'results'
 *   SETTINGS_CHANGED 'settings:changed' { key, value, settings }  key/value may be omitted for bulk changes
 *   CAMERA_CHANGED   'camera:changed'   { mode, previous }        mode: 'chase'|'cockpit'|'hood'|'bumper'|'tv'|...
 *   PAUSE            'pause'            { reason }                reason optional, e.g. 'user'|'blur'
 *   RESUME           'resume'           {}                        (payload may be omitted)
 *   REPLAY_START     'replay:start'     { durationMs }            durationMs optional
 *   REPLAY_END       'replay:end'       {}                        (payload may be omitted)
 */
export const EVENTS = Object.freeze({
  RACE_COUNTDOWN: 'race:countdown',
  RACE_START: 'race:start',
  RACE_LAP: 'race:lap',
  RACE_SECTOR: 'race:sector',
  RACE_FINISH: 'race:finish',
  RACE_RESULTS: 'race:results',
  CAR_COLLISION: 'car:collision',
  CAR_OFFTRACK: 'car:offtrack',
  UI_CLICK: 'ui:click',
  UI_SCREEN: 'ui:screen',
  SETTINGS_CHANGED: 'settings:changed',
  CAMERA_CHANGED: 'camera:changed',
  PAUSE: 'pause',
  RESUME: 'resume',
  REPLAY_START: 'replay:start',
  REPLAY_END: 'replay:end',
});

function assertName(name) {
  if (typeof name !== 'string' || name.length === 0) {
    throw new TypeError(`EventBus: event name must be a non-empty string, got ${String(name)}`);
  }
}

function assertListener(fn) {
  if (typeof fn !== 'function') {
    throw new TypeError(`EventBus: listener must be a function, got ${typeof fn}`);
  }
}

export class EventBus {
  // Map<string, Array<{ fn: Function, once: boolean }>>
  #listeners = new Map();

  /**
   * Subscribe `fn` to `name`. Returns an unsubscribe function that removes
   * exactly this registration (safe to call more than once).
   */
  on(name, fn) {
    return this.#add(name, fn, false);
  }

  /**
   * Subscribe `fn` to the next emit of `name` only. Returns an unsubscribe
   * function (call it before the event fires to cancel).
   */
  once(name, fn) {
    return this.#add(name, fn, true);
  }

  #add(name, fn, once) {
    assertName(name);
    assertListener(fn);
    let list = this.#listeners.get(name);
    if (!list) {
      list = [];
      this.#listeners.set(name, list);
    }
    const entry = { fn, once, consumed: false };
    list.push(entry);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.#removeEntry(name, entry);
    };
  }

  #removeEntry(name, entry) {
    const list = this.#listeners.get(name);
    if (!list) return;
    const i = list.indexOf(entry);
    if (i !== -1) list.splice(i, 1);
    if (list.length === 0) this.#listeners.delete(name);
  }

  /**
   * Remove every registration of `fn` for `name` (including once() ones).
   * No-op if there is no such registration.
   */
  off(name, fn) {
    assertName(name);
    assertListener(fn);
    const list = this.#listeners.get(name);
    if (!list) return;
    const kept = list.filter((entry) => entry.fn !== fn);
    if (kept.length === 0) this.#listeners.delete(name);
    else if (kept.length !== list.length) this.#listeners.set(name, kept);
  }

  /**
   * Synchronously call every listener registered for `name` with `payload`.
   * Listener errors are isolated (caught + console.error) so one bad
   * listener cannot break the emitter or the remaining listeners.
   * Returns the number of listeners invoked (0 if none).
   */
  emit(name, payload) {
    assertName(name);
    const list = this.#listeners.get(name);
    if (!list || list.length === 0) return 0;
    const snapshot = list.slice(); // copy: safe against (un)subscribe mid-emit
    let invoked = 0;
    for (const entry of snapshot) {
      if (entry.once) {
        // A re-entrant emit from an earlier listener may already have
        // consumed this entry via its own snapshot; once means once.
        if (entry.consumed) continue;
        entry.consumed = true;
        this.#removeEntry(name, entry); // before running: no self-recursion
      }
      invoked++;
      try {
        entry.fn(payload);
      } catch (err) {
        console.error(`[events] listener for "${name}" threw:`, err);
      }
    }
    return invoked;
  }

  /**
   * Remove all listeners for `name`, or every listener on the bus when
   * called with no argument.
   */
  clear(name) {
    if (name === undefined) {
      this.#listeners.clear();
      return;
    }
    assertName(name);
    this.#listeners.delete(name);
  }

  /** Number of listeners currently registered for `name` (debug/tests). */
  listenerCount(name) {
    assertName(name);
    return this.#listeners.get(name)?.length ?? 0;
  }
}

/** Shared game-wide bus (also exposed as `game.events`; see CONTRACT.md). */
export const events = new EventBus();
