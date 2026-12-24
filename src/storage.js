/**
 * LocalStorage Persistence Engine for Filament Heliostat.
 * Safely stores and restores unlocked levels, completed levels, best scores,
 * star ratings, and user preferences with corruption fallback.
 */

const STORAGE_KEY = 'filament_heliostat_save_v1';

export function createDefaultSave() {
  return {
    version: 1,
    unlockedLevel: 1,
    completedLevels: {},
    bestScores: {},
    bestStars: {},
    totalEnergyUsed: 0,
    settings: {
      sound: true,
      animations: true,
      showTouchControls: false,
    },
  };
}

export class StorageManager {
  constructor(storageKey = STORAGE_KEY) {
    this.storageKey = storageKey;
    this.data = this.load();
  }

  isAvailable() {
    try {
      const testKey = '__fh_probe__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  load() {
    const defaults = createDefaultSave();
    if (!this.isAvailable()) return defaults;

    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;

      const unlocked = Math.min(6, Math.max(1, Number(parsed.unlockedLevel) || 1));
      return {
        version: 1,
        unlockedLevel: unlocked,
        completedLevels: parsed.completedLevels && typeof parsed.completedLevels === 'object' ? parsed.completedLevels : {},
        bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
        bestStars: parsed.bestStars && typeof parsed.bestStars === 'object' ? parsed.bestStars : {},
        totalEnergyUsed: Number(parsed.totalEnergyUsed) || 0,
        settings: {
          sound: parsed.settings?.sound !== false,
          animations: parsed.settings?.animations !== false,
          showTouchControls: Boolean(parsed.settings?.showTouchControls),
        },
      };
    } catch {
      return defaults;
    }
  }

  save() {
    if (!this.isAvailable()) return false;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  recordLevelCompletion({ levelId, score, stars, energyUsed }) {
    const id = Number(levelId);
    if (!id || id < 1 || id > 6) return this.data;

    this.data.completedLevels[id] = true;
    if (score > (Number(this.data.bestScores[id]) || 0)) {
      this.data.bestScores[id] = score;
    }
    if (stars > (Number(this.data.bestStars[id]) || 0)) {
      this.data.bestStars[id] = stars;
    }
    if (id < 6 && id + 1 > this.data.unlockedLevel) {
      this.data.unlockedLevel = id + 1;
    }
    this.data.totalEnergyUsed = (Number(this.data.totalEnergyUsed) || 0) + (Number(energyUsed) || 0);
    this.save();
    return this.data;
  }

  updateSettings(partial) {
    this.data.settings = {
      ...this.data.settings,
      ...partial,
    };
    this.save();
    return this.data.settings;
  }

  getTotalScore() {
    return Object.values(this.data.bestScores).reduce((sum, s) => sum + (Number(s) || 0), 0);
  }

  getTotalStars() {
    return Object.values(this.data.bestStars).reduce((sum, s) => sum + (Number(s) || 0), 0);
  }

  resetProgress() {
    const preservedSettings = { ...this.data.settings };
    this.data = createDefaultSave();
    this.data.settings = preservedSettings;
    this.save();
    return this.data;
  }
}
