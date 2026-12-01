import { writeFileSync, mkdirSync } from 'node:fs';

const icon = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/></svg>`;

const html = (delays) => `<!doctype html>
<html lang="sl">
<head>
<meta charset="utf-8">
<title>Scanning preview</title>
<link rel="stylesheet" href="../dist/assets/index-DZ64kTDJ.css">
<style>
  body { margin: 0; background: #fff; font-family: Inter, system-ui, sans-serif; }
  .preview { zoom: 2.4; width: 104px; margin: 10px; padding: 8px; border: 1px solid #ddd; }
  .scanning { --deck-accent: #3350ec; padding: 0; gap: 0; }
  .scanning__spark { animation-play-state: paused !important; }
  .scanning__spark--1 { animation-delay: ${delays[0]} !important; }
  .scanning__spark--2 { animation-delay: ${delays[1]} !important; }
  .scanning__spark--3 { animation-delay: ${delays[2]} !important; }
  .scanning__spark--4 { animation-delay: ${delays[3]} !important; }
  .scanning__spark--1 svg { animation-delay: ${delays[0]} !important; animation-play-state: paused !important; }
  .scanning__spark--2 svg { animation-delay: ${delays[1]} !important; animation-play-state: paused !important; }
  .scanning__spark--3 svg { animation-delay: ${delays[2]} !important; animation-play-state: paused !important; }
  .scanning__spark--4 svg { animation-delay: ${delays[3]} !important; animation-play-state: paused !important; }
</style>
</head>
<body>
<div class="preview">
  <div class="scanning" role="status">
    <div class="scanning__visual" aria-hidden="true">
      <div class="scanning__page">
        <span class="scanning__line"></span>
        <span class="scanning__line"></span>
        <span class="scanning__line"></span>
        <span class="scanning__line"></span>
        <span class="scanning__beam"></span>
      </div>
      <span class="scanning__spark scanning__spark--1">${icon(18)}</span>
      <span class="scanning__spark scanning__spark--2">${icon(14)}</span>
      <span class="scanning__spark scanning__spark--3">${icon(16)}</span>
      <span class="scanning__spark scanning__spark--4">${icon(12)}</span>
    </div>
  </div>
</div>
</body>
</html>`;

mkdirSync('.preview', { recursive: true });
writeFileSync('.preview/pa.html', html(['-0.744s', '-4.68s', '-1.62s', '-7.99s']));
writeFileSync('.preview/pc.html', html(['-1.538s', '-5.967s', '-1.156s', '-6.956s']));
console.log('written');
