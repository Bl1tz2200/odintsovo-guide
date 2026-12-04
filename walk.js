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
