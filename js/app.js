/**
 * Controlador principal da aplicação.
 * Coordena estado (anime atual, modo diário vs infinito), eventos de busca/autocomplete,
 * cronômetro regressivo até a meia-noite e modais.
 */
(function () {
  const state = {
    anime: null,
    mode: 'daily', // 'daily' | 'infinite'
    dateKey: window.GameEngine.getLocalDateKey(),
    secretChar: null,
    results: [],
    won: false,
    gaveUp: false,
    autocompleteMatches: [],
    activeIndex: 0,
  };

  const els = {};
  let countdownInterval = null;

  function cacheElements() {
    els.ambientBgImg = document.getElementById('ambient-bg-img');
    els.animeSelector = document.getElementById('anime-selector');
    els.animeTagline = document.getElementById('anime-tagline');
    els.animeSubtitle = document.getElementById('anime-subtitle');
    els.helpAnimeName = document.getElementById('help-anime-name');
    els.victoryBadge = document.getElementById('victory-badge');
    els.modeDailyBtn = document.getElementById('mode-daily-btn');
    els.modeInfiniteBtn = document.getElementById('mode-infinite-btn');
    els.streakCount = document.getElementById('header-streak');
    els.countdownDisplay = document.getElementById('countdown-display');
    els.attemptsBadge = document.getElementById('attempts-badge');
    els.infiniteControls = document.getElementById('infinite-controls');
    els.newInfiniteBtn = document.getElementById('new-infinite-btn');
    els.giveUpBtn = document.getElementById('give-up-btn');

    els.searchSection = document.getElementById('search-section');
    els.searchInput = document.getElementById('character-search');
    els.clearSearchBtn = document.getElementById('clear-search-btn');
    els.autocompleteDropdown = document.getElementById('autocomplete-dropdown');

    els.inlineResultCard = document.getElementById('inline-result-card');
    els.inlineResultAvatar = document.getElementById('inline-result-avatar');
    els.inlineResultTitle = document.getElementById('inline-result-title');
    els.inlineResultSub = document.getElementById('inline-result-sub');
    els.inlineShareBtn = document.getElementById('inline-share-btn');
    els.inlineNextBtn = document.getElementById('inline-next-btn');

    els.boardHeader = document.getElementById('board-header');
    els.guessesList = document.getElementById('guesses-list');

    // Modals
    els.victoryModal = document.getElementById('victory-modal');
    els.victoryAvatar = document.getElementById('victory-avatar');
    els.victoryName = document.getElementById('victory-name');
    els.victoryMeta = document.getElementById('victory-meta');
    els.victoryCountdownWrap = document.getElementById('victory-countdown-wrap');
    els.victoryCountdown = document.getElementById('victory-countdown');
    els.victoryShareBtn = document.getElementById('victory-share-btn');
    els.victoryInfiniteBtn = document.getElementById('victory-infinite-btn');
    els.closeVictoryBtn = document.getElementById('close-victory-btn');

    els.helpModal = document.getElementById('help-modal');
    els.openHelpBtn = document.getElementById('open-help-btn');
    els.closeHelpBtn = document.getElementById('close-help-btn');

    els.statsModal = document.getElementById('stats-modal');
    els.statsBody = document.getElementById('stats-modal-body');
    els.openStatsBtn = document.getElementById('open-stats-btn');
    els.closeStatsBtn = document.getElementById('close-stats-btn');
  }

  function applyAnimeTheme(anime) {
    const root = document.documentElement.style;
    const t = anime.theme || {};
    root.setProperty('--accent', t.accent || anime.accent || '#6d28d9');
    root.setProperty('--accent-hover', t.accentHover || t.accent || anime.accent || '#5b21b6');
    root.setProperty('--accent-gradient', t.accentGradient || t.accent || '#6d28d9');
    root.setProperty('--accent-gradient-hover', t.accentGradientHover || t.accentHover || '#5b21b6');
    root.setProperty('--accent-soft', t.accentSoft || '#f3e8ff');
    root.setProperty('--accent-soft-border', t.accentSoftBorder || '#a855f7');
    root.setProperty('--accent-text', t.accentText || '#4c1d95');

    root.setProperty('--accent-2', t.secondary || anime.accentSecondary || '#facc15');
    root.setProperty('--accent-2-hover', t.secondaryHover || '#eab308');
    root.setProperty('--accent-2-gradient', t.secondaryGradient || t.secondary || '#facc15');
    root.setProperty('--accent-2-soft', t.secondarySoft || '#fefce8');
    root.setProperty('--accent-2-border', t.secondaryBorder || '#eab308');
    root.setProperty('--accent-2-text', t.secondaryText || '#713f12');

    root.setProperty('--blend-gradient', t.blendGradient || 'linear-gradient(90deg, #6d28d9, #facc15)');
    root.setProperty('--blend-soft', t.blendSoft || 'linear-gradient(90deg, #f3e8ff, #fef9c3)');
    root.setProperty('--input-bg', t.inputBg || '#faf5ff');
    root.setProperty('--track-bg', t.trackBg || '#ede9fe');

    if (els.ambientBgImg) {
      if (anime.backgroundImage) {
        els.ambientBgImg.src = anime.backgroundImage;
        els.ambientBgImg.classList.remove('hidden');
      } else {
        els.ambientBgImg.src = '';
        els.ambientBgImg.classList.add('hidden');
      }
    }
    if (t.overlay) {
      root.setProperty('--bg-overlay', t.overlay);
    }

    document.title = `Geekdle — ${anime.name}`;
    if (els.animeTagline) {
      els.animeTagline.textContent = anime.tagline || '';
    }
    if (els.animeSubtitle) {
      els.animeSubtitle.textContent = anime.subtitle || '';
    }
    if (els.searchInput && anime.searchPlaceholder) {
      els.searchInput.placeholder = anime.searchPlaceholder;
    }
    if (els.helpAnimeName) {
      els.helpAnimeName.textContent = anime.name;
    }
    if (els.victoryBadge) {
      els.victoryBadge.textContent = anime.victoryBadge || '🎉 PARABÉNS!';
    }
  }

  function selectAnime(animeId) {
    const anime = window.AnimeCatalog.getById(animeId) || window.AnimeCatalog.getDefault();
    if (!anime) return;

    state.anime = anime;
    applyAnimeTheme(anime);

    window.GameUI.renderAnimeSelector(
      els.animeSelector,
      window.AnimeCatalog.getAll(),
      anime.id,
      selectAnime
    );
    window.GameUI.renderBoardHeader(els.boardHeader, anime);

    // Pré-carrega algumas imagens em segundo plano sem sobrecarregar a Jikan API
    window.ImageService.prefetchCharacters(anime.characters, 6);

    loadCurrentMode();
  }

  function loadCurrentMode() {
    state.dateKey = window.GameEngine.getLocalDateKey();
    state.gaveUp = false;
    hideAutocomplete();
    els.searchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');

    updateModeTabsUI();

    if (state.mode === 'daily') {
      state.secretChar = window.GameEngine.getDailyCharacter(state.anime, state.dateKey);
      const progress = window.GameEngine.getDailyProgress(state.anime.id, state.dateKey);
      state.won = progress.won;

      const byId = new Map(state.anime.characters.map((c) => [c.id, c]));
      state.results = progress.guesses
        .map((id) => byId.get(id))
        .filter(Boolean)
        .map((guessChar) => window.GameEngine.compareGuess(state.anime, guessChar, state.secretChar));

      els.infiniteControls.classList.add('hidden');
    } else {
      state.secretChar = window.GameEngine.getRandomCharacter(
        state.anime,
        state.secretChar?.id || null
      );
      state.results = [];
      state.won = false;
      els.infiniteControls.classList.remove('hidden');
      els.giveUpBtn.disabled = false;
    }

    refreshHeaderStats();
    window.GameUI.renderGuessesList(els.guessesList, state.results, state.anime, -1);
    updateEndStateUI();
  }

  function updateModeTabsUI() {
    const isDaily = state.mode === 'daily';
    els.modeDailyBtn.className = isDaily
      ? 'mode-tab-active flex-1 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition'
      : 'mode-tab-idle flex-1 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition';

    els.modeInfiniteBtn.className = !isDaily
      ? 'mode-tab-active flex-1 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition'
      : 'mode-tab-idle flex-1 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition';
  }

  function refreshHeaderStats() {
    const stats = window.GameEngine.getStats(state.anime.id);
    els.streakCount.textContent = String(stats.currentStreak || 0);
    els.attemptsBadge.textContent = `${state.results.length} ${
      state.results.length === 1 ? 'tentativa' : 'tentativas'
    }`;
  }

  function updateEndStateUI() {
    const finished = state.won || state.gaveUp;
    els.searchInput.disabled = finished;

    if (finished) {
      els.searchSection.classList.add('opacity-60', 'pointer-events-none');
      els.inlineResultCard.classList.remove('hidden');
      window.ImageService.mountAvatar(els.inlineResultAvatar, state.secretChar, state.anime);

      if (state.won) {
        els.inlineResultTitle.textContent = `Você acertou! Era ${state.secretChar.name}`;
        els.inlineResultSub.textContent = `Resolvido em ${state.results.length} ${
          state.results.length === 1 ? 'tentativa' : 'tentativas'
        } • ${state.mode === 'daily' ? 'Personagem do Dia' : 'Modo Infinito'}`;
      } else {
        els.inlineResultTitle.textContent = `Personagem revelado: ${state.secretChar.name}`;
        els.inlineResultSub.textContent = `Você fez ${state.results.length} ${
          state.results.length === 1 ? 'tentativa' : 'tentativas'
        } antes de revelar.`;
      }

      els.inlineNextBtn.textContent =
        state.mode === 'daily' ? 'Jogar Modo Infinito' : 'Próximo Personagem';
    } else {
      els.searchSection.classList.remove('opacity-60', 'pointer-events-none');
      els.inlineResultCard.classList.add('hidden');
    }
  }

  function getGuessedIds() {
    return new Set(state.results.map((r) => r.character.id));
  }

  function getFilteredCandidates(query) {
    const guessedIds = getGuessedIds();
    const norm = window.GameEngine.normalizeText(query);

    return state.anime.characters.filter((char) => {
      if (guessedIds.has(char.id)) return false;
      if (!norm) return true;
      const inName = window.GameEngine.normalizeText(char.name).includes(norm);
      const inAliases = (char.aliases || []).some((a) =>
        window.GameEngine.normalizeText(a).includes(norm)
      );
      return inName || inAliases;
    });
  }

  function updateAutocomplete() {
    if (state.won || state.gaveUp) return;
    const query = els.searchInput.value;
    els.clearSearchBtn.classList.toggle('hidden', query.length === 0);

    const matches = getFilteredCandidates(query);
    state.autocompleteMatches = matches;
    state.activeIndex = 0;

    window.GameUI.renderAutocomplete(
      els.autocompleteDropdown,
      matches,
      state.activeIndex,
      state.anime,
      submitGuess
    );
  }

  function hideAutocomplete() {
    els.autocompleteDropdown.classList.add('hidden');
  }

  function submitGuess(character) {
    if (!character || state.won || state.gaveUp) return;
    const guessedIds = getGuessedIds();
    if (guessedIds.has(character.id)) {
      window.GameUI.createToast('Você já tentou este personagem!', 'info');
      return;
    }

    hideAutocomplete();
    els.searchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');

    const result = window.GameEngine.compareGuess(state.anime, character, state.secretChar);
    state.results.push(result);
    const newestIndex = state.results.length - 1;

    if (result.isCorrect) {
      state.won = true;
    }

    if (state.mode === 'daily') {
      window.GameEngine.recordDailyGuess(
        state.anime.id,
        state.dateKey,
        character.id,
        result.isCorrect
      );
    }

    refreshHeaderStats();
    window.GameUI.renderGuessesList(els.guessesList, state.results, state.anime, newestIndex);

    if (result.isCorrect) {
      const flipDurationMs = state.anime.attributes.length * 165 + 420;
      els.searchInput.disabled = true;
      setTimeout(() => {
        updateEndStateUI();
        window.GameUI.launchConfetti([state.anime.accent, state.anime.accentSecondary, '#22c55e', '#38bdf8']);
        openVictoryModal();
      }, flipDurationMs);
    }
  }

  function openVictoryModal() {
    window.ImageService.mountAvatar(els.victoryAvatar, state.secretChar, state.anime);
    els.victoryName.textContent = state.secretChar.name;
    const summaryParts = [
      `Acertou em ${state.results.length} ${state.results.length === 1 ? 'tentativa' : 'tentativas'}`,
    ];
    if (state.secretChar.debutArc?.label) {
      summaryParts.push(state.secretChar.debutArc.label);
    }
    els.victoryMeta.textContent = summaryParts.join(' • ');

    els.victoryCountdownWrap.classList.toggle('hidden', state.mode !== 'daily');
    els.victoryInfiniteBtn.textContent =
      state.mode === 'daily' ? 'Jogar Modo Infinito' : 'Próximo Personagem';

    els.victoryModal.classList.remove('hidden');
  }

  function closeVictoryModal() {
    els.victoryModal.classList.add('hidden');
  }

  async function shareResult() {
    const text = window.GameEngine.buildShareText(
      state.anime,
      state.mode,
      state.dateKey,
      state.results,
      state.won
    );

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      window.GameUI.createToast('Resultado copiado para a área de transferência!', 'success');
    } catch {
      window.GameUI.createToast('Não foi possível copiar automaticamente.', 'error');
    }
  }

  function startCountdown() {
    const tick = () => {
      const currentKey = window.GameEngine.getLocalDateKey();
      if (state.mode === 'daily' && currentKey !== state.dateKey) {
        loadCurrentMode();
        window.GameUI.createToast('Novo Personagem do Dia disponível!', 'info');
      }
      const { formatted } = window.GameEngine.getTimeUntilMidnight();
      if (els.countdownDisplay) els.countdownDisplay.textContent = formatted;
      if (els.victoryCountdown) els.victoryCountdown.textContent = formatted;
    };

    tick();
    if (countdownInterval) clearInterval(countdownInterval);
    countdownInterval = setInterval(tick, 1000);
  }

  function bindEvents() {
    els.modeDailyBtn.addEventListener('click', () => {
      if (state.mode === 'daily') return;
      state.mode = 'daily';
      loadCurrentMode();
    });

    els.modeInfiniteBtn.addEventListener('click', () => {
      if (state.mode === 'infinite') return;
      state.mode = 'infinite';
      loadCurrentMode();
    });

    els.newInfiniteBtn.addEventListener('click', () => {
      state.mode = 'infinite';
      loadCurrentMode();
      window.GameUI.createToast('Novo personagem sorteado!', 'info');
    });

    els.giveUpBtn.addEventListener('click', () => {
      if (state.mode !== 'infinite' || state.won || state.gaveUp) return;
      state.gaveUp = true;
      els.giveUpBtn.disabled = true;
      updateEndStateUI();
      window.GameUI.createToast(`Era ${state.secretChar.name}!`, 'info');
    });

    // Search & Autocomplete
    els.searchInput.addEventListener('input', updateAutocomplete);
    els.searchInput.addEventListener('focus', updateAutocomplete);

    els.clearSearchBtn.addEventListener('click', () => {
      els.searchInput.value = '';
      els.clearSearchBtn.classList.add('hidden');
      els.searchInput.focus();
      updateAutocomplete();
    });

    els.searchInput.addEventListener('keydown', (e) => {
      if (els.autocompleteDropdown.classList.contains('hidden')) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          updateAutocomplete();
        }
        return;
      }

      const total = state.autocompleteMatches.length;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (total > 0) {
          state.activeIndex = (state.activeIndex + 1) % total;
          window.GameUI.renderAutocomplete(
            els.autocompleteDropdown,
            state.autocompleteMatches,
            state.activeIndex,
            state.anime,
            submitGuess
          );
          scrollActiveAutocompleteIntoView();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (total > 0) {
          state.activeIndex = (state.activeIndex - 1 + total) % total;
          window.GameUI.renderAutocomplete(
            els.autocompleteDropdown,
            state.autocompleteMatches,
            state.activeIndex,
            state.anime,
            submitGuess
          );
          scrollActiveAutocompleteIntoView();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (total > 0) {
          submitGuess(state.autocompleteMatches[state.activeIndex]);
        }
      } else if (e.key === 'Escape') {
        hideAutocomplete();
      }
    });

    document.addEventListener('click', (e) => {
      if (!els.searchSection.contains(e.target)) {
        hideAutocomplete();
      }
    });

    // Share & Next buttons
    els.inlineShareBtn.addEventListener('click', shareResult);
    els.victoryShareBtn.addEventListener('click', shareResult);

    const goInfiniteOrNext = () => {
      closeVictoryModal();
      state.mode = 'infinite';
      loadCurrentMode();
    };
    els.inlineNextBtn.addEventListener('click', goInfiniteOrNext);
    els.victoryInfiniteBtn.addEventListener('click', goInfiniteOrNext);

    // Modals
    els.closeVictoryBtn.addEventListener('click', closeVictoryModal);
    els.victoryModal.addEventListener('click', (e) => {
      if (e.target === els.victoryModal) closeVictoryModal();
    });

    els.openHelpBtn.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
    els.closeHelpBtn.addEventListener('click', () => els.helpModal.classList.add('hidden'));
    els.helpModal.addEventListener('click', (e) => {
      if (e.target === els.helpModal) els.helpModal.classList.add('hidden');
    });

    els.openStatsBtn.addEventListener('click', () => {
      const stats = window.GameEngine.getStats(state.anime.id);
      window.GameUI.renderStatsModal(els.statsBody, stats, state.anime);
      els.statsModal.classList.remove('hidden');
    });
    els.closeStatsBtn.addEventListener('click', () => els.statsModal.classList.add('hidden'));
    els.statsModal.addEventListener('click', (e) => {
      if (e.target === els.statsModal) els.statsModal.classList.add('hidden');
    });
  }

  function scrollActiveAutocompleteIntoView() {
    const active = els.autocompleteDropdown.querySelector('.autocomplete-item.is-active');
    if (active) {
      active.scrollIntoView({ block: 'nearest' });
    }
  }

  function init() {
    cacheElements();
    bindEvents();
    selectAnime('hxh');
    startCountdown();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
