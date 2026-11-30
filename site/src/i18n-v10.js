/* ---------- v10 wording: the latest articles on the home page, the LinkedIn follow buttons and the news feeds ---------- */
(function () {
  const add = (lang, o) => { Object.assign(I18N[lang].insights, o.insights); Object.assign(I18N[lang].footer, o.footer); };
  add('en', {
    insights: {
      homeH: 'Latest from Djalumo Agro',
      homeLead: 'One publication a day on our LinkedIn page, kept here as dated and sourced articles: Season Planner figures, the field record from Foumbot and the week in African agriculture.',
      follow: 'Follow on LinkedIn',
      feedTitle: 'Djalumo Agro · Insights',
      feedDesc: 'Dated, sourced analyses of agricultural investment in Africa, from the Season Planner and the field in Foumbot, Cameroon.'
    },
    footer: { follow: 'Follow on LinkedIn' }
  });
  add('fr', {
    insights: {
      homeH: 'Les dernières publications',
      homeLead: 'Une publication par jour sur notre page LinkedIn, gardée ici en article daté et sourcé : chiffres du Planificateur de saison, relevé terrain de Foumbot et l’essentiel de la semaine agricole en Afrique.',
      follow: 'Suivre sur LinkedIn',
      feedTitle: 'Djalumo Agro · Actualités et analyses',
      feedDesc: 'Analyses datées et sourcées de l’investissement agricole en Afrique, issues du Planificateur de saison et du terrain à Foumbot, au Cameroun.'
    },
    footer: { follow: 'Suivre sur LinkedIn' }
  });
})();

/* ---------- Audience measurement: Vercel Web Analytics, without cookies, announced in the privacy policy ---------- */
(function () {
  const set = (lang, updated, title, text) => {
    const P = I18N[lang].privacy;
    I18N[lang].privacy = Object.assign({}, P, { updated, body: P.body.map((b) => (b[0] === title ? [title, text] : b)) });
  };
  set('en', 'Last updated 30 November 2026', 'Cookies and analytics',
    'This site sets no tracking cookies. Visits are counted with Vercel Web Analytics, which uses no cookie and stores no personal data: it records the page viewed, the referring site, the country and the type of device, as anonymous totals, so that we know which pages are read and where readers come from. Your language choice may be remembered in your own browser.');
  set('fr', 'Dernière mise à jour le 30 novembre 2026', 'Cookies et mesure d’audience',
    'Ce site ne dépose aucun cookie de suivi. Les visites sont comptées avec Vercel Web Analytics, qui n’utilise aucun cookie et ne conserve aucune donnée personnelle : il enregistre la page vue, le site d’origine, le pays et le type d’appareil, en totaux anonymes, pour savoir quelles pages sont lues et d’où viennent les lecteurs. Votre choix de langue peut être mémorisé dans votre propre navigateur.');
})();

