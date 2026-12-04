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
  const list = document.querySelector('#stop-buttons');
  const status = document.querySelector('#route-status');
  const walkingLink = document.querySelector('#walking-link');
  const legSummary = document.querySelector('#leg-summary');
  const walkingLegs = typeof odintsovoWalkingLegs === 'undefined' ? [] : odintsovoWalkingLegs;
  const distanceFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
  panel.hidden = false;

  const mapExtent = [[55.666, 37.241], [55.705, 37.300]];
  const map = leaflet.map('route-map', {
    scrollWheelZoom: false,
    zoomSnap: 0.25,
    zoomControl: false,
    zoomAnimation: false,
    minZoom: 12,
    maxZoom: 18,
    maxBounds: leaflet.latLngBounds(mapExtent).pad(0.35),
  });
  map.attributionControl.setPrefix(false);
  leaflet.control.zoom({ zoomInTitle: 'Приблизить', zoomOutTitle: 'Отдалить' }).addTo(map);
  leaflet.imageOverlay('assets/map-base.webp', mapExtent, {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    alt: 'Картографическая подложка Одинцова',
  }).addTo(map);

  const routeStyle = { color: '#14624e', weight: 4, opacity: 0.88, interactive: false };
  const bounds = leaflet.latLngBounds(stops.map(({ position }) => position));
  const legsByStop = new Map();
  for (const leg of walkingLegs) {
    leaflet.polyline(leg.points, { color: '#fffef5', weight: 8, interactive: false }).addTo(map);
    const line = leaflet.polyline(leg.points, routeStyle).addTo(map);
    legsByStop.set(leg.from, { ...leg, line });
    bounds.extend(line.getBounds());
  }
  map.fitBounds(bounds, { padding: [35, 38], animate: false });
  const buttons = new Map();
  const markers = new Map();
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
      legsByStop.get(stop.id)?.line.setStyle({ color: '#80551c', weight: 6, opacity: 1 }).bringToFront();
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
    marker.getElement().setAttribute('aria-label', `${stop.number}. ${stop.name}`);
    marker.on('popupopen', () => setActiveStop(stop));

    button.addEventListener('click', () => {
      map.setView(stop.position, Math.max(map.getZoom(), 16.5), { animate: false });
      marker.openPopup();
    });
  }

  document.querySelector('#reset-map').addEventListener('click', showAllStops);
  showAllStops();
}
