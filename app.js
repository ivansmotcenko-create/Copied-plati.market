/* ========== Состояние ========== */
const state = {
  cc: localStorage.getItem('cc') || 'ru',
  favorites: JSON.parse(localStorage.getItem('favorites') || '[]'),
};

const CC_CURRENCY = { ru: 'RUB', us: 'USD', kz: 'KZT', ua: 'UAH', de: 'EUR', gb: 'GBP' };
const SYMBOLS = { RUB: '₽', USD: '$', EUR: '€', KZT: '₸', UAH: '₴', GBP: '£' };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const main = $('#main');

/* ========== Утилиты ========== */
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

function fmtPrice(cents, currency) {
  if (cents == null || cents === 0) return null;
  const cur = currency || CC_CURRENCY[state.cc] || 'RUB';
  const sym = SYMBOLS[cur] || cur;
  const val = (cents / 100).toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${val} ${sym}`;
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2000);
}

function updateFavCount() {
  $('#fav-count').textContent = state.favorites.length;
}

function toggleFavorite(appid, name) {
  const idx = state.favorites.indexOf(appid);
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
    toast(`Удалено из избранного: ${name}`);
  } else {
    state.favorites.push(appid);
    toast(`Добавлено в избранное: ${name}`);
  }
  localStorage.setItem('favorites', JSON.stringify(state.favorites));
  updateFavCount();
  $$(`[data-fav="${appid}"]`).forEach(b => b.classList.toggle('active', state.favorites.includes(appid)));
}

function loader(text = 'Загружаем данные Steam...') {
  return `<div class="loader"><div class="spinner"></div><div>${text}</div></div>`;
}

async function api(path, params = {}) {
  const qs = new URLSearchParams({ ...params, cc: state.cc });
  const res = await fetch(`/api${path}?${qs}`);
  if (!res.ok) throw new Error('Steam API недоступен');
  return res.json();
}

/* ========== Рендер карточки игры ========== */
function renderCard(item, opts = {}) {
  const appid = item.appid ?? item.id;
  const name = escapeHtml(item.name);
  const img = item.tiny_image || item.large_capsule_image || item.small_capsule_image ||
              `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`;
  const isFav = state.favorites.includes(appid);

  let priceHtml = '';
  const finalCents = item.final_price ?? item.price?.final;
  const origCents = item.original_price ?? item.price?.initial;
  const currency = item.currency || item.price?.currency || CC_CURRENCY[state.cc];
  const discount = item.discount_percent ?? 0;

  if (item.price === undefined && finalCents === undefined) {
    priceHtml = `<span class="price-free">Скоро</span>`;
  } else if (finalCents === 0) {
    priceHtml = `<span class="price-free">Бесплатно</span>`;
  } else if (finalCents) {
    const newP = fmtPrice(finalCents, currency);
    const oldP = discount > 0 && origCents ? fmtPrice(origCents, currency) : '';
    priceHtml = `${oldP ? `<span class="price-old">${oldP}</span>` : ''}<span class="price-new">${newP}</span>`;
  } else {
    priceHtml = `<span class="price-new">—</span>`;
  }

  const discountBadge = discount > 0 ? `<div class="discount-badge">-${discount}%</div>` : '';

  return `
    <div class="card">
      <a href="#/game/${appid}" style="display:block;position:relative;">
        <img class="card-img" src="${img}" alt="${name}" loading="lazy"
             onerror="this.src='https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg'">
        ${discountBadge}
      </a>
      <button class="fav-btn ${isFav ? 'active' : ''}" data-fav="${appid}" data-name="${name}" title="В избранное">♥</button>
      <div class="card-body">
        <a href="#/game/${appid}" class="card-title">${name}</a>
        <div class="card-price">${priceHtml}</div>
      </div>
    </div>`;
}

function bindCardEvents(container) {
  $$('.fav-btn', container).forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      toggleFavorite(Number(btn.dataset.fav), btn.dataset.name);
    });
  });
}

/* ========== Главная страница ========== */
async function renderHome() {
  main.innerHTML = `
    <div class="hero">
      <h1>Игры из Steam — в одном месте</h1>
      <p>Реальные данные из Steam Store API. Никаких выдуманных игр — только то, что есть в Steam.</p>
    </div>
    ${loader()}
  `;

  try {
    const data = await api('/featured');
    const sections = [];

    if (data.specials?.items?.length) {
      sections.push({ title: '🔥 Скидки недели', items: data.specials.items });
    }
    if (data.top_sellers?.items?.length) {
      sections.push({ title: '⭐ Лидеры продаж', items: data.top_sellers.items });
    }
    if (data.new_releases?.items?.length) {
      sections.push({ title: '🆕 Новинки', items: data.new_releases.items });
    }

    if (!sections.length) {
      main.innerHTML = `<div class="empty">Steam вернул пустой ответ. Попробуйте позже.</div>`;
      return;
    }

    main.innerHTML = `
      <div class="hero">
        <h1>Игры из Steam — в одном месте</h1>
        <p>Реальные данные из Steam Store API. Никаких выдуманных игр — только то, что есть в Steam.</p>
      </div>
      ${sections.map(s => `
        <section class="section">
          <h2 class="section-title">${s.title}</h2>
          <div class="grid">${s.items.map(it => renderCard(it)).join('')}</div>
        </section>
      `).join('')}
    `;
    bindCardEvents(main);
  } catch (e) {
    main.innerHTML = `<div class="empty">Ошибка: ${escapeHtml(e.message)}</div>`;
  }
}

/* ========== Поиск ========== */
async function renderSearch(q) {
  if (!q) {
    location.hash = '/';
    return;
  }
  $('#search-input').value = q;
  main.innerHTML = `<h2 class="section-title">Поиск: «${escapeHtml(q)}»</h2>${loader('Ищем в Steam...')}`;

  try {
    const data = await api('/search', { q });
    const items = (data.items || []).filter(i => i.type === 'app' || !i.type);

    if (!items.length) {
      main.innerHTML = `<h2 class="section-title">Поиск: «${escapeHtml(q)}»</h2>
        <div class="empty">Ничего не найдено. Попробуйте другой запрос.</div>`;
      return;
    }

    main.innerHTML = `
      <h2 class="section-title">Поиск: «${escapeHtml(q)}» — найдено ${items.length}</h2>
      <div class="grid">${items.map(it => {
        const mapped = {
          appid: it.id,
          name: it.name,
          tiny_image: it.tiny_image,
          final_price: it.price?.final,
          original_price: it.price?.initial,
          discount_percent: it.price ? Math.round(100 - (it.price.final / it.price.initial) * 100) : 0,
          currency: it.price?.currency,
        };
        return renderCard(mapped);
      }).join('')}</div>
    `;
    bindCardEvents(main);
  } catch (e) {
    main.innerHTML = `<div class="empty">Ошибка: ${escapeHtml(e.message)}</div>`;
  }
}

/* ========== Страница игры ========== */
async function renderGame(appid) {
  main.innerHTML = loader('Загружаем игру...');

  try {
    const resp = await api(`/game/${appid}`);
    const entry = resp[appid];
    if (!entry?.success || !entry.data) {
      main.innerHTML = `<div class="empty">Не удалось загрузить игру.</div>`;
      return;
    }
    const g = entry.data;
    const isFav = state.favorites.includes(Number(appid));
    const currency = g.price_overview?.currency || CC_CURRENCY[state.cc];
    const isFree = g.is_free || !g.price_overview;

    let priceBlock = '';
    if (isFree) {
      priceBlock = `<div class="buy-price"><span class="price-free" style="font-size:24px;">Бесплатно</span></div>`;
    } else {
      const p = g.price_overview;
      const finalP = fmtPrice(p.final, currency);
      const origP = p.discount_percent > 0 ? `<span class="price-old">${fmtPrice(p.initial, currency)}</span>` : '';
      priceBlock = `<div class="buy-price">${origP}<span class="price-new">${finalP}</span></div>
        ${p.discount_percent > 0 ? `<div style="color:var(--discount);font-weight:600;margin-bottom:12px;">Скидка ${p.discount_percent}%</div>` : ''}`;
    }

    const genres = (g.genres || []).map(x => `<span class="tag">${escapeHtml(x.description)}</span>`).join('');
    const devs = (g.developers || []).join(', ');
    const pubs = (g.publishers || []).join(', ');
    const screenshots = (g.screenshots || []).slice(0, 6).map(s =>
      `<img src="${s.path_full}" alt="Скриншот" loading="lazy">`
    ).join('');

    main.innerHTML = `
      <div class="detail">
        <div>
          <a href="#/" style="color:var(--muted);font-size:13px;">← Назад в каталог</a>
          <h1 style="margin-top:12px;">${escapeHtml(g.name)}</h1>
          <div class="detail-meta">
            ${genres}
            ${g.release_date?.date ? `<span class="tag">📅 ${escapeHtml(g.release_date.date)}</span>` : ''}
            ${devs ? `<span class="tag">👨‍💻 ${escapeHtml(devs)}</span>` : ''}
          </div>
          <img class="detail-hero" src="${g.header_image}" alt="${escapeHtml(g.name)}">
          <div class="detail-desc">${g.detailed_description || g.short_description || ''}</div>
          ${screenshots ? `<h2 class="section-title" style="margin-top:32px;">Скриншоты</h2>
            <div class="screenshots">${screenshots}</div>` : ''}
        </div>

        <aside>
          <div class="buy-box">
            <h3>Цена в Steam</h3>
            ${priceBlock}
            <a class="btn" href="https://store.steampowered.com/app/${appid}" target="_blank" rel="noopener">
              Открыть в Steam
            </a>
            <button class="btn btn-secondary" id="detail-fav" data-appid="${appid}" data-name="${escapeHtml(g.name)}">
              ${isFav ? '♥ В избранном' : '♡ В избранное'}
            </button>
          </div>
        </aside>
      </div>
    `;

    $('#detail-fav').addEventListener('click', () => {
      toggleFavorite(Number(appid), g.name);
      const btn = $('#detail-fav');
      const nowFav = state.favorites.includes(Number(appid));
      btn.textContent = nowFav ? '♥ В избранном' : '♡ В избранное';
    });
  } catch (e) {
    main.innerHTML = `<div class="empty">Ошибка: ${escapeHtml(e.message)}</div>`;
  }
}

/* ========== Избранное ========== */
async function renderFavorites() {
  if (!state.favorites.length) {
    main.innerHTML = `
      <h2 class="section-title">♥ Избранное</h2>
      <div class="empty">Список пуст. Добавляйте игры сердечком на карточке.</div>`;
    return;
  }

  main.innerHTML = `<h2 class="section-title">♥ Избранное</h2>${loader('Загружаем избранное...')}`;

  try {
    const games = await Promise.all(
      state.favorites.map(id => api(`/game/${id}`).catch(() => null))
    );
    const items = [];
    games.forEach((resp, i) => {
      const id = state.favorites[i];
      const entry = resp?.[id];
      if (entry?.success && entry.data) {
        const g = entry.data;
        items.push({
          appid: Number(id),
          name: g.name,
          tiny_image: g.header_image,
          final_price: g.price_overview?.final ?? (g.is_free ? 0 : undefined),
          original_price: g.price_overview?.initial,
          discount_percent: g.price_overview?.discount_percent || 0,
          currency: g.price_overview?.currency,
        });
      }
    });

    if (!items.length) {
      main.innerHTML = `<h2 class="section-title">♥ Избранное</h2>
        <div class="empty">Не удалось загрузить игры.</div>`;
      return;
    }

    main.innerHTML = `
      <h2 class="section-title">♥ Избранное (${items.length})</h2>
      <div class="grid">${items.map(renderCard).join('')}</div>
    `;
    bindCardEvents(main);
  } catch (e) {
    main.innerHTML = `<div class="empty">Ошибка: ${escapeHtml(e.message)}</div>`;
  }
}

/* ========== Роутинг ========== */
function router() {
  const hash = location.hash.slice(1) || '/';
  if (hash.startsWith('/game/')) {
    renderGame(hash.slice(6));
  } else if (hash.startsWith('/search')) {
    const q = new URLSearchParams(hash.split('?')[1] || '').get('q') || '';
    renderSearch(q);
  } else if (hash === '/favorites') {
    renderFavorites();
  } else {
    renderHome();
  }
  window.scrollTo(0, 0);
}

/* ========== Инициализация ========== */
window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', () => {
  updateFavCount();

  $('#search-form').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#search-input').value.trim();
    if (q) location.hash = `/search?q=${encodeURIComponent(q)}`;
  });

  const sel = $('#currency-select');
  sel.value = state.cc;
  sel.addEventListener('change', () => {
    state.cc = sel.value;
    localStorage.setItem('cc', state.cc);
    router();
  });

  router();
});
