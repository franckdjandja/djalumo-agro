/* Djalumo Agro · administration. Plain JavaScript, no dependency. Data is always inserted as text, never as HTML. */
(() => {
  'use strict';
  const API = '/api/admin';
  const app = document.getElementById('app');
  const state = { me: null, todo: null };

  // Labels ----------------------------------------------------------------------------------------
  const KIND = { message: 'Message', demo: 'Démo', quote: 'Devis', report: 'Rapport PDF', newsletter: 'Newsletter', person: 'Personne' };
  const DELIVERY = { confirm: 'Confirmation', reminder: 'Rappel de confirmation', welcome: 'Bienvenue', issue: 'Édition' };
  const ISSUE_KIND = { daily: 'Quotidienne', weekly: 'Hebdomadaire', manual: 'Manuelle' };
  const FREQ = { daily: 'Chaque matin', weekly: 'Chaque vendredi' };
  const REASON = { user: 'par la personne', bounce: 'adresse en échec', admin: 'par l’équipe', complaint: 'signalement', erasure: 'effacement' };
  const DOC_PURPOSE = { review: 'Exemplaire d’examen', delivery: 'Exemplaire envoyé', preview: 'Aperçu' };
  const DOC_EVENT = { generated: 'PDF généré', emailed: 'Envoyé par e-mail', downloaded: 'Téléchargé par la personne', previewed: 'Ouvert pour examen', admin_download: 'Téléchargé depuis l’administration' };
  const CATEGORY = {
    form_notification: 'Alerte formulaire (équipe)', newsletter_confirm: 'Newsletter · confirmation', newsletter_reminder: 'Newsletter · rappel', newsletter_welcome: 'Newsletter · bienvenue',
    newsletter_issue: 'Newsletter · édition', report_confirm: 'Rapport · confirmation', report_review: 'Rapport · examen (équipe)', report_delivery: 'Rapport · envoi du PDF',
    report_refusal: 'Rapport · refus', admin_login: 'Lien de connexion', other: 'Autre'
  };
  const DEVICE = { mobile: 'Téléphone', tablet: 'Tablette', desktop: 'Ordinateur', bot: 'Robot', unknown: 'Inconnu' };
  const LEVEL = { hot: 'Chaud', warm: 'Tiède', cold: 'Froid' };
  const CROP = { tomato: 'Tomate', greenbean: 'Haricot vert', pepper: 'Poivron', chili: 'Piment', cucumber: 'Concombre', zucchini: 'Courgette', cassava: 'Manioc',
    plantain: 'Banane plantain', pineapple: 'Ananas', avocado: 'Avocat', cocoa: 'Cacao', oil_palm: 'Palmier à huile' };
  const crop = (k) => CROP[k] || code(k);
  const PLAN_STATE = { ok: 'Faisable', below_min: 'Sous le minimum', below_module: 'Sous un module', cover_limit: 'Limite de la couverture', manual_limit: 'Limite du travail manuel',
    needs_price: 'Prix de vente à saisir', upfront_exceeds: 'Investissement trop élevé' };
  const plural = (n, one, many) => `${nf.format(n)} ${n > 1 ? many : one}`;
  const regionName = (() => { try { const dn = new Intl.DisplayNames(['fr'], { type: 'region' }); return (c) => (c ? dn.of(c) || c : ''); } catch { return (c) => c || ''; } })();
  const flag = (c) => (c && /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((x) => 127397 + x.charCodeAt(0))) : '');
  const place = (country, city) => (country ? `${flag(country)} ${regionName(country)}${city ? ', ' + city : ''}` : '');
  const STATUS = {
    NEW: 'Nouveau', CONTACTED: 'Contacté', IN_PROGRESS: 'En cours', COMPLETED: 'Terminé', ARCHIVED: 'Archivé',
    PENDING_EMAIL: 'Adresse à confirmer', PENDING_REVIEW: 'À examiner', SENT: 'Envoyé', REFUSED: 'Refusé',
    SUBSCRIBED: 'Abonné', UNSUBSCRIBED: 'Désabonné', PENDING: 'À confirmer',
    QUEUED: 'En file', SENDING: 'En cours d’envoi', FAILED: 'Échec', SKIPPED: 'Ignoré', CANCELLED: 'Annulée'
  };
  const KIND_STATUSES = {
    message: ['NEW', 'CONTACTED', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED'], demo: ['NEW', 'CONTACTED', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED'],
    quote: ['NEW', 'CONTACTED', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED'], report: ['PENDING_EMAIL', 'PENDING_REVIEW', 'SENT', 'REFUSED'],
    newsletter: ['SUBSCRIBED', 'UNSUBSCRIBED', 'PENDING']
  };
  const ROLE = { owner: 'Propriétaire', editor: 'Éditeur', viewer: 'Lecteur' };
  const ROLE_HELP = { owner: 'tout, y compris l’équipe, le journal et l’effacement', editor: 'suivi des demandes, notes et exports', viewer: 'lecture seule' };
  const ACTION = {
    'auth.login': 'Connexion', 'auth.logout': 'Déconnexion', 'auth.link_sent': 'Lien de connexion envoyé', 'auth.link_failed': 'Lien de connexion non envoyé',
    'auth.link_invalid': 'Lien de connexion refusé', 'auth.revoke': 'Session fermée', 'auth.revoke_others': 'Autres sessions fermées',
    'auth.passkey_login': 'Connexion par clé d’accès', 'auth.passkey_failed': 'Clé d’accès refusée', 'auth.passkey_unknown': 'Clé d’accès inconnue',
    'auth.passkey_added': 'Clé d’accès ajoutée', 'auth.passkey_removed': 'Clé d’accès retirée',
    'auth.password_login': 'Connexion par mot de passe', 'auth.password_failed': 'Mot de passe refusé', 'auth.password_changed': 'Mot de passe changé', 'admin.password_set': 'Mot de passe provisoire attribué',
    'status.change': 'Statut modifié', 'note.add': 'Note ajoutée', 'person.erase': 'Données personnelles effacées', 'data.export': 'Export',
    'admin.add': 'Administrateur ajouté', 'admin.update': 'Administrateur modifié',
    'newsletter.run': 'Envoi de la newsletter lancé', 'newsletter.issue': 'Édition composée et envoyée', 'newsletter.cancel': 'Édition annulée',
    'document.download': 'PDF téléchargé depuis l’administration'
  };
  const FIELD = {
    created_at: 'Reçu le', name: 'Nom', full_name: 'Nom', email: 'E-mail', phone: 'Téléphone', organization: 'Organisation', organization_type: 'Type d’organisation',
    country: 'Pays', role: 'Fonction', subject: 'Objet', interest: 'Intérêt', scale: 'Échelle', contact_method: 'Contact préféré', offer: 'Offre',
    profile: 'Profil', crop: 'Culture', budget: 'Budget', timing: 'Échéance', place: 'Lieu', message: 'Message', ref: 'Référence',
    report_lang: 'Langue du rapport', ui_lang: 'Langue du site', language: 'Langue', plan_input: 'Paramètres du plan', status: 'Statut',
    source: 'Source', consent: 'Consentement', consent_text: 'Texte accepté', consent_at: 'Consentement donné le', confirmed_at: 'Adresse confirmée le',
    decided_at: 'Décidé le', unsubscribed_at: 'Désabonné le', updated_at: 'Mis à jour le', first_seen_at: 'Premier contact', last_seen_at: 'Dernier contact',
    submissions: 'Demandes', subscribed: 'Abonné à la newsletter', last_submission_at: 'Dernière demande', erased_at: 'Effacé le',
    frequency: 'Fréquence', confirm_sent_at: 'Lien de confirmation envoyé le', confirm_reminders: 'Rappels de confirmation', welcome_sent_at: 'Bienvenue envoyée le',
    last_sent_at: 'Dernier envoi', sends: 'Lettres reçues', clicks: 'Clics', failures: 'Échecs d’envoi consécutifs', unsubscribe_reason: 'Raison du désabonnement',
    source_page: 'Inscrit depuis la page', downloads: 'Téléchargements', last_download_at: 'Dernier téléchargement', geo_country: 'Pays (réseau)', geo_city: 'Ville (réseau)',
    score: 'Score d’intérêt', level: 'Niveau'
  };
  const CODES = {
    PARTNERSHIP: 'Partenariat', PILOT: 'Saison pilote', INVESTMENT: 'Investissement', DATA: 'Données', MEDIA: 'Presse et médias', OTHER: 'Autre',
    FARM_PLANNING: 'Planification d’exploitation', COOPERATIVE: 'Coopérative', SUPPLY: 'Approvisionnement', RISK: 'Gestion des risques',
    PUBLIC_PROGRAMME: 'Programme public', FOUMBOT_PILOT: 'Pilote de Foumbot', FARM: 'Exploitation agricole', AGRIBUSINESS: 'Agro-industrie',
    FINANCE: 'Finance', INVESTOR: 'Investisseur', PUBLIC: 'Secteur public', DEVELOPMENT: 'Développement', RESEARCH: 'Recherche',
    UNDER_1_HA: 'Moins de 1 ha', HA_1_10: '1 à 10 ha', HA_10_100: '10 à 100 ha', OVER_100_HA: 'Plus de 100 ha', NOT_APPLICABLE: 'Sans objet',
    EMAIL: 'E-mail', PHONE: 'Téléphone', WHATSAPP: 'WhatsApp', PRO_WAITLIST: 'Liste d’attente Pro',
    INDIVIDUAL: 'Particulier', DIASPORA: 'Diaspora', SME: 'PME', LARGE_COMPANY: 'Grande entreprise', INTERNATIONAL: 'Organisation internationale',
    UNDER_5K: 'Moins de 5 000 USD', K5_25: '5 000 à 25 000 USD', K25_100: '25 000 à 100 000 USD', OVER_100K: 'Plus de 100 000 USD', UNDECIDED: 'Pas encore décidé',
    WITHIN_1_MONTH: 'Sous un mois', MONTHS_1_3: 'Dans 1 à 3 mois', MONTHS_3_6: 'Dans 3 à 6 mois', LATER: 'Plus tard', NEWSLETTER: 'Newsletter'
  };
  const TABLES = {
    contacts: 'Une fiche par personne, reliée à toutes ses demandes.', contact_inquiries: 'Messages du formulaire de contact.',
    demo_requests: 'Demandes de démonstration.', quote_requests: 'Demandes de devis (page Offres).', report_requests: 'Demandes de rapport PDF du Planificateur.',
    newsletter_subscribers: 'Abonnés à la newsletter et leur consentement.', notes: 'Notes internes de suivi.',
    audit_log: 'Journal des connexions et des modifications, non modifiable.', admin_users: 'Comptes de l’administration et leurs rôles.',
    admin_sessions: 'Sessions ouvertes (seule une empreinte du secret est gardée).', admin_login_tokens: 'Liens de connexion à usage unique (empreintes).',
    admin_passkeys: 'Clés d’accès des administrateurs (Face ID, Touch ID, Windows Hello) : seule la clé publique est gardée.', admin_webauthn_challenges: 'Défis à usage unique des clés d’accès, valables 5 minutes.',
    rate_limits: 'Compteurs anti-abus des formulaires (adresses réseau hachées).', schema_migrations: 'Versions du schéma déjà appliquées.',
    request_contexts: 'Provenance de chaque demande : pays, région et ville du réseau, appareil, page, site d’origine, campagne.',
    newsletter_issues: 'Éditions de la newsletter : quotidiennes, hebdomadaires ou composées à la main.', newsletter_issue_articles: 'Articles de chaque édition.',
    newsletter_deliveries: 'Chaque e-mail de newsletter : confirmation, rappel, bienvenue, édition, avec son état.', newsletter_clicks: 'Chaque clic dans une newsletter.',
    email_messages: 'Journal de tous les e-mails envoyés par la plateforme.', documents: 'Chaque PDF généré ; l’exemplaire envoyé est conservé à l’identique.',
    document_events: 'Vie de chaque document : généré, envoyé, téléchargé.', planner_runs: 'Usage anonyme du Planificateur de saison.'
  };
  const SKIP = new Set(['id', 'contact_id', 'plan_summary', 'status', 'downloads', 'last_download_at', 'score', 'level']);
  const ERRORS = {
    forbidden_role: 'Votre rôle ne permet pas cette action.', invalid: 'Données incomplètes ou invalides.', not_found: 'Élément introuvable.',
    rate_limited: 'Trop de tentatives. Réessayez dans quelques minutes.', last_owner: 'Impossible : il doit toujours rester un propriétaire actif.',
    already_exists: 'Cette adresse ou cet identifiant a déjà un accès.', confirmation_mismatch: 'L’adresse de confirmation ne correspond pas.',
    already_erased: 'Ces données sont déjà effacées.', db_not_configured: 'La base de données n’est pas configurée sur le serveur.',
    not_cancellable: 'Cette édition est déjà envoyée ou annulée.',
    passkey_unknown: 'Cette clé d’accès n’est pas reconnue sur ce site. Connectez-vous une fois par lien e-mail, puis ajoutez cet appareil dans Mon compte.',
    passkey_failed: 'La vérification de la clé d’accès a échoué. Réessayez.', passkey_exists: 'Cet appareil a déjà une clé d’accès.',
    invalid_credentials: 'Identifiant ou mot de passe incorrect.', password_too_short: 'Le mot de passe doit compter au moins 12 caractères.',
    password_too_long: 'Le mot de passe est trop long (128 caractères au plus).', password_too_weak: 'Ce mot de passe est trop simple ou reprend l’adresse ou l’identifiant : choisissez-en un autre.',
    invalid_current_password: 'Le mot de passe actuel est incorrect.', password_unchanged: 'Choisissez un mot de passe différent de l’actuel.',
    password_mismatch: 'Les deux mots de passe ne sont pas identiques.', password_change_required: 'Choisissez d’abord votre mot de passe personnel.',
    username_taken: 'Cet identifiant est déjà pris.', use_password_change: 'Changez votre propre mot de passe depuis Mon compte.',
    passkey_cancelled: 'Opération annulée.', passkey_unsupported: 'Ce navigateur ne prend pas en charge les clés d’accès.',
    server_error: 'Erreur du serveur. Réessayez ; si elle persiste, consultez les journaux Vercel.', network: 'Connexion impossible. Vérifiez le réseau.'
  };

  // Helpers -----------------------------------------------------------------------------------------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const dt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  const dd = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
  const when = (s) => (s ? dt.format(new Date(s)) : '');
  const nf = new Intl.NumberFormat('fr-FR');
  const bytes = (n) => { n = Number(n) || 0; return n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko'; };
  const code = (s) => (s ? CODES[s] || String(s).replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()) : '');
  const pill = (s) => h('span', { class: 'pill ' + s }, STATUS[s] || s);
  const hashParams = () => new URLSearchParams((location.hash.split('?')[1]) || '');
  const go = (path) => { location.hash = path; };
  function toast(msg, err) {
    document.querySelectorAll('.toast').forEach((x) => x.remove());
    const t = h('div', { class: 'toast' + (err ? ' err' : ''), role: 'status' }, msg);
    document.body.append(t); setTimeout(() => t.remove(), err ? 6000 : 3200);
  }

  async function api(route, params = {}) {
    const qs = new URLSearchParams({ r: route, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')) });
    let r;
    try { r = await fetch(API + '?' + qs, { credentials: 'same-origin', headers: { Accept: 'application/json' } }); }
    catch { throw Object.assign(new Error('network'), { code: 'network' }); }
    const j = await r.json().catch(() => ({ error: 'server_error' }));
    if (r.status === 401) { state.me = null; login(); throw Object.assign(new Error('auth'), { code: 'auth', silent: true }); }
    if (j.error === 'password_change_required' && state.me) { state.me.must_change_password = true; choosePassword(); throw Object.assign(new Error('auth'), { code: 'auth', silent: true }); }
    if (!r.ok) throw Object.assign(new Error(j.error), { code: j.error });
    return j;
  }
  async function post(action, body = {}) {
    let r;
    try {
      r = await fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-DJ-Admin': '1', Accept: 'application/json' }, body: JSON.stringify({ action, ...body }) });
    } catch { throw Object.assign(new Error('network'), { code: 'network' }); }
    const j = await r.json().catch(() => ({ error: 'server_error' }));
    if (j.error === 'password_change_required' && state.me) { state.me.must_change_password = true; choosePassword(); throw Object.assign(new Error('auth'), { code: 'auth', silent: true }); }
    if (r.status === 401 && !['verify', 'password_login', 'password_change'].includes(action)) { state.me = null; login(); throw Object.assign(new Error('auth'), { code: 'auth', silent: true }); }
    if (!r.ok) throw Object.assign(new Error(j.error), { code: j.error });
    return j;
  }
  const showError = (e) => { if (!e.silent) toast(ERRORS[e.code] || 'Une erreur est survenue.', true); };

  // Passkeys (WebAuthn) ----------------------------------------------------------------------------
  const passkeySupported = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
  const enc = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const dec = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer; };
  const deviceName = (u = navigator.userAgent) => {
    const o = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac OS X/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'Appareil';
    const b = /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : '';
    return b ? `${o}, ${b}` : o;
  };
  const credentialError = (e) => Object.assign(new Error('passkey'), { code: e && e.name === 'NotAllowedError' ? 'passkey_cancelled' : e && e.name === 'InvalidStateError' ? 'passkey_exists' : e && e.code ? e.code : 'passkey_failed' });
  async function passkeyLogin() {
    if (!passkeySupported()) throw Object.assign(new Error('passkey'), { code: 'passkey_unsupported' });
    const { options: o } = await post('passkey_login_options');
    let cred;
    try {
      cred = await navigator.credentials.get({ publicKey: { ...o, challenge: dec(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: dec(c.id) })) } });
    } catch (e) { throw credentialError(e); }
    const r = cred.response;
    return post('passkey_login_verify', { credential: { id: cred.id, rawId: enc(cred.rawId), type: cred.type, authenticatorAttachment: cred.authenticatorAttachment || undefined,
      clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
      response: { clientDataJSON: enc(r.clientDataJSON), authenticatorData: enc(r.authenticatorData), signature: enc(r.signature), userHandle: r.userHandle ? enc(r.userHandle) : undefined } } });
  }
  async function passkeyRegister(name) {
    if (!passkeySupported()) throw Object.assign(new Error('passkey'), { code: 'passkey_unsupported' });
    const { options: o } = await post('passkey_register_options');
    let cred;
    try {
      cred = await navigator.credentials.create({ publicKey: { ...o, challenge: dec(o.challenge), user: { ...o.user, id: dec(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: dec(c.id) })) } });
    } catch (e) { throw credentialError(e); }
    const r = cred.response;
    return post('passkey_register_verify', { name, credential: { id: cred.id, rawId: enc(cred.rawId), type: cred.type, authenticatorAttachment: cred.authenticatorAttachment || undefined,
      clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
      response: { clientDataJSON: enc(r.clientDataJSON), attestationObject: enc(r.attestationObject), transports: r.getTransports ? r.getTransports() : [] } } });
  }
  function passkeyCard(onDone) {
    const name = h('input', { type: 'text', maxlength: '80', value: deviceName(), 'aria-label': 'Nom de l’appareil' });
    const btn = h('button', { class: 'btn primary', onclick: async () => {
      btn.disabled = true;
      try { await passkeyRegister(name.value.trim()); state.passkeys = (state.passkeys || 0) + 1; toast('Clé d’accès ajoutée. La prochaine fois, connectez-vous avec Face ID, Touch ID ou Windows Hello.'); onDone && onDone(); }
      catch (e) { if (e.code !== 'passkey_cancelled') showError(e); }
      btn.disabled = false;
    } }, 'Ajouter cet appareil');
    return h('div', { class: 'row' }, h('label', { class: 'f', style: 'flex:1;min-width:200px' }, 'Nom de l’appareil', name), btn);
  }

  // Login -------------------------------------------------------------------------------------------
  const enter = (r) => { state.me = r.admin; state.passkeys = r.passkeys; history.replaceState(null, '', '/admin'); if (state.me.must_change_password) return choosePassword(); location.hash = '#/dashboard'; return route(); };
  function loginCard(...content) {
    app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'card' },
      h('div', { class: 'brand' }, h('span', { class: 'd' }, 'D'), h('span', null, 'Djalumo Agro', h('small', null, 'Administration'))), ...content)));
  }
  function login(message) {
    document.title = 'Connexion · Djalumo Agro';
    const box = h('div');
    const fail = (e, fallback) => { box.replaceChildren(h('p', { class: 'bad' }, ERRORS[e.code] || fallback)); };
    const pk = passkeySupported() ? h('button', { class: 'btn primary', type: 'button', style: 'width:100%;padding:12px 14px', onclick: async () => {
      pk.disabled = true; box.replaceChildren();
      try { return await enter(await passkeyLogin()); } catch (e) { if (e.code !== 'passkey_cancelled') fail(e, ERRORS.passkey_failed); }
      pk.disabled = false;
    } }, 'Se connecter avec Face ID') : null;
    // Identifier and password: what an owner gives to a team member, wherever they are.
    const who = h('input', { type: 'text', name: 'username', required: true, autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', placeholder: 'identifiant ou vous@djalumo.com' });
    const pw = h('input', { type: 'password', name: 'password', required: true, autocomplete: 'current-password' });
    const go1 = h('button', { class: 'btn' + (pk ? '' : ' primary'), type: 'submit' }, 'Se connecter');
    const pwForm = h('form', { onsubmit: async (ev) => {
      ev.preventDefault(); go1.disabled = true; box.replaceChildren();
      try { return await enter(await post('password_login', { identifier: who.value, password: pw.value })); }
      catch (e) { fail(e, ERRORS.invalid_credentials); pw.value = ''; }
      go1.disabled = false;
    } }, h('label', { class: 'f' }, 'Identifiant ou adresse e-mail', who), h('label', { class: 'f' }, 'Mot de passe', pw), go1);
    // Email link, kept as a fallback.
    const mail = h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email', placeholder: 'vous@djalumo.com' });
    const go2 = h('button', { class: 'btn', type: 'submit' }, 'Recevoir le lien');
    const mailForm = h('form', { hidden: true, onsubmit: async (ev) => {
      ev.preventDefault(); go2.disabled = true; box.replaceChildren();
      try {
        await post('login_request', { email: mail.value });
        box.replaceChildren(h('p', { class: 'ok' }, 'Si cette adresse a un accès, un lien de connexion vient d’être envoyé. Il fonctionne une seule fois, pendant 15 minutes. Pensez à regarder dans les courriers indésirables.'));
      } catch (e) { fail(e, 'Adresse invalide.'); }
      go2.disabled = false;
    } }, h('label', { class: 'f' }, 'Adresse e-mail', mail), go2);
    const toggle = h('button', { type: 'button', class: 'linkish', onclick: () => { mailForm.hidden = !mailForm.hidden; if (!mailForm.hidden) mail.focus(); } }, 'Mot de passe oublié ? Recevoir un lien de connexion par e-mail');
    loginCard(
      h('h1', null, 'Connexion'),
      h('p', null, pk ? 'Connectez-vous avec Face ID, ou avec l’identifiant et le mot de passe qui vous ont été confiés.' : 'Connectez-vous avec l’identifiant et le mot de passe qui vous ont été confiés.'),
      message ? h('p', { class: 'bad' }, message) : null,
      pk, pk ? h('p', { class: 'small', style: 'margin:18px 0 10px' }, 'Ou avec votre identifiant :') : null,
      pwForm, h('div', { style: 'margin-top:14px' }, toggle), mailForm, box);
    if (!pk) who.focus();
  }
  /** After a temporary password, the person chooses their own before anything else. */
  function choosePassword() {
    document.title = 'Votre mot de passe · Djalumo Agro';
    const box = h('div');
    const a = h('input', { type: 'password', required: true, autocomplete: 'new-password', minlength: '12' });
    const b = h('input', { type: 'password', required: true, autocomplete: 'new-password', minlength: '12' });
    const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer et continuer');
    loginCard(
      h('h1', null, 'Votre mot de passe'),
      h('p', null, `Bienvenue${state.me.display_name ? ' ' + state.me.display_name : ''}. Le mot de passe reçu était provisoire : choisissez le vôtre, d’au moins 12 caractères. Personne d’autre ne le connaîtra.`),
      h('form', { onsubmit: async (ev) => {
        ev.preventDefault(); box.replaceChildren();
        if (a.value !== b.value) return box.append(h('p', { class: 'bad' }, ERRORS.password_mismatch));
        btn.disabled = true;
        try { await post('password_change', { next: a.value }); state.me.must_change_password = false; state.me.has_password = true; toast('Mot de passe enregistré.'); location.hash = '#/dashboard'; return route(); }
        catch (e) { box.append(h('p', { class: 'bad' }, ERRORS[e.code] || 'Une erreur est survenue.')); }
        btn.disabled = false;
      } }, h('label', { class: 'f' }, 'Nouveau mot de passe', a), h('label', { class: 'f' }, 'Confirmez-le', b), btn),
      box,
      h('div', { style: 'margin-top:14px' }, h('button', { type: 'button', class: 'linkish', onclick: logout }, 'Se déconnecter')));
    a.focus();
  }
  const newPassword = () => {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    for (;;) {
      const v = crypto.getRandomValues(new Uint32Array(16));
      const pw = Array.from(v, (n) => abc[n % abc.length]).join('');
      if (/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw)) return pw;
    }
  };
  function credentialsCard(c) {
    const text = `Accès à l’administration de Djalumo Agro\nAdresse : https://agro.djalumo.com/admin\nIdentifiant : ${c.username || c.email}\nMot de passe provisoire : ${c.password}\nÀ la première connexion, vous choisirez votre propre mot de passe.`;
    return h('section', { class: 'card', style: 'margin-top:16px;border-color:var(--accent)' }, h('h2', null, 'Identifiants à transmettre'),
      h('p', { class: 'small muted' }, 'Ce mot de passe ne sera plus affiché. Transmettez-le par un canal privé ; la personne le remplacera dès sa première connexion.'),
      h('pre', { class: 'note', style: 'font:14px/1.6 ui-monospace,Menlo,monospace' }, text),
      h('button', { class: 'btn primary', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Identifiants copiés.'); } catch { toast('Copie impossible : sélectionnez le texte.', true); } } }, 'Copier'));
  }

  // Shell -------------------------------------------------------------------------------------------
  const NAV = [
    ['dashboard', 'Tableau de bord'], ['inbox', 'Demandes'], ['contacts', 'Contacts'], ['newsletter', 'Newsletter'], ['subscribers', 'Abonnés'],
    ['documents', 'Documents PDF'], ['planner', 'Planificateur'], ['emails', 'E-mails envoyés'],
    ['sep', 'Pilotage'], ['team', 'Équipe', 'owner'], ['audit', 'Journal', 'owner'], ['database', 'Base de données', 'owner'], ['account', 'Mon compte']
  ];
  function page(title, subtitle, actions, ...content) {
    const cur = (location.hash.slice(2).split(/[/?]/)[0]) || 'dashboard';
    const active = cur === 'item' ? 'inbox' : cur === 'contact' ? 'contacts' : cur === 'issue' || cur === 'compose' ? 'newsletter' : cur;
    document.title = title + ' · Administration · Djalumo Agro';
    const nav = h('nav', { class: 'nav', 'aria-label': 'Navigation' }, NAV.filter(([, , role]) => !role || state.me.role === role).map(([k, label]) => k === 'sep'
      ? h('div', { class: 'sep' }, label)
      : h('a', { href: '#/' + k, class: k === active ? 'on' : '' }, label, k === 'inbox' && state.todo ? h('span', { class: 'badge', title: 'À traiter' }, state.todo) : null)));
    const side = h('aside', { class: 'side' },
      h('div', { class: 'brand' }, h('span', { class: 'd' }, 'D'), h('span', null, 'Djalumo Agro', h('small', null, 'Administration'))),
      nav,
      h('div', { class: 'who' }, h('span', { class: 'role' }, ROLE[state.me.role]), h('b', null, state.me.display_name || state.me.email),
        h('button', { class: 'btn', style: 'margin-top:10px;width:100%', onclick: logout }, 'Se déconnecter')));
    const main = h('main', { class: 'main' }, h('div', { class: 'head' }, h('div', null, h('h1', null, title), subtitle ? h('p', null, subtitle) : null), actions ? h('div', { class: 'row' }, actions) : null), content);
    app.replaceChildren(h('div', { class: 'shell' }, side, main));
    window.scrollTo(0, 0);
  }
  async function logout() {
    try { await post('logout'); } catch (e) { if (e.code !== 'auth') showError(e); }
    state.me = null; history.replaceState(null, '', '/admin'); login();
  }
  function pager(data, onPage) {
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    return h('div', { class: 'pager' }, h('span', null, nf.format(data.total) + ' résultat' + (data.total > 1 ? 's' : '')),
      h('div', { class: 'row' },
        h('button', { class: 'btn', disabled: data.page <= 1, onclick: () => onPage(data.page - 1) }, 'Précédent'),
        h('span', null, `Page ${data.page} sur ${pages}`),
        h('button', { class: 'btn', disabled: data.page >= pages, onclick: () => onPage(data.page + 1) }, 'Suivant')));
  }
  const exportBtn = (what) => state.me.role === 'viewer' ? null : h('a', { class: 'btn', href: `${API}?r=export&what=${what}`, download: '' }, 'Exporter (CSV)');
  function table(cols, rows, onRow) {
    if (!rows.length) return h('div', { class: 'empty' }, 'Rien à afficher pour le moment.');
    return h('div', { class: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null, cols.map(([label]) => h('th', null, label)))),
      h('tbody', null, rows.map((r) => h('tr', { class: onRow ? 'click' : '', tabindex: onRow ? '0' : null, onclick: onRow ? () => onRow(r) : null, onkeydown: onRow ? (e) => { if (e.key === 'Enter') onRow(r); } : null },
        cols.map(([, cell]) => h('td', null, cell(r))))))));
  }
  const person = (r) => [r.name || r.full_name || h('span', { class: 'muted' }, '—'), h('div', { class: 'sub' }, r.email)];
  const levelBadge = (lvl, score) => h('span', { class: 'lvl ' + lvl, title: 'Score d’intérêt : ' + score }, LEVEL[lvl] + ' · ' + score);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + ' %' : '—');
  /** Weekly bars over twelve weeks. */
  function weekChart(weeks, label) {
    const max = Math.max(1, ...weeks.map((w) => w.count));
    const W = 600, H = 150, bw = W / weeks.length;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H + 22}`); svg.setAttribute('class', 'chart'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label);
    weeks.forEach((w, i) => {
      const bh = Math.round((w.count / max) * (H - 18));
      const r = document.createElementNS(svg.namespaceURI, 'rect');
      Object.entries({ x: i * bw + 6, y: H - bh, width: bw - 12, height: Math.max(bh, w.count ? 2 : 0), rx: 4, class: 'bar' }).forEach(([k, v]) => r.setAttribute(k, v));
      const t = document.createElementNS(svg.namespaceURI, 'title'); t.textContent = `Semaine du ${dd.format(new Date(w.week))} : ${w.count}`; r.append(t);
      svg.append(r);
      if (w.count) { const v = document.createElementNS(svg.namespaceURI, 'text'); v.setAttribute('x', i * bw + bw / 2); v.setAttribute('y', H - bh - 5); v.setAttribute('text-anchor', 'middle'); v.textContent = w.count; svg.append(v); }
      if (i % 2 === 0) { const l = document.createElementNS(svg.namespaceURI, 'text'); l.setAttribute('x', i * bw + bw / 2); l.setAttribute('y', H + 16); l.setAttribute('text-anchor', 'middle'); l.textContent = dd.format(new Date(w.week)); svg.append(l); }
    });
    return svg;
  }
  /** Horizontal bars: a share of the total per key, value written beside each bar. */
  function bars(rows, name = (k) => k) {
    if (!rows || !rows.length) return h('p', { class: 'muted small' }, 'Pas encore de données.');
    const max = Math.max(...rows.map((r) => r.n)), total = rows.reduce((a, r) => a + r.n, 0);
    return h('ul', { class: 'bars' }, rows.map((r) => h('li', null, h('span', { class: 'k' }, name(r.key)), h('span', { class: 'track' }, h('i', { style: `width:${Math.max(2, Math.round((100 * r.n) / max))}%` })),
      h('span', { class: 'v' }, nf.format(r.n), h('small', null, ' ' + pct(r.n, total))))));
  }
  const kv = (pairs) => h('dl', { class: 'kv' }, pairs.filter(([, v]) => v !== null && v !== undefined && v !== '').flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
  function contextCard(c) {
    if (!c) return null;
    return h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Provenance'),
      kv([['Lieu (réseau)', place(c.geo_country, c.geo_city) + (c.geo_region && !c.geo_city ? ' · ' + c.geo_region : '')], ['Appareil', [DEVICE[c.device] || c.device, c.os, c.browser].filter(Boolean).join(' · ')],
        ['Canal', c.channel === 'app' ? 'Application Android' : c.channel === 'web' ? 'Site web' : c.channel], ['Page', c.page_path], ['Arrivé par la page', c.landing_path],
        ['Site d’origine', c.referrer_host], ['Campagne', [c.utm_source, c.utm_medium, c.utm_campaign].filter(Boolean).join(' · ')]]),
      h('p', { class: 'small muted', style: 'margin:10px 0 0' }, 'Pays et ville sont déduits du réseau ; l’adresse réseau elle-même n’est jamais conservée.'));
  }

  // Pages -------------------------------------------------------------------------------------------
  async function dashboard() {
    const d = await api('overview');
    const c = d.counts;
    state.todo = c.message_new + c.demo_new + c.quote_new + c.report_new || null;
    const kpi = (label, value, note, href, warn) => h('a', { class: 'card kpi', href }, h('span', null, label), h('b', null, nf.format(value)), note ? h('em', { class: warn ? 'warn' : '' }, note) : null);
    const kinds = ['message', 'demo', 'quote', 'report'].map((k) => h('tr', { class: 'click', onclick: () => go(`#/inbox?kind=${k}`) },
      h('td', null, KIND[k]), h('td', null, nf.format(c[k + '_total'])), h('td', null, c[k + '_new'] ? pill(k === 'report' ? 'PENDING_REVIEW' : 'NEW') : '', c[k + '_new'] ? ' ' + c[k + '_new'] : '')));
    const li = d.lastIssue;
    const invite = state.passkeys === 0 && passkeySupported()
      ? h('section', { class: 'card' }, h('h2', null, 'Connectez-vous désormais avec Face ID'),
          h('p', { class: 'small muted' }, 'Ajoutez une clé d’accès à cet appareil : la prochaine connexion se fera en un geste, sans attendre d’e-mail.'),
          passkeyCard(dashboard))
      : null;
    page('Tableau de bord', 'Vue d’ensemble des demandes, de la newsletter, des documents et du Planificateur.', null, invite,
      h('div', { class: 'grid g4' },
        kpi('À traiter', state.todo || 0, state.todo ? 'messages, démos, devis et rapports' : 'tout est traité', '#/inbox?status=NEW', !!state.todo),
        kpi('Demandes sur 30 jours', c.last30, 'tous formulaires confondus', '#/inbox'),
        kpi('Abonnés confirmés', c.newsletter_total, c.newsletter_pending ? `${c.newsletter_pending} en attente de confirmation` : (c.newsletter_new ? `+${c.newsletter_new} ces 30 derniers jours` : null), '#/newsletter'),
        kpi('Contacts', c.contacts_total, 'une fiche par personne', '#/contacts')),
      h('div', { class: 'grid g4', style: 'margin-top:16px' },
        kpi('Lettres envoyées, 30 j', c.newsletter_sent30, c.newsletter_clicks30 ? plural(c.newsletter_clicks30, 'clic', 'clics') : (c.newsletter_queue ? `${c.newsletter_queue} en file` : null), '#/newsletter'),
        kpi('Documents PDF', c.documents_total, c.downloads30 ? plural(c.downloads30, 'téléchargement', 'téléchargements') + ' en 30 j' : null, '#/documents'),
        kpi('Plans simulés, 30 j', c.planner30, 'usage anonyme du Planificateur', '#/planner'),
        kpi('E-mails envoyés, 30 j', c.emails30, c.emails_failed30 ? plural(c.emails_failed30, 'en échec', 'en échec') : 'aucun échec', '#/emails', !!c.emails_failed30)),
      h('div', { class: 'grid g2', style: 'margin-top:16px' },
        h('section', { class: 'card' }, h('h2', null, 'Demandes par semaine'), weekChart(d.weeks, 'Demandes reçues par semaine sur 12 semaines')),
        h('section', { class: 'card' }, h('h2', null, 'Par formulaire'), h('table', null, h('thead', null, h('tr', null, h('th', null, 'Type'), h('th', null, 'Total'), h('th', null, 'À traiter'))), h('tbody', null, kinds)))),
      h('div', { class: 'grid g2', style: 'margin-top:16px' },
        h('section', { class: 'card' }, h('h2', null, 'D’où viennent les demandes (90 jours)'),
          d.countries.length ? h('table', null, h('thead', null, h('tr', null, h('th', null, 'Pays'), h('th', null, 'Formulaires'), h('th', null, 'Plans simulés'))),
            h('tbody', null, d.countries.map((r) => h('tr', null, h('td', null, place(r.country)), h('td', null, nf.format(r.forms)), h('td', null, nf.format(r.plans))))))
            : h('p', { class: 'muted small' }, 'Le pays s’affiche pour les demandes reçues depuis la mise à jour du 15 décembre 2026.')),
        h('div', null,
          h('section', { class: 'card' }, h('h2', null, 'Personnes à recontacter en priorité'),
            d.hot.length ? h('ul', { class: 'timeline' }, d.hot.map((p) => h('li', null, h('a', { href: `#/contact/${p.id}` }, p.full_name || p.email), ' ', levelBadge('hot', p.score),
              h('div', { class: 'sub muted small' }, [p.organization, 'dernier contact le ' + when(p.last_seen_at)].filter(Boolean).join(' · ')))))
              : h('p', { class: 'muted small' }, 'Aucune personne au niveau « chaud » pour le moment.')),
          h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Dernière édition de la newsletter'),
            li ? h('p', { style: 'margin:0' }, h('a', { href: `#/issue/${li.id}` }, `N° ${li.number} · ${ISSUE_KIND[li.kind]} du ${dd.format(new Date(li.edition_date))}`), ' ', pill(li.status),
              h('div', { class: 'sub muted small' }, `${li.sent} envoyée${li.sent > 1 ? 's' : ''} sur ${li.recipients} · ${li.clicks} clic${li.clicks > 1 ? 's' : ''}`))
              : h('p', { class: 'muted small' }, 'Aucune édition pour le moment.')))),
      h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Dernières demandes'),
        table([['Reçu le', (r) => when(r.created_at)], ['Type', (r) => h('span', { class: 'kind' }, KIND[r.kind])], ['Personne', person], ['Sujet', (r) => code(r.topic)], ['Pays', (r) => place(r.geo_country)], ['Statut', (r) => pill(r.status)]],
          d.recent, (r) => go(`#/item/${r.kind}/${r.id}`))));
  }

  async function inbox() {
    const p = hashParams();
    const f = { kind: p.get('kind') || '', status: p.get('status') || '', q: p.get('q') || '', page: p.get('page') || '1' };
    const d = await api('inbox', f);
    const kindSel = h('select', { 'aria-label': 'Type' }, h('option', { value: '' }, 'Tous les types'), Object.keys(KIND_STATUSES).map((k) => h('option', { value: k, selected: f.kind === k }, KIND[k])));
    const statuses = f.kind ? KIND_STATUSES[f.kind] : [...new Set(Object.values(KIND_STATUSES).flat())];
    const statusSel = h('select', { 'aria-label': 'Statut' }, h('option', { value: '' }, 'Tous les statuts'), statuses.map((s) => h('option', { value: s, selected: f.status === s }, STATUS[s])));
    const search = h('input', { type: 'search', placeholder: 'Nom, e-mail, organisation…', value: f.q, 'aria-label': 'Recherche' });
    const apply = (pg = 1) => go('#/inbox?' + new URLSearchParams(Object.entries({ kind: kindSel.value, status: statusSel.value, q: search.value.trim(), page: pg > 1 ? pg : '' }).filter(([, v]) => v)));
    kindSel.onchange = () => { statusSel.value = ''; apply(); };
    statusSel.onchange = () => apply();
    page('Demandes', 'Tous les formulaires du site dans une seule liste.', exportBtn('inbox'),
      h('section', { class: 'card' },
        h('form', { class: 'row', style: 'margin-bottom:12px', onsubmit: (e) => { e.preventDefault(); apply(); } }, kindSel, statusSel, search, h('button', { class: 'btn primary' }, 'Filtrer')),
        table([['Reçu le', (r) => when(r.created_at)], ['Type', (r) => h('span', { class: 'kind' }, KIND[r.kind])], ['Personne', (r) => [...person(r), r.organization ? h('div', { class: 'sub' }, r.organization) : null]],
          ['Sujet', (r) => [code(r.topic), r.preview ? h('div', { class: 'sub' }, r.preview.length > 90 ? r.preview.slice(0, 90) + '…' : r.preview) : null]], ['Pays', (r) => place(r.geo_country, r.geo_city)], ['Statut', (r) => pill(r.status)]],
          d.rows, (r) => go(`#/item/${r.kind}/${r.id}`)),
        pager(d, apply)));
  }

  function fields(record) {
    const order = ['created_at', ...Object.keys(record).filter((k) => k !== 'created_at')];
    return h('dl', { class: 'kv' }, order.filter((k) => !SKIP.has(k) && record[k] !== null && record[k] !== '' && record[k] !== undefined).map((k) => {
      let v = record[k];
      if (/_at$/.test(k)) v = when(v);
      else if (typeof v === 'boolean') v = v ? 'Oui' : 'Non';
      else if (typeof v === 'object') v = JSON.stringify(v, null, 1);
      else if (['subject', 'interest', 'organization_type', 'offer', 'profile', 'budget', 'timing', 'scale', 'contact_method'].includes(k)) v = code(v);
      return [h('dt', null, FIELD[k] || code(k)), h('dd', null, String(v))];
    }));
  }
  function notesCard(entityType, entityId, notes, canEdit, reload) {
    const ta = h('textarea', { placeholder: 'Ajouter une note interne (appel, relance, décision…)', 'aria-label': 'Nouvelle note', maxlength: '4000' });
    return h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Notes internes'),
      notes.length ? notes.map((n) => h('div', { class: 'note' }, n.body, h('small', null, `${n.author || 'compte supprimé'} · ${when(n.created_at)}`))) : h('p', { class: 'muted small' }, 'Aucune note.'),
      canEdit ? h('form', { onsubmit: async (e) => {
        e.preventDefault(); if (!ta.value.trim()) return;
        try { await post('add_note', { entityType, entityId, body: ta.value }); toast('Note ajoutée.'); reload(); } catch (err) { showError(err); }
      } }, ta, h('div', { class: 'row', style: 'margin-top:8px' }, h('span', { class: 'spacer' }), h('button', { class: 'btn primary' }, 'Enregistrer la note'))) : null);
  }
  function historyCard(history) {
    return h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Historique'),
      history.length ? h('ul', { class: 'timeline' }, history.map((e) => h('li', null, h('b', null, ACTION[e.action] || e.action),
        e.detail && e.detail.from ? ` : ${STATUS[e.detail.from] || e.detail.from} → ${STATUS[e.detail.to] || e.detail.to}` : '',
        h('div', { class: 'sub muted small' }, `${e.actor_email === 'console' ? 'console SQL' : e.actor_email || 'système'} · ${when(e.at)}`)))) : h('p', { class: 'muted small' }, 'Aucun changement enregistré.'));
  }

  async function item(kind, id) {
    const { item: it, canEdit } = await api('item', { kind, id });
    const r = it.record, reload = () => item(kind, id);
    let statusBox;
    if (it.settable.length && canEdit) {
      const sel = h('select', { 'aria-label': 'Nouveau statut' }, it.settable.map((s) => h('option', { value: s, selected: s === r.status }, STATUS[s])));
      statusBox = h('form', { class: 'row', style: 'margin-top:12px', onsubmit: async (e) => {
        e.preventDefault();
        if (sel.value === r.status) return;
        try { await post('set_status', { kind, id, status: sel.value }); toast('Statut mis à jour.'); reload(); } catch (err) { showError(err); }
      } }, sel, h('button', { class: 'btn primary' }, 'Changer'));
    } else if (kind === 'report') {
      statusBox = h('p', { class: 'small muted' }, 'La décision se prend depuis le lien d’examen reçu par e-mail : il génère et envoie le PDF.');
    }
    const c = it.contact;
    const extra = [];
    if (kind === 'report') {
      extra.push(h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Documents PDF'),
        it.documents.length ? table([['Créé le', (d) => when(d.created_at)], ['Exemplaire', (d) => DOC_PURPOSE[d.purpose] || d.purpose], ['Pages', (d) => String(d.pages || '')], ['Taille', (d) => bytes(d.bytes)],
          ['Empreinte', (d) => h('code', { class: 'small', title: d.sha256 }, d.sha256.slice(0, 12) + '…')],
          ['', (d) => (d.kept ? h('a', { class: 'btn', href: `${API}?r=document_file&id=${d.id}&inline=1`, target: '_blank', rel: 'noopener' }, 'Ouvrir') : h('span', { class: 'muted small' }, 'empreinte seule'))]], it.documents)
          : h('p', { class: 'muted small' }, 'Aucun PDF généré pour l’instant : il l’est quand la personne confirme son adresse.')),
        h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Traçabilité du document'),
          it.events.length ? h('ul', { class: 'timeline' }, it.events.map((e) => h('li', null, h('b', null, DOC_EVENT[e.event] || e.event),
            e.detail && e.detail.to ? ` · ${e.detail.to === 'team' ? 'à l’équipe' : 'à la personne'}` : '',
            h('div', { class: 'sub muted small' }, [when(e.at), e.actor, place(e.geo_country, e.geo_city), DEVICE[e.device]].filter(Boolean).join(' · ')))))
            : h('p', { class: 'muted small' }, 'Aucun événement.')),
        h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'E-mails liés'),
          it.emails.length ? h('ul', { class: 'timeline' }, it.emails.map((m) => h('li', null, h('b', null, CATEGORY[m.category] || m.category), ' ', pill(m.status),
            h('div', { class: 'sub muted small' }, `${when(m.created_at)} · ${m.to_email}${m.error ? ' · ' + m.error : ''}`)))) : h('p', { class: 'muted small' }, 'Aucun e-mail journalisé.')));
    }
    if (kind === 'newsletter') {
      extra.push(h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Lettres envoyées'),
        it.deliveries.length ? table([['Date', (x) => when(x.sent_at || x.queued_at)], ['E-mail', (x) => (x.kind === 'issue' ? h('a', { href: `#/issue/${x.issue_id || ''}` }, `${DELIVERY.issue} n° ${x.number}`) : DELIVERY[x.kind])],
          ['Objet', (x) => x.subject || ''], ['État', (x) => [pill(x.status), x.last_error ? h('div', { class: 'sub' }, x.last_error) : null]], ['Clics', (x) => String(x.clicks || 0)]], it.deliveries)
          : h('p', { class: 'muted small' }, 'Rien d’envoyé pour l’instant.')),
        h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Liens ouverts'),
          it.clicks.length ? h('ul', { class: 'timeline' }, it.clicks.map((k) => h('li', null, h('code', null, k.path), h('div', { class: 'sub muted small' }, [when(k.clicked_at), place(k.geo_country), DEVICE[k.device]].filter(Boolean).join(' · ')))))
            : h('p', { class: 'muted small' }, 'Aucun clic pour l’instant.')));
    }
    page(`${KIND[kind]} · ${r.name || r.email}`, `Reçu le ${when(r.created_at)}`, null,
      h('a', { class: 'back', href: '#/inbox' }, '← Toutes les demandes'),
      h('div', { class: 'detail' },
        h('div', null, h('section', { class: 'card' }, h('h2', null, 'Contenu'), fields(r)), extra, notesCard(kind, id, it.notes, canEdit, reload)),
        h('div', null,
          h('section', { class: 'card' }, h('h2', null, 'Statut'), pill(r.status), statusBox),
          c ? h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Personne'),
            h('p', { style: 'margin:0 0 6px' }, h('a', { href: `#/contact/${c.id}` }, c.full_name || c.email)),
            h('p', { class: 'small muted', style: 'margin:0 0 10px' }, `${c.submissions} demande${c.submissions > 1 ? 's' : ''} au total${c.subscribed ? ' · abonnée à la newsletter' : ''}`),
            h('p', { style: 'margin:0 0 10px' }, levelBadge(c.level, c.score)),
            it.others.length ? h('ul', { class: 'timeline' }, it.others.map((o) => h('li', null, h('a', { href: `#/item/${o.kind}/${o.id}` }, o.kind === 'newsletter' ? KIND.newsletter : `${KIND[o.kind]} · ${code(o.topic)}`), ' ', pill(o.status), h('div', { class: 'sub muted small' }, when(o.created_at))))) : null) : null,
          contextCard(it.context),
          historyCard(it.history))));
  }

  async function contacts() {
    const p = hashParams();
    const f = { q: p.get('q') || '', page: p.get('page') || '1' };
    const d = await api('contacts', f);
    const search = h('input', { type: 'search', placeholder: 'Nom, e-mail, organisation…', value: f.q, 'aria-label': 'Recherche' });
    const apply = (pg = 1) => go('#/contacts?' + new URLSearchParams(Object.entries({ q: search.value.trim(), page: pg > 1 ? pg : '' }).filter(([, v]) => v)));
    page('Contacts', 'Une fiche par personne, reliée à toutes ses demandes.', exportBtn('contacts'),
      h('section', { class: 'card' },
        h('form', { class: 'row', style: 'margin-bottom:12px', onsubmit: (e) => { e.preventDefault(); apply(); } }, search, h('button', { class: 'btn primary' }, 'Rechercher')),
        table([['Personne', (r) => [r.full_name || h('span', { class: 'muted' }, '—'), h('div', { class: 'sub' }, r.email)]], ['Organisation', (r) => r.organization || ''],
          ['Pays', (r) => [r.country ? regionName(r.country) : '', r.geo_country && r.geo_country !== r.country ? h('div', { class: 'sub' }, 'réseau : ' + regionName(r.geo_country)) : null]],
          ['Intérêt', (r) => levelBadge(r.level, r.score)], ['Demandes', (r) => String(r.submissions)], ['Newsletter', (r) => (r.subscribed ? pill('SUBSCRIBED') : '')], ['Dernière demande', (r) => when(r.last_submission_at)]],
          d.rows, (r) => go(`#/contact/${r.id}`)),
        pager(d, apply)));
  }

  async function contact(id) {
    const d = await api('contact', { id });
    const c = d.contact, reload = () => contact(id);
    let erase = null;
    if (d.canErase && !c.erased_at) {
      const confirmInput = h('input', { type: 'email', placeholder: 'Retapez l’adresse e-mail pour confirmer', 'aria-label': 'Confirmation', style: 'flex:1;min-width:240px' });
      erase = h('section', { class: 'card danger-zone', style: 'margin-top:16px' }, h('h2', null, 'Droit à l’effacement'),
        h('p', { class: 'small muted' }, 'Sur demande de la personne : ses données personnelles sont remplacées dans toutes les tables et ses notes supprimées. L’opération est définitive et inscrite au journal.'),
        h('form', { class: 'row', onsubmit: async (e) => {
          e.preventDefault();
          try { await post('erase_contact', { id, confirm: confirmInput.value.trim().toLowerCase() }); toast('Données effacées.'); go('#/contacts'); } catch (err) { showError(err); }
        } }, confirmInput, h('button', { class: 'btn danger' }, 'Effacer définitivement')));
    }
    const TL = { submission: 'Demande', email: 'E-mail', newsletter: 'Newsletter', click: 'Clic', document: 'Document', note: 'Note' };
    const tlLabel = (t) => t.type === 'submission' ? `${KIND[t.subtype]}${t.title && t.subtype !== 'newsletter' ? ' · ' + (t.subtype === 'report' ? crop(t.title) : code(t.title)) : ''}`
      : t.type === 'email' ? CATEGORY[t.subtype] || t.subtype : t.type === 'newsletter' ? `${DELIVERY[t.subtype] || t.subtype}${t.subtype === 'issue' ? ' · ' + t.title : ''}`
      : t.type === 'click' ? `Clic sur ${t.title}` : t.type === 'document' ? `${DOC_EVENT[t.subtype] || t.subtype} · ${t.title}` : `Note : ${t.title}`;
    const tlLink = (t) => (t.ref_type === 'person' || t.ref_type === 'email' ? null : t.ref_type === 'report' ? `#/item/report/${t.ref_id}` : t.type === 'submission' ? `#/item/${t.subtype}/${t.ref_id}` : null);
    const e = d.engagement;
    page(c.full_name || c.email, c.erased_at ? `Données effacées le ${when(c.erased_at)}` : `Premier contact le ${when(c.first_seen_at)}`, c.erased_at ? null : levelBadge(c.level, c.score),
      h('a', { class: 'back', href: '#/contacts' }, '← Tous les contacts'),
      h('div', { class: 'detail' },
        h('div', null,
          h('section', { class: 'card' }, h('h2', null, 'Demandes'), table([['Reçu le', (r) => when(r.created_at)], ['Type', (r) => h('span', { class: 'kind' }, KIND[r.kind])], ['Sujet', (r) => code(r.topic)], ['Statut', (r) => pill(r.status)]],
            d.submissions, (r) => go(`#/item/${r.kind}/${r.id}`))),
          h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Chronologie complète'),
            d.timeline.length ? h('ul', { class: 'timeline' }, d.timeline.map((t) => { const href = tlLink(t); return h('li', null, h('span', { class: 'kind' }, TL[t.type] || t.type), ' ', href ? h('a', { href }, tlLabel(t)) : tlLabel(t),
              t.detail && STATUS[t.detail] ? [' ', pill(t.detail)] : '', h('div', { class: 'sub muted small' }, when(t.at))); }))
              : h('p', { class: 'muted small' }, 'Rien pour l’instant.')),
          notesCard('person', id, d.notes, d.canEdit, reload)),
        h('div', null, h('section', { class: 'card' }, h('h2', null, 'Fiche'), fields(c)),
          e ? h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Score d’intérêt : ' + e.score),
            kv([['Devis', String(e.quotes)], ['Démonstrations', String(e.demos)], ['Rapports PDF confirmés', String(e.reports)], ['Messages', String(e.messages)], ['Newsletter confirmée', e.subscriber ? 'oui' : 'non'], ['Clics dans la newsletter', String(e.clicks)]]),
            h('p', { class: 'small muted', style: 'margin:10px 0 0' }, 'Devis 30, démonstration 25, rapport 20, message 15, abonnement 10, 3 par clic (30 au plus), 10 si actif ces 30 derniers jours. Chaud à partir de 50, tiède à partir de 25.')) : null,
          d.places.length ? h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Lieux et appareils'),
            h('ul', { class: 'timeline' }, d.places.map((x) => h('li', null, place(x.geo_country, x.geo_city) || h('span', { class: 'muted' }, 'lieu inconnu'),
              h('div', { class: 'sub muted small' }, [when(x.created_at), DEVICE[x.device], x.os, x.browser, x.referrer_host ? 'venu de ' + x.referrer_host : null, x.utm_campaign ? 'campagne ' + x.utm_campaign : null].filter(Boolean).join(' · ')))))) : null,
          historyCard(d.history), erase)));
  }

  async function newsletter() {
    const d = await api('newsletter_overview');
    const st = d.stats, fl = d.flow;
    const canEdit = state.me.role !== 'viewer';
    const run = canEdit ? h('button', { class: 'btn primary', onclick: async (ev) => {
      ev.target.disabled = true; ev.target.textContent = 'Envoi en cours…';
      try {
        const r = await post('newsletter_run');
        const p = r.planned, n = r.sent;
        toast([p.daily ? `Édition du jour créée (${p.daily.recipients} destinataire${p.daily.recipients > 1 ? 's' : ''})` : 'Pas de nouvel article à envoyer', `${n.sent} e-mail${n.sent > 1 ? 's' : ''} envoyé${n.sent > 1 ? 's' : ''}`, n.remaining ? `${n.remaining} en file` : null].filter(Boolean).join(' · '));
        newsletter();
      } catch (e) { showError(e); ev.target.disabled = false; ev.target.textContent = 'Lancer l’envoi maintenant'; }
    } }, 'Lancer l’envoi maintenant') : null;
    const kpi = (label, value, note, href) => h(href ? 'a' : 'div', { class: 'card kpi', href }, h('span', null, label), h('b', null, typeof value === 'number' ? nf.format(value) : value), note ? h('em', null, note) : null);
    page('Newsletter', 'Chaque matin, les articles parus le jour même ; chaque vendredi, la semaine pour ceux qui l’ont choisie.', [canEdit ? h('a', { class: 'btn', href: '#/compose' }, 'Composer une édition') : null, run],
      h('div', { class: 'grid g4' },
        kpi('Abonnés confirmés', st.subscribed, `${st.daily} chaque matin · ${st.weekly} le vendredi`, '#/subscribers?status=SUBSCRIBED'),
        kpi('À confirmer', st.pending, 'lien envoyé, un rappel après 48 h', '#/subscribers?status=PENDING'),
        kpi('Lettres envoyées, 30 j', fl.sent30, fl.failed30 ? `${fl.failed30} en échec` : 'aucun échec'),
        kpi('Lecteurs qui cliquent, 30 j', pct(fl.clicked30, fl.sent30), plural(fl.clicks30, 'clic au total', 'clics au total'))),
      h('div', { class: 'grid g2', style: 'margin-top:16px' },
        h('section', { class: 'card' }, h('h2', null, 'Éditions'),
          table([['N°', (i) => String(i.number)], ['Édition', (i) => [ISSUE_KIND[i.kind], h('div', { class: 'sub' }, dd.format(new Date(i.edition_date)))]], ['Objet', (i) => [i.subject_fr, h('div', { class: 'sub' }, `${i.articles} article${i.articles > 1 ? 's' : ''}`)]],
            ['Envoi', (i) => [pill(i.status), h('div', { class: 'sub' }, `${i.sent}/${i.recipients}${i.failed ? ' · ' + i.failed + ' échec' + (i.failed > 1 ? 's' : '') : ''}`)]], ['Clics', (i) => String(i.clicks)]], d.issues, (i) => go(`#/issue/${i.id}`))),
        h('div', null,
          h('section', { class: 'card' }, h('h2', null, 'Abonnés'),
            kv([['Confirmés', nf.format(st.subscribed)], ['Langue', `${st.fr} en français · ${st.en} en anglais`], ['En attente de confirmation', nf.format(st.pending)], ['Désabonnés', nf.format(st.unsubscribed)], ['Adresses en échec mises de côté', nf.format(st.bounced)]]),
            h('p', { style: 'margin:12px 0 0' }, h('a', { href: '#/subscribers' }, 'Voir tous les abonnés →'))),
          h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'File d’envoi'),
            d.queue.length ? h('ul', { class: 'timeline' }, d.queue.map((q) => h('li', null, h('b', null, DELIVERY[q.kind] || q.kind), ` : ${q.n}`, h('div', { class: 'sub muted small' }, 'prochain envoi possible ' + when(q.next)))))
              : h('p', { class: 'muted small' }, 'Rien en attente. L’envoi automatique passe chaque matin vers 6 h, heure du Cameroun.')))));
  }

  async function subscribers() {
    const p = hashParams();
    const f = { status: p.get('status') || '', q: p.get('q') || '', page: p.get('page') || '1' };
    const d = await api('subscribers', f);
    const sel = h('select', { 'aria-label': 'Statut' }, h('option', { value: '' }, 'Tous'), ['SUBSCRIBED', 'PENDING', 'UNSUBSCRIBED'].map((s) => h('option', { value: s, selected: f.status === s }, STATUS[s])));
    const search = h('input', { type: 'search', placeholder: 'E-mail…', value: f.q, 'aria-label': 'Recherche' });
    const apply = (pg = 1) => go('#/subscribers?' + new URLSearchParams(Object.entries({ status: sel.value, q: search.value.trim(), page: pg > 1 ? pg : '' }).filter(([, v]) => v)));
    sel.onchange = () => apply();
    page('Abonnés', 'Inscriptions, confirmations et consentements. Seule la personne peut se réabonner.', exportBtn('subscribers'),
      h('section', { class: 'card' },
        h('form', { class: 'row', style: 'margin-bottom:12px', onsubmit: (e) => { e.preventDefault(); apply(); } }, sel, search, h('button', { class: 'btn primary' }, 'Filtrer')),
        table([['E-mail', (r) => [r.email, h('div', { class: 'sub' }, `${(r.language || '').toUpperCase()} · ${FREQ[r.frequency] || ''}`)]],
          ['Statut', (r) => [pill(r.status), r.unsubscribe_reason ? h('div', { class: 'sub' }, REASON[r.unsubscribe_reason] || r.unsubscribe_reason) : null]],
          ['Inscrit le', (r) => [when(r.created_at), r.confirmed_at ? h('div', { class: 'sub' }, 'confirmé le ' + when(r.confirmed_at)) : null]],
          ['Pays', (r) => [place(r.geo_country, r.geo_city), r.device ? h('div', { class: 'sub' }, DEVICE[r.device]) : null]],
          ['Reçues', (r) => [String(r.sends || 0), r.last_sent_at ? h('div', { class: 'sub' }, 'dernière ' + when(r.last_sent_at)) : null]], ['Clics', (r) => String(r.clicks || 0)]],
          d.rows, (r) => go(`#/item/newsletter/${r.id}`)),
        pager(d, apply)));
  }

  async function issue(id) {
    const d = await api('issue', { id });
    const i = d.issue;
    const canEdit = state.me.role !== 'viewer';
    const frame = h('iframe', { class: 'mail-preview', title: 'Aperçu de l’e-mail', sandbox: '' });
    const subj = h('p', { class: 'small muted', style: 'margin:0 0 8px' });
    const show = async (lang) => { try { const r = await api('issue_preview', { id, lang }); frame.srcdoc = r.html; subj.textContent = 'Objet : ' + r.subject; } catch (e) { showError(e); } };
    const langSel = h('select', { 'aria-label': 'Langue de l’aperçu', onchange: (e) => show(e.target.value) }, h('option', { value: 'fr' }, 'Français'), h('option', { value: 'en' }, 'Anglais'));
    const cancel = canEdit && (i.status === 'QUEUED' || i.status === 'SENDING') ? h('button', { class: 'btn danger', onclick: async () => {
      if (!confirm('Annuler les envois qui restent pour cette édition ?')) return;
      try { await post('newsletter_cancel', { id }); toast('Édition annulée.'); issue(id); } catch (e) { showError(e); }
    } }, 'Annuler les envois restants') : null;
    page(`Édition n° ${i.number}`, `${ISSUE_KIND[i.kind]} du ${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' }).format(new Date(i.edition_date))}`, cancel,
      h('a', { class: 'back', href: '#/newsletter' }, '← Newsletter'),
      h('div', { class: 'detail' },
        h('div', null,
          h('section', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:8px' }, h('h2', { style: 'margin:0' }, 'Aperçu'), langSel), subj, frame),
          h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Destinataires'),
            table([['E-mail', (x) => [x.email, h('div', { class: 'sub' }, (x.language || '').toUpperCase())]], ['État', (x) => [pill(x.status), x.last_error ? h('div', { class: 'sub' }, x.last_error) : null]],
              ['Envoyé le', (x) => when(x.sent_at)], ['Clics', (x) => String(x.clicks || 0)]], d.deliveries, (x) => go(`#/item/newsletter/${x.subscriber_id}`)))),
        h('div', null,
          h('section', { class: 'card' }, h('h2', null, 'Résultats'), pill(i.status),
            kv([['Destinataires', nf.format(i.recipients)], ['Envoyés', nf.format(i.sent)], ['Échecs', nf.format(i.failed)], ['Clics', nf.format(i.clicks)], ['Lecteurs qui cliquent', pct(new Set(d.deliveries.filter((x) => x.clicks).map((x) => x.id)).size, i.sent)],
              ['Créée le', when(i.created_at)], ['Terminée le', when(i.completed_at)], ['Composée par', i.created_by_email || 'envoi automatique']])),
          h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Articles'),
            h('ul', { class: 'timeline' }, (i.articles || []).map((a) => h('li', null, h('a', { href: `https://agro.djalumo.com/fr/insights/${a.slug}`, target: '_blank', rel: 'noopener' }, a.title.fr), h('div', { class: 'sub muted small' }, a.rubric.fr + ' · ' + a.date))))),
          h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Pages ouvertes'),
            d.paths.length ? table([['Page', (x) => h('code', null, x.path)], ['Clics', (x) => String(x.clicks)], ['Lecteurs', (x) => String(x.readers)]], d.paths) : h('p', { class: 'muted small' }, 'Aucun clic pour l’instant.')))));
    show('fr');
  }

  async function compose() {
    if (state.me.role === 'viewer') { toast(ERRORS.forbidden_role, true); return go('#/newsletter'); }
    const d = await api('articles');
    const picked = new Set();
    const list = h('ul', { class: 'picks' }, d.articles.map((a) => {
      const cb = h('input', { type: 'checkbox', value: a.slug, onchange: (e) => { if (e.target.checked) { if (picked.size >= 8) { e.target.checked = false; return toast('Huit articles au plus.', true); } picked.add(a.slug); } else picked.delete(a.slug); } });
      return h('li', null, h('label', null, cb, h('span', null, h('b', null, a.title.fr), h('div', { class: 'sub muted small' }, `${a.rubric.fr} · ${dd.format(new Date(a.date))}${a.lastSent ? ' · déjà envoyé le ' + dd.format(new Date(a.lastSent)) : ''}`))));
    }));
    const inp = (ph, max) => h('input', { type: 'text', placeholder: ph, maxlength: max, style: 'width:100%' });
    const ta = (ph) => h('textarea', { placeholder: ph, maxlength: 600 });
    const sFr = inp('Objet en français (facultatif : le titre du premier article par défaut)', 200), sEn = inp('Objet en anglais (facultatif)', 200);
    const iFr = ta('Introduction en français (facultatif)'), iEn = ta('Introduction en anglais (facultatif)');
    const aud = h('select', { 'aria-label': 'Destinataires' }, h('option', { value: 'all' }, 'Tous les abonnés confirmés'), h('option', { value: 'daily' }, 'Abonnés du matin'), h('option', { value: 'weekly' }, 'Abonnés du vendredi'));
    const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Envoyer l’édition');
    page('Composer une édition', 'Choisissez les articles ; chaque abonné reçoit l’édition dans sa langue.', null,
      h('a', { class: 'back', href: '#/newsletter' }, '← Newsletter'),
      h('form', { class: 'detail', onsubmit: async (e) => {
        e.preventDefault();
        if (!picked.size) return toast('Choisissez au moins un article.', true);
        if (!confirm(`Envoyer cette édition (${picked.size} article${picked.size > 1 ? 's' : ''}) maintenant ?`)) return;
        btn.disabled = true; btn.textContent = 'Envoi en cours…';
        try {
          const order = d.articles.map((a) => a.slug).filter((x) => picked.has(x));
          const r = await post('newsletter_issue', { slugs: order, subjectFr: sFr.value, subjectEn: sEn.value, introFr: iFr.value, introEn: iEn.value, audience: aud.value });
          toast(`Édition n° ${r.issue.number} : ${r.sent.sent} envoyée${r.sent.sent > 1 ? 's' : ''} sur ${r.issue.recipients}.`);
          go(`#/issue/${r.issue.id}`);
        } catch (err) { showError(err); btn.disabled = false; btn.textContent = 'Envoyer l’édition'; }
      } },
        h('section', { class: 'card' }, h('h2', null, 'Articles'), list),
        h('section', { class: 'card' }, h('h2', null, 'Message'),
          h('label', { class: 'f' }, 'Destinataires', aud), h('label', { class: 'f', style: 'margin-top:10px' }, 'Objet', sFr), h('label', { class: 'f', style: 'margin-top:6px' }, ' ', sEn),
          h('label', { class: 'f', style: 'margin-top:10px' }, 'Introduction', iFr), h('label', { class: 'f', style: 'margin-top:6px' }, ' ', iEn),
          h('div', { class: 'row', style: 'margin-top:14px' }, btn))));
  }

  async function documents() {
    const p = hashParams();
    const f = { q: p.get('q') || '', page: p.get('page') || '1' };
    const d = await api('documents', f);
    const search = h('input', { type: 'search', placeholder: 'Nom, e-mail, référence, culture…', value: f.q, 'aria-label': 'Recherche' });
    const apply = (pg = 1) => go('#/documents?' + new URLSearchParams(Object.entries({ q: search.value.trim(), page: pg > 1 ? pg : '' }).filter(([, v]) => v)));
    const sm = d.summary;
    page('Documents PDF', `Rapports du Planificateur : ${plural(sm.total, 'PDF généré', 'PDF générés')}, ${plural(sm.delivered, 'envoyé', 'envoyés')}, ${plural(sm.downloads, 'téléchargement', 'téléchargements')} · ${bytes(sm.bytes)} conservés.`, exportBtn('documents'),
      h('section', { class: 'card' },
        h('form', { class: 'row', style: 'margin-bottom:12px', onsubmit: (e) => { e.preventDefault(); apply(); } }, search, h('button', { class: 'btn primary' }, 'Rechercher')),
        table([['Créé le', (r) => when(r.created_at)], ['Référence', (r) => [h('b', null, r.ref), h('div', { class: 'sub' }, crop(r.crop))]], ['Personne', (r) => [r.name, h('div', { class: 'sub' }, r.email)]],
          ['Exemplaire', (r) => [DOC_PURPOSE[r.purpose] || r.purpose, h('div', { class: 'sub' }, `${r.pages || '?'} pages · ${bytes(r.bytes)} · ${(r.lang || '').toUpperCase()}`)]],
          ['Suivi', (r) => [pill(r.status), h('div', { class: 'sub' }, `${r.emailed ? 'envoyé par e-mail' : 'non envoyé'}${r.purpose === 'delivery' ? ' · ' + r.downloads + ' téléchargement' + (r.downloads > 1 ? 's' : '') : ''}`)]],
          ['Pays', (r) => place(r.geo_country)],
          ['', (r) => (r.kept ? h('a', { class: 'btn', href: `${API}?r=document_file&id=${r.id}&inline=1`, target: '_blank', rel: 'noopener', onclick: (e) => e.stopPropagation() }, 'Ouvrir') : '')]],
          d.rows, (r) => go(`#/item/report/${r.report_id}`)),
        pager(d, apply)));
  }

  async function planner() {
    const p = hashParams();
    const days = Number(p.get('days')) || 90;
    const d = await api('planner', { days });
    const sel = h('select', { 'aria-label': 'Période', onchange: (e) => go('#/planner?days=' + e.target.value) }, [[7, '7 derniers jours'], [30, '30 derniers jours'], [90, '90 derniers jours'], [365, '12 derniers mois']].map(([v, l]) => h('option', { value: v, selected: v === days }, l)));
    const t = d.totals;
    const kpi = (label, value, note) => h('div', { class: 'card kpi' }, h('span', null, label), h('b', null, typeof value === 'number' ? nf.format(value) : value), note ? h('em', null, note) : null);
    const WATER = { rainfed: 'Pluie', manual: 'Arrosage manuel', existing: 'Irrigation existante', pump: 'Motopompe', drip: 'Goutte-à-goutte' };
    const SYSTEM = { open: 'Plein champ', net: 'Filet', greenhouse: 'Serre' };
    const MODE = { crop: 'Par la surface', budget: 'Par le budget' };
    page('Planificateur de saison', 'Usage anonyme : les réglages de chaque plan simulé, sans aucune personne.', [sel, exportBtn('planner')],
      h('div', { class: 'grid g4' },
        kpi('Plans simulés', t.runs, `dont ${t.week} ces 7 derniers jours`), kpi('Visites distinctes', t.sessions, 'un onglet compte pour une visite'),
        kpi('Pays', t.countries, 'vus par le réseau'), kpi('Demandes de rapport PDF', d.conversion.reports, t.sessions ? pct(d.conversion.reports, t.sessions) + ' des visites' : null)),
      h('div', { class: 'grid g2', style: 'margin-top:16px' },
        h('section', { class: 'card' }, h('h2', null, 'Plans simulés par semaine'), weekChart(d.weeks, 'Plans simulés par semaine sur 12 semaines')),
        h('section', { class: 'card' }, h('h2', null, 'Cultures'), bars(d.crops, crop))),
      h('div', { class: 'grid g3', style: 'margin-top:16px' },
        h('section', { class: 'card' }, h('h2', null, 'Pays'), bars(d.countries, (c) => place(c))),
        h('section', { class: 'card' }, h('h2', null, 'Eau'), bars(d.water, (k) => WATER[k] || k)),
        h('section', { class: 'card' }, h('h2', null, 'Conduite'), bars(d.systems, (k) => SYSTEM[k] || k)),
        h('section', { class: 'card' }, h('h2', null, 'Monnaie'), bars(d.currencies)),
        h('section', { class: 'card' }, h('h2', null, 'Mode'), bars(d.modes, (k) => MODE[k] || k)),
        h('section', { class: 'card' }, h('h2', null, 'Appareil'), bars(d.devices, (k) => DEVICE[k] || k))),
      h('div', { class: 'grid g2', style: 'margin-top:16px' },
        h('section', { class: 'card' }, h('h2', null, 'Mois de départ visés'), bars(d.startMonths, (k) => new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(k + '-15')))),
        h('section', { class: 'card' }, h('h2', null, 'Surfaces'), kv([['Surface médiane', d.area && d.area.median_ha != null ? nf.format(Math.round(d.area.median_ha * 100) / 100) + ' ha' : '—'], ['Plus grande surface', d.area && d.area.max_ha != null ? nf.format(+d.area.max_ha) + ' ha' : '—']]))),
      h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Derniers plans'),
        table([['Date', (r) => when(r.created_at)], ['Culture', (r) => [crop(r.crop), r.product ? h('div', { class: 'sub' }, code(r.product)) : null]],
          ['Plan', (r) => (r.mode === 'crop' ? (r.area_ha != null ? nf.format(+r.area_ha) + ' ha' : '') : (r.capital != null ? nf.format(+r.capital) + ' ' + (r.currency || '') : ''))],
          ['Conduite', (r) => [SYSTEM[r.system] || r.system || '', h('div', { class: 'sub' }, WATER[r.water] || r.water || '')]], ['Départ', (r) => (r.start_month ? new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' }).format(new Date(r.start_month)) : '')],
          ['Résultat', (r) => PLAN_STATE[r.state] || code(r.state)], ['Lieu', (r) => [place(r.geo_country), h('div', { class: 'sub' }, [DEVICE[r.device], (r.ui_lang || '').toUpperCase()].filter(Boolean).join(' · '))]]], d.recent)));
  }

  async function emails() {
    const p = hashParams();
    const f = { category: p.get('category') || '', status: p.get('status') || '', q: p.get('q') || '', page: p.get('page') || '1' };
    const d = await api('emails', f);
    const cat = h('select', { 'aria-label': 'Catégorie' }, h('option', { value: '' }, 'Toutes les catégories'), Object.keys(CATEGORY).map((k) => h('option', { value: k, selected: f.category === k }, CATEGORY[k])));
    const st = h('select', { 'aria-label': 'État' }, h('option', { value: '' }, 'Tous les états'), ['SENT', 'FAILED', 'SKIPPED'].map((k) => h('option', { value: k, selected: f.status === k }, STATUS[k])));
    const search = h('input', { type: 'search', placeholder: 'Destinataire ou objet…', value: f.q, 'aria-label': 'Recherche' });
    const apply = (pg = 1) => go('#/emails?' + new URLSearchParams(Object.entries({ category: cat.value, status: st.value, q: search.value.trim(), page: pg > 1 ? pg : '' }).filter(([, v]) => v)));
    cat.onchange = () => apply(); st.onchange = () => apply();
    page('E-mails envoyés', 'Journal de chaque message envoyé par la plateforme, avec la réponse du serveur de messagerie.', exportBtn('emails'),
      d.byCategory.length ? h('section', { class: 'card', style: 'margin-bottom:16px' }, h('h2', null, '30 derniers jours'),
        h('div', { class: 'chips' }, d.byCategory.map((c) => h('a', { class: 'chip', href: '#/emails?category=' + c.category }, CATEGORY[c.category] || c.category, h('b', null, ' ' + nf.format(c.n)), c.failed ? h('em', null, ` · ${c.failed} échec${c.failed > 1 ? 's' : ''}`) : null)))) : null,
      h('section', { class: 'card' },
        h('form', { class: 'row', style: 'margin-bottom:12px', onsubmit: (e) => { e.preventDefault(); apply(); } }, cat, st, search, h('button', { class: 'btn primary' }, 'Filtrer')),
        table([['Envoyé le', (r) => when(r.created_at)], ['Catégorie', (r) => CATEGORY[r.category] || r.category], ['Destinataire', (r) => r.contact_id ? h('a', { href: `#/contact/${r.contact_id}` }, r.to_email) : r.to_email],
          ['Objet', (r) => [r.subject, r.attachments ? h('div', { class: 'sub' }, `${r.attachments} pièce${r.attachments > 1 ? 's' : ''} jointe${r.attachments > 1 ? 's' : ''}`) : null]], ['État', (r) => [pill(r.status), r.error ? h('div', { class: 'sub' }, r.error) : null]]], d.rows),
        pager(d, apply)));
  }


  async function team(shown) {
    const d = await api('team');
    const email = h('input', { type: 'email', required: true, placeholder: 'adresse@exemple.com' });
    const name = h('input', { type: 'text', placeholder: 'facultatif', maxlength: '80' });
    const user = h('input', { type: 'text', placeholder: 'par exemple amina.k', maxlength: '32', pattern: '[a-z0-9._\\-]{3,32}', autocapitalize: 'none', spellcheck: 'false', autocomplete: 'off' });
    const pw = h('input', { type: 'text', value: newPassword(), maxlength: '128', autocomplete: 'off', spellcheck: 'false', style: 'font-family:ui-monospace,Menlo,monospace;flex:1;min-width:0' });
    const role = h('select', { 'aria-label': 'Rôle' }, ['viewer', 'editor', 'owner'].map((r) => h('option', { value: r }, ROLE[r])));
    const update = async (id, changes) => { try { await post('team_update', { id, ...changes }); toast('Accès mis à jour.'); team(); } catch (e) { showError(e); team(); } };
    const reset = async (r) => {
      const password = newPassword();
      try { await post('team_password', { id: r.id, password }); toast('Nouveau mot de passe provisoire créé. Les sessions de la personne sont fermées.'); team({ email: r.email, username: r.username, password }); }
      catch (e) { showError(e); }
    };
    const ways = (r) => [r.has_password ? (r.must_change_password ? 'mot de passe provisoire' : 'mot de passe') : null, r.passkeys ? `Face ID (${r.passkeys})` : null, 'lien e-mail'].filter(Boolean).join(', ');
    page('Équipe', 'Qui peut entrer dans l’administration, avec quel rôle et comment.', null,
      shown ? credentialsCard(shown) : null,
      h('section', { class: 'card', style: shown ? 'margin-top:16px' : null },
        table([['Personne', (r) => [r.display_name || h('span', { class: 'muted' }, r.email), h('div', { class: 'sub' }, r.username ? `${r.username} · ${r.email}` : r.email)]],
          ['Rôle', (r) => h('select', { 'aria-label': 'Rôle de ' + r.email, disabled: !r.active, onchange: (e) => update(r.id, { role: e.target.value }) }, ['viewer', 'editor', 'owner'].map((x) => h('option', { value: x, selected: x === r.role }, ROLE[x])))],
          ['Connexion', (r) => h('span', { class: 'small' }, ways(r))],
          ['Dernière connexion', (r) => when(r.last_login_at) || h('span', { class: 'muted' }, 'jamais')],
          ['', (r) => r.id === state.me.id ? h('span', { class: 'muted small' }, 'vous') : h('div', { class: 'row', style: 'justify-content:flex-end' },
            r.active ? h('button', { class: 'btn', onclick: () => reset(r) }, 'Mot de passe provisoire') : null,
            h('button', { class: 'btn' + (r.active ? ' danger' : ''), onclick: () => update(r.id, { active: !r.active }) }, r.active ? 'Retirer l’accès' : 'Rétablir'))]],
          d.team)),
      h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Donner un accès'),
        h('p', { class: 'small muted' }, Object.entries(ROLE_HELP).map(([k, v]) => `${ROLE[k]} : ${v}.`).join(' ') + ' La personne se connecte avec son identifiant et le mot de passe provisoire, qu’elle remplace à la première connexion ; elle peut ensuite ajouter Face ID.'),
        h('form', { class: 'grid2', style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end', onsubmit: async (e) => {
          e.preventDefault();
          const c = { email: email.value.trim().toLowerCase(), username: user.value.trim().toLowerCase() || undefined, password: pw.value };
          try { await post('team_add', { ...c, role: role.value, displayName: name.value || undefined }); toast('Accès créé.'); team(c); } catch (err) { showError(err); }
        } },
          h('label', { class: 'f' }, 'Adresse e-mail', email), h('label', { class: 'f' }, 'Nom', name),
          h('label', { class: 'f' }, 'Identifiant (facultatif)', user),
          h('label', { class: 'f' }, 'Mot de passe provisoire', h('div', { class: 'row', style: 'flex-wrap:nowrap' }, pw, h('button', { class: 'btn', type: 'button', onclick: () => { pw.value = newPassword(); } }, 'Générer'))),
          h('label', { class: 'f' }, 'Rôle', role), h('button', { class: 'btn primary' }, 'Créer l’accès'))));
  }

  async function audit() {
    const p = hashParams();
    const f = { action: p.get('action') || '', page: p.get('page') || '1' };
    const d = await api('audit', f);
    const sel = h('select', { 'aria-label': 'Action' }, [['', 'Toutes les actions'], ['auth', 'Connexions'], ['status', 'Statuts'], ['note', 'Notes'], ['person', 'Effacements'], ['data', 'Exports'], ['admin', 'Équipe']].map(([v, l]) => h('option', { value: v, selected: f.action === v }, l)));
    const apply = (pg = 1) => go('#/audit?' + new URLSearchParams(Object.entries({ action: sel.value, page: pg > 1 ? pg : '' }).filter(([, v]) => v)));
    sel.onchange = () => apply();
    const target = (r) => {
      if (!r.entity_type) return '';
      if (KIND_STATUSES[r.entity_type] && r.entity_id) return h('a', { href: `#/item/${r.entity_type}/${r.entity_id}` }, KIND[r.entity_type]);
      if (r.entity_type === 'person' && r.entity_id) return h('a', { href: `#/contact/${r.entity_id}` }, 'Personne');
      return r.entity_type === 'export' ? { inbox: 'Demandes', contacts: 'Contacts', subscribers: 'Abonnés' }[r.entity_id] || r.entity_id : { admin: 'Compte', session: 'Session' }[r.entity_type] || code(r.entity_type);
    };
    const detail = (r) => {
      const x = r.detail || {};
      if (x.from && x.to && typeof x.from === 'string') return `${STATUS[x.from] || x.from} → ${STATUS[x.to] || x.to}`;
      if (x.rows !== undefined) return `${x.rows} lignes`;
      if (x.email) return `${x.email} (${ROLE[x.role] || x.role})`;
      if (x.to && typeof x.to === 'object') return `${ROLE[x.to.role]}, ${x.to.active ? 'actif' : 'inactif'}`;
      if (x.reason) return x.reason;
      return '';
    };
    page('Journal', 'Chaque connexion et chaque modification, horodatées. Ce journal ne peut être ni modifié ni effacé.', null,
      h('section', { class: 'card' }, h('div', { class: 'row', style: 'margin-bottom:12px' }, sel),
        table([['Date', (r) => when(r.at)], ['Par', (r) => (r.actor_email === 'console' ? 'console SQL' : r.actor_email || 'anonyme')], ['Action', (r) => ACTION[r.action] || r.action], ['Objet', target], ['Détail', detail]], d.rows),
        pager(d, apply)));
  }

  async function database() {
    const d = await api('database');
    page('Base de données', `PostgreSQL ${d.info.version} · ${bytes(d.info.bytes)} au total · relevé le ${when(d.info.now)}`, null,
      h('div', { class: 'grid g2' },
        h('section', { class: 'card' }, h('h2', null, 'Tables'),
          table([['Table', (r) => [h('b', null, r.name), TABLES[r.name] || r.comment ? h('div', { class: 'sub' }, TABLES[r.name] || r.comment) : null]], ['Lignes', (r) => nf.format(r.rows)], ['Taille', (r) => bytes(r.bytes)]], d.tables)),
        h('section', { class: 'card' }, h('h2', null, 'Versions du schéma'),
          h('p', { class: 'small muted' }, 'Chaque évolution de la base est un fichier numéroté, appliqué une seule fois au déploiement et vérifié par empreinte.'),
          table([['Version', (r) => String(r.version).padStart(4, '0')], ['Nom', (r) => code(r.name)], ['Appliquée le', (r) => when(r.applied_at)]], d.migrations))));
  }

  function passwordSection() {
    const has = !!state.me.has_password;
    const cur = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    const a = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: '12' });
    const b = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: '12' });
    const btn = h('button', { class: 'btn primary', type: 'submit' }, has ? 'Changer le mot de passe' : 'Définir le mot de passe');
    return h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Identifiant et mot de passe'),
      h('p', { class: 'small muted' }, `Identifiant : ${state.me.username || state.me.email}. ` + (has
        ? 'Changer le mot de passe ferme vos autres sessions.'
        : 'Aucun mot de passe pour l’instant : vous pouvez en définir un pour vous connecter depuis n’importe quel appareil.')),
      h('form', { class: 'row', style: 'align-items:flex-end', onsubmit: async (ev) => {
        ev.preventDefault();
        if (a.value !== b.value) return toast(ERRORS.password_mismatch, true);
        btn.disabled = true;
        try { await post('password_change', { current: has ? cur.value : undefined, next: a.value }); state.me.has_password = true; toast('Mot de passe enregistré.'); account(); }
        catch (e) { showError(e); btn.disabled = false; }
      } },
        has ? h('label', { class: 'f', style: 'flex:1;min-width:180px' }, 'Mot de passe actuel', cur) : null,
        h('label', { class: 'f', style: 'flex:1;min-width:180px' }, 'Nouveau mot de passe', a),
        h('label', { class: 'f', style: 'flex:1;min-width:180px' }, 'Confirmez-le', b), btn));
  }
  async function account() {
    const [d, k] = await Promise.all([api('sessions'), api('passkeys')]);
    state.passkeys = k.passkeys.length;
    const ua = (s) => {
      const u = s || '';
      const b = /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'Navigateur';
      const o = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Mac OS X/.test(u) ? 'macOS' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : '';
      return o ? `${b} sur ${o}` : b;
    };
    page('Mon compte', `${state.me.email} · ${ROLE[state.me.role]}`, h('button', { class: 'btn', onclick: logout }, 'Se déconnecter'),
      h('section', { class: 'card' }, h('h2', null, 'Clés d’accès'),
        h('p', { class: 'small muted' }, 'Une clé d’accès vous connecte avec Face ID, Touch ID ou Windows Hello, sans e-mail et sans mot de passe. Sur iPhone et Mac, elle se synchronise par le trousseau iCloud. Ajoutez chaque appareil dont vous vous servez.'),
        k.passkeys.length ? table([['Appareil', (r) => h('b', null, r.name || 'Clé d’accès')], ['Ajoutée le', (r) => when(r.created_at)], ['Dernière connexion', (r) => when(r.last_used_at) || h('span', { class: 'muted' }, 'jamais')],
          ['Synchronisée', (r) => (r.backed_up ? 'oui' : 'non')],
          ['', (r) => h('button', { class: 'btn danger', onclick: async () => { try { await post('passkey_remove', { id: r.id }); toast('Clé d’accès retirée.'); account(); } catch (e) { showError(e); } } }, 'Retirer')]], k.passkeys)
          : h('p', { class: 'small' }, 'Aucune clé d’accès pour l’instant.'),
        passkeySupported() ? h('div', { style: 'margin-top:12px' }, passkeyCard(account)) : h('p', { class: 'small muted' }, ERRORS.passkey_unsupported)),
      passwordSection(),
      h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Sessions'),
        h('p', { class: 'small muted' }, 'Une session ouverte avec une clé d’accès dure 30 jours au plus et se ferme après 7 jours sans activité. Une session ouverte par mot de passe ou par lien e-mail dure 12 heures au plus et se ferme après 2 heures sans activité.'),
        table([['Appareil', (r) => [ua(r.user_agent), h('div', { class: 'sub' }, (r.method === 'passkey' ? 'clé d’accès' : r.method === 'password' ? 'mot de passe' : 'lien e-mail') + (r.id === d.current ? ', cette session' : ''))]], ['Ouverte le', (r) => when(r.created_at)], ['Dernière activité', (r) => when(r.last_seen_at)],
          ['État', (r) => (r.live ? h('span', { class: 'pill SUBSCRIBED' }, 'Ouverte') : h('span', { class: 'pill ARCHIVED' }, 'Fermée'))],
          ['', (r) => (r.live && r.id !== d.current ? h('button', { class: 'btn danger', onclick: async () => { try { await post('revoke_session', { id: r.id }); toast('Session fermée.'); account(); } catch (e) { showError(e); } } }, 'Fermer') : '')]],
          d.sessions.map((s) => ({ ...s, status: s.live ? 'SUBSCRIBED' : 'ARCHIVED' }))),
        h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn', onclick: async () => { try { const r = await post('revoke_others'); toast(`${r.revoked} autre(s) session(s) fermée(s).`); account(); } catch (e) { showError(e); } } }, 'Fermer toutes les autres sessions'))));
  }

  // Router ------------------------------------------------------------------------------------------
  const ROUTES = { dashboard, inbox, contacts, newsletter, subscribers, compose, documents, planner, emails, team, audit, database, account };
  async function route() {
    if (!state.me) return;
    const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
    try {
      if (parts[0] === 'item' && parts[1] && parts[2]) return await item(parts[1], parts[2]);
      if (parts[0] === 'contact' && parts[1]) return await contact(parts[1]);
      if (parts[0] === 'issue' && parts[1]) return await issue(parts[1]);
      const fn = ROUTES[parts[0]] || dashboard;
      await fn();
    } catch (e) {
      if (e.silent) return;
      showError(e);
      if (e.code === 'forbidden_role' || e.code === 'not_found') go('#/dashboard');
    }
  }
  // A login link opened in a tab where the admin page is already loaded arrives as a hash change.
  window.addEventListener('hashchange', () => (/^#t=/.test(location.hash) ? boot() : route()));

  async function boot() {
    const m = location.hash.match(/^#t=([A-Za-z0-9_-]{43})$/);
    if (m) {
      history.replaceState(null, '', '/admin');
      try { return await enter(await post('verify', { token: m[1] })); }
      catch (e) { return login(e.code === 'rate_limited' ? ERRORS.rate_limited : 'Ce lien n’est plus valable (il a déjà servi ou a expiré). Demandez-en un nouveau.'); }
    }
    try { const r = await api('me'); state.me = r.admin; state.passkeys = r.passkeys; if (state.me.must_change_password) return choosePassword(); if (!location.hash || location.hash === '#') location.hash = '#/dashboard'; route(); }
    catch (e) { if (!e.silent) login(ERRORS[e.code] || null); }
  }
  boot();
})();
