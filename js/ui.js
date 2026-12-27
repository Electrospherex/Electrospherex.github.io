/**
 * Camada de UI (estilo claro comic/card):
 * - Seletor de animes em pílulas táteis
 * - Tabela de palpites com flip sequencial e ícones de status
 * - Autocomplete com fotos reais
 * - Banner de vitória, modais, confete e toast
 */
(function () {
  function createToast(message, type = 'success') {
    const existing = document.getElementById('app-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'app-toast';
    const colorClass =
      type === 'error'
        ? 'border-slate-900 bg-red-600 text-white'
        : type === 'info'
          ? 'btn-secondary'
          : 'btn-primary';

    toast.className = `toast-enter fixed bottom-6 left-1/2 z-50 flex items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-bold shadow-[0_4px_0_#0f172a] ${colorClass}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.25s ease';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 260);
    }, 2600);
  }

  /**
   * Confete leve em Canvas 2D ao acertar o personagem.
   */
  function launchConfetti(colors = ['#15803d', '#047857', '#f59e0b', '#0284c7', '#dc2626']) {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const pieces = Array.from({ length: 120 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.35,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      vx: (Math.random() - 0.5) * 4.5,
      vy: 2.8 + Math.random() * 4.5,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.22,
      life: 1,
    }));

    let frameId;
    let frames = 0;

    function tick() {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;

      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.angle += p.spin;
        if (frames > 95) p.life = Math.max(0, p.life - 0.02);

        if (p.y < canvas.height + 30 && p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }

      if (alive && frames < 180) {
        frameId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        cancelAnimationFrame(frameId);
      }
    }

    frameId = requestAnimationFrame(tick);
  }

  function renderAnimeSelector(container, animes, currentAnimeId, onSelect) {
    container.innerHTML = '';
    animes.forEach((anime) => {
      const isSelected = anime.id === currentAnimeId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isSelected
        ? 'tactile-pill-active flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold transition'
        : anime.available
          ? 'tactile-pill-idle flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold hover:border-slate-900 transition'
          : 'tactile-pill-idle flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold text-slate-600 cursor-not-allowed opacity-90';

      const dot = document.createElement('span');
      dot.className = 'h-2 w-2 rounded-full shrink-0';
      dot.style.backgroundColor = isSelected ? (anime.accentSecondary || '#facc15') : anime.accent;
      btn.appendChild(dot);

      const nameSpan = document.createElement('span');
      nameSpan.textContent = anime.name;
      btn.appendChild(nameSpan);

      if (!anime.available) {
        const tag = document.createElement('span');
        tag.className = 'rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500';
        tag.textContent = anime.badge || 'Em breve';
        btn.appendChild(tag);
        btn.title = `${anime.name} será adicionado em breve`;
        btn.addEventListener('click', () => {
          createToast(`${anime.name} chegará em breve!`, 'info');
        });
      } else {
        btn.addEventListener('click', () => onSelect(anime.id));
      }

      container.appendChild(btn);
    });
  }

  function renderBoardHeader(container, anime) {
    container.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'guess-grid-row mb-2 items-center px-0.5';

    const charHeader = document.createElement('div');
    charHeader.className = 'frosted-strip rounded-xl text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-700 py-1.5';
    charHeader.textContent = 'Personagem';
    row.appendChild(charHeader);

    anime.attributes.forEach((attr) => {
      const col = document.createElement('div');
      col.className = 'frosted-strip rounded-xl text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-700 py-1.5 px-1 leading-tight';
      col.textContent = attr.label;
      row.appendChild(col);
    });

    container.appendChild(row);
  }

  function buildGuessRow(result, anime, attemptNumber, animate) {
    const row = document.createElement('div');
    row.className = `guess-grid-row ${animate ? 'row-enter' : ''}`;

    // Coluna do personagem (foto + número + nome)
    const charCard = document.createElement('div');
    charCard.className = 'char-cell';

    const avatar = document.createElement('div');
    avatar.className = 'avatar-box h-12 w-12 text-xs';
    window.ImageService.mountAvatar(avatar, result.character, anime);
    charCard.appendChild(avatar);

    const meta = document.createElement('div');
    meta.className = 'min-w-0 flex-1 text-left';

    const num = document.createElement('div');
    num.className = 'font-mono-num text-[11px] font-bold text-slate-500 leading-none';
    num.textContent = `#${attemptNumber}`;
    meta.appendChild(num);

    const name = document.createElement('div');
    name.className = 'mt-0.5 text-xs font-extrabold text-slate-900 leading-tight line-clamp-2';
    name.textContent = result.character.name;
    name.title = result.character.name;
    meta.appendChild(name);

    charCard.appendChild(meta);
    row.appendChild(charCard);

    // Células de atributos
    result.cells.forEach((cell, idx) => {
      const el = document.createElement('div');
      el.className = `attr-cell status-${cell.status}${animate ? ' flip-animate' : ''}`;
      if (animate) {
        el.style.setProperty('--flip-delay', `${idx * 155}ms`);
      }

      const text = document.createElement('span');
      text.textContent = cell.display;
      el.appendChild(text);

      if (cell.status === 'correct') {
        const icon = document.createElement('span');
        icon.className = 'status-icon-sub';
        icon.innerHTML =
          '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.3 2.3 4.8-4.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        el.appendChild(icon);
      } else if (cell.direction === 'up' || cell.direction === 'down') {
        const badge = document.createElement('span');
        badge.className = 'dir-badge';
        const isUp = cell.direction === 'up';
        badge.textContent = isUp ? '↑ Posterior' : '↓ Anterior';
        badge.title = isUp
          ? 'O personagem secreto estreou em um arco posterior'
          : 'O personagem secreto estreou em um arco anterior';
        el.appendChild(badge);
      }

      row.appendChild(el);
    });

    return row;
  }

  function renderGuessesList(container, results, anime, animateNewestIndex = -1) {
    container.innerHTML = '';

    if (results.length === 0) {
      const empty = document.createElement('div');
      empty.className =
        'hero-card rounded-2xl px-6 py-8 text-center';
      empty.innerHTML = `
        <p class="font-display text-base font-extrabold text-slate-900">Faça seu primeiro palpite!</p>
        <p class="mt-1 text-sm text-slate-600">Digite o nome de um personagem de <span class="accent-text font-extrabold">${anime.name}</span> acima para revelar as pistas.</p>
      `;
      container.appendChild(empty);
      return;
    }

    // Exibe a tentativa mais recente no topo
    for (let i = results.length - 1; i >= 0; i--) {
      const animate = i === animateNewestIndex;
      const row = buildGuessRow(results[i], anime, i + 1, animate);
      container.appendChild(row);
    }
  }

  function renderAutocomplete(dropdown, matches, activeIndex, anime, onPick) {
    dropdown.innerHTML = '';
    if (matches.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'px-4 py-3 text-sm font-medium text-slate-500';
      empty.textContent = 'Nenhum personagem disponível encontrado.';
      dropdown.appendChild(empty);
      dropdown.classList.remove('hidden');
      return;
    }

    matches.forEach((char, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `autocomplete-item flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left transition hover:bg-emerald-50/80 ${
        idx === activeIndex ? 'is-active' : ''
      }`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', idx === activeIndex ? 'true' : 'false');

      const avatar = document.createElement('div');
      avatar.className = 'avatar-box h-10 w-10 text-xs';
      window.ImageService.mountAvatar(avatar, char, anime);
      item.appendChild(avatar);

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';

      const nameEl = document.createElement('div');
      nameEl.className = 'truncate text-sm font-bold text-slate-900';
      nameEl.textContent = char.name;
      info.appendChild(nameEl);

      item.appendChild(info);

      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        onPick(char);
      });

      dropdown.appendChild(item);
    });

    dropdown.classList.remove('hidden');
  }

  function renderStatsModal(container, stats, anime) {
    const winRate = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;
    const distEntries = Object.entries(stats.distribution || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
    const maxCount = distEntries.reduce((max, [, count]) => Math.max(max, count), 1);

    const barsHtml =
      distEntries.length === 0
        ? '<p class="text-xs text-slate-500 text-center py-4">Vença o desafio diário para registrar sua distribuição de tentativas.</p>'
        : distEntries
            .map(([tries, count]) => {
              const pct = Math.max(12, Math.round((count / maxCount) * 100));
              return `
                <div class="flex items-center gap-2.5 text-xs">
                  <span class="font-mono-num w-6 text-right font-bold text-slate-600">${tries}</span>
                  <div class="flex-1 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden h-6">
                    <div class="h-full rounded-lg flex items-center justify-end pr-2 font-mono-num font-bold text-white" style="width:${pct}%; background: var(--accent)">${count}</div>
                  </div>
                </div>
              `;
            })
            .join('');

    container.innerHTML = `
      <div class="grid grid-cols-4 gap-2 text-center">
        <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div class="font-mono-num text-2xl font-extrabold text-slate-900">${stats.played}</div>
          <div class="text-[11px] font-semibold text-slate-500">Jogos</div>
        </div>
        <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div class="accent-text font-mono-num text-2xl font-extrabold">${winRate}%</div>
          <div class="text-[11px] font-semibold text-slate-600">Vitórias</div>
        </div>
        <div class="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div class="font-mono-num text-2xl font-extrabold text-amber-700">${stats.currentStreak}</div>
          <div class="text-[11px] font-semibold text-amber-800">Sequência</div>
        </div>
        <div class="rounded-xl border border-sky-200 bg-sky-50 p-3">
          <div class="font-mono-num text-2xl font-extrabold text-sky-700">${stats.maxStreak}</div>
          <div class="text-[11px] font-semibold text-sky-800">Recorde</div>
        </div>
      </div>
      <div class="mt-5">
        <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">Distribuição de Tentativas (${anime.name})</h4>
        <div class="space-y-1.5">${barsHtml}</div>
      </div>
    `;
  }

  window.GameUI = {
    createToast,
    launchConfetti,
    renderAnimeSelector,
    renderBoardHeader,
    renderGuessesList,
    renderAutocomplete,
    renderStatsModal,
  };
})();
