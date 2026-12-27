/** Research voyages, each with the stations where the ship stopped to take samples. */
export interface Station {
  station: string;
  depth: number;
  temperature: number;
  samples: number;
}
export interface Voyage {
  id: string;
  ship: string;
  lead: string;
  sea: string;
  departed: string;
  days: number;
  stations: Station[];
}

const stop = (station: string, depth: number, temperature: number, samples: number): Station => ({ station, depth, temperature, samples });

export const voyages: Voyage[] = [
  { id: 'V-118', ship: 'Petrel', lead: 'Ingrid Solheim', sea: 'Norwegian Sea', departed: '2025-04-02', days: 18, stations: [stop('Shelf edge', 420, 6.1, 14), stop('Basin north', 2870, -0.7, 22), stop('Basin south', 3110, -0.8, 19)] },
  { id: 'V-119', ship: 'Aurelia', lead: 'Tomás Rey', sea: 'Alboran Sea', departed: '2025-04-20', days: 9, stations: [stop('Gyre west', 980, 13.2, 11), stop('Gyre east', 1240, 13.1, 12)] },
  { id: 'V-120', ship: 'Petrel', lead: 'Mei-Ling Hsu', sea: 'Barents Sea', departed: '2025-05-11', days: 21, stations: [stop('Bank 1', 180, 3.4, 9), stop('Bank 2', 210, 3.1, 9), stop('Trench', 480, 0.2, 17), stop('Ice margin', 330, -1.6, 26)] },
  { id: 'V-121', ship: 'Kittiwake', lead: 'Oluwaseun Bello', sea: 'Gulf of Guinea', departed: '2025-06-03', days: 14, stations: [stop('River plume', 45, 27.9, 30), stop('Slope', 1510, 4.3, 16)] },
  { id: 'V-122', ship: 'Aurelia', lead: 'Hana Takeda', sea: 'Tyrrhenian Sea', departed: '2025-06-15', days: 6, stations: [] },
  { id: 'V-123', ship: 'Kittiwake', lead: 'Anaïs Moreau', sea: 'Bay of Biscay', departed: '2025-07-01', days: 12, stations: [stop('Canyon head', 390, 11.4, 13), stop('Canyon mouth', 3920, 2.6, 24), stop('Plain', 4780, 2.5, 21)] },
];
