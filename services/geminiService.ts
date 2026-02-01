
import { GoogleGenAI } from "@google/genai";

export class GeminiDistanceService {
  private ai: any;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async calculateTruckDistance(origin: string, destination: string, cpDest: string): Promise<number | null> {
    try {
      const response = await this.ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Quelle est la distance routière réelle la plus courte pour un camion de 44 tonnes (PTRA) entre ${origin} et ${destination} (${cpDest}) en France ? Utilise les itinéraires poids lourds adaptés. Réponds uniquement par le nombre de kilomètres (chiffre seul).`,
        config: {
          tools: [{ googleMaps: {} }],
        }
      });

      const text = response.text;
      const match = text.match(/(\d+[,.]?\d*)/);
      if (match) {
        return parseFloat(match[1].replace(',', '.'));
      }
      return null;
    } catch (error) {
      console.error("Error fetching distance from Gemini:", error);
      if (error.message?.includes("Requested entity was not found")) {
        throw new Error("API_KEY_ERROR");
      }
      return null;
    }
  }
}
