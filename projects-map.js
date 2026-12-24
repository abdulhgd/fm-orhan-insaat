/* Public project map. Never geocodes visitor input or publishes unverified locations. */
(function () {
    'use strict';
    const config = window.FM_CONTENT;
    const labels = { ongoing: 'Devam Eden', planned: 'Planlanan', completed: 'Tamamlanan' };
    const status = project => labels[project.status] || 'Proje';
    const byId = id => document.getElementById(id);
    const locations = new Map();
    const markers = new Map();
    let map = null, observer = null;
    let initialized = false;

    function locationFor(project) {
        const l = project?.mapLocation;
        if (!project?.published || !l || l.verified !== true || l.public !== true ||
            typeof l.address !== 'string' || !l.address.trim() ||
            typeof l.latitude !== 'number' || typeof l.longitude !== 'number' ||
            !Number.isFinite(l.latitude) || !Number.isFinite(l.longitude) ||
            Math.abs(l.latitude) > 90 || Math.abs(l.longitude) > 180) return null;
        return { address: l.address.trim(), latitude: l.latitude, longitude: l.longitude };
    }

    function googleUrl(location, directions = false) {
        const params = new URLSearchParams({
            api: '1',
            [directions ? 'destination' : 'query']: location.latitude + ',' + location.longitude
        });
        return 'https://www.google.com/maps/' + (directions ? 'dir/' : 'search/') + '?' + params;
    }

    function link(label, location, directions = false) {
        const a = document.createElement('a');
        a.textContent = label;
        a.href = googleUrl(location, directions);
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'text-gold text-xs font-medium hover:underline';
        return a;
    }

    function makeButton(label, callback) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.className = 'text-gold text-xs font-medium hover:underline';
        button.addEventListener('click', callback);
        return button;
    }

    function addText(container, tag, text, className) {
        const el = document.createElement(tag);
        el.textContent = text;
        el.className = className;
        container.appendChild(el);
        return el;
    }

    function popupFor(project, location) {
        const popup = document.createElement('div');
        addText(popup, 'span', status(project), 'text-xs font-semibold text-gold');
        addText(popup, 'h3', project.title, 'font-serif text-lg font-bold mt-1');
        addText(popup, 'p', location.address, 'text-xs text-offwhite/70 my-2');
        const actions = document.createElement('div');
        actions.className = 'flex flex-wrap gap-3';
        actions.append(makeButton('Proje Detayı', () => window.FM_PROJECT_UI?.openModal(project)), link('Yol Tarifi', location, true));
        popup.appendChild(actions);
        return popup;
    }

    function populateList() {
        const list = byId('map-results');
        list.replaceChildren();
        byId('map-count').textContent = locations.size + ' konum';
        if (!locations.size) {
            addText(list, 'p', 'Henüz doğrulanmış proje adresi yayınlanmadı. Konumlar eklendiğinde burada ve haritada görünecektir.', 'text-sm leading-relaxed text-offwhite/60 py-4');
            return;
        }
        locations.forEach(({ project, location }) => {
            const card = document.createElement('article');
            card.className = 'p-4 rounded-xl bg-surface border border-white/10';
            addText(card, 'span', status(project), 'text-xs font-medium text-gold');
            addText(card, 'h4', project.title, 'font-serif font-bold text-base mt-1');
            addText(card, 'p', location.address, 'text-xs text-offwhite/60 mt-2');
            const actions = document.createElement('div');
            actions.className = 'flex flex-wrap gap-3 mt-3';
            actions.append(makeButton('Haritada Gör', () => focusProject(project.id)), link('Google Haritalar', location), link('Yol Tarifi', location, true));
            card.appendChild(actions);
            list.appendChild(card);
        });
    }

    function fitAll() {
        if (!map) return;
        const m = config.map;
        if (markers.size === 0) map.setView(m.center, m.zoom);
        else if (markers.size === 1) map.setView([...markers.values()][0].getLatLng(), 15);
        else map.fitBounds(window.L.featureGroup([...markers.values()]).getBounds(), { padding: [45, 45], maxZoom: 15 });
    }

    function initMap() {
        if (initialized) return;
        initialized = true;
        observer?.disconnect();
        const L = window.L;
        if (!L) {
            const fallback = byId('map-fallback');
            fallback.classList.remove('hidden');
            fallback.classList.add('flex');
            return;
        }
        const m = config.map;
        try {
            map = L.map('project-map', { scrollWheelZoom: false, zoomControl: true }).setView(m.center, m.zoom);
            const tiles = L.tileLayer(m.tileUrl, {
                maxZoom: 19,
                attribution: m.attribution,
                referrerPolicy: 'strict-origin-when-cross-origin'
            });
            tiles.on('tileerror', () => {
                byId('map-note').textContent = 'Harita görselleri şu anda tam yüklenemiyor olabilir. Varsa proje listesindeki Google Haritalar bağlantıları kullanılabilir.';
            });
            tiles.addTo(map);
            const icon = L.divIcon({ className:'project-map-pin', html:'<span aria-hidden="true"></span>', iconSize:[32,32], iconAnchor:[16,30], popupAnchor:[0,-30] });
            locations.forEach(({project, location}) => {
                const marker = L.marker([location.latitude, location.longitude], { icon, title: project.title, alt: project.title, keyboard: true }).addTo(map);
                marker.bindPopup(popupFor(project, location));
                markers.set(String(project.id), marker);
            });
            fitAll();
            window.addEventListener('resize', () => map.invalidateSize());
        } catch (e) {
            const fallback = byId('map-fallback');
            fallback.classList.remove('hidden'); fallback.classList.add('flex');
            map = null;
        }
    }

    function focusProject(id, scroll = false) {
        if (!locations.has(String(id))) return;
        if (scroll) byId('harita').scrollIntoView({behavior:'smooth', block:'start'});
        initMap();
        const marker = markers.get(String(id));
        if (!map || !marker) return;
        map.invalidateSize();
        map.setView(marker.getLatLng(), 16);
        marker.openPopup();
    }

    (config.projects || []).forEach(project => {
        const location = locationFor(project);
        if (location) locations.set(String(project.id), {project, location});
    });
    window.FM_MAP = { locationFor, googleUrl, focusProject };
    populateList();
    byId('map-reset').addEventListener('click', () => { initMap(); fitAll(); });
    if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) initMap();
        }, {rootMargin: '100px'});
        observer.observe(byId('harita'));
    } else initMap();
})();
