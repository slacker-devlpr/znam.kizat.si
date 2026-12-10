export function creditStats({ remaining, capacity, daily, tutorCost, conversionCost }) {
  const total = Math.max(1, Math.floor(Number(capacity) || 1));
  const available = Math.max(0, Math.floor(Number(remaining) || 0));
  const balance = Math.min(available, total);
  return {
    balance,
    capacity: total,
    percentage: Math.round((balance / total) * 100),
    empty: balance <= 0,
    full: balance >= total,
    tutorMessages: Math.floor(balance / tutorCost),
    documentConversions: Math.floor(balance / conversionCost),
    nextAddition: Math.min(daily, total - balance),
  };
}

export function creditWord(count) {
  if (count === 1) return 'kredit';
  if (count === 2) return 'kredita';
  if (count === 3 || count === 4) return 'kredite';
  return 'kreditov';
}
