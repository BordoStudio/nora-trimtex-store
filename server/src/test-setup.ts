import { configure } from "./config.js";

configure({ INTERNAL_API_KEY: "test-internal-api-key-000000000000", EMAIL: { send: async () => undefined } });
