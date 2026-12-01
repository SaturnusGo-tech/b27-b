import { config as loadDotenv } from "dotenv";

export async function bootstrapEnvironment(): Promise<void> {
  loadDotenv({ quiet: true });
}
