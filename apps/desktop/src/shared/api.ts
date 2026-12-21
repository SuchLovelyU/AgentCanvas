export interface Desktop {
  info(): Promise<{ version: string; mode: '本地模拟' }>;
}
declare global {
  interface Window {
    studio: Desktop;
  }
}
