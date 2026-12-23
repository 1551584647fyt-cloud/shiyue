export type Chapter = {
  title: string;
  text: string;
};

export type BookSource = 'builtin' | 'import';

/** 书架上用的轻量信息（正文另存 IndexedDB） */
export type BookMeta = {
  id: string;
  title: string;
  author: string;
  intro: string;
  hue: number;
  chapters: number;
  words: number;
  source: BookSource;
  addedAt: number;
  /** 所属分类；null / 未填表示未分类 */
  groupId?: string | null;
  /** 书名、作者、分类最后一次修改时间（用于云端合并） */
  metaUpdatedAt?: number;
};

/** 书籍分类（支持云端同步；deletedAt 仅用于删除墓碑） */
export type BookGroup = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
};

export type Book = BookMeta & {
  chapterList: Chapter[];
};

export type Progress = {
  chapter: number;
  /** 章内字符偏移（分页时的归一化偏移） */
  offset: number;
  /** 全书百分比 0~1 */
  percent: number;
  updatedAt: number;
  /** 累计阅读秒数 */
  seconds: number;
};

export type ReaderSettings = {
  fontSize: number;
  lineHeight: number;
  font: 'serif' | 'sans' | 'xiaolai' | 'wenkai' | 'fangsong' | 'harmony' | 'zhisong' | 'xihei';
  theme: 'paper' | 'white' | 'green' | 'mist' | 'rose' | 'lavender' | 'night';
  /** 翻页方式：slide 滑动 / fade 淡入 / none 无动画 / sim 仿真翻页 */
  pageTurn: 'slide' | 'fade' | 'none' | 'sim';
};