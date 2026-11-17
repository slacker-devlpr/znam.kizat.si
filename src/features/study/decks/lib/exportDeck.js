export function formatDeckText(deck) {
  const cards = deck.cards.map(
    (card, index) =>
      `${index + 1}.\nSprednja stran:\n${card.front}\n\nZadnja stran:\n${card.back}`
  );
  return [deck.name, ...cards].join('\n\n') + '\n';
}

export function exportDeckText(deck) {
  const name = deck.name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
    .slice(0, 100)
    .replace(/[. ]+$/g, '')
    .trim();
  const blob = new Blob([formatDeckText(deck)], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = `flashcardi-${name || 'komplet'}.txt`;

  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
