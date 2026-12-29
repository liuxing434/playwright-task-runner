import { chromium } from 'playwright-core';

export function resolveBrowserExecutable(env = process.env) {
  return env.CX_BROWSER_PATH || undefined;
}

export function resolveProfileDir(env = process.env) {
  return env.CX_PROFILE_DIR || undefined;
}

export function buildLaunchOptions(options = {}, env = process.env) {
  return {
    headless: true,
    executablePath: options.executablePath ?? resolveBrowserExecutable(env),
    userDataDir: options.profileDir ?? resolveProfileDir(env),
  };
}

export async function launchBrowser(options = {}, env = process.env) {
  return chromium.launch(buildLaunchOptions(options, env));
}
