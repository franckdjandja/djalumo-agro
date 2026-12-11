/* Djalumo Agro · administration. Plain JavaScript, no dependency. Data is always inserted as text, never as HTML. */
(() => {
  'use strict';
  const API = '/api/admin';
  const app = document.getElementById('app');
  const state = { me: null, todo: null };

  // Labels ----------------------------------------------------------------------------------------
  const KIND = { message: 'Message', demo: 'Démo', quote: 'Devis', report: 'Rapport PDF', newsletter: 'Newsletter', person: 'Personne' };
  const STATUS = {
    NEW: 'Nouveau', CONTACTED: 'Contacté', IN_PROGRESS: 'En cours', COMPLETED: 'Terminé', ARCHIVED: 'Archivé',
    PENDING_EMAIL: 'Adresse à confirmer', PENDING_REVIEW: 'À examiner', SENT: 'Envoyé', REFUSED: 'Refusé',
    SUBSCRIBED: 'Abonné', UNSUBSCRIBED: 'Désabonné', PENDING: 'En attente'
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
    'status.change': 'Statut modifié', 'note.add': 'Note ajoutée', 'person.erase': 'Données personnelles effacées', 'data.export': 'Export',
    'admin.add': 'Administrateur ajouté', 'admin.update': 'Administrateur modifié'
  };
  const FIELD = {
    created_at: 'Reçu le', name: 'Nom', full_name: 'Nom', email: 'E-mail', phone: 'Téléphone', organization: 'Organisation', organization_type: 'Type d’organisation',
    country: 'Pays', role: 'Fonction', subject: 'Objet', interest: 'Intérêt', scale: 'Échelle', contact_method: 'Contact préféré', offer: 'Offre',
    profile: 'Profil', crop: 'Culture', budget: 'Budget', timing: 'Échéance', place: 'Lieu', message: 'Message', ref: 'Référence',
    report_lang: 'Langue du rapport', ui_lang: 'Langue du site', language: 'Langue', plan_input: 'Paramètres du plan', status: 'Statut',
    source: 'Source', consent: 'Consentement', consent_text: 'Texte accepté', consent_at: 'Consentement donné le', confirmed_at: 'Adresse confirmée le',
    decided_at: 'Décidé le', unsubscribed_at: 'Désabonné le', updated_at: 'Mis à jour le', first_seen_at: 'Premier contact', last_seen_at: 'Dernier contact',
    submissions: 'Demandes', subscribed: 'Abonné à la newsletter', last_submission_at: 'Dernière demande', erased_at: 'Effacé le'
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
    rate_limits: 'Compteurs anti-abus des formulaires (adresses réseau hachées).', schema_migrations: 'Versions du schéma déjà appliquées.'
  };
  const SKIP = new Set(['id', 'contact_id', 'plan_summary', 'status']);
  const ERRORS = {
    forbidden_role: 'Votre rôle ne permet pas cette action.', invalid: 'Données incomplètes ou invalides.', not_found: 'Élément introuvable.',
    rate_limited: 'Trop de tentatives. Réessayez dans quelques minutes.', last_owner: 'Impossible : il doit toujours rester un propriétaire actif.',
    already_exists: 'Cette adresse a déjà un accès.', confirmation_mismatch: 'L’adresse de confirmation ne correspond pas.',
    already_erased: 'Ces données sont déjà effacées.', db_not_configured: 'La base de données n’est pas configurée sur le serveur.',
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
    if (!r.ok) throw Object.assign(new Error(j.error), { code: j.error });
    return j;
  }
  async function post(action, body = {}) {
    let r;
    try {
      r = await fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-DJ-Admin': '1', Accept: 'application/json' }, body: JSON.stringify({ action, ...body }) });
    } catch { throw Object.assign(new Error('network'), { code: 'network' }); }
    const j = await r.json().catch(() => ({ error: 'server_error' }));
    if (r.status === 401 && action !== 'verify') { state.me = null; login(); throw Object.assign(new Error('auth'), { code: 'auth', silent: true }); }
    if (!r.ok) throw Object.assign(new Error(j.error), { code: j.error });
    return j;
  }
  const showError = (e) => { if (!e.silent) toast(ERRORS[e.code] || 'Une erreur est survenue.', true); };

  // Login -------------------------------------------------------------------------------------------
  function login(message) {
    document.title = 'Connexion · Djalumo Agro';
    const box = h('div');
    const input = h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email', placeholder: 'vous@djalumo.com', 'aria-label': 'Adresse e-mail' });
    const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Recevoir un lien de connexion');
    const form = h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault(); btn.disabled = true; box.replaceChildren();
        try {
          await post('login_request', { email: input.value });
          box.append(h('p', { class: 'ok' }, 'Si cette adresse a un accès, un lien de connexion vient de lui être envoyé. Il fonctionne une seule fois, pendant 15 minutes. Pensez à regarder dans les courriers indésirables.'));
        } catch (e) { box.append(h('p', { class: 'bad' }, ERRORS[e.code] || 'Adresse invalide.')); }
        btn.disabled = false;
      }
    }, h('label', { class: 'f' }, 'Adresse e-mail', input), btn);
    app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'card' },
      h('div', { class: 'brand' }, h('span', { class: 'd' }, 'D'), h('span', null, 'Djalumo Agro', h('small', null, 'Administration'))),
      h('h1', null, 'Connexion'),
      h('p', null, 'Pas de mot de passe : saisissez votre adresse, vous recevez un lien personnel à usage unique.'),
      message ? h('p', { class: 'bad' }, message) : null, form, box)));
    input.focus();
  }

  // Shell -------------------------------------------------------------------------------------------
  const NAV = [
    ['dashboard', 'Tableau de bord'], ['inbox', 'Demandes'], ['contacts', 'Contacts'], ['newsletter', 'Newsletter'],
    ['sep', 'Pilotage'], ['team', 'Équipe', 'owner'], ['audit', 'Journal', 'owner'], ['database', 'Base de données', 'owner'], ['account', 'Mon compte']
  ];
  function page(title, subtitle, actions, ...content) {
    const cur = (location.hash.slice(2).split(/[/?]/)[0]) || 'dashboard';
    const active = cur === 'item' ? 'inbox' : cur === 'contact' ? 'contacts' : cur;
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

  // Pages -------------------------------------------------------------------------------------------
  async function dashboard() {
    const d = await api('overview');
    const c = d.counts;
    state.todo = c.message_new + c.demo_new + c.quote_new + c.report_new || null;
    const kpi = (label, value, note, href, warn) => h('a', { class: 'card kpi', href }, h('span', null, label), h('b', null, nf.format(value)), note ? h('em', { class: warn ? 'warn' : '' }, note) : null);
    const max = Math.max(1, ...d.weeks.map((w) => w.count));
    const W = 600, H = 150, bw = W / d.weeks.length;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H + 22}`); svg.setAttribute('class', 'chart'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Demandes reçues par semaine sur 12 semaines');
    d.weeks.forEach((w, i) => {
      const bh = Math.round((w.count / max) * (H - 18));
      const r = document.createElementNS(svg.namespaceURI, 'rect');
      Object.entries({ x: i * bw + 6, y: H - bh, width: bw - 12, height: Math.max(bh, w.count ? 2 : 0), rx: 4, class: 'bar' }).forEach(([k, v]) => r.setAttribute(k, v));
      const t = document.createElementNS(svg.namespaceURI, 'title'); t.textContent = `Semaine du ${dd.format(new Date(w.week))} : ${w.count}`; r.append(t);
      svg.append(r);
      if (w.count) { const v = document.createElementNS(svg.namespaceURI, 'text'); v.setAttribute('x', i * bw + bw / 2); v.setAttribute('y', H - bh - 5); v.setAttribute('text-anchor', 'middle'); v.textContent = w.count; svg.append(v); }
      if (i % 2 === 0) { const l = document.createElementNS(svg.namespaceURI, 'text'); l.setAttribute('x', i * bw + bw / 2); l.setAttribute('y', H + 16); l.setAttribute('text-anchor', 'middle'); l.textContent = dd.format(new Date(w.week)); svg.append(l); }
    });
    const kinds = ['message', 'demo', 'quote', 'report'].map((k) => h('tr', { class: 'click', onclick: () => go(`#/inbox?kind=${k}`) },
      h('td', null, KIND[k]), h('td', null, nf.format(c[k + '_total'])), h('td', null, c[k + '_new'] ? pill(k === 'report' ? 'PENDING_REVIEW' : 'NEW') : '', c[k + '_new'] ? ' ' + c[k + '_new'] : '')));
    page('Tableau de bord', 'Vue d’ensemble des demandes reçues par le site.', null,
      h('div', { class: 'grid g4' },
        kpi('À traiter', state.todo || 0, state.todo ? 'messages, démos, devis et rapports' : 'tout est traité', '#/inbox?status=NEW', !!state.todo),
        kpi('Demandes sur 30 jours', c.last30, 'tous formulaires confondus', '#/inbox'),
        kpi('Abonnés à la newsletter', c.newsletter_total, c.newsletter_new ? `+${c.newsletter_new} ces 30 derniers jours` : null, '#/newsletter'),
        kpi('Contacts', c.contacts_total, 'une fiche par personne', '#/contacts')),
      h('div', { class: 'grid g2', style: 'margin-top:16px' },
        h('section', { class: 'card' }, h('h2', null, 'Demandes par semaine'), svg),
        h('section', { class: 'card' }, h('h2', null, 'Par formulaire'), h('table', null, h('thead', null, h('tr', null, h('th', null, 'Type'), h('th', null, 'Total'), h('th', null, 'À traiter'))), h('tbody', null, kinds)))),
      h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Dernières demandes'),
        table([['Reçu le', (r) => when(r.created_at)], ['Type', (r) => h('span', { class: 'kind' }, KIND[r.kind])], ['Personne', person], ['Sujet', (r) => code(r.topic)], ['Statut', (r) => pill(r.status)]],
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
          ['Sujet', (r) => [code(r.topic), r.preview ? h('div', { class: 'sub' }, r.preview.length > 90 ? r.preview.slice(0, 90) + '…' : r.preview) : null]], ['Statut', (r) => pill(r.status)]],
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
    page(`${KIND[kind]} · ${r.name || r.email}`, `Reçu le ${when(r.created_at)}`, null,
      h('a', { class: 'back', href: '#/inbox' }, '← Toutes les demandes'),
      h('div', { class: 'detail' },
        h('div', null, h('section', { class: 'card' }, h('h2', null, 'Contenu'), fields(r)), notesCard(kind, id, it.notes, canEdit, reload)),
        h('div', null,
          h('section', { class: 'card' }, h('h2', null, 'Statut'), pill(r.status), statusBox),
          c ? h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Personne'),
            h('p', { style: 'margin:0 0 6px' }, h('a', { href: `#/contact/${c.id}` }, c.full_name || c.email)),
            h('p', { class: 'small muted', style: 'margin:0 0 10px' }, `${c.submissions} demande${c.submissions > 1 ? 's' : ''} au total${c.subscribed ? ' · abonnée à la newsletter' : ''}`),
            it.others.length ? h('ul', { class: 'timeline' }, it.others.map((o) => h('li', null, h('a', { href: `#/item/${o.kind}/${o.id}` }, o.kind === 'newsletter' ? KIND.newsletter : `${KIND[o.kind]} · ${code(o.topic)}`), ' ', pill(o.status), h('div', { class: 'sub muted small' }, when(o.created_at))))) : null) : null,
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
        table([['Personne', (r) => [r.full_name || h('span', { class: 'muted' }, '—'), h('div', { class: 'sub' }, r.email)]], ['Organisation', (r) => r.organization || ''], ['Pays', (r) => r.country || ''],
          ['Demandes', (r) => String(r.submissions)], ['Newsletter', (r) => (r.subscribed ? pill('SUBSCRIBED') : '')], ['Dernière demande', (r) => when(r.last_submission_at)]],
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
    page(c.full_name || c.email, c.erased_at ? `Données effacées le ${when(c.erased_at)}` : `Premier contact le ${when(c.first_seen_at)}`, null,
      h('a', { class: 'back', href: '#/contacts' }, '← Tous les contacts'),
      h('div', { class: 'detail' },
        h('div', null,
          h('section', { class: 'card' }, h('h2', null, 'Demandes'), table([['Reçu le', (r) => when(r.created_at)], ['Type', (r) => h('span', { class: 'kind' }, KIND[r.kind])], ['Sujet', (r) => code(r.topic)], ['Statut', (r) => pill(r.status)]],
            d.submissions, (r) => go(`#/item/${r.kind}/${r.id}`))),
          notesCard('person', id, d.notes, d.canEdit, reload)),
        h('div', null, h('section', { class: 'card' }, h('h2', null, 'Fiche'), fields(c)), historyCard(d.history), erase)));
  }

  async function newsletter() {
    const p = hashParams();
    const f = { status: p.get('status') || '', q: p.get('q') || '', page: p.get('page') || '1' };
    const d = await api('subscribers', f);
    const sel = h('select', { 'aria-label': 'Statut' }, h('option', { value: '' }, 'Tous'), ['SUBSCRIBED', 'UNSUBSCRIBED'].map((s) => h('option', { value: s, selected: f.status === s }, STATUS[s])));
    const search = h('input', { type: 'search', placeholder: 'E-mail…', value: f.q, 'aria-label': 'Recherche' });
    const apply = (pg = 1) => go('#/newsletter?' + new URLSearchParams(Object.entries({ status: sel.value, q: search.value.trim(), page: pg > 1 ? pg : '' }).filter(([, v]) => v)));
    sel.onchange = () => apply();
    page('Newsletter', 'Abonnés et consentements. Seule la personne peut se réabonner.', exportBtn('subscribers'),
      h('section', { class: 'card' },
        h('form', { class: 'row', style: 'margin-bottom:12px', onsubmit: (e) => { e.preventDefault(); apply(); } }, sel, search, h('button', { class: 'btn primary' }, 'Filtrer')),
        table([['E-mail', (r) => r.email], ['Statut', (r) => pill(r.status)], ['Langue', (r) => (r.language || '').toUpperCase()], ['Inscrit le', (r) => when(r.created_at)], ['Désabonné le', (r) => when(r.unsubscribed_at)]],
          d.rows, (r) => go(`#/item/newsletter/${r.id}`)),
        pager(d, apply)));
  }

  async function team() {
    const d = await api('team');
    const email = h('input', { type: 'email', required: true, placeholder: 'adresse@exemple.com', 'aria-label': 'E-mail' });
    const name = h('input', { type: 'text', placeholder: 'Nom (facultatif)', maxlength: '80', 'aria-label': 'Nom' });
    const role = h('select', { 'aria-label': 'Rôle' }, ['viewer', 'editor', 'owner'].map((r) => h('option', { value: r }, ROLE[r])));
    const update = async (id, changes) => { try { await post('team_update', { id, ...changes }); toast('Accès mis à jour.'); team(); } catch (e) { showError(e); team(); } };
    page('Équipe', 'Qui peut entrer dans l’administration, avec quel rôle.', null,
      h('section', { class: 'card' },
        table([['Personne', (r) => [r.display_name || h('span', { class: 'muted' }, '—'), h('div', { class: 'sub' }, r.email)]],
          ['Rôle', (r) => h('select', { 'aria-label': 'Rôle de ' + r.email, disabled: !r.active, onchange: (e) => update(r.id, { role: e.target.value }) }, ['viewer', 'editor', 'owner'].map((x) => h('option', { value: x, selected: x === r.role }, ROLE[x])))],
          ['Accès', (r) => (r.active ? pill('SUBSCRIBED') : pill('ARCHIVED'))],
          ['Dernière connexion', (r) => when(r.last_login_at) || h('span', { class: 'muted' }, 'jamais')],
          ['', (r) => r.id === state.me.id ? h('span', { class: 'muted small' }, 'vous') : h('button', { class: 'btn' + (r.active ? ' danger' : ''), onclick: () => update(r.id, { active: !r.active }) }, r.active ? 'Retirer l’accès' : 'Rétablir')]],
          d.team.map((r) => ({ ...r, status: r.active ? 'SUBSCRIBED' : 'ARCHIVED' })))),
      h('section', { class: 'card', style: 'margin-top:16px' }, h('h2', null, 'Donner un accès'),
        h('p', { class: 'small muted' }, Object.entries(ROLE_HELP).map(([k, v]) => `${ROLE[k]} : ${v}.`).join(' ')),
        h('form', { class: 'row', onsubmit: async (e) => {
          e.preventDefault();
          try { await post('team_add', { email: email.value, role: role.value, displayName: name.value || undefined }); toast('Accès créé. La personne se connecte avec son adresse.'); team(); } catch (err) { showError(err); }
        } }, email, name, role, h('button', { class: 'btn primary' }, 'Ajouter'))));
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

  async function account() {
    const d = await api('sessions');
    const ua = (s) => {
      const u = s || '';
      const b = /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'Navigateur';
      const o = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Mac OS X/.test(u) ? 'macOS' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : '';
      return o ? `${b} sur ${o}` : b;
    };
    page('Mon compte', `${state.me.email} · ${ROLE[state.me.role]}`, h('button', { class: 'btn', onclick: logout }, 'Se déconnecter'),
      h('section', { class: 'card' }, h('h2', null, 'Sessions'),
        h('p', { class: 'small muted' }, 'Une session dure 12 heures au plus et se ferme après 2 heures sans activité.'),
        table([['Appareil', (r) => [ua(r.user_agent), r.id === d.current ? h('div', { class: 'sub' }, 'cette session') : null]], ['Ouverte le', (r) => when(r.created_at)], ['Dernière activité', (r) => when(r.last_seen_at)],
          ['État', (r) => (r.live ? pill('SUBSCRIBED') : pill('ARCHIVED'))],
          ['', (r) => (r.live && r.id !== d.current ? h('button', { class: 'btn danger', onclick: async () => { try { await post('revoke_session', { id: r.id }); toast('Session fermée.'); account(); } catch (e) { showError(e); } } }, 'Fermer') : '')]],
          d.sessions.map((s) => ({ ...s, status: s.live ? 'SUBSCRIBED' : 'ARCHIVED' }))),
        h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn', onclick: async () => { try { const r = await post('revoke_others'); toast(`${r.revoked} autre(s) session(s) fermée(s).`); account(); } catch (e) { showError(e); } } }, 'Fermer toutes les autres sessions'))));
  }

  // Router ------------------------------------------------------------------------------------------
  const ROUTES = { dashboard, inbox, contacts, newsletter, team, audit, database, account };
  async function route() {
    if (!state.me) return;
    const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
    try {
      if (parts[0] === 'item' && parts[1] && parts[2]) return await item(parts[1], parts[2]);
      if (parts[0] === 'contact' && parts[1]) return await contact(parts[1]);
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
      try { const r = await post('verify', { token: m[1] }); state.me = r.admin; location.hash = '#/dashboard'; return route(); }
      catch (e) { return login(e.code === 'rate_limited' ? ERRORS.rate_limited : 'Ce lien n’est plus valable (il a déjà servi ou a expiré). Demandez-en un nouveau.'); }
    }
    try { const r = await api('me'); state.me = r.admin; if (!location.hash || location.hash === '#') location.hash = '#/dashboard'; route(); }
    catch (e) { if (!e.silent) login(ERRORS[e.code] || null); }
  }
  boot();
})();
