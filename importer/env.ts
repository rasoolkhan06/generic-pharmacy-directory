// Load .env.local (Next.js convention) and then .env, without overriding real environment variables.
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });
