/**
 * PETS-3 报考流程节点（2027 上半年 · 上海 · 只报三级笔试）。
 * 官方口径：pets.neea.edu.cn 常见问题 / 考生须知 / 考试动态；时间点为近几次考次实例，
 * 2027 上半年上海公告发布后以官网为准。
 */
export type Pets3SignupStepId = 'passport' | 'notice' | 'info' | 'register' | 'ticket' | 'score';

export interface Pets3SignupLink {
  label: string;
  href: string;
}

export interface Pets3SignupStep {
  id: Pets3SignupStepId;
  title: string;
  /** 什么时候做 / 窗口期 */
  when: string;
  /** 怎么做，逐条短句 */
  how: readonly string[];
  links: readonly Pets3SignupLink[];
}

export const PETS3_SIGNUP_STEPS: readonly Pets3SignupStep[] = [
  {
    id: 'passport',
    title: 'ETEST 通行证已注册',
    when: '现在就能做，随时',
    how: [
      '在 passport.neea.edu.cn 注册：邮箱 + 手机号 + 密码（8–18 位，要同时含字母、数字和符号）+ 证件号 + 短信验证码。',
      '同一证件号只能注册一个账号；报过四六级 / 计算机等级（NCRE）的，直接用原来的通行证登录。',
    ],
    links: [{ label: '通行证登录 / 注册', href: 'https://passport.neea.edu.cn/Login' }],
  },
  {
    id: 'notice',
    title: '2027 上半年上海公告已发布',
    when: '预计 12 月下旬（上年 12-25 发布）',
    how: [
      '盯 pets.neea.edu.cn「考试动态」和上海招考热线：公告会写明上海信息采集、报名起止时间、费用和考点。',
      '考试时间已有地方教育考试院文件确认（3 月 20–21 日，开考一、二、三级）；上海 2027 公告截至 12 月 25 日尚未发布。',
    ],
    links: [
      { label: 'PETS 官网 · 考试动态', href: 'https://pets.neea.edu.cn/' },
      { label: '上海招考热线', href: 'https://www.shmeea.edu.cn/' },
    ],
  },
  {
    id: 'info',
    title: '信息采集已提交（填资料 + 传照片）',
    when: '报名前约一周开放（2026 上：12/29 9:00 起）',
    how: [
      '登录 pets.neea.edu.cn → 在线报名 → 信息采集：填个人信息、上传证件照。',
      '照片：6 个月内、正面免冠、白底或蓝底、33mm×48mm、头部占 2/3、文件 10–50KB（以系统校验为准）。',
      '信息采集 ≠ 报名，但不做就选不了考点；每个新考次通常要重新采集。',
    ],
    links: [{ label: 'PETS 官网', href: 'https://pets.neea.edu.cn/' }],
  },
  {
    id: 'register',
    title: '正式报名并缴费（显示「已支付」）',
    when: '报名窗口只有几天（2026 上：1/6 6:00–1/12 16:00）',
    how: [
      '用电脑浏览器（不支持手机 / 平板）打开报名系统：选上海 → 选考点 → 级别 PETS-3 → 报笔试 → 提交订单。',
      '提交后 24 小时内缴费（支付宝 / 网银），系统显示「已支付」才算报名成功。',
      '缴费前可改可删，缴费后考点、级别、科目都不能改；考位先到先得、额满即止。上海三级 170 元。',
    ],
    links: [{ label: '报名系统 pets-bm.neea.edu.cn', href: 'http://pets-bm.neea.edu.cn/' }],
  },
  {
    id: 'ticket',
    title: '准考证已下载打印',
    when: '考前约一周（2026 上：3/11 9:00 起）',
    how: [
      '在报名网站「报考信息」页下载并打印准考证。',
      '考试当天 8:30–8:45 入场，8:45 后禁止入场；带身份证原件 + 准考证，按准考证上的考点和座位号参考。',
    ],
    links: [{ label: 'PETS 官网', href: 'https://pets.neea.edu.cn/' }],
  },
  {
    id: 'score',
    title: '成绩 / 电子证书已查',
    when: '最迟考后 50 个工作日（约 5 月）',
    how: [
      '在 pets.neea.edu.cn 查成绩：笔试 100 分制、60 分合格；合格后发电子证书（2021 年 3 月起没有纸质证书）。',
      '笔试合格可免考自考 13000 英语（专升本）。',
    ],
    links: [{ label: '成绩查询', href: 'https://pets.neea.edu.cn/' }],
  },
];
