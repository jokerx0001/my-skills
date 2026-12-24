# my-skills 术语

my-skills 基于上游 skills CLI 管理 Skill，并允许通过配置增加 Agent。

## 安装

**Skill**  
以 `SKILL.md` 为入口、可附带脚本、参考资料和资源的目录。

**Agent**  
有自己 Skill 查找目录的工具，例如 Codex 或 WorkBuddy。

**Agent 安装**  
以所选 Agent 的 Skill 目录为目标的安装，沿用上游 skills CLI 的安装、更新和删除流程。

## 来源和记录

**Skill 仓库**  
提供一个或多个 Skill 的 Git 仓库。

## Agent 配置

**自定义 Agent**  
通过 `agents.json` 增加的 Agent。它提供显示名称和 Skill 目录，并使用上游 Agent 安装流程。

**Agent 配置**  
描述 Agent 名称、项目级 Skill 目录和用户级 Skill 目录的 JSON 条目。仓库配置提供默认值，用户配置可以覆盖同名条目或增加新的 Agent。

**项目级 Skill 目录**  
Agent 在当前项目中查找 Skill 的目录。

**用户级 Skill 目录**  
Agent 在用户目录中跨项目查找 Skill 的目录。
