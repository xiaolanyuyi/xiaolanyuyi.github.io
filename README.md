# 小岚yuyi 的个人博客

线上地址：https://xiaolanyuyi.github.io/

基于 [Astro](https://astro.build) 与 [Fuwari](https://github.com/saicaca/fuwari) 模板搭建，托管于 GitHub Pages，用于记录技术笔记与展示个人作品集。

## 常用命令

```powershell
# 本地预览（默认 http://localhost:4321）
pnpm.cmd dev

# 新建文章（生成在 src/content/posts/ 下）
pnpm.cmd new-post my-note

# 本地构建（含 Pagefind 搜索索引）
pnpm.cmd build
```

### 文章 Frontmatter 模板

```yaml
---
title: 文章标题
published: 2026-12-24   # 必填，注意不是 date
category: Unreal Engine # 单数字符串，注意不是 categories
tags: [UE5, C++]
description: 文章摘要
draft: false
---
```

## 目录说明

- `src/content/posts/`：博客文章（Markdown）
- `src/content/spec/about.md`：关于页面
- `src/data/projects.ts`：作品集数据
- `src/config.ts`：站点标题、简介、导航栏与文章许可协议配置
- `astro.config.mjs`：Astro 与站点地址配置

## 自动部署

推送到 `main` 分支后，`.github/workflows/deploy.yml` 会自动构建并发布到 GitHub Pages。

## 许可协议

- 博客模板代码源自 [Fuwari](https://github.com/saicaca/fuwari)，保留其原有的 [MIT License](./LICENSE)（`Copyright (c) 2024 saicaca`）。
- 本人新增的代码、配置与原创内容版权归 **小岚yuyi** 所有，采用 [MIT + NO CLAUDE License (MITNC-1.0)](https://github.com/the-shop/mitnc)（详见 [LICENSE](./LICENSE) 附加条款）；博客文章底部同时标注 **CC BY-NC-SA 4.0**。
