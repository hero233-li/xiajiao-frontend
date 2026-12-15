/** DSH Web 嵌入地址：生产与同源 /dsh/ 代理，本地可用 VITE_DSH_URL 覆盖。 */
export const DSH_WEB_URL = import.meta.env.VITE_DSH_URL?.trim() || '/dsh/';

export const DSH_IS_SAME_ORIGIN = DSH_WEB_URL.startsWith('/');
