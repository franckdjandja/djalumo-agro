/* ---------- v10 wording: the latest articles on the home page, the LinkedIn follow buttons and the news feeds ---------- */
(function () {
  const add = (lang, o) => { Object.assign(I18N[lang].insights, o.insights); Object.assign(I18N[lang].footer, o.footer); };
  add('en', {
    insights: {
      homeH: 'Latest from Djalumo Agro',
      today: 'Today on Djalumo Agro',
      latestOne: 'Latest article',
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
      today: 'L’actualité du jour',
      latestOne: 'Dernière publication',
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

/* ---------- Legal pages, 2 December 2026: providers, offline copy, publisher and hosting, offers on written quote ---------- */
(function () {
  const put = (body, afterIdx, rows) => body.slice(0, afterIdx + 1).concat(rows, body.slice(afterIdx + 1));
  const L = {
    en: {
      updated: 'Last updated 2 December 2026',
      providers: ['Service providers', 'The site and its forms run on Vercel, in the United States, which also counts visits. Submissions are stored in a PostgreSQL database operated by Neon through Vercel. Emails leave from the Djalumo Agro mailbox hosted by Zoho. These providers may process data outside Rwanda and Cameroon; they act on our instructions and under their own security commitments.'],
      security: ['Security', 'Every page is served over HTTPS only. The forms check each entry on our server, refuse automated submissions and limit repeated sending; to do so they keep a salted fingerprint of the network address, never the address itself. No secret key is ever sent to your browser.'],
      cookies: 'This site sets no tracking cookies. Visits are counted with Vercel Web Analytics, which uses no cookie and stores no personal data: it records the page viewed, the referring site, the country and the type of device, as anonymous totals, so that we know which pages are read and where readers come from. Your language choice may be remembered in your own browser, and after a first visit your browser keeps a copy of the main pages and of the Season Planner so that they open without a connection. Both stay on your device and can be cleared in your browser settings.',
      publisher: ['Publisher and hosting', 'This site is published by Franck Junior Djandja Tomwa, Founder of Djalumo Agro, an initiative whose legal registration is in progress. Contact: franck.djandja@djalumo.com. It is hosted by Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, United States.'],
      quotes: ['Offers and quotes', 'The services described on this site are provided on written quote. Nothing on the site is a binding offer: an engagement starts only once a quote has been accepted in writing. PDF reports from the Season Planner are reviewed by our team before they are sent and remain estimates.'],
      links: ['Links to other sites', 'Links to sources and partners are given so that you can check our figures. We do not control those sites and are not responsible for their content.'],
      changes: ['Changes to these terms', 'These terms may change as the platform develops. The date at the top of this page shows the version in force.'],
      contact: ['Contact', 'Questions or disagreements about these terms can be sent through the contact form or to franck.djandja@djalumo.com. We will always look for an amicable solution first.']
    },
    fr: {
      updated: 'Dernière mise à jour le 2 décembre 2026',
      providers: ['Prestataires', 'Le site et ses formulaires fonctionnent chez Vercel, aux États-Unis, qui compte aussi les visites. Les envois sont conservés dans une base de données PostgreSQL exploitée par Neon via Vercel. Les courriers électroniques partent de la messagerie Djalumo Agro hébergée par Zoho. Ces prestataires peuvent traiter des données hors du Rwanda et du Cameroun ; ils agissent sur nos instructions et selon leurs propres engagements de sécurité.'],
      security: ['Sécurité', 'Toutes les pages sont servies uniquement en HTTPS. Les formulaires vérifient chaque saisie sur notre serveur, refusent les envois automatisés et limitent les envois répétés ; pour cela ils conservent une empreinte salée de l’adresse réseau, jamais l’adresse elle-même. Aucune clé secrète n’est jamais envoyée à votre navigateur.'],
      cookies: 'Ce site ne dépose aucun cookie de suivi. Les visites sont comptées avec Vercel Web Analytics, qui n’utilise aucun cookie et ne conserve aucune donnée personnelle : il enregistre la page vue, le site d’origine, le pays et le type d’appareil, en totaux anonymes, pour savoir quelles pages sont lues et d’où viennent les lecteurs. Votre choix de langue peut être mémorisé dans votre propre navigateur et, après une première visite, votre navigateur garde une copie des pages principales et du Planificateur de saison pour qu’elles s’ouvrent sans connexion. Les deux restent sur votre appareil et s’effacent dans les réglages de votre navigateur.',
      publisher: ['Éditeur et hébergement', 'Ce site est édité par Franck Junior Djandja Tomwa, fondateur de Djalumo Agro, initiative dont l’immatriculation est en cours. Contact : franck.djandja@djalumo.com. Il est hébergé par Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis.'],
      quotes: ['Offres et devis', 'Les services présentés sur ce site sont fournis sur devis écrit. Rien sur le site ne constitue une offre ferme : un engagement ne commence qu’une fois un devis accepté par écrit. Les rapports PDF du Planificateur de saison sont relus par notre équipe avant leur envoi et restent des estimations.'],
      links: ['Liens vers d’autres sites', 'Les liens vers des sources et des partenaires sont donnés pour que vous puissiez vérifier nos chiffres. Nous ne contrôlons pas ces sites et ne répondons pas de leur contenu.'],
      changes: ['Évolution de ces conditions', 'Ces conditions peuvent évoluer avec la plateforme. La date en haut de cette page indique la version en vigueur.'],
      contact: ['Contact', 'Les questions ou désaccords sur ces conditions peuvent être envoyés via le formulaire de contact ou à franck.djandja@djalumo.com. Nous chercherons toujours d’abord une solution à l’amiable.']
    }
  };
  ['en', 'fr'].forEach((lang) => {
    const o = L[lang], P = I18N[lang].privacy, T = I18N[lang].terms;
    let pb = P.body.map((b, i) => (i === 4 ? [b[0], o.cookies] : b));
    pb = put(pb, 3, [o.providers, o.security]);
    I18N[lang].privacy = Object.assign({}, P, { updated: o.updated, body: pb });
    let tb = T.body.slice(0, -1);
    tb = put(tb, 0, [o.publisher]);
    tb = put(tb, 2, [o.quotes]);
    tb = put(tb, 4, [o.links]);
    tb = tb.concat([o.changes, o.contact]);
    I18N[lang].terms = Object.assign({}, T, { updated: o.updated, body: tb });
  });
})();

/* Founder page and article bylines, 2 December 2026: a page that search engines can show for the founder's name,
   with his articles, and a signed line on every article that leads to it. */
(function () {
  const PROFILE = 'https://www.linkedin.com/in/franck-junior-djandja-tomwa-87761522b';
  I18N.en.founder = {
    lead: 'Founder of Djalumo Agro, agricultural decision intelligence for Africa. Telecommunications engineer and data analyst, with more than twenty years of farming behind the project.',
    titles: ['Founder of Djalumo Agro', 'Telecommunications Engineer', 'Data Analyst'],
    bio: [
      'Franck Junior Djandja Tomwa founded Djalumo Agro to answer one question before any money goes into the ground: what will this season cost, and what can it return? The project plans a farming season from any budget, crop by crop, with its calendar, its inputs, its water and its risks.',
      'He learned farming on his father’s plantations in the Foumbot area of West Cameroon, and as a teenager grew his own plots of eggplant and cucumber. He then trained as a telecommunications engineer at SUP’PTIC in Yaoundé and became a data analyst, with the Google Data Analytics and Google Advanced Data Analytics certificates.',
      'From 2024 to 2025 he ran Cam_Agri For Africa, a commercial farming pilot in Foumbot whose photographs and real costs shaped the Season Planner. He leads field operations in Foumbot and investor relations from Kigali, Rwanda, and signs the Djalumo Agro articles on farm budgets, soil, water, markets and the week’s agricultural news.'
    ],
    links: [[PROFILE, 'LinkedIn profile'], ['https://www.linkedin.com/company/djalumo-agro/', 'Djalumo Agro on LinkedIn'], ['https://github.com/franckdjandja', 'GitHub']],
    story: 'The full story of the project',
    artH: 'Articles by Franck Junior Djandja Tomwa',
    artLead: (n) => n + ' articles published on Djalumo Agro, newest first.'
  };
  I18N.fr.founder = {
    lead: 'Fondateur de Djalumo Agro, l’intelligence décisionnelle agricole pour l’Afrique. Ingénieur en télécommunications et analyste de données, avec plus de vingt ans de travail agricole derrière le projet.',
    titles: ['Fondateur de Djalumo Agro', 'Ingénieur en télécommunications', 'Analyste de données'],
    bio: [
      'Franck Junior Djandja Tomwa a fondé Djalumo Agro pour répondre à une question avant que l’argent n’aille en terre : combien coûtera cette saison, et que peut-elle rapporter ? Le projet planifie une saison agricole à partir de tout budget, culture par culture, avec son calendrier, ses intrants, son eau et ses risques.',
      'Il a appris l’agriculture dans les plantations de son père, dans la région de Foumbot à l’Ouest du Cameroun, et cultivait déjà adolescent ses propres parcelles d’aubergines et de concombres. Il s’est ensuite formé à l’ingénierie des télécommunications à SUP’PTIC, à Yaoundé, puis est devenu analyste de données, titulaire des certificats Google Data Analytics et Google Advanced Data Analytics.',
      'De 2024 à 2025, il a mené Cam_Agri For Africa, un pilote agricole commercial à Foumbot dont les photographies et les coûts réels ont façonné le Planificateur de saison. Il dirige les opérations de terrain à Foumbot et les relations investisseurs depuis Kigali, au Rwanda, et signe les articles de Djalumo Agro sur les budgets agricoles, le sol, l’eau, les marchés et l’actualité agricole de la semaine.'
    ],
    links: [[PROFILE, 'Profil LinkedIn'], ['https://www.linkedin.com/company/djalumo-agro/', 'Djalumo Agro sur LinkedIn'], ['https://github.com/franckdjandja', 'GitHub']],
    story: 'L’histoire complète du projet',
    artH: 'Articles de Franck Junior Djandja Tomwa',
    artLead: (n) => n + ' articles publiés sur Djalumo Agro, du plus récent au plus ancien.'
  };
  I18N.en.meta.pages.founder = 'Founder'; I18N.fr.meta.pages.founder = 'Fondateur';
  I18N.en.about.founderLink = 'Founder page'; I18N.fr.about.founderLink = 'Page du fondateur';
  I18N.en.insights.by = 'By'; I18N.fr.insights.by = 'Par';
  I18N.en.insights.role = 'founder of Djalumo Agro'; I18N.fr.insights.role = 'fondateur de Djalumo Agro';
  I18N.en.seo.founder = ['Franck Junior Djandja Tomwa, founder of Djalumo Agro', 'Franck Junior Djandja Tomwa, engineer and data analyst, founded Djalumo Agro. His story and his articles on farm budgets, soil, water and markets in Africa.'];
  I18N.fr.seo.founder = ['Franck Junior Djandja Tomwa, fondateur de Djalumo Agro', 'Franck Junior Djandja Tomwa, ingénieur et analyste de données, a fondé Djalumo Agro. Son parcours et ses articles sur l’agriculture en Afrique.'];
})();

/* Topics, 13 December 2026: every article carries its topics, and each topic with two articles or more has its own page. */
(function () {
  Object.assign(I18N.en.insights, { topics: 'Topics', browse: 'Browse by topic', topic: 'Topic', count: (n) => n + (n > 1 ? ' articles' : ' article') });
  Object.assign(I18N.fr.insights, { topics: 'Thèmes', browse: 'Parcourir par thème', topic: 'Thème', count: (n) => n + (n > 1 ? ' articles' : ' article') });
})();


/* ---------- Data platform, 15 December 2026: the newsletter is confirmed by email and really sent, each request keeps
   where it came from, the Season Planner is counted anonymously, delivered PDF reports are kept. The privacy policy says so. ---------- */
(function () {
  const T = {
    en: {
      updated: 'Last updated 15 December 2026',
      collect: ['What we collect', 'What you type into our forms, and a few facts about each request. For a message, a demo or a quote request: your name, email, organization, country, optional phone number and message, and for a quote the offer, your profile, crop, budget range and timing. For the newsletter: your email address, language and frequency, the date of your consent and of your confirmation, the newsletters sent to you and the links you open in them; an address that is not confirmed within 30 days is deleted. With each form we also record the country, region and city given by your connection (your network address itself is never stored), the type of device and browser, the page, and the site or campaign that brought you. The Season Planner runs in your browser; when you change a plan, its settings (crop, area, currency, water, start month) are counted anonymously, without any name, email or network address. If you ask for a PDF report, your name, email, optional phone number, profile, place, report language and the settings of your plan are sent so that the report can be prepared, reviewed by our team and emailed to you; the copy you receive is kept so that it can be sent again unchanged, and each download is recorded.'],
      keep: ['How long we keep it', 'Messages, demo, quote and report requests, with the copy of each PDF report delivered, are kept for up to 24 months after the last exchange. A newsletter address that is not confirmed is deleted after 30 days; a confirmed address is kept until you unsubscribe, after which only the date and the reason are retained to honour your choice. The anonymous counts of the Season Planner contain no personal data.'],
      session: ' To count the use of the Season Planner and to know how a request reached us, a random number and the first page of your visit are also kept in your browser for the current tab only, and erased when it closes.'
    },
    fr: {
      updated: 'Dernière mise à jour le 15 décembre 2026',
      collect: ['Ce que nous collectons', 'Ce que vous saisissez dans nos formulaires, et quelques éléments sur chaque demande. Pour un message, une démonstration ou une demande de devis : votre nom, votre adresse électronique, votre organisation, votre pays, votre numéro de téléphone facultatif et votre message, et pour un devis l’offre, votre profil, la culture, l’ordre de grandeur du budget et le calendrier. Pour la lettre d’information : votre adresse électronique, votre langue et la fréquence choisie, la date de votre consentement et celle de votre confirmation, les lettres qui vous sont envoyées et les liens que vous y ouvrez ; une adresse non confirmée sous 30 jours est effacée. Avec chaque formulaire, nous enregistrons aussi le pays, la région et la ville indiqués par votre connexion (votre adresse réseau elle-même n’est jamais conservée), le type d’appareil et de navigateur, la page, et le site ou la campagne qui vous a amené. Le Planificateur de saison fonctionne dans votre navigateur ; lorsque vous modifiez un plan, ses réglages (culture, surface, monnaie, eau, mois de départ) sont comptés de façon anonyme, sans nom, sans adresse électronique ni adresse réseau. Si vous demandez un rapport PDF, votre nom, votre adresse électronique, votre téléphone facultatif, votre profil, le lieu, la langue du rapport et les réglages de votre plan sont transmis pour que le rapport soit préparé, validé par notre équipe et envoyé par courrier électronique ; l’exemplaire que vous recevez est conservé pour pouvoir vous être renvoyé à l’identique, et chaque téléchargement est enregistré.'],
      keep: ['Durée de conservation', 'Les messages et les demandes de démonstration, de devis et de rapport, avec l’exemplaire de chaque rapport PDF envoyé, sont conservés jusqu’à 24 mois après le dernier échange. Une adresse inscrite à la lettre d’information et non confirmée est effacée au bout de 30 jours ; une adresse confirmée est conservée jusqu’à votre désinscription, après laquelle seules la date et la raison sont gardées pour respecter votre choix. Les comptages anonymes du Planificateur de saison ne contiennent aucune donnée personnelle.'],
      session: ' Pour compter l’usage du Planificateur de saison et savoir comment une demande nous est parvenue, un nombre aléatoire et la première page de votre visite sont aussi gardés dans votre navigateur, pour l’onglet en cours seulement, et effacés à sa fermeture.'
    }
  };
  ['en', 'fr'].forEach((lang) => {
    const o = T[lang], P = I18N[lang].privacy;
    const body = P.body.map((b, i) => {
      if (i === 1) return o.collect;
      if (b[0] === o.keep[0]) return o.keep;
      if (/^Cookies/.test(b[0])) return [b[0], b[1].replace(/\s*$/, '') + o.session];
      return b;
    });
    I18N[lang].privacy = Object.assign({}, P, { updated: o.updated, body });
  });
})();
