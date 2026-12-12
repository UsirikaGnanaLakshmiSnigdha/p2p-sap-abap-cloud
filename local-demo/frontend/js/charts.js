export function formatCurrency(val) {
  return '₹' + Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function renderBarChart(container, items, { labelKey, valueKey, color = '#0070f2', formatVal = (v) => v }) {
  if (!items || items.length === 0) {
    container.innerHTML = '<p class="muted">No data available for chart.</p>';
    return;
  }
  const max = Math.max(...items.map((i) => Number(i[valueKey] || 0)), 1);
  const w = 520;
  const h = 230;
  const padL = 10;
  const padB = 42;
  const padT = 22;
  const barAreaW = w - padL * 2;
  const barW = Math.min(48, Math.max(18, Math.floor(barAreaW / items.length) - 14));
  const step = barAreaW / items.length;

  const bars = items.map((item, idx) => {
    const val = Number(item[valueKey] || 0);
    const barH = Math.max(4, Math.round((val / max) * (h - padB - padT)));
    const x = Math.round(padL + idx * step + (step - barW) / 2);
    const y = h - padB - barH;
    const label = String(item[labelKey]).slice(0, 12);
    return `
      <g>
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="${color}">
          <title>${item[labelKey]}: ${formatVal(val)}</title>
        </rect>
        <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" font-size="10" fill="#556b82">${formatVal(val)}</text>
        <text x="${x + barW / 2}" y="${h - 22}" text-anchor="middle" font-size="10.5" fill="#1d2d3e">${label}</text>
      </g>
    `;
  }).join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block">
      <line x1="${padL}" y1="${h - padB}" x2="${w - padL}" y2="${h - padB}" stroke="#d9e0e6" />
      ${bars}
    </svg>
  `;
}

export function renderHorizontalProgress(container, items, { labelKey, valueKey, subKey, formatVal = (v) => v }) {
  if (!items || items.length === 0) {
    container.innerHTML = '<p class="muted">No records available.</p>';
    return;
  }
  const max = Math.max(...items.map((i) => Number(i[valueKey] || 0)), 1);
  container.innerHTML = items.map((item) => {
    const val = Number(item[valueKey] || 0);
    const pct = Math.max(4, Math.round((val / max) * 100));
    return `
      <div style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px">
          <strong>${item[labelKey]}</strong>
          <span>${formatVal(val)} ${subKey ? `<small class="muted">(${item[subKey]})</small>` : ''}</span>
        </div>
        <div style="background:#edf1f5;height:9px;border-radius:99px;overflow:hidden">
          <div style="width:${pct}%;height:100%;background:#0070f2;border-radius:99px"></div>
        </div>
      </div>
    `;
  }).join('');
}
