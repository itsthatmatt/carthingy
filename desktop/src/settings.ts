// Builds the settings form from the same settings list that DeskThing shows for the Car Thing version.
const api = (window as any).thingyBridge;
const el = (tag: string, text?: string) => { const e = document.createElement(tag); if (text) e.textContent = text; return e; };
api.getSettings().then((s: Record<string, any>) => {
  const rows = document.getElementById('rows')!;
  for (const id of Object.keys(s)) {
    const d = s[id], row = el('div'); row.className = 'row';
    if (d.type === 'boolean') {
      const l = el('label') as HTMLLabelElement; l.className = 'check';
      const c = el('input') as HTMLInputElement; c.type = 'checkbox'; c.checked = !!d.value; c.addEventListener('change', () => api.setSetting(id, c.checked));
      l.appendChild(c); l.appendChild(el('span', d.label)); row.appendChild(l); row.appendChild(el('small', d.description));
    } else {
      row.appendChild(el('label', d.label)); row.appendChild(el('small', d.description));
      if (d.type === 'select') {
        const sel = el('select') as HTMLSelectElement;
        for (const o of d.options || []) { const op = el('option', o.label) as HTMLOptionElement; op.value = o.value; sel.appendChild(op); }
        sel.value = d.value; sel.addEventListener('change', () => api.setSetting(id, sel.value)); row.appendChild(sel);
      } else {
        const inp = el('input') as HTMLInputElement; inp.type = 'text'; inp.value = d.value ?? ''; inp.addEventListener('change', () => api.setSetting(id, inp.value.trim())); row.appendChild(inp);
      }
    }
    rows.appendChild(row);
  }
});
