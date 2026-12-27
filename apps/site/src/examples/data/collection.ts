/** Objects from an invented museum. Some makers, dates, and loan values are unknown. */
export type Condition = 'Poor' | 'Fair' | 'Good' | 'Excellent';
export interface MuseumObject {
  id: string;
  title: string;
  maker: string | null;
  material: string | null;
  year: number | null;
  condition: Condition;
  acquired: Date;
  gallery: string;
  onDisplay: boolean;
}

const RAW: [string, string | null, string | null, number | null, Condition, string, string, boolean][] = [
  ['River map on silk', 'Mei Tanaka', 'Silk', 1784, 'Fair', '2019-03-14', 'Maps', true],
  ['Brass astrolabe', 'Yusuf al-Rahim', 'Brass', 1612, 'Excellent', '2008-11-02', 'Instruments', true],
  ['Harvest jug', null, 'Earthenware', null, 'Good', '2021-06-30', 'Ceramics', true],
  ['Tide clock', 'Agnes Holloway', 'Brass', 1839, 'Good', '2015-01-20', 'Instruments', false],
  ['Blue tea bowl', 'Mei Tanaka', 'Porcelain', 1790, 'Excellent', '2003-09-08', 'Ceramics', true],
  ['Folding sundial', 'Tomás Beltrán', 'Ivory', 1655, 'Fair', '2011-04-17', 'Instruments', false],
  ['Woven grain sack', null, null, null, 'Poor', '2022-08-25', 'Textiles', false],
  ['Wedding blanket', 'Nkechi Obi', 'Wool', 1902, 'Good', '2017-12-05', 'Textiles', true],
  ['Globe of the southern stars', 'Tomás Beltrán', 'Papier-mâché', 1661, 'Poor', '1998-05-11', 'Maps', true],
  ['Salt cellar', 'Agnes Holloway', 'Silver', 1822, 'Excellent', '2020-02-28', 'Ceramics', false],
  ['Surveyor’s chain', null, 'Iron', 1745, 'Fair', '2006-07-19', 'Instruments', true],
  ['Indigo sash', 'Nkechi Obi', 'Cotton', 1911, 'Excellent', '2018-10-10', 'Textiles', true],
  ['Harbor chart', 'Yusuf al-Rahim', 'Paper', 1630, 'Good', '2013-03-03', 'Maps', false],
  ['Lidded storage jar', null, 'Earthenware', null, 'Fair', '2001-01-15', 'Ceramics', true],
  ['Embroidered cuff', 'Ingrid Sandvik', 'Silk', 1868, 'Good', '2016-09-22', 'Textiles', false],
  ['Pocket barometer', 'Ingrid Sandvik', 'Brass', 1871, 'Good', '2009-06-07', 'Instruments', true],
  ['Celadon vase', 'Mei Tanaka', 'Porcelain', 1788, 'Poor', '1995-11-30', 'Ceramics', false],
  ['Trade route atlas', 'Tomás Beltrán', 'Paper', 1659, 'Excellent', '2023-04-12', 'Maps', true],
];

export const collection: MuseumObject[] = RAW.map(([title, maker, material, year, condition, acquired, gallery, onDisplay], i) => {
  const [y, m, d] = acquired.split('-').map(Number) as [number, number, number];
  return { id: `M-${String(101 + i)}`, title, maker, material, year, condition, acquired: new Date(y, m - 1, d), gallery, onDisplay };
});
