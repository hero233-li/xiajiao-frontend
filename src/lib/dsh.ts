/** DSH Web 嵌入地址：生产与同源 /dsh/ 代理，本地可用 VITE_DSH_URL 覆盖。 */
export const DSH_WEB_URL =
  import.meta.env.VITE_DSH_URL?.trim() || (import.meta.env.MODE === 'apk' ? '/dsh-apk/' : '/dsh/');

/** 主站后端换取 DSH 启动令牌的接口；APK 使用独立的 DSH 实例。 */
export const DSH_LOGIN_PATH = import.meta.env.MODE === 'apk' ? '/ai/dsh-login-apk' : '/ai/dsh-login';

export const DSH_IS_SAME_ORIGIN = DSH_WEB_URL.startsWith('/');
