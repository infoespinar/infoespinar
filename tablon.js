// Utilidades de presentación, independientes de la fuente de datos.
const Tablon = {
  age(created) {
    const seconds = Math.max(0, (Date.now()-created)/1000);
    if (seconds < 60) return 'Ahora';
    const [unit, size] = seconds < 3600 ? ['minute',60] :
      seconds < 86400 ? ['hour',3600] : ['day',86400];
    const label = new Intl.RelativeTimeFormat('es').format(-Math.floor(seconds/size), unit);
    return label[0].toUpperCase()+label.slice(1);
  },
  share(title, id) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = id;
    return 'https://wa.me/?text='+encodeURIComponent(title+' · '+url.href);
  },
  filters(toggle, panel) {
    toggle.onclick = ()=>{
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
    };
  }
};
