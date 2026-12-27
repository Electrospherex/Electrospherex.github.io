/**
 * Serviço de imagens de personagens via Jikan API v4 com:
 * - Cache persistente em localStorage (TTL 30 dias)
 * - Fila com rate-limit amigável (~380ms) para evitar HTTP 429
 * - Fallback elegante com iniciais e paleta temática do anime
 */
(function () {
  const CACHE_KEY = 'animedle_jikan_img_cache_v1';
  const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const MIN_INTERVAL_MS = 380;

  let cache = loadCache();
  const inFlight = new Map();
  const queue = [];
  let isProcessing = false;
  let lastRequestAt = 0;

  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignora erro de quota do localStorage
    }
  }

  function getCachedUrl(charId) {
    const entry = cache[charId];
    if (!entry) return undefined;
    if (Date.now() - entry.ts > CACHE_TTL_MS) {
      delete cache[charId];
      return undefined;
    }
    return entry.url; // string (URL) ou null (falha anterior)
  }

  function setCachedUrl(charId, url) {
    cache[charId] = { url: url || null, ts: Date.now() };
    saveCache();
  }

  function extractImageUrl(item) {
    return (
      item?.images?.webp?.image_url ||
      item?.images?.jpg?.image_url ||
      null
    );
  }

  async function fetchFromJikan(character) {
    const query = encodeURIComponent(character.jikanQuery || character.name);
    const searchUrl = `https://api.jikan.moe/v4/characters?q=${query}&limit=5`;

    try {
      const res = await fetch(searchUrl);
      if (res.status === 429) {
        // Rate limit: aguarda e tenta 1 vez mais
        await delay(1100);
        const retry = await fetch(searchUrl);
        if (!retry.ok) return null;
        const retryJson = await retry.json();
        return pickBestMatch(retryJson?.data || [], character);
      }
      if (!res.ok) return null;
      const json = await res.json();
      const matched = pickBestMatch(json?.data || [], character);
      if (matched) return matched;

      // Fallback direto por malId caso a busca textual não retorne o personagem exato
      if (character.malId) {
        await delay(MIN_INTERVAL_MS);
        const byIdRes = await fetch(`https://api.jikan.moe/v4/characters/${character.malId}`);
        if (byIdRes.ok) {
          const byIdJson = await byIdRes.json();
          return extractImageUrl(byIdJson?.data);
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  function pickBestMatch(list, character) {
    if (!Array.isArray(list) || list.length === 0) return null;
    if (character.malId) {
      const exactId = list.find((item) => item.mal_id === character.malId);
      if (exactId) return extractImageUrl(exactId);
    }
    const targetName = character.name.toLowerCase();
    const exactName = list.find((item) => (item.name || '').toLowerCase() === targetName);
    if (exactName) return extractImageUrl(exactName);
    return extractImageUrl(list[0]);
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function processQueue() {
    if (isProcessing) return;
    isProcessing = true;

    while (queue.length > 0) {
      const job = queue.shift();
      const elapsed = Date.now() - lastRequestAt;
      if (elapsed < MIN_INTERVAL_MS) {
        await delay(MIN_INTERVAL_MS - elapsed);
      }
      lastRequestAt = Date.now();

      const url = await fetchFromJikan(job.character);
      if (url) {
        setCachedUrl(job.character.id, url);
      }
      job.resolve(url);
    }

    isProcessing = false;
  }

  function getCharacterImage(character) {
    if (!character) return Promise.resolve(null);

    const cached = getCachedUrl(character.id);
    if (cached !== undefined && cached !== null) {
      return Promise.resolve(cached);
    }

    if (inFlight.has(character.id)) {
      return inFlight.get(character.id);
    }

    const promise = new Promise((resolve) => {
      queue.push({ character, resolve });
      processQueue();
    }).finally(() => {
      inFlight.delete(character.id);
    });

    inFlight.set(character.id, promise);
    return promise;
  }

  function getInitials(name) {
    const parts = (name || '?').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /**
   * Preenche um elemento container de avatar com fallback estilizado
   * e injeta a imagem da Jikan API assim que estiver disponível.
   */
  function mountAvatar(container, character, anime) {
    if (!container || !character) return;
    const accent = anime?.accent || '#10b981';
    const accent2 = anime?.accentSecondary || '#f59e0b';
    const initials = getInitials(character.name);

    container.innerHTML = '';
    container.style.background = `linear-gradient(135deg, ${accent}33, ${accent2}26)`;
    container.style.borderColor = `${accent}55`;

    const fallbackSpan = document.createElement('span');
    fallbackSpan.className = 'avatar-initials';
    fallbackSpan.textContent = initials;
    container.appendChild(fallbackSpan);

    const applyImage = (url, allowRemoteFallback = false) => {
      if (!url) return;
      const img = document.createElement('img');
      img.alt = character.name;
      img.loading = 'eager';
      img.decoding = 'async';
      img.className = 'avatar-img opacity-0 transition-opacity duration-200';
      const showImg = () => {
        img.classList.remove('opacity-0');
        fallbackSpan.classList.add('opacity-0');
      };
      img.onload = showImg;
      img.onerror = () => {
        img.remove();
        if (allowRemoteFallback) {
          getCharacterImage(character).then((remoteUrl) => applyImage(remoteUrl, false));
        }
      };
      img.src = url;
      container.appendChild(img);
      if (img.complete && img.naturalWidth > 0) {
        showImg();
      }
    };

    if (character.image) {
      applyImage(character.image, true);
      return;
    }

    const cached = getCachedUrl(character.id);
    if (cached) {
      applyImage(cached, false);
    } else {
      getCharacterImage(character).then((remoteUrl) => applyImage(remoteUrl, false));
    }
  }

  /**
   * Pré-carrega gradualmente alguns personagens em segundo plano para deixar o autocomplete instantâneo.
   */
  function prefetchCharacters(characters, limit = 8) {
    if (!Array.isArray(characters)) return;
    const uncached = characters
      .filter((c) => !c.image && !getCachedUrl(c.id))
      .slice(0, limit);
    uncached.forEach((c) => {
      getCharacterImage(c);
    });
  }

  window.ImageService = {
    getCharacterImage,
    getCachedUrl,
    getInitials,
    mountAvatar,
    prefetchCharacters,
  };
})();
