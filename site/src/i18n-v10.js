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


/* ---------- Home page v10: a promise for those who commit capital, the proof under it, six menu entries ---------- */
(function () {
  const set = (lang, o) => {
    const T = I18N[lang];
    T.hero = o.hero;
    Object.assign(T.nav, o.nav);
    Object.assign(T.world, o.world);
    Object.assign(T.home, o.home);
    Object.assign(T.planner, o.planner);
    T.tiers = o.tiers;
    T.seo.home = o.seoHome;
  };
  set('en', {
    hero: {
      eyebrow: 'Agricultural decision intelligence for Africa',
      h1: 'Cost the season before you commit the capital.',
      lead: 'Djalumo Agro turns a capital, a crop, a site and a start date into a costed Season Plan: the budget line by line, the water, the risks and four outcomes, from a good harvest to a failure. Built on public data and on a pilot recorded in Foumbot, Cameroon, losses included.',
      demo: 'Watch the two-minute demo',
      proof: [['4', 'pilot phases recorded in Foumbot, 2024 to 2025, losses included'], ['12', 'crops costed per hectare, from tomato to cocoa'], ['6', 'currencies, from the CFA franc to the naira'], ['EN · FR', 'every plan, page and report in both languages']]
    },
    nav: { platform: 'How it works', cta: 'Contact' },
    world: {
      secH: 'From Foumbot to the markets that pay for the harvest.',
      secLead: 'Foumbot feeds Douala and Yaoundé by road, and the ports of Douala and Kribi open Central Africa and the world. Every Season Plan is drawn with the destination of the harvest in mind.'
    },
    home: {
      cH: 'A project to cost, a portfolio to plan, a programme to equip?',
      cLead: 'Written quotes for financial models, bankable plans and project monitoring in West Cameroon; pilot participation in Foumbot from March 2027; data partnerships and investment.',
      quote: 'Request a written quote', planBtn: 'Plan a season'
    },
    planner: {
      vMargin: (p, u, m, d, roi) => 'At ' + p + ' per ' + u + ', an average harvest leaves a margin of ' + m + ' over ' + d + ', ' + roi + ' on the costs.',
      vRange: (lo, hi, w) => 'Across the four outcomes, the margin runs from ' + lo + ' if the crop fails to ' + hi + ' with a good harvest; weighted by their likelihood, ' + w + '.'
    },
    tiers: [
      { n: 'Pilot plot', r: 'Up to 10,000 USD', d: 'One crop on one site, costed before planting: the area the capital can carry, the itinerary, the water and the margin in four outcomes. The way to test a crop or a site before scaling it.', w: 'Diaspora investor, family farm, new agripreneur' },
      { n: 'Commercial farm', r: '10,000 to 100,000 USD', d: 'Several crops and staggered plantings, irrigation and equipment sized, packaging and logistics options, a labour plan.', w: 'Commercial farm, cooperative, diaspora investor' },
      { n: 'Agricultural project', r: '100,000 to 1,000,000 USD', d: 'Several sites and crops, equipment and season working capital costed apart, and a written plan a lender or an investment committee can check.', w: 'Investor, agribusiness, cooperative' },
      { n: 'Portfolio', r: 'Above 1,000,000 USD', d: 'A portfolio of sites and crops, supply forecasts for buyers and processors, risk reports for lenders and insurers.', w: 'Fund, bank, processor, public programme' }
    ],
    seoHome: ['Djalumo Agro · Agricultural decision intelligence for Africa', 'Cost a farm season in Africa before committing capital: budget line by line, water, risks and four outcomes, from a pilot recorded in Cameroon.']
  });
  set('fr', {
    hero: {
      eyebrow: 'Intelligence décisionnelle agricole pour l’Afrique',
      h1: 'Chiffrez la saison avant d’engager le capital.',
      lead: 'Djalumo Agro transforme un capital, une culture, un site et une date de départ en Plan de saison chiffré : le budget ligne par ligne, l’eau, les risques et quatre issues, de la bonne récolte à l’échec. Bâti sur des données publiques et sur un pilote relevé à Foumbot, au Cameroun, pertes comprises.',
      demo: 'Voir la démo de deux minutes',
      proof: [['4', 'phases de pilote relevées à Foumbot, de 2024 à 2025, pertes comprises'], ['12', 'cultures chiffrées à l’hectare, de la tomate au cacao'], ['6', 'devises, du franc CFA au naira'], ['FR · EN', 'chaque plan, page et rapport dans les deux langues']]
    },
    nav: { platform: 'Fonctionnement', cta: 'Contact' },
    world: {
      secH: 'De Foumbot aux marchés qui paient la récolte.',
      secLead: 'Foumbot nourrit Douala et Yaoundé par la route, et les ports de Douala et de Kribi ouvrent l’Afrique centrale et le monde. Chaque Plan de saison est conçu en pensant à la destination de la récolte.'
    },
    home: {
      cH: 'Un projet à chiffrer, un portefeuille à planifier, un programme à outiller ?',
      cLead: 'Devis écrits pour des modèles financiers, des plans bancables et le suivi de projets dans l’Ouest du Cameroun ; participation au pilote de Foumbot dès mars 2027 ; partenariats de données et investissement.',
      quote: 'Demander un devis écrit', planBtn: 'Planifier une saison'
    },
    planner: {
      vMargin: (p, u, m, d, roi) => 'Au prix de ' + p + ' par ' + u + ', une récolte moyenne laisse une marge de ' + m + ' sur ' + d + ', soit ' + roi + ' des coûts.',
      vRange: (lo, hi, w) => 'Selon les quatre issues, la marge va de ' + lo + ' en cas d’échec à ' + hi + ' avec une bonne récolte ; pondérée par leur probabilité, ' + w + '.'
    },
    tiers: [
      { n: 'Parcelle pilote', r: 'Jusqu’à 10 000 USD', d: 'Une culture sur un site, chiffrée avant la plantation : la surface que le capital peut porter, l’itinéraire, l’eau et la marge en quatre issues. Pour tester une culture ou un site avant de passer à l’échelle.', w: 'Investisseur de la diaspora, exploitation familiale, jeune agripreneur' },
      { n: 'Ferme commerciale', r: '10 000 à 100 000 USD', d: 'Plusieurs cultures et plantations échelonnées, irrigation et matériel dimensionnés, options d’emballage et de logistique, plan de main-d’œuvre.', w: 'Ferme commerciale, coopérative, investisseur de la diaspora' },
      { n: 'Projet agricole', r: '100 000 à 1 000 000 USD', d: 'Plusieurs sites et cultures, matériel et fonds de roulement de la saison chiffrés à part, et un plan écrit qu’un prêteur ou un comité d’investissement peut vérifier.', w: 'Investisseur, entreprise agricole, coopérative' },
      { n: 'Portefeuille', r: 'Au-delà de 1 000 000 USD', d: 'Un portefeuille de sites et de cultures, des prévisions d’approvisionnement pour les acheteurs et les transformateurs, des rapports de risque pour les prêteurs et les assureurs.', w: 'Fonds, banque, transformateur, programme public' }
    ],
    seoHome: ['Djalumo Agro · Intelligence agricole pour l’Afrique', 'Chiffrez une saison agricole en Afrique avant d’engager le capital : budget ligne par ligne, eau, risques et quatre issues, issus d’un pilote au Cameroun.']
  });
})();

/* Solutions: those who commit or lend capital come first; the farmer stays the first user of the plans. */
(function () {
  const order = [1, 4, 3, 2, 6, 0, 5];
  ['en', 'fr'].forEach((lang) => { const S = I18N[lang].solutions; if (S && S.personas && S.personas.length === 7) S.personas = order.map((i) => S.personas[i]); });
})();
