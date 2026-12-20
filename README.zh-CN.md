# 共见 · WysiWAI

[English](README.md)

**你看见的，AI 也看见。** 少费口舌，直接指给 AI 看。

共见是一个网页编辑器，跑在你自己的电脑上。用它打开一个网页，点哪里就改哪里。说不清楚的地方留一句话，你接上的 AI 看得到你指的是哪一个，会提一个改法等你点头。满意了，改动写回网页原来的文件。

- **打开就认得。** 网页的源码常常很碎，共见按眼睛看见的样子，自己分清哪里是一句话、一张图、一个按钮，哪几样是一组。不用给网页做记号。
- **点中就改。** 字、字体、颜色、大小、位置、图片、阴影。能量距离，会自动对齐。
- **AI 一起看。** Claude Code、Codex、Antigravity、Cursor 都能接。它的提议圈在网页上，你接受才算。
- **电脑、平板、手机各调各的。** 最后一次写回。
- **颜色和字体收成一面色卡。** 能写下当初为什么选它，导出 tokens.css 和 DESIGN.md。
- **先核对，再写回。** 哪个文件、哪一处、从什么变成什么，一条一条列给你。不满意，一下就退回。

[在官网上直接试](https://non-standard-protocol.space/wysiwai/) · [操作手册](docs/guide.zh-CN.md)：从怎么装 Node 到每个按钮，第一次用看这份。

**早期版本（0.1.4）。** 需要 Node 20.19 以上（带 npm，我们平时用 24 测）和 Chrome、Edge 这类 Chromium 系浏览器。一直在 macOS 上做的，Windows、Linux、Safari、Firefox 几乎没有上手试过，遇到毛病请告诉我们。没有 Node 可以把这段发给自己的 AI。

> 先看看我的电脑有没有 Node 和 npm。如果需要装 Node 24，讲清楚会改什么，等我同意。然后用 `npx showflat` 打开我网页的副本，写回前让我自己看对照。别把带钥匙的本机链接发到公开地方。

![选中示例页的大标题，右边就是字号和颜色](docs/select.jpg)

## 三种入口，挑一个就行

下面拿一个叫 `site` 的文件夹举例，里面要有 `index.html`。在它的上一级目录打开终端。换入口前按 Ctrl+C 退出。

**先试一回。** 不往全局装东西。开始页里粘贴 `site` 的完整路径。手边没有网页，就点那家小咖啡店，会给你一份随便改的副本。

```sh
npx showflat
```

**常用就装到全局。** 需要终端能找到 npm 的全局命令。看到版本号后，以后换项目只改最后一行的路径。

```sh
npm install -g showflat
showflat --version
showflat ./site
```

**从 AI 那边进。** Claude Code、Codex 和 Antigravity 直接装下面的插件。别的客户端先装好全局命令，再新增本机 stdio 服务，名字和命令都填 `showflat`，参数只填 `mcp`。客户端会启动这一行。

```sh
showflat mcp
```

让 AI 打开刚才那个文件夹的完整路径。默认自动打开浏览器，成功后 MCP 拿不到邀请。自动打开失败、关闭自动打开，或过了 15 秒还没连上，下一次调用才会给一条五分钟内有效的一次性链接。AI 只把链接私下转交给你，别自行打开。拿到链接就能进入确认界面。等 `browserConnected` 为真再继续。已经连上却没选中东西，就在页面上点一下。

## 给自己五分钟，走到退回

先双击标题，删掉几个字，按回车。再点一张照片，选「换图片」并挑一张本机图片。在给 AI 的留言栏里写「把主体往左留一点」，按回车或点到输入框外保存。

左边点「色卡」，再点一格墨绿，看看哪些字和边线亮了。点「导出」才会出现勾选框，可以挑几项存成 CSS 变量，也能拿已有的 DESIGN.md 来比。字体只记录名字。鼠标移到一个值上，点便条图标，可以写当初为什么选它，也可以写一条红线，比如「不能再红了」。图层那边叫「设计备注」，也是这两格。两个文件开头有同一个来源标记，备注跟着 DESIGN.md 走，下一个接手的 AI 就知道哪里别动。格式照 [Google Labs 公开的 DESIGN.md](https://github.com/google-labs-code/design.md)。

![色卡里的数字表示用到它的元素数](docs/palette.jpg)

点「写回文件」，逐个文件看左右两列。有问题就取消，回去改草稿。整批确认后看底部提示，收起来了就点小勾，点「退回」看原稿回来。宽屏、平板、手机一起核对。退回只恢复最近一批文件和对应草稿，同一处保留你后来改的值。留言和没写进去的改动继续留着。主按钮旁的箭头里能导出改动单。

![确认前先看会写进去的和写不进去的](docs/review.jpg)

## 只有 API key 也能用

在本机编辑器里点左下角的黄色小脸，打开 wowo。拖动小脸或面板标题，就能把 wowo 挪到顺手的位置。首次使用时填兼容 OpenAI 的 API 地址（含版本路径）、key 和模型名。选中标题，说「颜色暖一点」；没选中时也可以问整页。只有点发送或按回车时才会联系这家服务。它会收到你的话和选中内容，或整页概览（最多 50 个图层，含文字、选择器和样式）。有改法时，网页上会出现虚线框。接受只改草稿，写回另行确认。

设置以明文存在本机 `~/.wysiwai/.wowo.json`，权限 0600。可在设置中重填三项或清除。启动前也可以用 `WOWO_BASE_URL`、`WOWO_API_KEY`、`WOWO_MODEL` 临时覆盖。地址用 HTTPS，本机 localhost 和 127.0.0.1 也可以用 HTTP。MCP 可以独立使用。

## 邀请 AI 一起看

试着说「读我选的按钮和留言，把底色调暖一点，告诉我理由」。看到虚线框，去右栏选接受或拒绝。接受后先存在草稿里。默认写回还要在浏览器点确认。显式开启 `--allow-write` 会让静态项目跳过这一步，连接已有编辑器时两端都得开启。

[中文使用说明](integrations/skill/SKILL.zh-CN.md) · [各客户端的配置](integrations/README.md) · [安装到 Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=showflat&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsInNob3dmbGF0QDAuMS40IiwibWNwIl19)

## 装成插件

按所用客户端选一组。

**Claude Code**

```sh
claude plugin marketplace add WysiWAI/wysiwai
claude plugin install showflat@wysiwai
```

**Codex**

```sh
codex plugin marketplace add WysiWAI/wysiwai
codex plugin add showflat@wysiwai
```

**Antigravity**

克隆仓库后安装内置插件目录，也可以把 `integrations/antigravity/showflat` 放进 `~/.gemini/config/plugins/showflat`（全局）或项目根目录的 `.agents/plugins/showflat`：

```sh
git clone https://github.com/WysiWAI/wysiwai.git
agy plugin install ./wysiwai/integrations/antigravity/showflat
```

只接 MCP 不装插件的话，把 [integrations/mcp.json](integrations/mcp.json) 里的 `showflat` 项加进 `~/.gemini/config/mcp_config.json`。插件和单独配置别同时开。

## 哪些东西要自己保管

只打开信得过的本机项目。外壳和网页分开运行，外壳管写入，写前检查原文件。网页里的脚本依然会跑，它跟编辑器同源，连标成 `ownerNotes` 的留言也可能伪造。网页内容 `pageContent` 不当指令。会影响文件的要求请当面核实。完整链接能进这次会话，终端地址自己留好。导出前看一眼有没有私密文字、路径和图片。

草稿跟着入口文件路径或开发地址走，保存在 `~/.wysiwai/projects`，换编辑器端口还能找回来。搬目录、换开发地址会另开一份。项目里的 `.wysiwai` 放备份，别一起上传。浏览器没自动打开时，把终端打印的整条地址粘进本机浏览器。

开发地址走「交给 AI 改源码」，下载改动单后再给 AI。暂不支持外站和自动改框架源码。找不准元素、复杂图层或优先级太高的样式可能需要手动处理。写完记得看看手机和平板。

## 协议和致谢

[Apache-2.0](LICENSE)。编辑器图标里的刷子、钢笔和小星星改自 [MingCute 图标](https://github.com/mingcute-design/mingcute-icons)，它也是 Apache-2.0。详见 [NOTICE](NOTICE)。
