'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const { shots, digest, compatibleDigests, previousPrompts, revision, boards, images, technical, directions, referenceCue } = JSON.parse($('data').textContent);
  const key = 'camgraph:' + revision + ':' + digest;
  const byId = new Map(shots.map(s => [s.id, s]));
  const groups = technical ? { all: 'Tous les tests' } : { all: 'Tous les plans', launch: 'Films de lancement', image: 'Images à préparer', page: 'Démos des fiches', later: 'Avec vidéo source' };
  const labels = { pending: 'À lire', keep: 'Garder', edit: 'À retravailler', skip: 'Écarter' };
  const states = { pending: 'À lire', keep: 'Gardé', edit: 'À retravailler', skip: 'Écarté' };
  const views = new Map();
  const media = new Map();
  let active = 'all';
  let timer;
  const currency = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' });
  const usd = n => currency.format(n);
  const exact = n => (n / 1e6).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + ' $';
  const model = s => s.engineId.endsWith('flash') ? '2.6 Flash' : '2.6';
  const clean = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const index = s => String(shots.indexOf(s) + 1).padStart(2, '0');
  const message = text => {
    $('notice').textContent = text;
    $('notice').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { $('notice').hidden = true; }, 4400);
  };
  function ask(question, context, yes) {
    $('question').textContent = question;
    $('context').textContent = context;
    $('cancel').onclick = () => $('confirm').close();
    $('accept').onclick = () => { $('confirm').close(); yes(); };
    $('confirm').showModal();
  }
  function parse(raw) {
    const file = JSON.parse(raw);
    if ((file.digest !== digest && !compatibleDigests.includes(file.digest)) || file.revision !== revision || file.entries?.length !== shots.length || !Array.isArray(file.entries)) throw Error('version');
    const chosen = new Map();
    for (const e of file.entries) {
      const s = byId.get(e.id);
      if (!s || chosen.has(e.id) || !Object.hasOwn(labels, e.status) || typeof e.status !== 'string'
        || typeof e.prompt !== 'string' || typeof e.note !== 'string'
        || e.note.length > 2000 || (s.category === 'score' && e.prompt !== s.prompt)
        || (e.status === 'keep' && !e.prompt.trim())) throw Error('fiche');
      const changed = file.digest !== digest && Object.hasOwn(previousPrompts, e.id);
      const prompt = changed && e.prompt === previousPrompts[e.id] ? s.prompt : e.prompt;
      const status = changed && e.status === 'keep' ? 'edit' : e.status;
      chosen.set(e.id, { id: e.id, status, prompt, note: e.note });
    }
    return chosen;
  }
  let entries = new Map(shots.map(s => [s.id, { id: s.id, status: 'pending', prompt: s.prompt, note: '' }]));
  let lastSaved = null;
  let stale = false;
  function storageStatus(text) {
    $('save').textContent = text;
    $('save').style.display = text === 'Sauvé sur cet appareil' || text === 'Revue privée' ? '' : 'inline';
  }
  try {
    lastSaved = localStorage.getItem(key);
    if (lastSaved) entries = parse(lastSaved);
    else {
      for (const previous of compatibleDigests) {
        const earlier = localStorage.getItem('camgraph:' + revision + ':' + previous);
        if (!earlier) continue;
        entries = parse(earlier);
        break;
      }
    }
    storageStatus(lastSaved ? 'Sauvé sur cet appareil' : 'Revue privée');
  } catch { storageStatus('Pense à exporter tes choix'); }
  window.addEventListener('storage', event => {
    if (event.key === key && event.newValue !== lastSaved) {
      stale = true;
      storageStatus('Autre onglet modifié · export conseillé');
      message('Des choix ont changé dans un autre onglet. Exporte ta version avant de recharger.');
    }
  });
  const snapshot = () => JSON.stringify({ revision, digest, entries: [...entries.values()] }, null, 2);
  function save() {
    try {
      if (stale || localStorage.getItem(key) !== lastSaved) throw Error('storage');
      const raw = snapshot();
      localStorage.setItem(key, raw);
      lastSaved = raw;
      storageStatus('Sauvé sur cet appareil');
    } catch { storageStatus('Garde une copie avec « Exporter »'); }
  }
  function choiceProblems(s) {
    const e = entries.get(s.id);
    if (!e.prompt.trim()) return 'Le prompt est vide.';
    const missing = s.requires.filter(id => entries.get(id).status !== 'keep');
    if (missing.length) return 'À garder au préalable · ' + missing.map(id => byId.get(id).title).join(' + ');
    if (s.twin && entries.get(s.twin).status === 'keep' && entries.get(s.twin).prompt.trim() !== e.prompt.trim()) {
      return 'Les deux prompts de la boxeuse diffèrent. Fais-les coïncider ou ne conserve qu’une prise.';
    }
    return '';
  }
  function cascade(id) {
    for (const s of shots) {
      const e = entries.get(s.id);
      if (s.requires.includes(id) && e.status === 'keep') {
        e.status = 'edit';
        cascade(s.id);
      }
    }
  }
  function summary() {
    const selected = shots.filter(s => entries.get(s.id).status === 'keep');
    const costed = selected.filter(s => s.price);
    const list = costed.reduce((n, s) => n + s.price.listMicros, 0);
    const retail = costed.reduce((n, s) => n + s.price.customerCents, 0);
    const pending = shots.length - [...entries.values()].filter(e => e.status === 'pending').length;
    $('chosen').textContent = selected.length + ' / ' + shots.length + ' fiches';
    $('mini-total').textContent = usd(list / 1e6) + ' · BytePlus estimé';
    $('amount').textContent = usd(list / 1e6) + ' ';
    $('amount').append(el('span', '', 'BytePlus estimé'));
    $('retail').textContent = usd(retail / 100) + ' au tarif MaxVideoAI · ' + costed.length + (costed.length > 1 ? ' vidéos' : ' vidéo');
    const missing = selected.length - costed.length;
    $('unpriced').textContent = missing ? '+ ' + missing + (missing > 1 ? ' fiches sans devis, hors total' : ' fiche sans devis, hors total') : '';
    $('progress').textContent = pending + ' / ' + shots.length + ' traitées';
    $('bar').max = shots.length;
    $('bar').value = pending;
    const issues = selected.filter(s => choiceProblems(s));
    $('issues').hidden = !issues.length;
    $('issues').textContent = issues.length ? 'Choix à revoir avant export · ' + issues.map(s => s.title).join(', ') : '';
    return !issues.length;
  }
  function renderLots() {
    for (const cat of (technical ? ['all'] : ['launch', 'page', 'all'])) {
      const row = el('tr');
      const part = shots.filter(s => s.price && (cat === 'all' || s.category === cat));
      for (const n of [cat === 'all' ? 'Ensemble des vidéos chiffrées' : groups[cat], part.length,
        usd(part.reduce((n, s) => n + s.price.listMicros, 0) / 1e6), usd(part.reduce((n, s) => n + s.price.customerCents, 0) / 100)]) {
        row.append(el('td', '', n));
      }
      $('lots').append(row);
    }
  }
  function el(tag, cls, txt) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (txt !== undefined) node.textContent = txt;
    return node;
  }
  function btn(label, onClick, cls = '') {
    const b = el('button', cls, label);
    b.type = 'button';
    b.onclick = onClick;
    return b;
  }
  function expand(title, parent) {
    const details = el('details', 'extra');
    details.append(el('summary', '', title));
    parent.append(details);
    return details;
  }
  function refreshView(s) {
    const v = views.get(s.id);
    const e = entries.get(s.id);
    const modified = e.prompt !== s.prompt;
    v.article.dataset.status = e.status;
    v.flag.textContent = states[e.status];
    v.tile.dataset.status = e.status;
    v.tile.lastElementChild.textContent = states[e.status] + (s.price ? ' · ≈ ' + usd(s.price.listMicros / 1e6) : '');
    v.original.hidden = !modified;
    v.restore.hidden = !modified;
    v.printer.textContent = e.prompt;
    v.notePrint.textContent = e.note ? 'Note · ' + e.note : '';
    v.char.textContent = (modified ? 'Version modifiée · ' : '') + (e.prompt.trim() ? e.prompt.trim().split(/\s+/).length : 0) + ' mots · ' + e.prompt.length.toLocaleString('fr-FR') + ' caractères';
    const warning = choiceProblems(s);
    v.warning.textContent = warning;
    v.warning.hidden = !warning;
    if (v.sync) v.sync.hidden = e.prompt === entries.get(s.twin).prompt || !e.prompt.trim();
    for (const [k, node] of Object.entries(v.buttons)) node.setAttribute('aria-pressed', String(e.status === k));
    for (const [id, link] of v.needs) link.textContent = index(byId.get(id)) + ' · ' + byId.get(id).title + (entries.get(id).status === 'keep' ? ' ✓' : ' ↗');
  }
  function fit(node) {
    if (!node.offsetWidth || node.dataset.open !== 'yes') return;
    node.style.height = 'auto';
    node.style.height = (node.scrollHeight + 4) + 'px';
  }
  function update(s, filter = false) {
    for (const item of shots) refreshView(item);
    summary();
    save();
    if (filter && $('status').value) show();
  }
  function changePrompt(s, value) {
    const e = entries.get(s.id);
    if (s.category === 'score' || e.prompt === value) return;
    e.prompt = value;
    e.status = 'edit';
    cascade(s.id);
    const v = views.get(s.id);
    if (v.input.value !== value) v.input.value = value;
    fit(v.input);
    update(s);
  }
  function decide(s, status) {
    if (status === 'keep' && choiceProblems(s)) { message(choiceProblems(s)); return; }
    entries.get(s.id).status = status;
    if (status !== 'keep') cascade(s.id);
    update(s, true);
    if (status === 'edit' && !views.get(s.id).article.hidden) {
      const v = views.get(s.id);
      if (v.input.readOnly) { v.comments.open = true; v.note.focus(); }
      else { v.input.dataset.open = 'yes'; v.toggleSize.textContent = 'Réduire'; fit(v.input); v.input.focus(); }
    }
    if (status === 'keep') message(s.title + ' · gardé pour revue, aucune génération.');
  }
  function jump(id) {
    reset();
    const card = views.get(id).article;
    card.scrollIntoView({ block: 'start' });
    card.focus({ preventScroll: true });
  }
  function attached(s) {
    const v = views.get(s.id);
    v.media.replaceChildren();
    for (const id of [...s.requires, s.id]) {
      const m = media.get(id);
      if (!m) continue;
      const frame = el('figure');
      const asset = el(m.type);
      if (m.type === 'video') { asset.controls = true; asset.preload = 'none'; asset.playsInline = true; }
      else { asset.alt = byId.get(id).title; asset.loading = 'lazy'; }
      asset.src = m.url;
      frame.append(asset, el('figcaption', '', byId.get(id).title));
      v.media.append(frame);
    }
    v.remove.hidden = !media.has(s.id);
    v.media.hidden = !v.media.childElementCount;
  }
  function attach(s, file) {
    if (file && !['image/webp','image/jpeg','image/png','image/avif','video/mp4','video/quicktime','video/webm'].includes(file.type)) {
      message('Choisis un JPEG, PNG, WebP, AVIF, MP4, MOV ou WebM.'); return;
    }
    const previous = media.get(s.id);
    if (previous) URL.revokeObjectURL(previous.url);
    media.delete(s.id);
    if (file) media.set(s.id, { url: URL.createObjectURL(file), type: file.type.startsWith('video') ? 'video' : 'img' });
    for (const target of shots) if (s.id === target.id || target.requires.includes(s.id)) attached(target);
  }
  function findBoard(s) {
    return boards.find(b => b.id === s.id || b.id === s.twin || b.requires.includes(s.id) || (s.id === 'variation' && b.id === 'opening'));
  }
  let closeUp = null;
  let stillNumber = 0;
  function showStill(board, i) {
    const study = images[board.keys[i]];
    closeUp = board;
    stillNumber = i;
    $('picture-label').textContent = byId.get(board.id).title + ' · ' + board.labels[i];
    $('still').alt = $('picture-label').textContent;
    $('still').src = study.src;
    $('study').open = false;
    $('study-note').textContent = (study.reference ? 'Retouche de l’étude « ' + study.reference + ' ». ' : '')
      + 'Archive de recherche visuelle. Le prompt vidéo et les images de production se travaillent dans les fiches.';
    $('study-prompt').textContent = study.prompt;
    $('copy-study').textContent = 'Copier le prompt de l’image';
    if (!$('lightbox').open) $('lightbox').showModal();
    $('lightbox').scrollTop = 0;
  }
  $('other').onclick = () => showStill(closeUp, 1 - stillNumber);
  $('exit').onclick = () => $('lightbox').close();
  $('lightbox').addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); showStill(closeUp, 1 - stillNumber); }
  });
  $('lightbox').onclick = e => { if (e.target === $('lightbox')) $('lightbox').close(); };
  $('copy-study').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('study-prompt').textContent);
      $('copy-study').textContent = 'Copié';
    } catch {
      const range = document.createRange();
      range.selectNodeContents($('study-prompt'));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      $('copy-study').textContent = 'Texte sélectionné · ⌘C ou Ctrl+C';
    }
  };
  function picture(board, i, focused = false) {
    const key = board.keys[i];
    const b = btn('', () => showStill(board, i), 'picture');
    const img = el('img');
    img.src = images[key].src;
    img.loading = 'lazy';
    img.alt = byId.get(board.id).title + ' · ' + board.labels[i];
    if (focused) b.classList.add('focus');
    b.append(img, el('span', '', board.labels[i]));
    return b;
  }
  const films = boards.filter(b => b.pitch);
  let current = 0;
  function feature(i) {
    current = (i + films.length) % films.length;
    const board = films[current], s = byId.get(board.id);
    $('sequence').textContent = 'FILM ' + String(current + 1).padStart(2, '0') + ' / ' + films.length;
    $('film-title').textContent = board.title;
    $('film-blurb').textContent = board.pitch;
    $('film-info').textContent = [s.twin ? '2.6 ou Flash' : model(s), s.durationSec + ' s',s.aspectRatio,s.resolution].join(' · ')
      + '  /  ≈ ' + usd(s.price.listMicros / 1e6) + (s.twin ? ' en 2.6' : '') + ' BytePlus';
    $('frames').classList.toggle('tall',s.aspectRatio === '9:16');
    $('frames').replaceChildren(picture(board, 0),picture(board, 1));
    $('view-film').onclick = () => jump(s.id);
    Array.from($('shortcuts').children).forEach((b,j) => b.setAttribute('aria-pressed',String(j === current)));
  }
  function programme() {
    if (technical) {
      $('feature').hidden = true;
      $('contact').querySelector('p').textContent = 'Protocole fixe. Chaque test est associé à une version et à un réglage.';
      document.title = 'Scoreboards · Seedance 2.6 et Flash';
      document.querySelector('.intro h1').textContent = 'Scoreboards';
      document.querySelector('.intro .kicker').textContent = 'PROTOCOLE TECHNIQUE · SEEDANCE 2.6 + FLASH';
      document.querySelector('.intro > div > p:last-child').textContent = '8 essais normalisés par modèle. Textes figés, budget et export réservés au protocole. Les notes de performance restent à remplir après les prises.';
      document.querySelector('.explainer').firstElementChild.querySelector('p').textContent = 'Gardez les paramètres du protocole et documentez le premier résultat livré. Saisissez les notes de performance dans le fichier de revue dédié.';
      $('search').placeholder = 'Test ou critère…';
      return;
    }
    films.forEach((f,i) => {
      const b = btn('', () => { feature(i); if ($('frames').getBoundingClientRect().top < 0) $('feature').scrollIntoView(); });
      b.title = f.title;
      const cover = el('img');
      cover.alt = '';
      cover.src = images[f.keys[i === 0 || f.id === 'relais' ? 0 : 1]].src;
      b.append(cover, el('span', '', f.title));
      $('shortcuts').append(b);
    });
    $('next').onclick = () => feature(current + 1);
    $('prev').onclick = () => feature(current - 1);
    $('view-list').onclick = () => {
      const grid = $('shortcuts').classList.toggle('grid');
      $('view-list').textContent = grid ? 'Replier la sélection' : 'Voir les 12 films';
      if (grid) $('shortcuts').scrollIntoView({block:'start'});
    };
    feature(0);
  }
  function illustrate(s,board,article) {
    const main = board.pitch && s.category !== 'image';
    if (main) article.append(el('p','logline',board.pitch));
    const figure = el('figure','sketches');
    const pair = el('div', byId.get(board.id).aspectRatio === '9:16' || board.keys[0].startsWith('opening-') ? 'portrait' : '');
    for (let i=0; i<2; ++i) pair.append(picture(board,i,board.requires[i] === s.id));
    const caption = s.category === 'image' ? 'Le liseré indique l’image à préparer avec le prompt ci-dessous.'
      : s.category === 'later' ? 'À gauche, le projet du film source. À droite, la variante envisagée.' : 'Clique pour agrandir les deux temps du film.';
    figure.append(pair,el('figcaption','',caption + ' Études ImageGen · aucun rendu Seedance.'));
    article.append(figure);
    if (!main) return;
    const direct = el('div','direction');
    for (const [field,title] of [['idea','Intention'],['hook','Première seconde'],['turn','Bascule'],['sound','Bande-son'],['reuse','Diffusion'],['risk','Avant de repayer']]) {
      const p = el('p'); p.append(el('b','',title),board[field]); direct.append(p);
    }
    article.append(direct);
    const variants = shots.filter(x => x.id !== s.id && (x.twin === s.id || x.requires.includes(s.id) || (x.id === 'variation' && s.id === 'opening') || (x.id === 'opening' && s.id === 'variation')));
    if (variants.length) {
      const related = el('div','needs','Autres prises · ');
      for (const scene of variants) related.append(btn(scene.title + ' · ' + model(scene) + ' ↗', () => jump(scene.id), 'link'));
      article.append(related);
    }
  }
  function thumbnail(s, board) {
    const tile = btn('', () => {
      const card = views.get(s.id).article;
      card.scrollIntoView({ block: 'start' });
      card.focus({ preventScroll: true });
    });
    tile.id = 'jump-' + s.id;
    if (board) {
      const area = el('div', 'frames');
      const frame = board.requires.indexOf(s.id);
      if (frame >= 0) area.classList.add('one');
      for (const [i, key] of board.keys.entries()) {
        if (frame >= 0 && frame !== i) continue;
        const img = el('img');
        img.alt = '';
        img.loading = 'lazy';
        img.src = images[key].src;
        area.append(img);
      }
      tile.append(area);
    }
    const kind = s.category === 'score' ? ' · Test' : s.category === 'image' ? ' · Image' : '';
    tile.append(el('span', 'label', index(s) + ' / ' + model(s) + kind), el('span','name',s.title), el('span','summary'));
    $('grid').append(tile);
    return tile;
  }
  function draw(s) {
    const e = entries.get(s.id);
    const article = el('article','card');
    article.tabIndex = -1;
    article.id = 'plan-' + s.id;
    const lead = el('div', 'row');
    const flag = el('span', 'status');
    lead.append(el('div', 'stamp', index(s) + '  /  ' + s.usage.toUpperCase()), flag);
    const title = el('h3', '', s.title);
    const tags = el('div', 'tags');
    const guide = directions[s.id];
    const specs = ['Seedance ' + model(s)];
    if (s.price) specs.push(guide ? 'Références libres ou texte' : s.mode === 't2v' ? 'Texte seul' : s.requires.length === 2 ? 'Départ + fin imposés' : 'Départ imposé',
      s.durationSec + ' s', s.resolution.toUpperCase().replace('P','p'), s.aspectRatio, s.generateAudio ? 'Son' : 'Muet');
    else if (s.category === 'image') specs.push('Image fixe', s.aspectRatio, s.mode === 'edit' ? 'Dernière image imposée' : 'Départ imposé');
    else specs.push(s.usage, s.durationSec + ' s', s.resolution, s.aspectRatio, 'Vidéo source à joindre');
    for (const spec of specs) tags.append(el('span', '', spec));
    if (s.experimental) tags.append(el('span','','Essai par prompt'));
    const money = el('div', 'money');
    if (s.price) money.append(el('strong', '', '≈ ' + exact(s.price.listMicros) + ' BytePlus'), '   ·   ' + usd(s.price.customerCents / 100) + ' MaxVideoAI par prise');
    else money.textContent = s.category === 'image' ? 'Coût de l’image à vérifier selon l’outil choisi. Hors budget vidéo.' : 'Devis dans Créer après sélection de la vidéo source. Hors total estimatif.';
    const brief = el('div', 'brief');
    brief.append(el('b', '', 'À vérifier'), s.review);
    const needs = new Map();
    article.append(lead, title, tags, money);
    if (guide) {
      const note = el('div', 'brief');
      note.append(el('b', '', 'Cadre libre'), guide.note);
      article.append(note);
      const refs = expand('Préparer les références · personnage et décor', article);
      refs.classList.add('casting');
      refs.append(el('p', '', 'Dans Camgraph, ouvrir « Préparer avec références ». Joindre une ou deux photos validées dans Références. Garder les champs de début et de fin vides. Le coût des images reste à vérifier séparément.'));
      for (const [title, text] of [[guide.whoTitle, guide.who], [guide.whereTitle, guide.where], ['Consigne vidéo ajoutée par Camgraph', referenceCue]]) {
        const content = el('p', '', text);
        content.lang = 'en';
        const copyGuide = btn('Copier', async () => {
          try { await navigator.clipboard.writeText(text); message('Consigne copiée.'); }
          catch { const range = document.createRange(); range.selectNodeContents(content);
            const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
            message('Texte sélectionné. Copie-le avec ⌘C ou Ctrl+C.'); }
        }, 'link');
        copyGuide.setAttribute('aria-label', 'Copier · ' + title);
        const row = el('div', 'row');
        row.append(el('h4', '', title), copyGuide);
        refs.append(row, content);
      }
    }
    const references = s.twin ? [s.twin] : s.requires;
    if (references.length) {
      const row = el('div', 'needs', s.twin ? 'Prise jumelle · ' : 'Utilise · ');
      for (const id of references) {
        const link = btn(byId.get(id).title, () => jump(id), 'link');
        needs.set(id, link);
        row.append(link);
      }
      article.append(row);
    }
    const board = findBoard(s);
    if (board) illustrate(s,board,article);
    const media = el('div','media');
    media.hidden = true;
    const warning = el('div','warning');
    article.append(media, brief, warning);
    const lab = el('div', 'lab');
    const top = el('div', 'row');
    const label = el('span', '', s.category === 'score' ? 'Prompt commun · texte fixe' : 'Prompt de travail · EN');
    const commands = el('div');
    const input = el('textarea', 'prompt');
    input.value = e.prompt;
    input.lang = 'en';
    input.setAttribute('aria-label', 'Prompt · ' + s.title + ' · ' + model(s));
    input.readOnly = s.category === 'score';
    input.oninput = () => changePrompt(s, input.value);
    const restore = btn('Rétablir', () => ask('Revenir au prompt d’origine ?', 'Ta note sera conservée. Le texte en cours sera remplacé.', () => changePrompt(s, s.prompt)), 'link');
    const copy = btn('Copier', async () => {
      try { await navigator.clipboard.writeText(input.value); message('Prompt copié.'); }
      catch { input.focus(); input.select(); message('Le texte est sélectionné. Copie-le avec ⌘C ou Ctrl+C.'); }
    });
    const toggleSize = btn('Tout lire', () => {
      const open = input.dataset.open !== 'yes';
      input.dataset.open = open ? 'yes' : 'no';
      toggleSize.textContent = open ? 'Réduire' : 'Tout lire';
      if (open) fit(input);
      else { input.style.height = ''; top.scrollIntoView({block:'center'}); }
    });
    input.rows = 10;
    commands.append(restore, toggleSize, copy);
    let sync;
    if (s.twin) {
      sync = btn('Reporter sur l’autre version', () => ask('Remplacer le prompt de l’autre modèle ?', 'La prise jumelle passera en réécriture. Relis-la avant de la garder.', () => changePrompt(byId.get(s.twin), input.value)), 'link');
      commands.append(sync);
    }
    top.append(label, commands);
    const char = el('div', 'char');
    lab.append(top, input, char);
    const printer = el('p', 'printtext');
    article.append(lab, printer);
    const original = expand('Relire le prompt d’origine', article);
    original.append(el('p', '', s.prompt));
    if (s.translations) {
      const translations = expand('Voir le texte prévu sur les fiches FR et ES', article);
      translations.append(el('p', '', 'Ces traductions sont celles de la version initiale. À ajuster si le prompt change.'));
      for (const [locale, text] of Object.entries(s.translations)) translations.append(el('h4', '', locale.toUpperCase()), el('p', '', text));
    }
    if (s.copy) {
      const copy = expand('Textes de publication proposés · FR, EN, ES', article);
      copy.append(el('p', '', 'À recaler sur le résultat réel avant publication.'));
      for (const locale of ['fr','en','es']) {
        const c = s.copy[locale];
        copy.append(el('h4', '', locale.toUpperCase() + ' · ' + c.title), el('p', '', c.description), el('p', '', 'Description visuelle · ' + c.alt));
      }
    }
    const files = expand('Comparer avec un fichier local', article);
    files.append(el('p','small','Photo ou vidéo sur cet appareil uniquement. Retirée à la fermeture de la page, absente de l’export.'));
    const picker = el('input');
    picker.type = 'file';
    picker.accept = 'image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm';
    picker.setAttribute('aria-label', 'Aperçu local · ' + s.title);
    picker.onchange = () => { if (picker.files[0]) attach(s, picker.files[0]); };
    const remove = btn('Retirer cet aperçu', () => { picker.value = ''; attach(s, null); }, 'link');
    remove.hidden = true;
    files.append(picker, remove);
    const comments = expand('Note ou idée de remplacement', article);
    const note = el('textarea', 'editnote');
    note.maxLength = 2000;
    note.value = e.note;
    note.placeholder = 'Ce que je garderais, ce que je changerais…';
    note.setAttribute('aria-label', 'Note · ' + s.title);
    comments.open = !!e.note;
    const notePrint = el('p', 'printtext');
    note.oninput = () => { entries.get(s.id).note = note.value; notePrint.textContent = note.value ? 'Note · ' + note.value : ''; save(); };
    comments.append(note);
    article.append(notePrint);
    const buttons = {};
    const actions = el('div', 'actions');
    for (const k of ['keep','edit','skip','pending']) {
      const b = btn(k === 'pending' ? 'Réinitialiser le statut' : labels[k], () => decide(s, k));
      b.dataset.action = k;
      actions.append(b);
      buttons[k] = b;
    }
    article.append(actions);
    const back = btn(technical ? 'Revenir en haut ↑' : 'Retour aux 12 films ↑', () => {
      const id = s.category === 'later' ? s.requires[s.requires.length - 1] : board?.id;
      if (!technical) feature(Math.max(0,films.findIndex(f => f.id === id)));
      $(technical ? 'top' : 'feature').scrollIntoView();
    },'link home');
    actions.append(back);
    views.set(s.id, { article, flag, tile: thumbnail(s, board), buttons, input, note, original, restore, sync, comments, warning, needs, media, remove, printer, notePrint, char, toggleSize });
    $('items').append(article);
    refreshView(s);
  }
  function show() {
    const term = clean($('search').value.trim());
    const m = $('model').value, filter = $('status').value;
    const counts = Object.fromEntries(Object.keys(groups).map(k => [k, 0]));
    let total = 0;
    for (const s of shots) {
      const v = views.get(s.id), e = entries.get(s.id);
      const matches = (!m || m === s.engineId) && (!filter || filter === e.status)
        && (!term || clean([s.id,s.title,s.usage,s.resolution,s.review,s.prompt,s.mode,s.aspectRatio,s.translations?.fr,s.translations?.es,findBoard(s)?.pitch,findBoard(s)?.idea,e.prompt,e.note].join(' ')).includes(term));
      if (matches) { counts.all++; if (s.category in groups) counts[s.category]++; }
      v.article.hidden = !matches || (active !== 'all' && active !== s.category);
      v.tile.hidden = v.article.hidden;
      if (!v.article.hidden) total++;
    }
    for (const button of $('sections').children) {
      const name = button.dataset.group;
      button.setAttribute('aria-pressed', String(active === name));
      button.lastElementChild.textContent = counts[name];
    }
    $('heading').textContent = groups[active];
    $('total').textContent = total + (total > 1 ? ' fiches' : ' fiche');
    $('empty').hidden = !!total;
    $('contact').hidden = !total;
    for (const v of views.values()) if (!v.article.hidden) fit(v.input);
  }
  function reset() {
    active = 'all';
    $('model').value = $('status').value = $('search').value = '';
    show();
  }
  for (const [k, label] of Object.entries(groups)) {
    const b = btn(label, () => {
      active = k;
      show();
      if ($('heading').getBoundingClientRect().top < 0) $('heading').scrollIntoView();
    });
    b.dataset.group = k;
    b.append(el('span'));
    $('sections').append(b);
  }
  $('toggle').onclick = () => {
    const open = $('toggle').getAttribute('aria-expanded') === 'false';
    $('toggle').setAttribute('aria-expanded', String(open));
    $('toggle').textContent = open ? 'Replier les filtres −' : 'Filtrer les plans +';
  };
  $('to-contact').onclick = () => {
    if ($('contact').hidden) reset();
    $('contact').open = true;
    $('contact').scrollIntoView({ block: 'start' });
    $('contact').querySelector('summary').focus({ preventScroll: true });
  };
  $('to-budget').onclick = () => $('top').scrollIntoView();
  $('selection').onclick = () => {
    reset(); $('status').value = 'keep'; show(); $('heading').scrollIntoView();
  };
  $('showall').onclick = $('reset').onclick = reset;
  $('search').oninput = $('model').onchange = $('status').onchange = show;
  $('print').onclick = () => window.print();
  $('backup').onclick = () => {
    if (!summary()) { message('Vérifie les raccords signalés avant l’export.'); return; }
    const file = new Blob([snapshot()], { type: 'application/json' });
    if (file.size > 1000000) { message('La revue dépasse 1 Mo, taille admise pour le fichier Camgraph. Réduis le document avant export.'); return; }
    const a = el('a');
    a.href = URL.createObjectURL(file);
    a.download = (technical ? 'Protocole-' : 'Films-') + 'Camgraph-Seedance-26-' + new Date().toISOString().slice(0, 19).replaceAll(':','-') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    message('Export des décisions et des prompts. Aucune vidéo lancée.');
  };
  $('load').onclick = () => $('import').click();
  $('import').onchange = async () => {
    const file = $('import').files[0];
    if (!file) return;
    $('import').value = '';
    try {
      if (file.size > 1000000) throw Error('taille');
      const imported = parse(await file.text());
      ask('Reprendre cette revue ?', 'Les choix et notes de cet écran seront remplacés. Les aperçus locaux restent visibles.', () => {
        entries = imported;
        for (const s of shots) {
          const v = views.get(s.id), e = entries.get(s.id);
          v.input.value = e.prompt;
          v.note.value = e.note;
          v.comments.open = !!e.note;
          refreshView(s);
        }
        reset(); summary(); save(); message('Revue importée.');
      });
    } catch { message('Fichier incorrect ou autre version du carnet. Aucun changement.'); }
  };
  $('version').textContent = 'Édition ' + digest.slice(0, 10);
  programme();
  renderLots();
  for (const s of shots) draw(s);
  show(); summary();
  function openFragment() {
    const id = location.hash.startsWith('#plan-') ? location.hash.slice(6) : '';
    if (views.has(id)) jump(id);
  }
  window.addEventListener('hashchange', openFragment);
  openFragment();
  let width = innerWidth;
  window.addEventListener('resize', () => { if (width !== innerWidth) { width = innerWidth; show(); } });
})();
