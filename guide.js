const photoCredits = document.querySelector('#photos');

document.querySelector('.photo-credit').addEventListener('click', () => {
  photoCredits.open = true;
});

if (location.hash === '#photos') photoCredits.open = true;

const leaflet = window.L;

if (leaflet) {
  const stops = Array.from(document.querySelectorAll('.stop'), (card, index) => ({
    id: card.id,
    number: index + 1,
    name: card.querySelector('h3').textContent,
    position: [Number(card.dataset.lat), Number(card.dataset.lon)],
  }));

  const panel = document.querySelector('#route-panel');
  const mapElement = document.querySelector('#route-map');
  const list = document.querySelector('#stop-buttons');
  const status = document.querySelector('#route-status');
  const walkingLink = document.querySelector('#walking-link');
  const legSummary = document.querySelector('#leg-summary');
  const walkingLegs = typeof odintsovoWalkingLegs === 'undefined' ? [] : odintsovoWalkingLegs;
  const distanceFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
  panel.hidden = false;

  const mapExtent = leaflet.latLngBounds([[55.65, 37.199], [55.722, 37.355]]);
  const map = leaflet.map(mapElement, {
    scrollWheelZoom: false,
    zoomSnap: 0.25,
    zoomControl: false,
    zoomAnimation: false,
    minZoom: 12,
    maxZoom: 18,
    maxBounds: mapExtent,
    maxBoundsViscosity: 1,
  });
  map.attributionControl.setPrefix(false);
  leaflet.control.zoom({ zoomInTitle: 'Приблизить', zoomOutTitle: 'Отдалить' }).addTo(map);
  leaflet.control.scale({ imperial: false }).addTo(map);
  leaflet.imageOverlay('assets/map-base.webp', mapExtent, {
    pane: 'tilePane',
    className: 'map-fallback',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    alt: 'Картографическая подложка Одинцова',
  }).addTo(map);

  function fitBasemapToViewport() {
    const viewport = map.getSize();
    const raster = map.project(mapExtent.getSouthEast(), 0).subtract(map.project(mapExtent.getNorthWest(), 0));
    const scale = Math.max(viewport.x / raster.x, viewport.y / raster.y);
    const zoom = map.getScaleZoom(scale, 0);
    const zoomStep = map.options.zoomSnap;
    map.setMinZoom(Math.max(12, Math.ceil(zoom / zoomStep) * zoomStep));
  }

  const routeStyle = { color: 'var(--route-color)', weight: 4, opacity: 1, interactive: false };
  const bounds = leaflet.latLngBounds(stops.map(({ position }) => position));
  const legsByStop = new Map();
  for (const leg of walkingLegs) {
    leaflet.polyline(leg.points, { color: 'var(--paper)', weight: 8, interactive: false }).addTo(map);
    const line = leaflet.polyline(leg.points, routeStyle).addTo(map);
    legsByStop.set(leg.from, { ...leg, line });
    bounds.extend(line.getBounds());
  }
  fitBasemapToViewport();
  map.fitBounds(bounds, { padding: [35, 38], animate: false });
  const buttons = new Map();
  const markers = new Map();
  const markerLeaders = new Map();
  const overviewOffsets = {
    station: [16, 3],
    museum: [0, 13],
    arch: [-17, 3],
    cathedral: [-2, -14],
    'city-hall': [3, -14],
    pond: [12, 4],
    arena: [-13, 7],
  };
  let selectedStop = null;

  function setWalkingLink(stop) {
    const next = stops[stop.number];
    if (!next) {
      walkingLink.href = `https://yandex.ru/maps/?text=${encodeURIComponent(`${stop.name}, Одинцово`)}`;
      walkingLink.textContent = 'Открыть конечную точку';
      legSummary.textContent = 'Конец маршрута';
      return;
    }

    const leg = legsByStop.get(stop.id);
    const distance = leg?.to === next.id ? leg.meters : null;
    const distanceText = distance >= 1000 ? `${distanceFormat.format(distance / 1000)} км` : `${distance} м`;
    legSummary.textContent = distance ? `До остановки ${next.number} · ${distanceText}` : `Следующая остановка · ${next.name}`;
    const route = new URL('https://yandex.ru/maps/');
    route.searchParams.set('rtext', `${stop.position.join(',')}~${next.position.join(',')}`);
    route.searchParams.set('rtt', 'pd');
    walkingLink.href = route.href;
    walkingLink.textContent = `Пешком от ${stop.number} до ${next.number}`;
  }

  function setActiveStop(stop) {
    if (selectedStop) {
      buttons.get(selectedStop.id).removeAttribute('aria-current');
      markers.get(selectedStop.id).getElement()?.classList.remove('active');
      legsByStop.get(selectedStop.id)?.line.setStyle(routeStyle);
    }

    selectedStop = stop;
    if (stop) {
      buttons.get(stop.id).setAttribute('aria-current', 'location');
      markers.get(stop.id).getElement()?.classList.add('active');
      legsByStop.get(stop.id)?.line.setStyle({ color: 'var(--route-active)', weight: 6 }).bringToFront();
      status.textContent = `Остановка ${stop.number}. ${stop.name}`;
    } else {
      status.textContent = 'На карте показаны все остановки.';
    }

    setWalkingLink(stop ?? stops[0]);
  }

  function showAllStops() {
    map.closePopup();
    map.fitBounds(bounds, { padding: [35, 38], animate: false });
    setActiveStop(null);
  }

  function spaceOverviewMarkers() {
    const anchors = new Map(stops.map(stop => [stop.id, map.latLngToLayerPoint(stop.position)]));
    const points = [...anchors.values()];
    const crowded = points.some((point, index) => points.slice(index + 1).some(other => point.distanceTo(other) < 27));
    for (const stop of stops) {
      const offset = overviewOffsets[stop.id];
      if (!offset) continue;

      const marker = markers.get(stop.id);
      const leader = markerLeaders.get(stop.id);
      if (crowded) {
        const anchor = anchors.get(stop.id);
        const label = map.layerPointToLatLng(anchor.add(leaflet.point(offset)));
        marker.setLatLng(label);
        leader.setLatLngs([stop.position, label]);
      } else {
        marker.setLatLng(stop.position);
        leader.setLatLngs([]);
      }
    }
  }

  for (const stop of stops) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'stop-button';
    const number = document.createElement('span');
    number.textContent = String(stop.number).padStart(2, '0');
    button.append(number, document.createTextNode(stop.name));
    item.append(button);
    list.append(item);
    buttons.set(stop.id, button);

    const popup = document.createElement('div');
    popup.className = 'map-popup';
    const name = document.createElement('strong');
    name.textContent = `${stop.number}. ${stop.name}`;
    const detail = document.createElement('a');
    detail.href = `#${stop.id}`;
    detail.textContent = 'Об остановке';
    popup.append(name, detail);

    const markerNumber = document.createElement('span');
    markerNumber.textContent = String(stop.number);
    const marker = leaflet.marker(stop.position, {
      icon: leaflet.divIcon({
        className: 'map-marker',
        html: markerNumber,
        iconSize: [27, 27],
        iconAnchor: [13, 13],
        popupAnchor: [0, -13],
      }),
      title: `${stop.number}. ${stop.name}`,
    }).addTo(map).bindPopup(popup);
    markers.set(stop.id, marker);
    if (overviewOffsets[stop.id]) {
      const leader = leaflet.polyline([], { color: 'var(--route-color)', weight: 1.5, interactive: false }).addTo(map);
      markerLeaders.set(stop.id, leader);
    }
    marker.getElement().setAttribute('aria-label', `${stop.number}. ${stop.name}`);
    marker.on('popupopen', () => setActiveStop(stop));

    button.addEventListener('click', () => {
      map.setView(stop.position, Math.max(map.getZoom(), 16.5), { animate: false });
      marker.openPopup();
    });
  }

  document.querySelector('#reset-map').addEventListener('click', showAllStops);
  showAllStops();
  spaceOverviewMarkers();
  map.on('zoomend', spaceOverviewMarkers);
  map.on('resize', () => {
    fitBasemapToViewport();
    if (!selectedStop) showAllStops();
    spaceOverviewMarkers();
  });
}
