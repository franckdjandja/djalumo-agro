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
