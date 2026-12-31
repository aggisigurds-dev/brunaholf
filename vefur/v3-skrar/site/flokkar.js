(function () {
  'use strict';
  const menu = document.getElementById('leidarvisir');
  const cards = Array.from(document.querySelectorAll('.flokkur'));
  const editing = new URLSearchParams(location.search).has('ritill');
  if (editing) {
    document.querySelector('.allar').open = true;
    cards.forEach(card => { card.removeAttribute('name'); card.open = true; });
    menu.setAttribute('open', '');
    menu.classList.add('leid-edit');
    document.querySelector('.flokkar-allt').after(menu);
    return;
  }
  document.querySelectorAll('[data-leid]').forEach(link => {
    link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || typeof menu.showModal !== 'function') return;
      e.preventDefault();
      menu.showModal();
      menu.scrollTop = 0;
    });
  });
  menu.addEventListener('click', e => {
    if (e.target.closest('button,a')) menu.close();
    else if (e.target === menu) {
      const r = menu.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) menu.close();
    }
  });
  function openCard() {
    const card = cards.find(item => '#' + item.id === location.hash);
    if (!card) return;
    card.open = true;
    requestAnimationFrame(() => {
      card.querySelector('summary').focus({ preventScroll:true });
      card.scrollIntoView({ block:'start' });
    });
  }
  window.addEventListener('hashchange', openCard);
  menu.addEventListener('click', e => {
    const link = e.target.closest('a');
    if (link && link.hash === location.hash) openCard();
  });
  openCard();
})();
