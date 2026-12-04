// ASTRAEA SURVEY — HUD helpers: the discovery log, panels, bars and
// formatted numbers. The log is the mission's memory: every scan, harvest
// and arrival is written here with its sol number.

export function createLog() {
  return { entries: [] };
}

/** Append a log entry (newest first, capped at 40 kept, 8 shown). */
export function addLog(log, sol, text) {
  log.entries.unshift({ sol, text });
  if (log.entries.length > 40) log.entries.length = 40;
}

/** A translucent panel with a thin accent edge. */
export function panel(ctx, x, y, w, h, accent = 'rgba(124, 192, 242, 0.35)') {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** A labelled horizontal bar (0..1). */
export function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();
  ctx.fillStyle = fill;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, fw, h, 3);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.stroke();
  if (label) {
    ctx.fillStyle = '#dfe9f5';
    ctx.font = '600 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  }
  ctx.restore();
}

export function mono(ctx, size, weight = 400) {
  ctx.font = `${weight} ${size}px ui-monospace, Menlo, Consolas, monospace`;
}

/** Wrap text to a max width; returns the lines. */
export function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line === '' ? w : `${line} ${w}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}
