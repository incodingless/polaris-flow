// hotfix-version-suggest：只读建议下一个 hotfix 版本号（主干最新版本 tag 的末段+1）。
// 不动 git 状态；diagnose 3.2 询问版本号时调用本脚本生成建议值。
import { execPolaris } from "./_polaris-cli.mjs";
execPolaris("hotfix-version-suggest", process.argv.slice(2));
