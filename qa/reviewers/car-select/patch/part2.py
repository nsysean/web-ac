import pathlib, re, sys
p = pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path.home()/'workspace/web-ac/src/ui/select.js'
s = p.read_text()
def rep_re(pattern, new, name):
    global s
    s2, n = re.subn(pattern, lambda m: new, s, count=1, flags=re.S)
    assert n == 1, f'{name}: {n}'
    s = s2
HERO = r'''  function renderHero() {
    const c = car();
    if (!c) { heroEl.innerHTML = '<p class="sel-empty">No cars available.</p>'; return; }
    const power = carPower(c); const torque = carTorque(c);
    const mass = carMass(c); const top = carTop(c); const accel = carAccel(c);
    // CM modal one-line spec string, units glued: "570bhp, 540Nm, 1573kg, …"
    const specBits = [
      power ? `${Math.round(power)}bhp` : '',
      torque ? `${Math.round(torque)}Nm` : '',
      mass ? `${Math.round(mass)}kg` : '',
      power && mass ? `${(power / mass).toFixed(2)} hp/kg` : '',
      top ? `${Math.round(top)}km/h` : '',
      accel ? `${accel.toFixed(1)}s 0-100` : '',
    ].filter(Boolean).join(', ');
    const tags = carTags(c);
    const fav = favCars.has(c.id);
    const rating = Math.round(carRatings[c.id] || 0);
    // Colour swatches (CM livery strip form; roster carries colours, not
    // named skins yet — labelled Colour, no invented number plates).
    const swatches = carColors(c).map((hex, i) => `
      <button type="button" class="sel-swatch${hex === state.color ? ' is-on' : ''}"
        data-swatch="${esc(hex)}" style="background:${esc(hex)}"
        aria-label="Colour ${i + 1}, ${esc(hex)}" aria-pressed="${hex === state.color}"></button>`).join('');
    const kv = (k, v) => `<div class="sel-kv"><span>${k}:</span><strong>${esc(v ?? '?')}</strong></div>`;
    const stars = [1, 2, 3, 4, 5].map((n) => `
      <button type="button" class="sel-star${n <= rating ? ' is-on' : ''}" data-rate="${n}"
        aria-label="Rate ${n} star${n > 1 ? 's' : ''}" aria-pressed="${n === rating}">&#9733;</button>`).join('');
    heroEl.innerHTML = `
      <div class="sel-hero-head">
        <span class="sel-brand-badge" aria-hidden="true">${esc(String(c.brand || c.name || '?')[0])}</span>
        <h1 class="sel-hero-name">${esc(carName(c))}</h1>
        <button type="button" class="sel-bookmark${fav ? ' is-fav' : ''}" data-fav
          aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Add to'} favourites"
          title="Favourite"></button>
      </div>
      <div class="sel-livery-strip" role="group" aria-label="Colour">${swatches}</div>
      <div class="sel-hero-void" data-role="hero-void">
        ${carSilhouette(carClass(c), state.color, 'sel-hero-svg')}
        <button type="button" class="sel-hero-nav is-prev" data-camera-cycle
          aria-label="Cycle camera angle" title="Camera">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.6"/><path d="M8.5 7l1.6-2.6h3.8L15.5 7"/></svg>
        </button>
        <button type="button" class="sel-hero-nav is-next" data-showroom-open
          aria-label="Open showroom" title="Showroom">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16l1.8-5.2A2 2 0 0 1 6.7 9.4h10.6a2 2 0 0 1 1.9 1.4L21 16v3.4h-2.6v-1.9H5.6v1.9H3z"/><circle cx="7.4" cy="14.6" r="1.15"/><circle cx="16.6" cy="14.6" r="1.15"/></svg>
        </button>
      </div>
      <div class="sel-tags">${tags.map((t) => `<span class="sel-tag">${esc(t)}</span>`).join('')}
        <span class="sel-rating"><span>Rating:</span><span class="sel-stars" role="group"
          aria-label="Your rating">${stars}</span></span></div>
      <div class="sel-spec-band">
        <div class="sel-kv-grid">
          ${kv('Brand', c.brand)}${kv('Country', carCountry(c))}
          ${kv('Class', classLabel(c).toLowerCase())}${kv('Year', c.year)}
          ${kv('Parent', 'None')}${kv('Author', 'WEB-AC')}
        </div>
        ${specBits ? `<div class="sel-spec-line"><span>Specs:</span><strong>${esc(specBits)}</strong></div>` : ''}
        <p class="sel-hero-desc">${esc(carDesc(c))}</p>
        <div class="sel-graph-wrap">
          <span class="sel-graph-label">Power graph:</span>
          ${powerGraph(c)}
        </div>
      </div>`;
    syncStage(); // mount/refresh the 3D hero over the SVG fallback
    if (showroom.open) renderShowroomInfo();
  }

'''
rep_re(r'  function renderHero\(\) \{.*?\n(?=  // ---- car list)', HERO, 'renderHero')
LIST = r'''  function carRow(c) {
    const selected = c.id === state.carId;
    const rating = Math.round(carRatings[c.id] || 0);
    // CM row: name only; rating dots + bookmark glyph, green owned dot on
    // unselected rows only (deep §2).
    return `
    <div class="sel-car-row${selected ? ' is-selected' : ''}" data-car-card="${esc(c.id)}"
      data-nav="cars" tabindex="0" role="option" aria-selected="${selected}"
      aria-label="${esc(carName(c))}, ${esc(classLabel(c))}${favCars.has(c.id) ? ', favourite' : ''}">
      <span class="sel-car-row-name">${esc(carName(c))}</span>
      ${rating ? `<span class="sel-car-row-dots" aria-hidden="true">${'•'.repeat(rating)}</span>` : ''}
      ${favCars.has(c.id) ? '<span class="sel-row-bookmark" aria-hidden="true"></span>' : ''}
      <span class="sel-owned" aria-hidden="true"></span>
    </div>`;
  }

  function groupKeysFor(c) {
    switch (state.groupMode) {
      case 'brands': return [c.brand || '?'];
      case 'countries': return [carCountry(c) || '?'];
      case 'dlcs': return [packOf(c)];
      case 'tags': return carTags(c).map((t) => t.replace(/^#/, ''));
      case 'ratings':
        if (favCars.has(c.id)) return ['Favourites'];
        return [carRatings[c.id] ? `${Math.round(carRatings[c.id])} stars` : 'Unrated'];
      case 'all': return ['All cars'];
      default: return [classLabel(c)]; // categories
    }
  }

  function renderCars() {
    const needle = state.carQuery.trim().toLowerCase();
    const visible = cars.filter((c) => !needle ||
      `${carName(c)} ${c.brand} ${classLabel(c)} ${carCountry(c)} ${carTags(c).join(' ')}`
        .toLowerCase().includes(needle));
    if (!visible.length) {
      carList.innerHTML = `<p class="sel-empty">No cars match &ldquo;${esc(state.carQuery)}&rdquo;.</p>`;
    } else {
      const groups = new Map();
      for (const c of visible) for (const k of groupKeysFor(c)) {
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(c);
      }
      const order = state.groupMode === 'categories'
        ? ['Street', 'GT3', 'Formula', 'Classic', 'Drift']
        : state.groupMode === 'ratings'
          ? ['Favourites', '5 stars', '4 stars', '3 stars', '2 stars', '1 stars', 'Unrated']
          : [...groups.keys()].sort((a, b) => a.localeCompare(b));
      carList.innerHTML = order.filter((k) => groups.has(k)).map((k) => {
        const rows = [...groups.get(k)].sort((a, b) => carName(a).localeCompare(carName(b)));
        return `<div class="sel-group-head">${esc(k)}</div>${rows.map(carRow).join('')}`;
      }).join('');
    }
    qa('[data-group]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.group === state.groupMode)));
    q('[data-role="car-count"]').textContent = `${visible.length} cars`;
  }

'''
rep_re(r'  function carRow\(c\) \{.*?\n(?=  // ---- track cards)', LIST, 'carRow/renderCars')
p.write_text(s); print('part2 ok')
