/**
 * The two panels above a package's metric cards, from the fields
 * corsa-center/metrics#177 added to metrics.json: "What to improve"
 * (`improvements`) and "Scores over time" (`history`). A panel with nothing
 * to show, as for a file written before then, is left out.
 */
(function (root) {
  // The groups and wording of report.html's own "What to improve" section.
  const KINDS = [
    { id: 'quick', heading: 'Quick fixes: a file to add or a setting to change', count: (n) => `${n} quick fix${n === 1 ? '' : 'es'}` },
    { id: 'ongoing', heading: 'Practices that take longer to show', count: (n) => `${n} ongoing` },
    { id: 'context', heading: 'Mostly circumstance, for information', count: (n) => `${n} for information` },
  ];

  // Lighter steps of the dimension colors, which are too dark to tell apart
  // as thin lines. Checked with the dataviz palette validator on white:
  // worst pair ΔE 9.6 with a color vision deficiency, 22.4 without.
  const SERIES = [
    { key: 'overall', name: 'Overall', color: '#1e293b' },
    { key: 'impact', name: 'Impact', color: '#C2410C' },
    { key: 'ecosystem', name: 'Ecosystem', color: '#0F8F68' },
    { key: 'quality', name: 'Quality', color: '#2563C9' },
  ];
  const HEIGHT = 240;
  const TOP = 12;
  const BOTTOM = 28;
  const LEFT = 34;
  const LABEL_GAP = 15; // least distance between two labels at the line ends
  const DOTS_UP_TO = 31; // days shown with a dot each; more would run together

  const isScore = (value) => typeof value === 'number' && Number.isFinite(value);
  const fmt = (value) => (isScore(value) ? value.toFixed(1) : '–');
  const time = (date) => Date.parse(`${date}T00:00:00Z`);
  const fmtDate = (date, options = { year: 'numeric', month: 'short', day: 'numeric' }) =>
    new Date(time(date)).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });

  /** The days of `history` that can be drawn, oldest first. */
  function scoredDays(history) {
    return (Array.isArray(history) ? history : [])
      .filter((day) => day && /^\d{4}-\d{2}-\d{2}$/.test(day.date) && !Number.isNaN(time(day.date)))
      .filter((day) => SERIES.some((s) => isScore(day[s.key])))
      .sort((a, b) => time(a.date) - time(b.date));
  }

  function panel(id, icon, title, note, body) {
    return `<details class="pw-panel" id="${id}">
      <summary><span class="fa ${icon}" aria-hidden="true"></span> <span class="pw-panel-title">${title}</span>
        <span class="pw-panel-note">${note}</span></summary>
      <div class="pw-panel-body">${body}</div>
    </details>`;
  }

  /**
   * @param {Array} improvements metrics.json `improvements`
   * @param {string|null} reportUrl the package's report.html, if it may have one
   * @returns {string} HTML, or '' with nothing to improve
   */
  function improvementsHTML(improvements, reportUrl) {
    const items = (Array.isArray(improvements) ? improvements : []).filter((item) => item && item.label && item.text);
    const link = (url, text) => (safeUrl(url) ? ` <a href="${safeUrl(url)}" target="_blank" rel="noopener">${text}</a>` : '');
    const itemHTML = (item) => {
      const dimension = SERIES.find((s) => s.key === String(item.path).split('/')[0]);
      const where = [dimension && dimension.name, item.section].filter(Boolean).join(' ');
      // Hidden, like every report link, until the report is known to exist.
      const row =
        reportUrl && item.anchor
          ? ` <a class="pw-report-link" href="${escapeHTML(`${reportUrl}#${encodeURIComponent(item.anchor)}`)}" target="_blank" rel="noopener" aria-label="${escapeHTML(item.label)} in the full report">In report</a>`
          : '';
      return `<li><strong>${escapeHTML(item.label)}</strong> <span class="pw-improve-where">${escapeHTML(where)}</span><br>
        ${escapeHTML(item.text)}<span class="pw-improve-links">${link(item.url, 'How')}${link(item.guides, 'Guides')}${row}</span></li>`;
    };
    const groups = KINDS.map((kind) => ({ kind, members: items.filter((item) => item.kind === kind.id) })).filter((g) => g.members.length);
    if (!groups.length) return '';
    const body = groups.map((g) => `<h4>${g.kind.heading}</h4><ul class="pw-improve">${g.members.map(itemHTML).join('')}</ul>`).join('');
    const note = groups.map((g) => g.kind.count(g.members.length)).join(' · ');
    return panel('pw-improve', 'fa-wrench', 'What to improve', note, `<p>Rows below their threshold, and what would meet it.</p>${body}`);
  }

  /**
   * @param {Array} history metrics.json `history`
   * @returns {string} HTML, or '' with fewer than two days to compare; the
   *   chart itself is drawn by wire()
   */
  function historyHTML(history) {
    const days = scoredDays(history);
    if (days.length < 2) return '';
    const overall = days.filter((day) => isScore(day.overall));
    let note = `${days.length} days`;
    if (overall.length > 1) {
      const change = Number((overall[overall.length - 1].overall - overall[0].overall).toFixed(1));
      const amount = change ? `${change > 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}` : 'unchanged';
      note = `Overall ${amount} since ${fmtDate(overall[0].date)}`;
    }
    const legend = SERIES.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
    const rows = [...days]
      .reverse()
      .map((day) => `<tr><th scope="row">${fmtDate(day.date)}</th>${SERIES.map((s) => `<td>${fmt(day[s.key])}</td>`).join('')}</tr>`)
      .join('');
    return panel(
      'pw-history',
      'fa-line-chart',
      'Scores over time',
      note,
      `<p>Scores out of 100 on each day this package was collected. A score moves when the project changes, and also when one of the framework&#39;s checks changes.</p>
      <div class="pw-chart-legend">${legend}</div>
      <div class="pw-chart" tabindex="0" role="group" aria-label="Line chart of the scores; use the left and right arrow keys to read each day, or the table below"></div>
      <details class="pw-chart-table"><summary>Show as a table</summary>
        <div class="pw-chart-scroll"><table><thead><tr><th scope="col">Date</th>${SERIES.map((s) => `<th scope="col">${s.name}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
      </details>`,
    );
  }

  /** Where each day and score goes in a chart `width` pixels wide. */
  function chartScales(days, width) {
    const right = width < 480 ? 40 : 112; // room for a value, or a name and a value
    const first = time(days[0].date);
    const span = time(days[days.length - 1].date) - first || 1;
    return {
      right: width - right,
      x: (day) => LEFT + ((time(day.date) - first) / span) * (width - right - LEFT),
      y: (score) => TOP + (1 - Math.min(Math.max(score, 0), 100) / 100) * (HEIGHT - TOP - BOTTOM),
    };
  }

  function chartSVG(days, width) {
    const { x, y, right } = chartScales(days, width);
    const parts = [];
    [0, 25, 50, 75, 100].forEach((tick) => {
      parts.push(`<line class="grid" x1="${LEFT}" x2="${right}" y1="${y(tick)}" y2="${y(tick)}"/>
        <text x="${LEFT - 6}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`);
    });

    // Dates that leave room for each other, always with the first and last.
    const last = days.length - 1;
    const sameYear = days[0].date.slice(0, 4) === days[last].date.slice(0, 4);
    const options = sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' };
    const labelWidth = sameYear ? 44 : 78;
    let previous = -Infinity; // where the last label ends
    days.forEach((day, i) => {
      const at = x(day);
      const half = labelWidth / 2;
      if (i !== last && i !== 0 && (at - half < previous + 12 || at + half > right - labelWidth - 12)) return;
      previous = i === 0 ? at + labelWidth : at + half;
      const anchor = i === 0 ? 'start' : i === last ? 'end' : 'middle';
      parts.push(`<text x="${at.toFixed(1)}" y="${HEIGHT - 8}" text-anchor="${anchor}">${fmtDate(day.date, options)}</text>`);
    });

    // Overall is drawn last, on top.
    const ends = [];
    [...SERIES].reverse().forEach((s) => {
      const points = days.filter((day) => isScore(day[s.key]));
      if (!points.length) return;
      const path = points.map((day, i) => `${i ? 'L' : 'M'}${x(day).toFixed(1)} ${y(day[s.key]).toFixed(1)}`).join('');
      parts.push(`<path class="series" d="${path}" stroke="${s.color}"/>`);
      if (days.length <= DOTS_UP_TO || points.length === 1) {
        points.forEach((day) => {
          parts.push(`<circle cx="${x(day).toFixed(1)}" cy="${y(day[s.key]).toFixed(1)}" r="4" fill="${s.color}"/>`);
        });
      }
      const end = points[points.length - 1];
      ends.push({ series: s, value: end[s.key], y: y(end[s.key]) });
    });

    // Labels at the line ends, moved apart where scores are close.
    ends.sort((a, b) => a.y - b.y);
    ends.forEach((end, i) => {
      if (i) end.y = Math.max(end.y, ends[i - 1].y + LABEL_GAP);
    });
    const floor = HEIGHT - BOTTOM;
    for (let i = ends.length - 1, limit = floor; i >= 0; i -= 1, limit -= LABEL_GAP) ends[i].y = Math.min(ends[i].y, limit);
    ends.forEach((end) => {
      const text = width < 480 ? end.value.toFixed(0) : `${end.series.name} ${end.value.toFixed(0)}`;
      parts.push(`<rect x="${right + 8}" y="${(end.y - 1).toFixed(1)}" width="8" height="2" fill="${end.series.color}"/>
        <text class="end" x="${right + 20}" y="${(end.y + 4).toFixed(1)}">${text}</text>`);
    });
    return `<svg width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" aria-hidden="true">${parts.join('')}
      <line class="cursor" y1="${TOP}" y2="${HEIGHT - BOTTOM}" x1="0" x2="0" visibility="hidden"/></svg>`;
  }

  /** Draw the chart in `container` (holding historyHTML()'s panel) and make it readable by pointer and keyboard. */
  function wire(container, history) {
    const chart = container.querySelector('#pw-history .pw-chart');
    if (!chart) return;
    const days = scoredDays(history);
    const plot = document.createElement('div');
    const tip = document.createElement('div');
    tip.className = 'pw-chart-tip';
    tip.setAttribute('role', 'status');
    tip.hidden = true;
    chart.append(plot, tip);
    let width = 0;
    let shown = null; // index of the day in the tooltip

    const hide = () => {
      shown = null;
      tip.hidden = true;
      const cursor = plot.querySelector('.cursor');
      if (cursor) cursor.setAttribute('visibility', 'hidden');
    };
    const show = (index) => {
      if (!width || index === shown) return;
      shown = index;
      const day = days[index];
      const at = chartScales(days, width).x(day);
      const cursor = plot.querySelector('.cursor');
      cursor.setAttribute('x1', at);
      cursor.setAttribute('x2', at);
      cursor.setAttribute('visibility', 'visible');
      tip.innerHTML = `<div>${fmtDate(day.date)}</div>${SERIES.map(
        (s) => `<div><i style="background:${s.color}"></i><b>${fmt(day[s.key])}</b> ${s.name}</div>`,
      ).join('')}`;
      tip.hidden = false;
      // Beside the cursor, on the side with room.
      const left = at + 12 + tip.offsetWidth > width ? at - 12 - tip.offsetWidth : at + 12;
      tip.style.left = `${Math.max(left, 0)}px`;
    };

    chart.addEventListener('pointermove', (e) => {
      if (!width) return;
      const at = e.clientX - plot.getBoundingClientRect().left;
      const { x } = chartScales(days, width);
      show(days.reduce((best, day, i) => (Math.abs(x(day) - at) < Math.abs(x(days[best]) - at) ? i : best), 0));
    });
    chart.addEventListener('pointerleave', hide);
    chart.addEventListener('blur', hide);
    chart.addEventListener('keydown', (e) => {
      const last = days.length - 1;
      const from = shown === null ? last + 1 : shown;
      const to = { ArrowLeft: from - 1, ArrowRight: shown === null ? 0 : from + 1, Home: 0, End: last }[e.key];
      if (e.key === 'Escape') hide();
      if (to === undefined) return;
      e.preventDefault();
      show(Math.min(Math.max(to, 0), last));
    });

    // Drawn at the panel's own width, which is 0 until it is opened.
    new ResizeObserver(() => {
      if (!chart.clientWidth || chart.clientWidth === width) return;
      width = chart.clientWidth;
      hide();
      plot.innerHTML = chartSVG(days, width);
    }).observe(chart);
  }

  root.MetricsPanels = { improvementsHTML, historyHTML, wire };
})(globalThis);
