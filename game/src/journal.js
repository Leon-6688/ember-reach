// journal.js — the captain's log: every discovery, sale and warning, kept in
// order, plus the mission objectives the HUD reads.

import { CONFIG } from './config.js';

export class Journal {
  constructor() {
    this.entries = [];
    this.planetsScanned = 0;
    this.relicsFound = 0;
  }

  /** Add a log line. `kind` styles it: info, find, sale, warn, win. */
  add(text, kind = 'info') {
    this.entries.unshift({ text, kind, at: this.elapsed ?? 0 });
    if (this.entries.length > 7) this.entries.length = 7;
  }

  /** The mission objectives, each with done/total for the HUD. */
  objectives() {
    return [
      { label: 'Survey planets', done: this.planetsScanned, total: CONFIG.winSurveyPlanets },
      { label: 'Recover relics', done: this.relicsFound, total: CONFIG.winRelics },
      { label: 'Dock at Meridian Gate', done: 0, total: 1 },
    ];
  }

  get surveyDone() {
    return this.planetsScanned >= CONFIG.winSurveyPlanets;
  }

  get relicsDone() {
    return this.relicsFound >= CONFIG.winRelics;
  }
}
