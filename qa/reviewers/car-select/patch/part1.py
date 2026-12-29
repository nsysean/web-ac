import pathlib, sys
p = pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path.home()/'workspace/web-ac/src/ui/select.js'
s = p.read_text()
def rep(old, new, n=1):
    global s
    c = s.count(old); assert c == n, f'anchor {c}!={n}: {old[:90]!r}'
    s = s.replace(old, new)
rep("import { CARS } from '../data/cars.js';",
"""import * as THREE from 'three';
import { buildCarMesh, disposeCarMesh } from '../world/carMesh.js';
import { CARS } from '../data/cars.js';""")
rep("""const carName = (c) => [c?.brand, c?.name].filter(Boolean).join(' ') || c?.id || '—';""",
"""const carName = (c) => [c?.brand, c?.name].filter(Boolean).join(' ') || c?.id || '—';

// CM picker metadata the roster does not carry yet (recon/ui/
// car-select-showroom-deep.md §6-7): brand country, CM class vocabulary
// (street/race), DLC pack for the two DLC cars in the roster (Abarth 500
// Assetto Corse = Dream Pack 3, SF15-T = Red Pack; recon/cars/
// roster-classes-dlc.md), everything else base game.
const BRAND_COUNTRY = {
  Abarth: 'Italy', Ferrari: 'Italy', BMW: 'Germany', 'Mercedes-Benz': 'Germany',
  Nissan: 'Japan', McLaren: 'United Kingdom', Lotus: 'United Kingdom', KTM: 'Austria',
};
const CLASS_LABEL = { road: 'Street', gt3: 'GT3', formula: 'Formula', classic: 'Classic', drift: 'Drift' };
const classLabel = (c) => CLASS_LABEL[carClass(c)] || titleCase(carClass(c));
const carCountry = (c) => c?.country || BRAND_COUNTRY[c?.brand] || '';
const PACK_BY_ID = { 'abarth-500-assetto-corse': 'Dream Pack 3', 'ferrari-sf15-t': 'Red Pack' };
const packOf = (c) => c?.pack || PACK_BY_ID[c?.id] || 'Base game';
// CM tag chips (§6) derived from real fields only — no engine audio key,
// no invented transmission. First tag carries the '#'.
function carTags(c) {
  const cls = carClass(c);
  const tags = [`#${classLabel(c)}`, String(c?.drivetrain || '').toLowerCase(),
    cls === 'road' ? 'street' : 'race',
    carCountry(c).toLowerCase().replace('united kingdom', 'uk')];
  if (c?.year && c.year < 1990) tags.push('vintage');
  return [...new Set(tags.filter(Boolean))];
}
// CM grouping tabs (§7 exact): selecting one re-groups the list.
const GROUP_MODES = [
  ['brands', 'Brands'], ['countries', 'Countries'], ['categories', 'Categories'],
  ['dlcs', 'DLCs'], ['tags', 'Tags'], ['ratings', 'Ratings & Favourites'], ['all', 'All'],
];
// Favourites + star rating are the player's own (CM bookmark/stars), stored
// locally; never faked — unrated cars show empty stars and no row dots.
const storeGet = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
const storeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };""")
rep("    classFilter: 'all',",
"""    groupMode: 'categories', // CM grouping tab (§7)
    carQuery: '',""")
rep("  state.color = validColor(pickCar, opts.color ?? last.color);",
"""  state.color = validColor(pickCar, opts.color ?? last.color);
  const favCars = new Set(storeGet('webac.favCars', []));
  const carRatings = storeGet('webac.carRatings', {});
  let stage = null;       // hero/showroom 3D stage (lazy, one renderer)
  let showroomEl = null;  // full-screen showroom overlay (lazy)
  const showroom = { open: false, env: 'standard' };""")
rep("""        <div class="sel-filter-row">
          <span class="sel-filter-cats" aria-hidden="true">Brands&nbsp; Countries&nbsp;
            <strong>Categories</strong>&nbsp; Tags&nbsp; All</span>
          <div class="sel-filters" role="group" aria-label="Filter by class">
            ${['all', ...classes].map((k) => `
              <button type="button" class="sel-chip" data-filter="${esc(k)}"
                aria-pressed="${k === 'all'}">${k === 'all' ? 'All' : esc(titleCase(k))}</button>`).join('')}
          </div>
        </div>""",
"""        <div class="sel-filter-row">
          <div class="sel-filter-cats" role="group" aria-label="Group cars by">
            ${GROUP_MODES.map(([id, label]) => `
              <button type="button" class="sel-group-tab" data-group="${id}"
                aria-pressed="${id === 'categories'}">${label}</button>`).join('')}
          </div>
          <label class="sel-car-filter">Filter:
            <input type="search" data-role="car-search" aria-label="Filter cars by name, brand or tag">
          </label>
        </div>""")
p.write_text(s); print('part1 ok')
