const e = import.meta.env as Record<string, string | undefined>;

export const fbConfig = {
  apiKey: e.VITE_FB_API_KEY ?? '',
  authDomain: e.VITE_FB_AUTH_DOMAIN ?? '',
  databaseURL: e.VITE_FB_DATABASE_URL ?? '',
  projectId: e.VITE_FB_PROJECT_ID ?? '',
  appId: e.VITE_FB_APP_ID ?? '',
};
export const useEmulator = e.VITE_FB_EMULATOR === '1';
/** 설정값이 없으면 온라인 버튼이 "설정 필요"로 나온다 */
export const onlineReady = !!(fbConfig.apiKey && fbConfig.databaseURL && fbConfig.projectId);

/** 헷갈리는 I, O, 0, 1을 뺀 방 코드 글자 */
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 5);
