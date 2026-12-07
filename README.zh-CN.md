# Frame Player: DE

[English](README.md) · [Русский](README.ru.md) · 简体中文

基于稳定版 1.52.0 的独立社区分支，原项目为 [Frame Player](https://github.com/risenxxx/frame-player)。这不是原项目的官方发行版。完整的最新说明请参阅[英文 README](README.md)。

[下载 macOS Apple Silicon 版本](https://github.com/eligerm/frame-player-de/releases)。需要 Apple Silicon 和 macOS 15 或更新版本。此社区构建采用临时签名，未经 Apple 公证；首次打开时可能需要在系统设置的隐私与安全性中批准。

## 功能

- 字幕菜单旁的音频增强菜单可将独立中置声道提高 0–12 dB，需要支持的环绕声音轨。
- 夜间模式缩小安静片段与响亮片段之间的音量差。
- DLNA 音频处理会生成完整的缓存影片副本。首次准备需要时间；相同文件与设置可重复使用缓存。
- 默认自动查找缺失的字幕，需要自己的 OpenSubtitles API 密钥。没有可靠匹配或服务不可用时，继续无字幕播放。
- 在暂停且已观看至少 90% 时，以及正常退出时，询问保留或删除文件。默认保留。明确删除本地原始文件时会移入废纸篓，受管理的下载则会永久删除。
- 常驻存储计数器显示应用、缓存和本次会话打开的外部影片的估算大小。
- 禁用种子数据及元数据上传；仍可向本地电视传输影片。

## 存储与安装

解压并将 **Frame Player DE.app** 复制到 Applications。更新前请先结束观看并退出 DE，不要替换正在运行的应用。DE 使用独立的身份、设置和密钥存储，更新需手动安装。

受管理的下载、电视处理副本及其他缓存集中在 `~/Library/Caches/local.frameplayer.dialoguedemo/`。桌面上的个人影片不会被自动移动。设置和密钥保存在标准 Library 位置。复制应用不会复制影片、历史记录或 API 密钥。选择保留的处理副本不会被常规缓存淘汰删除；明确执行清理仍可删除它们。

## 字幕 API 密钥

请参阅 [OpenSubtitles 设置指南](docs/SUBTITLES.md)。经授权的个人或开发者密钥可通过 `python3 scripts/configure-subtitles.py` 安装。密钥不随应用分发，也不会提交至 GitHub。用户登录和应用密钥是不同的凭据；须遵守提供商的条款及配额。本地字幕不需要密钥。

## 源代码、许可证与再分发

应用采用 [GPL-3.0-or-later](LICENSE)，保留原作者署名。请参阅[第三方声明](THIRD-PARTY-NOTICES.md)、[再分发说明](docs/REDISTRIBUTION.md)及[原项目 README](docs/UPSTREAM-README.md)。每个发行版包含对应的应用源代码，以及原生库源代码和构建来源信息。不分发影片、私人凭据或用户配置。

## 开发与后续更新

运行 `bun install --frozen-lockfile`，然后运行 `bun run gates` 及原生测试。另请参阅[构建指南](dialogue-lab/BUILDING.md)、[验证记录](dialogue-lab/VERIFICATION.md)及[上游版本移植清单](dialogue-lab/UPSTREAM-PORTING.md)。DE 源代码和文档同步发布；重新构建不会自动替换已安装的应用。DE 问题请提交到本仓库。
