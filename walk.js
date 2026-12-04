const hasScrollAnimations = CSS.supports('(animation-timeline: view()) and (animation-range: entry) and (animation-range: 0% 100%)');

if (!hasScrollAnimations && 'IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('walk-in-view');
      reveal.unobserve(entry.target);
    }
  }, { threshold: 0.18 });

  document.querySelectorAll('.walk-scene').forEach(scene => reveal.observe(scene));
  document.documentElement.classList.add('walk-fallback');
}

const routeFigure = document.querySelector('#walk-route');
const routeLegs = typeof odintsovoWalkingLegs === 'undefined' ? [] : odintsovoWalkingLegs;

if (routeFigure && routeLegs.length) {
  const canvas = routeFigure.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (context) drawWalkingRoute(canvas, context, routeLegs, routeFigure);
}

function drawWalkingRoute(canvas, context, legs, figure) {
  const { width, height } = canvas;
  const theme = getComputedStyle(canvas);
  const routeColor = theme.getPropertyValue('--route-color').trim();
  const activeColor = theme.getPropertyValue('--route-active').trim();
  const paperColor = theme.getPropertyValue('--paper').trim();
  const outlineColor = theme.getPropertyValue('--control-border').trim();
  const textColor = theme.getPropertyValue('--ink').trim();
  const latitudeScale = Math.cos(legs[0].points[0][0] * Math.PI / 180);
  const projected = legs.map(leg => leg.points.map(([lat, lon]) => [lon * latitudeScale, -lat]));
  const allPoints = projected.flat();
  const eastings = allPoints.map(([x]) => x);
  const northings = allPoints.map(([, y]) => y);
  const xMin = Math.min(...eastings);
  const yMin = Math.min(...northings);
  const spanX = Math.max(...eastings) - xMin;
  const spanY = Math.max(...northings) - yMin;
  const scale = Math.min((width - 166) / spanX, (height - 135) / spanY);
  const xOffset = (width - spanX * scale) / 2;
  const yOffset = (height - spanY * scale) / 2;

  const points = [];
  const stops = [];
  let distance = 0;
  for (const leg of projected) {
    for (const [x, y] of leg) {
      const current = { x: (x - xMin) * scale + xOffset, y: (y - yMin) * scale + yOffset };
      const previous = points.at(-1);
      if (previous) distance += Math.hypot(current.x - previous.x, current.y - previous.y);
      points.push({ ...current, distance });
    }
    stops.push(points.at(-1));
  }
  const start = points[0];
  const finish = points.at(-1);
  stops.unshift(start);

  function mark(point, radius, fill, border) {
    context.beginPath();
    context.arc(point.x, point.y, radius, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = border;
    context.lineWidth = 2.5;
    context.stroke();
  }

  function paint(progress) {
    const travelled = distance * progress;
    context.clearRect(0, 0, width, height);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(start.x, start.y);
    for (const point of points) context.lineTo(point.x, point.y);
    context.strokeStyle = outlineColor;
    context.lineWidth = 3;
    context.setLineDash([4, 8]);
    context.stroke();
    context.setLineDash([]);

    let tip = start;
    context.beginPath();
    context.moveTo(start.x, start.y);
    for (const point of points) {
      if (point.distance > travelled) {
        const ratio = (travelled - tip.distance) / (point.distance - tip.distance);
        tip = { x: tip.x + (point.x - tip.x) * ratio, y: tip.y + (point.y - tip.y) * ratio };
        context.lineTo(tip.x, tip.y);
        break;
      }
      tip = point;
      context.lineTo(point.x, point.y);
    }
    context.strokeStyle = routeColor;
    context.lineWidth = 6;
    context.stroke();

    for (const stop of stops) {
      const reached = stop.distance <= travelled;
      mark(stop, stop === start || stop === finish ? 9 : 6, reached ? routeColor : paperColor, reached ? paperColor : outlineColor);
    }
    if (progress > 0 && progress < 1) mark(tip, 8, activeColor, paperColor);

    context.fillStyle = textColor;
    context.font = '700 24px Manrope, sans-serif';
    context.textBaseline = 'middle';
    context.textAlign = 'right';
    context.fillText('Гребневская церковь', start.x + 16, start.y - 22);
    context.textAlign = 'left';
    context.fillText('Курганы', finish.x + 17, finish.y - 17);
  }

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pendingFrame = 0;
  let lastProgress = -1;

  function update() {
    pendingFrame = 0;
    const windowHeight = window.innerHeight;
    const bounds = canvas.getBoundingClientRect();
    const range = Math.min(bounds.height * 0.83, windowHeight * 0.72);
    const progress = reduceMotion.matches ? 1 : Math.max(0, Math.min(1, (windowHeight * 0.92 - bounds.top) / range));
    if (progress === lastProgress) return;
    lastProgress = progress;
    paint(progress);
  }

  function scheduleUpdate() {
    if (!pendingFrame) pendingFrame = requestAnimationFrame(update);
  }

  figure.hidden = false;
  update();
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  reduceMotion.addEventListener('change', scheduleUpdate);
}
