// Reading Natural Earth's shapes and names.
export const parts = (g) => (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates])
export const tidy = (n) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'’(-])\p{L}/gu, (c) => c.toUpperCase()).replace(/\b(Of|The|De|Del|Du|Al)\b(?!$)/g, (w, _, at) => (at ? w.toLowerCase() : w)) : n).trim()
export const KIND = {
  'Range/mtn': 'Mountains', Desert: 'Desert', Plateau: 'Plateau', Plain: 'Plain', Island: 'Island', 'Island group': 'Islands', 'Pen/cape': 'Cape', Peninsula: 'Peninsula',
  Depression: 'Depression', Valley: 'Valley', Wetlands: 'Wetlands', Delta: 'Delta', Basin: 'Basin', Lowland: 'Lowland', Gorge: 'Gorge', Tundra: 'Tundra', Isthmus: 'Isthmus',
  Foothills: 'Foothills', Geoarea: 'Region', Coast: 'Coast', Lake: 'Lake', 'Alkaline Lake': 'Lake', Reservoir: 'Reservoir', mountain: 'Mountain', 'mountain pass': 'Mountain pass', depression: 'Depression', plateau: 'Plateau', 'spot elevation': 'Peak',
}
export const lower = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]))
