// Začetni vzorčni podatki, s katerimi se napolni prazna baza ob prvi uporabi.
export const seedDecks = [
  {
    id: 'deck-biologija',
    name: 'Biologija',
    practised: 4,
    cards: [
      { id: 'c1', front: 'Kaj je fotosinteza?', back: 'Proces, pri katerem rastline iz svetlobe, vode in ogljikovega dioksida naredijo sladkor in kisik.', score: 3 },
      { id: 'c2', front: 'Kje poteka fotosinteza?', back: 'V kloroplastih listov.', score: 3 },
      { id: 'c3', front: 'Kaj je mitoza?', back: 'Delitev celice na dve enaki hčerinski celici.', score: 2 },
      { id: 'c4', front: 'Kaj je encim?', back: 'Beljakovina, ki pospešuje kemijske reakcije v telesu.', score: 0 },
    ],
  },
  {
    id: 'deck-zgodovina',
    name: 'Zgodovina',
    practised: 2,
    cards: [
      { id: 'c5', front: 'Kdaj se je začela prva svetovna vojna?', back: 'Leta 1914.', score: 3 },
      { id: 'c6', front: 'Kdo je avtor prve slovenske knjige?', back: 'Primož Trubar (1550).', score: 3 },
      { id: 'c7', front: 'Kdaj je bila francoska revolucija?', back: 'Leta 1789.', score: 0 },
    ],
  },
  {
    id: 'deck-anglescina',
    name: 'Angleščina',
    practised: 6,
    cards: [
      { id: 'c8', front: 'apple', back: 'jabolko', score: 3 },
      { id: 'c9', front: 'to achieve', back: 'doseči', score: 2 },
      { id: 'c10', front: 'although', back: 'čeprav', score: 0 },
    ],
  },
];
