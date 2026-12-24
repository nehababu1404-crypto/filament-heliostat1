/**
 * UI & Screen Navigation Controller for Filament Heliostat.
 */

const DEFAULT_LEVEL_PREVIEWS = [
  { id: 1, name: 'Frost Ignition', difficulty: 'Easy', gridSize: 6, valves: 1, targets: '9' },
  { id: 2, name: 'Valve Network', difficulty: 'Easy-Med', gridSize: 7, valves: 2, targets: '8 & 10' },
  { id: 3, name: 'Fractured Ice', difficulty: 'Medium', gridSize: 8, valves: 3, targets: '12' },
  { id: 4, name: 'Electromagnetic Lockdown', difficulty: 'Med-Hard', gridSize: 9, valves: 4, targets: '16' },
  { id: 5, name: 'The Planimeter Maze', difficulty: 'Hard', gridSize: 10, valves: 5, targets: '20 & 12' },
  { id: 6, name: 'Heliostat Core', difficulty: 'Expert', gridSize: 12, valves: 6, targets: '24 & 16' },
];

export class UIManager {
  constructor() {
    this.screens = {
      menu: document.getElementById('screen-menu'),
      levels: document.getElementById('screen-levels'),
      help: document.getElementById('screen-help'),
      settings: document.getElementById('screen-settings'),
      credits: document.getElementById('screen-credits'),
      game: document.getElementById('screen-game'),
    };
    this.toastTimer = null;
    this.handlers = {};
    this.spawnFrostParticles();
    this.bindNavigation();
  }

  on(event, handler) {
    this.handlers[event] = handler;
  }

  emit(event, payload) {
    if (typeof this.handlers[event] === 'function') {
      this.handlers[event](payload);
    }
  }

  spawnFrostParticles() {
    const container = document.getElementById('frost-particles');
    if (!container || container.childElementCount > 0) return;
    const count = 26;
    for (let i = 0; i < count; i++) {
      const mote = document.createElement('span');
      mote.className = 'frost-mote';
      const size = 2 + Math.random() * 4;
      mote.style.width = `${size}px`;
      mote.style.height = `${size}px`;
      mote.style.left = `${Math.random() * 100}%`;
      mote.style.animationDuration = `${10 + Math.random() * 16}s`;
      mote.style.animationDelay = `${-Math.random() * 20}s`;
      container.appendChild(mote);
    }
  }

  bindNavigation() {
    const bindClick = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    bindClick('btn-start-game', () => this.emit('startGame'));
    bindClick('btn-open-levels', () => this.emit('openLevels'));
    bindClick('btn-open-help', () => this.showScreen('help'));
    bindClick('btn-open-settings', () => this.showScreen('settings'));
    bindClick('btn-open-credits', () => this.showScreen('credits'));
    bindClick('btn-main-menu', () => this.emit('mainMenu'));

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => this.showScreen(btn.dataset.nav));
    });
  }

  showScreen(name) {
    Object.entries(this.screens).forEach(([key, el]) => {
      if (!el) return;
      el.classList.toggle('active', key === name);
    });
    this.emit('screenChange', name);
  }

  renderLevelGrid(progress = null, levelList = DEFAULT_LEVEL_PREVIEWS) {
    const grid = document.getElementById('level-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const unlockedMax = progress?.unlockedLevel ?? 1;
    const completed = progress?.completedLevels ?? {};
    const starsMap = progress?.bestStars ?? {};
    const scoresMap = progress?.bestScores ?? {};

    levelList.forEach((lvl) => {
      const isUnlocked = lvl.id <= unlockedMax;
      const isDone = Boolean(completed[lvl.id]);
      const stars = starsMap[lvl.id] || 0;
      const bestScore = scoresMap[lvl.id] || 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-card${isUnlocked ? '' : ' locked'}${isDone ? ' completed' : ''}`;
      card.disabled = !isUnlocked;

      const targetsText = Array.isArray(lvl.targets)
        ? lvl.targets.map((t) => t.targetArea).join(' & ')
        : lvl.targets;
      const valveCount = Array.isArray(lvl.valves) ? lvl.valves.length : lvl.valves;

      const starHtml = [1, 2, 3]
        .map((n) => `<span class="${n <= stars ? 'star-filled' : 'star-empty'}">★</span>`)
        .join('');

      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">LEVEL 0${lvl.id}</span>
          <span class="level-diff">${lvl.difficulty}</span>
        </div>
        <div class="level-name">${lvl.name}</div>
        <div class="level-meta">${lvl.gridSize}×${lvl.gridSize} Grid • Target ${targetsText} • ${valveCount} Valve${valveCount > 1 ? 's' : ''}</div>
        <div class="level-card-bottom">
          <span class="level-stars" aria-label="${stars} out of 3 stars">${starHtml}</span>
          <span class="level-status">${isDone ? `BEST ${bestScore}` : isUnlocked ? 'READY' : 'LOCKED'}</span>
        </div>
      `;

      if (isUnlocked) {
        card.addEventListener('click', () => this.emit('selectLevel', lvl.id));
      }
      grid.appendChild(card);
    });

    const summaryEl = document.getElementById('menu-progress-summary');
    const starsEl = document.getElementById('menu-stars-summary');
    if (summaryEl) {
      summaryEl.textContent = `${Object.keys(completed).length} / 6 Vaults Stabilized`;
    }
    if (starsEl) {
      const totalStars = Object.values(starsMap).reduce((sum, s) => sum + (Number(s) || 0), 0);
      starsEl.textContent = `${totalStars} / 18 Stars`;
    }
  }

  showToast(message, tone = 'info', duration = 2200) {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    el.textContent = message;
    el.className = `toast-banner visible ${tone}`;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      el.classList.remove('visible');
    }, duration);
  }
}
