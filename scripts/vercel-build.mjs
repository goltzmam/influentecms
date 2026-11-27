import { spawnSync } from "node:child_process";

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { stdio: "inherit", env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const target = process.env.VERCEL_ENV;
if (!["production", "preview", "development"].includes(target)) {
  console.error("Ative as variáveis de sistema na Vercel para identificar o ambiente do deploy.");
  process.exit(1);
}

const production = target === "production";
if (production) {
  if (!process.env.SUPABASE_ACCESS_TOKEN) {
    console.error("Configure SUPABASE_ACCESS_TOKEN em Production antes de publicar.");
    process.exit(1);
  }
  const testEnv = { ...process.env };
  delete testEnv.NEXT_PUBLIC_SUPABASE_URL;
  delete testEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  run("npm", ["test"], testEnv);
}

run(process.execPath, ["node_modules/next/dist/bin/next", "build"]);

if (production) {
  run(process.execPath, ["--use-env-proxy", "scripts/release.mjs", "migrate"]);
  if (process.env.GMAIL_APP_PASSWORD || process.env.RESEND_API_KEY || process.env.SMTP_PASS) {
    run(process.execPath, ["scripts/configure-mail-delivery.mjs"]);
  }
}
