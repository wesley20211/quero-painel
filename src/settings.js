'use strict';
(async () => {
  const $ = (id) => document.getElementById(id);
  const msg = (t, bad) => { $('msg').textContent = t; $('msg').style.color = bad ? '#b00020' : '#1b7a2f'; };
  const cfg = (await window.queroCfg.get()) || {};
  const list = await window.queroCfg.printers();
  $('url').value = /SEU-SITE/i.test(cfg.url || '') ? '' : (cfg.url || '');
  $('auto').checked = cfg.autostart !== false;
  const sel = $('prn');
  const add = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
  add('', 'Padrao do Windows');
  list.forEach((p) => add(p.name, p.name + (p.isDefault ? ' (padrao)' : '')));
  sel.value = cfg.printer || '';
  $('save').onclick = async () => {
    const r = await window.queroCfg.save({ url: $('url').value, printer: sel.value, autostart: $('auto').checked });
    if (!r.ok) msg(r.reason, true);
  };
  $('test').onclick = async () => {
    msg('Enviando teste...');
    const r = await window.queroCfg.test(sel.value);
    msg(r.ok ? 'Teste enviado para a impressora.' : 'Falha: ' + (r.reason || 'verifique a impressora'), !r.ok);
  };
})();
