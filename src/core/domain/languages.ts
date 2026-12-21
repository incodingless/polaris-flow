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
  artifactLanguage: ArtifactLanguageId;
};

type ArtifactLanguageConfig = {
  id: ArtifactLanguageId;
  label: string;
};

const ARTIFACT_LANGUAGES: ArtifactLanguageConfig[] = [
  { id: 'en', label: 'English' },
  { id: 'zh-CN', label: 'Simplified Chinese' },
];

const LANGUAGES: LanguageConfig[] = [
  { id: 'en', name: 'English', artifactDir: 'en', artifactLanguage: 'en' },
  { id: 'zh', name: '中文', artifactDir: 'zh', artifactLanguage: 'zh-CN' },
];

function formatSupportedArtifactLanguages(): string {
  return ARTIFACT_LANGUAGES.map((entry) => entry.id).join(' | ');
}

function resolveArtifactLanguage(language: string | undefined): ArtifactLanguageConfig {
  const normalized = language ?? 'en';
  const match = ARTIFACT_LANGUAGES.find((entry) => entry.id === normalized);
  if (!match) {
    throw new Error(
      `Invalid artifact language: '${normalized}'. Valid values: ${formatSupportedArtifactLanguages()}`,
    );
  }
  return match;
}

function artifactLanguageToSkillLanguage(
  language: ArtifactLanguageId | undefined,
): SkillLanguageId {
  return language === 'zh-CN' ? 'zh' : 'en';
}

export {
  ARTIFACT_LANGUAGES,
  LANGUAGES,
  artifactLanguageToSkillLanguage,
  resolveArtifactLanguage,
  formatSupportedArtifactLanguages,
};
export type { ArtifactLanguageId, ArtifactLanguageConfig, LanguageConfig, SkillLanguageId };
