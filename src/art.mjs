const strokes={
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.7"/><rect x="14" y="3" width="7" height="7" rx="1.7"/><rect x="3" y="14" width="7" height="7" rx="1.7"/><rect x="14" y="14" width="7" height="7" rx="1.7"/>',
 history:'<path d="M3 4v5h5m-5 0a9 9 0 1 1 1.8 8.4M12 7v5l3.5 2"/>',
 refresh:'<path d="M20.5 4v6h-6M3.5 20v-6h6M4 9a8.5 8.5 0 0 1 14.8-3L20.5 9m-17 6L5 18a8.5 8.5 0 0 0 15-3"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.5 2"/>',
 scan:'<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M2 12h20"/><path d="M8 8h8m-8 8h5" opacity=".7"/>',
 alert:'<path d="m10.25 4-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.75-3l-8-14a2 2 0 0 0-3.5 0ZM12 9v4m0 3.5v.1"/>',
 checkCircle:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.8 2.8L16 9.4"/>',
 check:'<path d="m5 12 4.5 4.5L19 7"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 star:'<path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9Z"/>',
 search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
 phone:'<rect x="5.7" y="2" width="12.6" height="20" rx="2.6"/><path d="M10.8 18.5h2.4"/>',
 mac:'<rect x="2" y="4" width="20" height="13.5" rx="2.3"/><path d="M8 21h8m-4-3v3"/>',
 tv:'<rect x="2" y="6" width="20" height="15" rx="2.5"/><path d="m8 2 4 4 4-4"/>',
 vision:'<path d="M2 11.5c.6-4 3-5 10-5s9.4 1 10 5c1 8-4.5 8-7 5-2-2-4-2-6 0-2.5 3-8 3-7-5Z"/>',
 devices:'<rect x="14" y="8" width="8" height="13.5" rx="1.5"/><path d="M10 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h13c2 0 2 1 2 2M5 21h5"/>',
 down:'<path d="m6 9 6 6 6-6"/>',chevron:'<path d="m9 6 6 6-6 6"/>',
 filter:'<path d="M3 6h3m4 0h11M3 18h11m4 0h3M3 12h9m4 0h5"/><circle cx="8" cy="6" r="2"/><circle cx="14" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
 sort:'<path d="M4 6h16M4 12h11M4 18h6"/>',
 moon:'<path d="M21 13.3A9 9 0 1 1 10.7 3 7 7 0 0 0 21 13.3Z"/>',
 sun:'<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
 plug:'<path d="m14 5-2.4 2.4 5 5L19 10m-4-4 3-3m0 6 3-3M5 14l2.5-2.5 5 5L10 19c-3 3-8-2-5-5Zm0 5-2 2m6-8 2-2m0 4 2-2"/>',
 user:'<circle cx="12" cy="7.5" r="4"/><path d="M4 21v-1.5a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6V21"/>',
 key:'<circle cx="7.5" cy="15.5" r="4.7"/><path d="m11 12 9-9 2 2m-6 2 2 2"/>',
 link:'<path d="m9 15 6-6m-4-2 2.5-2.5a4.3 4.3 0 1 1 6 6L17 13M7 11l-2.5 2.5a4.3 4.3 0 1 0 6 6L13 17"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
 bolt:'<path d="M14 2 4 14h7l-1 8 10-12h-7Z"/>',
 layers:'<path d="m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
 upload:'<path d="M12 4v12m-5-7 5-5 5 5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/>',
 edit:'<path d="M4 16 17 3l4 4L8 20l-5 1zm10-10 4 4"/>',
 shield:'<path d="M12 2c2 2 6 3 8 3v7q0 6-8 10-8-4-8-10V5c2 0 6-1 8-3Z"/><path d="m8 12 3 3 5-6"/>',
 package:'<path d="m12 2 9 5v10l-9 5-9-5V7zm-9 5 9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
 file:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5m-11 4h8m-8 5h5"/>',
 archive:'<path d="M2 4h20v4H2zm2 4v12h16V8m-10 4h4"/>',
 undo:'<path d="m9 4-6 6 6 6m-6-6h10q8 0 8 9"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.83Q12 12.2 12 14m0 3v.1"/>',
 flask:'<path d="M9 3h6m-5 0v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M7.5 13h9"/>',
};
export const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="icon i-${name}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[name]||strokes.info}</svg>`;
export const osIcon=(platform)=>icon(({IOS:'phone',MAC_OS:'mac',VISION_OS:'vision',TV_OS:'tv'})[platform]||'devices',16);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const drawing={
 leaf:['#bcf55e','#43bb66','<path d="M32 33Q13 37 12 17q19-2 20 16" fill="#379f54"/><path d="M32 30Q30 11 52 9q1 19-20 21" fill="#fffbd7"/><path d="M32 39V27" stroke="#379f54" stroke-width="4" stroke-linecap="round"/><path d="M13 44C13 33 23 30 32 30s19 4 19 14Q51 56 32 56T13 44" fill="white"/><g fill="#243543"><circle cx="24" cy="41" r="2.2"/><circle cx="40" cy="41" r="2.2"/></g><path d="M28.5 44q3.5 5 7 0" stroke="#46724c" stroke-width="2.5" stroke-linecap="round" fill="none"/><g fill="#ffb491"><ellipse cx="19" cy="45" rx="3" ry="2"/><ellipse cx="45" cy="45" rx="3" ry="2"/></g>'],
 travel:['#8eddfd','#2774eb','<path d="M0 41 17 18l10 12 10-15 27 29v20H0" fill="#effffd"/><path d="M0 47q14-8 33-7t31-8v32H0" fill="#0db399"/><path d="M0 55q23-14 64-9v18H0" fill="#ffc762"/><path d="m16 23 36-12-18 26-2-11Z" fill="white"/><path d="m32 26 20-15-26 12" fill="#87a6e7"/>'],
 paper:['#8876fa','#5345c8','<path d="M14 23 38 10l14 9-24 14L14 54Z" fill="#b5c1ff"/><path d="m14 22 24-12 1 30-25 14Z" fill="#fcfcff"/><path d="M31 27 51 17v27L31 54Z" fill="#c4d3ff"/><path d="M19 29 31 23m-12 13 8-4" stroke="#6b66dc" stroke-width="3" stroke-linecap="round"/>'],
 camera:['#3e4351','#12131c','<circle cx="32" cy="33" r="21" stroke="#858590" stroke-width="2" fill="#191b2c"/><circle cx="32" cy="33" r="16" stroke="#ceebff" stroke-width="1.4" fill="#394fa9"/><circle cx="32" cy="33" r="9.5" fill="#151d40"/><circle cx="26" cy="27" r="4" fill="#9cd4f7"/><circle cx="52" cy="12" r="3" fill="#ff734e"/><path d="M21 44Q29 55 43 45" fill="#9b72ee"/>'],
 forest:['#a4eec7','#0c8871','<circle cx="43" cy="18" r="9" fill="#fff8c3"/><path d="M0 55 28 16 45 40 60 30 65 44v21H0" fill="#137960"/><path d="M0 62Q20 36 64 46v18H0" fill="#63d399"/><path d="M29 54V29m-11 7 11-10 11 10m-25 9 14-13 14 13" stroke="white" stroke-width="4" stroke-linecap="round" fill="none"/>'],
 tv:['#f27cc6','#762af3','<rect x="10" y="16" width="44" height="33" rx="10" fill="#fff" opacity=".3"/><path d="M26 21q-2-1-2 2v19q0 3 3 2l17-10q3-2-1-4Z" fill="white"/>'],
 coin:['#ffdb57','#ff9025','<rect x="11" y="14" rx="9" width="42" height="37" fill="white"/><path d="M23 22 32 31 41 22M24 31h16m-16 6h16m-8-6v13" stroke="#f58d14" stroke-width="4" fill="none" stroke-linecap="round"/>'],
 weather:['#61d4ff','#3271f4','<circle cx="39" cy="24" r="13" fill="#fff18b"/><path d="M20 48a10 10 0 1 1 0-20 12 12 0 0 1 23 4 8 8 0 1 1 0 16" fill="white"/>']
};
let instance=0;
export function picture(app){
  const id='art'+(++instance);
  const name=esc(Array.from(app.name||'?')[0]);
  const x=drawing[app.art];
  if(x){
    return `<span class="app-icon"><svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1=".25" y1="0" x2=".6" y2="1"><stop stop-color="${x[0]}"/><stop offset="1" stop-color="${x[1]}"/></linearGradient></defs><rect fill="url(#${id})" height="64" width="64"/>${x[2]}</svg></span>`;
  }
  const src=app.icon;
  return `<span class="app-icon color-${app.id.charCodeAt(app.id.length-1)%4}"><span>${name}</span>${src?`<img alt="" loading="lazy" src="${esc(src)}" referrerpolicy="no-referrer">`:''}</span>`;
}
