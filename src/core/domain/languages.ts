/**
 * Skill 与产物的语言模型（domain 层）：skill 语言（en / zh，对应 assets 目录名）与
 * 产物语言（en / zh-CN）的映射与解析。纯类型与纯函数，无 I/O。
 */
type SkillLanguageId = 'en' | 'zh';
type ArtifactLanguageId = 'en' | 'zh-CN';

type LanguageConfig = {
  id: SkillLanguageId;
  name: string;
  artifactDir: string;
  artifactLanguageName: string;
  alias?: string[];
};

const LANGUAGES: LanguageConfig[] = [
  {
    id: 'en',
    name: 'English',
    artifactDir: 'en',
    artifactLanguageName: 'English',
    alias: ['en-US', 'en_US', 'en-us', 'EN-US'],
  },
  {
    id: 'zh',
    name: '中文',
    artifactDir: 'zh',
    artifactLanguageName: 'Simplified Chinese',
    alias: ['zh-CN', 'zh-cn', 'ZH_CN', 'ZH-cn'],
  },
];

/** 缺省技能语言（config 缺省、state 模板默认等所有「没指定语言」的兜底） */
export const DEFAULT_LANGUAGE: SkillLanguageId = 'zh';

/** CLI/项目语言 id 清单（显示名清单派生）：语言规范化的合法值单点 */
export const LANGUAGE_CODES: SkillLanguageId[] = LANGUAGES.map((language) => language.id);

/** 项目/CLI 语言 id（'en' | 'zh'）；原 project-config 派生，随语言模型整体归位 domain */
export type Languages = (typeof LANGUAGE_CODES)[number];

function resolveArtifactLanguage(language: string | undefined): ArtifactLanguageId {
  const normalized = normalizeLanguageId(language);
  const match = LANGUAGES.find((entry) => entry.id === normalized);
  if (!match) {
    throw new Error(
      `Invalid artifact language: '${normalized}'. Valid values: ${LANGUAGE_CODES.join(' | ')}`,
    );
  }
  return match.artifactDir as ArtifactLanguageId;
}

/** 将配置中的语言 ID 规范化为 en | zh */
export function normalizeLanguageId(raw: string | undefined): SkillLanguageId {
  const value = raw?.trim();
  if (!value) {
    return DEFAULT_LANGUAGE;
  }

  const languageConfig = LANGUAGES.find(
    (language) => language.id === value || language.alias?.includes(value),
  );
  if (languageConfig) {
    return languageConfig.id;
  }

  return DEFAULT_LANGUAGE;
}

function artifactLanguageToSkillLanguage(
  language: ArtifactLanguageId | undefined,
): SkillLanguageId {
  return language === 'zh-CN' ? 'zh' : 'en';
}

export { LANGUAGES, artifactLanguageToSkillLanguage, resolveArtifactLanguage };
export type { ArtifactLanguageId, LanguageConfig, SkillLanguageId };
