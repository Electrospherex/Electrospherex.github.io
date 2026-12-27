/**
 * Registro central de animes.
 * Permite adicionar novos animes (Naruto, Attack on Titan, Jujutsu Kaisen, etc.)
 * simplesmente criando seu arquivo em js/data/<id>.js e listando-o aqui.
 */
(function () {
  const UPCOMING = [
    {
      id: 'jjk',
      name: 'Jujutsu Kaisen',
      shortName: 'JJK',
      tagline: 'Graus, técnicas amaldiçoadas e Expansão de Domínio',
      accent: '#8b5cf6',
      accentSecondary: '#ec4899',
      badge: 'Em breve',
      available: false,
    },
  ];

  window.AnimeCatalog = {
    getAll() {
      const registered = Object.values(window.ANIME_REGISTRY || {});
      const registeredIds = new Set(registered.map((a) => a.id));
      const placeholders = UPCOMING.filter((a) => !registeredIds.has(a.id));
      return [...registered, ...placeholders];
    },
    getById(id) {
      return (window.ANIME_REGISTRY && window.ANIME_REGISTRY[id]) || null;
    },
    getDefault() {
      const registered = Object.values(window.ANIME_REGISTRY || {});
      return registered[0] || null;
    },
  };
})();
