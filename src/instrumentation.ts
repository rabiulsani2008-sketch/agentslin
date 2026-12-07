// Next.js instrumentation — runs once when the server starts (Node runtime).
// Ensures the z-ai-web-dev-sdk config file exists. On hosts like Vercel there
// is no ~/.z-ai-config or /etc/.z-ai-config, so we materialize the project-root
// config from the ZAI_CONFIG environment variable (a JSON string) when the
// file is missing. In the sandbox the file already exists at /etc — this hook
// then does nothing.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const configFile = path.join(process.cwd(), ".z-ai-config");
    try {
      await fs.access(configFile);
      return; // already present (sandbox or a previous run)
    } catch {
      // not present — try to create it from the env var
    }
    const envConfig = process.env.ZAI_CONFIG;
    if (!envConfig) return;
    JSON.parse(envConfig); // validate: must be JSON before writing
    await fs.writeFile(configFile, envConfig, "utf-8");
  } catch {
    // Never crash the server because of instrumentation — the SDK will surface
    // a clear error if the config is genuinely missing when it is used.
  }
}
