
export interface RouteData {
  id: string;
  villeDepart: string;
  cpDepart: string;
  villeArrivee: string;
  cpArrivee: string;
  zoneTro: string;
  distanceReelle?: number;
  status: 'pending' | 'processing' | 'completed' | 'error';
  error?: string;
}

export interface DistanceSummary {
  range: string;
  count: number;
}
