
const ORS_API_KEY = "eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6ImRhZWEyYWMwMTM4YjQ2NzZhMmI3ZTdiNmI0NWRlMDViIiwiaCI6Im11cm11cjY0In0=";
const ORIGIN_COORDS = [4.8028, 45.5606]; // [Long, Lat] pour Loire-sur-Rhône

export class ORSRoutingService {
  /**
   * Géocode une adresse (Ville + CP) en coordonnées [Long, Lat]
   */
  async geocode(text: string): Promise<[number, number] | null> {
    try {
      // Utilisation du paramètre api_key dans l'URL pour une meilleure compatibilité navigateur (CORS)
      const url = new URL("https://api.openrouteservice.org/geocode/search");
      url.searchParams.append("api_key", ORS_API_KEY);
      url.searchParams.append("text", text);
      url.searchParams.append("boundary.country", "FR");
      url.searchParams.append("size", "1");

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Accept': 'application/json, application/geo+json, application/gpx+xml, img/png; charset=utf-8'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`Geocoding API error (${response.status}):`, errorText);
        return null;
      }

      const json = await response.json();
      if (json.features && json.features.length > 0) {
        return json.features[0].geometry.coordinates;
      }
      return null;
    } catch (error) {
      console.error("Geocoding network error:", error);
      return null;
    }
  }

  /**
   * Calcule la distance HGV réelle entre l'origine fixe et une destination
   */
  async getTruckDistance(destCoords: [number, number]): Promise<number | null> {
    try {
      // On passe l'API key en paramètre de l'URL pour le POST également. 
      // C'est supporté par ORS et cela évite souvent les blocages CORS liés au header Authorization.
      const url = `https://api.openrouteservice.org/v2/directions/driving-hgv/geojson?api_key=${ORS_API_KEY}`;
      
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Accept": "application/json, application/geo+json, application/gpx+xml, img/png; charset=utf-8"
        },
        body: JSON.stringify({
          coordinates: [ORIGIN_COORDS, destCoords],
          units: "km",
          preference: "shortest"
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`Routing API error (${response.status}):`, errorText);
        return null;
      }

      const json = await response.json();
      if (json.features && json.features.length > 0) {
        // Extraction de la distance dans les propriétés du résumé
        const summary = json.features[0].properties.summary;
        if (summary && typeof summary.distance === 'number') {
          return Math.round(summary.distance * 10) / 10;
        }
      }
      return null;
    } catch (error) {
      console.error("Routing network error (CORS or Connectivity):", error);
      return null;
    }
  }
}
