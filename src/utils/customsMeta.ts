export const HS_CHAPTER_NAMES: Record<string, string> = {
  '02': 'Meat & Edible Offal',
  '03': 'Fish & Seafood',
  '04': 'Dairy, Eggs & Honey',
  '07': 'Edible Vegetables',
  '08': 'Edible Fruit & Nuts',
  '10': 'Cereals (Rice, Wheat, Corn)',
  '11': 'Milling Products & Malt',
  '12': 'Oil Seeds & Oleaginous Fruits',
  '15': 'Animal or Vegetable Fats & Oils',
  '16': 'Prepared Meat & Fish',
  '17': 'Sugars & Confectionery',
  '19': 'Cereal, Flour & Milk Preparations',
  '20': 'Prepared Vegetables & Fruit',
  '21': 'Misc. Edible Preparations',
  '22': 'Beverages, Spirits & Vinegar',
  '23': 'Food Industry Residues & Animal Feed',
  '24': 'Tobacco & Substitutes',
  '25': 'Salt, Sulfur, Cement & Stone',
  '26': 'Ores, Slag & Ash',
  '27': 'Mineral Fuels, Oils & Refined Petroleum',
  '28': 'Inorganic Chemicals',
  '29': 'Organic Chemicals',
  '30': 'Pharmaceutical Products',
  '31': 'Fertilizers',
  '32': 'Dyes, Paints & Pigments',
  '33': 'Essential Oils & Cosmetics',
  '34': 'Soaps, Waxes & Cleaning Prep.',
  '38': 'Miscellaneous Chemical Products',
  '39': 'Plastics & Articles Thereof',
  '40': 'Rubber & Articles Thereof',
  '44': 'Wood & Articles of Wood',
  '48': 'Paper, Paperboard & Pulp Articles',
  '49': 'Printed Books, Newspapers & Graphics',
  '52': 'Cotton',
  '54': 'Man-Made Filaments',
  '55': 'Man-Made Staple Fibers',
  '60': 'Knitted or Crocheted Fabrics',
  '61': 'Knitted Apparel & Clothing',
  '62': 'Woven Apparel & Clothing',
  '64': 'Footwear',
  '68': 'Stone, Plaster & Cement Articles',
  '69': 'Ceramic Products',
  '70': 'Glass & Glassware',
  '71': 'Precious Metals & Jewelry',
  '72': 'Iron & Steel',
  '73': 'Articles of Iron or Steel',
  '74': 'Copper & Articles Thereof',
  '76': 'Aluminum & Articles Thereof',
  '82': 'Tools & Cutlery',
  '83': 'Misc. Base Metal Articles',
  '84': 'Nuclear Reactors, Boilers & Machinery',
  '85': 'Electrical Machinery & Electronics',
  '86': 'Railway & Tramway Locomotives',
  '87': 'Vehicles & Transport Parts',
  '88': 'Aircraft, Spacecraft & Parts',
  '89': 'Ships, Boats & Floating Structures',
  '90': 'Optical, Medical & Precision Instruments',
  '94': 'Furniture, Bedding & Lighting',
  '95': 'Toys, Games & Sports Equipment',
  '96': 'Miscellaneous Manufactured Articles',
};

export function getHsChapterLabel(chapter: string): string {
  const clean = chapter.padStart(2, '0');
  return HS_CHAPTER_NAMES[clean] ?? `HS Chapter ${clean}`;
}

export function formatCompactPhp(val: number): string {
  if (val >= 1e12) return `₱${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `₱${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `₱${(val / 1e6).toFixed(1)}M`;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }).format(val);
}

export function formatNumber(val: number): string {
  return new Intl.NumberFormat('en-US').format(val);
}

export function formatCompactCount(val: number): string {
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toLocaleString('en-US');
}

export function formatUnitPrice(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '—';
  return val >= 100
    ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(val)
    : val.toFixed(4);
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
