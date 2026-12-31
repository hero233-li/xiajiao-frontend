import {
  Award,
  BookOpen,
  CalendarCheck,
  Code2,
  GraduationCap,
  Languages,
  Library,
  ListChecks,
  MessageSquare,
  Server,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';

const IS_APK_BUILD = import.meta.env.MODE === 'apk';

export interface NavLeaf {
  to: string;
  label: string;
  permission: string;
}

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  permission?: string;
  alwaysAllowed?: boolean;
  children?: NavLeaf[];
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

/** 左侧菜单：一级入口 + 二级下拉菜单，每一项均绑定后端数据库权限码。 */
export const navGroups: NavGroup[] = [
  {
    title: '学习',
    items: [
      { to: '/today', label: '备考计划', icon: CalendarCheck, permission: 'today' },
      {
        to: '/tasks/daily',
        label: '每日任务',
        icon: ListChecks,
        permission: 'tasks',
        children: [
          { to: '/tasks/daily', label: '每日任务', permission: 'tasks' },
          { to: '/tasks/weekly', label: '周任务', permission: 'tasks' },
          { to: '/tasks/monthly', label: '月任务', permission: 'tasks' },
        ],
      },
      { to: '/books', label: '书单与资料', icon: Library, permission: 'books' },
      {
        to: '/zikao/courses',
        label: '自考',
        icon: BookOpen,
        permission: 'zikao',
        children: [
          { to: '/zikao/courses', label: '自考我的科目', permission: 'zikao' },
          { to: '/zikao/exercises', label: '教材习题', permission: 'zikao' },
          { to: '/zikao/schedule', label: '考试日程', permission: 'zikao' },
          { to: '/zikao/exams', label: '历年试卷', permission: 'zikao' },
          { to: '/zikao/plan', label: '本期计划', permission: 'zikao' },
        ],
      },
      {
        to: '/zikao-zone',
        label: '自考学习专区',
        icon: BookOpen,
        permission: 'zikao',
      },
      {
        to: '/pets3/overview',
        label: 'PETS-3 专区',
        icon: Languages,
        permission: 'english',
        children: [
          { to: '/pets3/overview', label: 'PETS-3 备考概览', permission: 'english' },
          { to: '/pets3/practice', label: 'PETS-3 专项练习', permission: 'english' },
        ],
      },
      {
        to: '/kaoyan/subjects',
        label: '考研',
        icon: GraduationCap,
        permission: 'kaoyan',
        children: [
          { to: '/kaoyan/subjects', label: '我的科目', permission: 'kaoyan' },
          { to: '/kaoyan/exercises', label: '考研习题', permission: 'kaoyan' },
        ],
      },
      {
        to: '/recipes',
        label: '今日食谱',
        icon: UtensilsCrossed,
        permission: 'recipes',
      },
      ...(IS_APK_BUILD
        ? []
        : [
            {
              to: '/english/schedule',
              label: '英语',
              icon: Languages,
              permission: 'english',
              children: [{ to: '/english/schedule', label: '英语考试日程', permission: 'english' }],
            },
          ]),
      {
        to: '/code/roadmap',
        label: '编程提升',
        icon: Code2,
        permission: 'code',
        children: [
          { to: '/code/roadmap', label: '学习路线', permission: 'code' },
          { to: '/code/frontend', label: '前端', permission: 'code' },
          { to: '/code/backend', label: '后端', permission: 'code' },
          { to: '/code/ai', label: 'AI', permission: 'code' },
        ],
      },
      {
        to: '/backend',
        label: '后端提升',
        icon: Server,
        permission: 'code',
        children: [
          { to: '/backend/python', label: 'Python 提升', permission: 'code' },
          { to: '/backend/java', label: 'Java 提升', permission: 'code' },
        ],
      },
      {
        to: '/other/ai-trainer',
        label: '其他考试',
        icon: Award,
        children: [{ to: '/other/ai-trainer', label: '人工智能三级考试', permission: 'other:ai-trainer' }],
      },
      { to: '/ai', label: 'AI对话', icon: MessageSquare, permission: 'ai' },
      // 说明：「我的」不再作为侧边栏菜单项展示，账号资料 / 服务器状态 / 用户与权限管理 /
      // APK 更新灰度控制 / 菜单管理入口已迁移到左下角账号弹出菜单。
      // `/me`（→ `/me/profile`）、`/me/server`、`/me/users`、`/me/apk-rollout` 路由与
      // 登录后默认落地逻辑保持不变，且 `/me/*` 一律放行（管理员页在页面内自行校验）。
    ],
  },
];

/** 按后端落库权限集合过滤导航菜单，无权限项完全不展示。 */
export function filterNavGroups(permissions: ReadonlySet<string>): NavGroup[] {
  return navGroups
    .map((group) => {
      const items: NavItem[] = [];
      for (const item of group.items) {
        if (item.children && item.children.length > 0) {
          const allowedChildren = item.children.filter((child) => permissions.has(child.permission));
          if (allowedChildren.length === 0) continue;
          // 父级入口保留自身 to（如「后端提升」指向 /backend 聚合路由）；
          // 仅当父级 to 指向某个子项路由且该子项无权限时，才回退到首个可见子项，避免死链。
          const ownedByChild = item.children.some((child) => child.to === item.to);
          const to =
            ownedByChild && !allowedChildren.some((child) => child.to === item.to)
              ? allowedChildren[0].to
              : item.to;
          items.push({
            ...item,
            to,
            children: allowedChildren,
          });
          continue;
        }
        if (item.alwaysAllowed || (item.permission && permissions.has(item.permission))) {
          items.push(item);
        }
      }
      return { ...group, items };
    })
    .filter((group) => group.items.length > 0);
}

/** 路径与权限码映射（用于路由守卫及登录后目标地址校验）。 */
const ROUTE_PERMISSION_RULES: { prefix: string; permission: string }[] = [
  { prefix: '/today', permission: 'today' },
  { prefix: '/tasks', permission: 'tasks' },
  { prefix: '/books', permission: 'books' },
  { prefix: '/zikao-zone', permission: 'zikao' },
  { prefix: '/zikao', permission: 'zikao' },
  { prefix: '/pets3', permission: 'english' },
  { prefix: '/courses', permission: 'zikao' },
  { prefix: '/exams', permission: 'zikao' },
  { prefix: '/kaoyan', permission: 'kaoyan' },
  { prefix: '/english', permission: 'english' },
  { prefix: '/recipes', permission: 'recipes' },
  { prefix: '/code', permission: 'code' },
  { prefix: '/backend', permission: 'code' },
  { prefix: '/other/ai-trainer', permission: 'other:ai-trainer' },
  { prefix: '/ai', permission: 'ai' },
  { prefix: '/me', permission: 'me' },
  { prefix: '/settings', permission: 'me' },
];

export function requiredPermissionForPath(pathname: string): string | null {
  const clean = pathname.split(/[?#]/, 1)[0] || '/';
  for (const rule of ROUTE_PERMISSION_RULES) {
    if (clean === rule.prefix || clean.startsWith(`${rule.prefix}/`)) {
      return rule.permission;
    }
  }
  return null;
}

export function canAccessPath(pathname: string, permissions: ReadonlySet<string>): boolean {
  const clean = pathname.split(/[?#]/, 1)[0] || '/';
  // 「我的」下所有子页面（/me、/me/profile、/me/server、/me/users、/me/apk-rollout、/me/tabs …）
  // 对所有已登录用户放行；管理员专属页面在页面内部做权限提示，不放宽接口权限。
  if (clean === '/me' || clean.startsWith('/me/')) return true;
  const required = requiredPermissionForPath(clean);
  if (!required) return false;
  return permissions.has(required);
}

/** 所有可达路由（用于判断一级项是否高亮）。 */
export const leafRoutes = navGroups.flatMap((group) =>
  group.items.flatMap((item) => [item.to, ...(item.children ?? []).map((child) => child.to)]),
);
