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
  dim: number;
};