import { invoke } from "@tauri-apps/api/core";

export async function greet(name: string): Promise<string> {
  return invoke("greet", { name });
}

export async function getAppVersion(): Promise<string> {
  return invoke("get_app_version");
}
