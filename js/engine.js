/**
 * Motor do jogo (100% client-side):
 * - Seed determinística diária (YYYY-MM-DD + animeId)
 * - Comparação de atributos (string, array, boolean, order)
 * - Persistência em localStorage por anime e por data + estatísticas/streak
 * - Geração de texto compartilhável em emojis sem spoiler
 */
(function () {
  const STORAGE_KEY = 'animedle_save_v1';

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getPreviousDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - 1);
    return getLocalDateKey(dt);
  }

  /**
   * Hash determinístico FNV-1a 32-bit para converter string em número inteiro positivo.
   */
  function hashSeed(str) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  function getDailyCharacter(anime, dateKey = getLocalDateKey()) {
    const list = anime.characters || [];
    if (list.length === 0) return null;
    const seed = hashSeed(`${anime.id}::${dateKey}::animedle-v1`);
    const index = seed % list.length;
    return list[index];
  }

  function getRandomCharacter(anime, excludeId = null) {
    const list = anime.characters || [];
    if (list.length === 0) return null;
    const pool = list.length > 1 && excludeId ? list.filter((c) => c.id !== excludeId) : list;
    const index = Math.floor(Math.random() * pool.length);
    return pool[index];
  }

  function normalizeText(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function compareAttribute(attr, guessVal, secretVal) {
    switch (attr.type) {
      case 'boolean': {
        const match = Boolean(guessVal) === Boolean(secretVal);
        return {
          key: attr.key,
          label: attr.label,
          type: attr.type,
          display: guessVal ? 'Sim' : 'Não',
          status: match ? 'correct' : 'wrong',
          direction: null,
        };
      }

      case 'order': {
        const gOrder = guessVal?.order ?? 0;
        const sOrder = secretVal?.order ?? 0;
        const display = guessVal?.label ?? String(guessVal ?? '-');
        if (gOrder === sOrder) {
          return {
            key: attr.key,
            label: attr.label,
            type: attr.type,
            display,
            status: 'correct',
            direction: null,
          };
        }
        // Se o personagem secreto é posterior (order maior), seta ↑; se anterior (order menor), seta ↓
        return {
          key: attr.key,
          label: attr.label,
          type: attr.type,
          display,
          status: 'wrong',
          direction: gOrder < sOrder ? 'up' : 'down',
        };
      }

      case 'array': {
        const gArr = Array.isArray(guessVal) ? guessVal : [guessVal].filter(Boolean);
        const sArr = Array.isArray(secretVal) ? secretVal : [secretVal].filter(Boolean);
        const gSet = new Set(gArr.map(normalizeText));
        const sSet = new Set(sArr.map(normalizeText));

        let hits = 0;
        gSet.forEach((v) => {
          if (sSet.has(v)) hits++;
        });

        let status = 'wrong';
        if (hits === gSet.size && gSet.size === sSet.size && hits > 0) {
          status = 'correct';
        } else if (hits > 0) {
          status = 'partial';
        }

        return {
          key: attr.key,
          label: attr.label,
          type: attr.type,
          display: gArr.join(', '),
          status,
          direction: null,
        };
      }

      case 'string':
      default: {
        const match = normalizeText(guessVal) === normalizeText(secretVal);
        return {
          key: attr.key,
          label: attr.label,
          type: attr.type,
          display: String(guessVal ?? '-'),
          status: match ? 'correct' : 'wrong',
          direction: null,
        };
      }
    }
  }

  function compareGuess(anime, guessChar, secretChar) {
    const cells = anime.attributes.map((attr) =>
      compareAttribute(attr, guessChar[attr.key], secretChar[attr.key])
    );
    const isCorrect = guessChar.id === secretChar.id;
    return {
      character: guessChar,
      isCorrect,
      cells,
    };
  }

  // --- Persistência ---

  function loadAllSaves() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeAllSaves(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignora erro de quota
    }
  }

  function getAnimeStore(animeId) {
    const all = loadAllSaves();
    if (!all[animeId]) {
      all[animeId] = {
        daily: {},
        stats: {
          played: 0,
          won: 0,
          currentStreak: 0,
          maxStreak: 0,
          lastWinDate: null,
          distribution: {},
        },
      };
    }
    return { all, store: all[animeId] };
  }

  function getDailyProgress(animeId, dateKey = getLocalDateKey()) {
    const { store } = getAnimeStore(animeId);
    const day = store.daily[dateKey] || { guesses: [], won: false };
    return {
      guesses: Array.isArray(day.guesses) ? [...day.guesses] : [],
      won: Boolean(day.won),
      stats: { ...store.stats },
    };
  }

  function recordDailyGuess(animeId, dateKey, charId, isWin) {
    const { all, store } = getAnimeStore(animeId);
    if (!store.daily[dateKey]) {
      store.daily[dateKey] = { guesses: [], won: false };
    }
    const day = store.daily[dateKey];
    if (!day.guesses.includes(charId)) {
      day.guesses.push(charId);
    }

    if (isWin && !day.won) {
      day.won = true;
      store.stats.played += 1;
      store.stats.won += 1;

      const prevDate = getPreviousDateKey(dateKey);
      if (store.stats.lastWinDate === prevDate) {
        store.stats.currentStreak += 1;
      } else if (store.stats.lastWinDate !== dateKey) {
        store.stats.currentStreak = 1;
      }
      store.stats.maxStreak = Math.max(store.stats.maxStreak, store.stats.currentStreak);
      store.stats.lastWinDate = dateKey;

      const attempts = day.guesses.length;
      store.stats.distribution[attempts] = (store.stats.distribution[attempts] || 0) + 1;
    }

    // Limpeza leve: mantém apenas os últimos 30 dias no histórico diário
    const keys = Object.keys(store.daily).sort();
    if (keys.length > 30) {
      keys.slice(0, keys.length - 30).forEach((k) => delete store.daily[k]);
    }

    writeAllSaves(all);
    return {
      guesses: [...day.guesses],
      won: day.won,
      stats: { ...store.stats },
    };
  }

  function getStats(animeId) {
    const { store } = getAnimeStore(animeId);
    return { ...store.stats };
  }

  // --- Utilidades ---

  function getTimeUntilMidnight() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const diff = Math.max(0, Math.floor((midnight - now) / 1000));
    const hours = Math.floor(diff / 3600);
    const minutes = Math.floor((diff % 3600) / 60);
    const seconds = diff % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return {
      totalSeconds: diff,
      formatted: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    };
  }

  function buildShareText(anime, mode, dateKey, results, won) {
    const modeLabel = mode === 'daily' ? `Diário (${dateKey})` : 'Modo Infinito';
    const header = `🎯 Geekdle — ${anime.name} | ${modeLabel}`;
    const summary = won
      ? `Acertei em ${results.length} ${results.length === 1 ? 'tentativa' : 'tentativas'}!`
      : `Tentativas: ${results.length}`;

    const rows = results.map((res) =>
      res.cells
        .map((cell) => {
          if (cell.status === 'correct') return '🟩';
          if (cell.status === 'partial') return '🟨';
          if (cell.direction === 'up') return '⬆️';
          if (cell.direction === 'down') return '⬇️';
          return '🟥';
        })
        .join('')
    );

    return `${header}\n${summary}\n\n${rows.join('\n')}`;
  }

  window.GameEngine = {
    getLocalDateKey,
    getDailyCharacter,
    getRandomCharacter,
    normalizeText,
    compareAttribute,
    compareGuess,
    getDailyProgress,
    recordDailyGuess,
    getStats,
    getTimeUntilMidnight,
    buildShareText,
  };
})();
