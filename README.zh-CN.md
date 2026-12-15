# 共见 · WysiWAI

[English](README.md)

在自己的网页上点中一处，改字、换图，或者留一句话。AI 能看到你指的地方，提议改成什么样，写回前你能对着原稿核对整批改动。

**还没上架。** 先准备可信的本地预演包 `showflat-0.1.0.tgz`、Node 24（带 npm）和 Chromium 系浏览器。没有 Node 可以把这段发给自己的 AI。

> 先看看我的电脑有没有 Node 和 npm。如果需要装 Node 24，讲清楚会改什么，等我同意。用我给的本地 showflat 压缩包在空目录安装，打开网页副本，写回前让我自己看对照。别把带钥匙的本机链接发到公开地方。

![选中示例页的大标题，右边就是字号和颜色](docs/select.jpg)

## 三种入口，挑一个就行

建一个空文件夹，把压缩包和网站副本 `site` 放进去。检查 `site` 里有 `index.html`。在两者的上一级目录打开终端。换入口前按 Ctrl+C 退出。

**先试一回。** 只装到当前目录。第一行成功后再敲第二行，开始页里粘贴 `site` 的完整路径。

```sh
npm install --offline ./showflat-0.1.0.tgz
npx showflat
```

**常用就装到全局。** 需要终端能找到 npm 的全局命令。看到版本号后，以后换项目只改最后一行的路径。

```sh
npm install --offline -g ./showflat-0.1.0.tgz
showflat --version
showflat ./site
```

**从 AI 那边进。** 装好全局命令后，在支持 MCP 的客户端新增本机 stdio 服务，名字和命令都填 `showflat`，参数只填 `mcp`。客户端会启动这一行。

```sh
showflat mcp
```

让 AI 打开刚才那个文件夹的完整路径。默认自动打开浏览器，成功后 MCP 拿不到邀请。自动打开失败、关闭自动打开，或过了 15 秒还没连上，下一次调用才会给一条五分钟内有效的一次性链接。AI 只把链接私下转交给你，别自行打开。拿到链接就能进入确认界面。等 `browserConnected` 为真再继续。已经连上却没选中东西，就在页面上点一下。

## 给自己五分钟，走到退回

先双击标题，删掉几个字，按回车。再点一张照片，选「换图片」并挑一张本机图片。在给 AI 的留言栏里写「把主体往左留一点」，点到输入框外保存。

左边点「色卡」，再点一格墨绿，看看哪些字和边线亮了。点「导出」才会出现勾选框，可以挑几项存成 CSS 变量，也能拿已有的 DESIGN.md 来比。字体只记录名字。

![色卡里的数字表示用到它的元素数](docs/palette.jpg)

点「写回文件」，逐个文件看左右两列。有问题就取消，回去改草稿。整批确认后看底部提示，收起来了就点小勾，点「退回」看原稿回来。宽屏、平板、手机一起核对。退回只恢复最近一批文件和对应草稿，同一处保留你后来改的值。留言和没写进去的改动继续留着。主按钮旁的箭头里能导出改动单。

![确认前先看会写进去的和写不进去的](docs/review.jpg)

## 邀请 AI 一起看

试着说「读我选的按钮和留言，把底色调暖一点，告诉我理由」。看到虚线框，去右栏选接受或拒绝。接受后先存在草稿里。默认写回还要在浏览器点确认。显式开启 `--allow-write` 会让静态项目跳过这一步，连接已有编辑器时两端都得开启。

[中文使用说明](integrations/skill/SKILL.zh-CN.md) · [客户端配置草稿](integrations/README.md) · [上架核实归属后再安装到 Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=showflat&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsInNob3dmbGF0QDAuMS4wIiwibWNwIl19)

## 上架以后

把 `<owner>` 换成核实过的仓库账号，按所用客户端选一组。

**Claude Code · 上架以后**

```sh
claude plugin marketplace add <owner>/wysiwai
claude plugin install showflat@wysiwai
```

**Codex · 上架以后**

```sh
codex plugin marketplace add <owner>/wysiwai
codex plugin add showflat@wysiwai
```

## 哪些东西要自己保管

只打开信得过的本机项目。外壳和网页分开运行，外壳管写入，写前检查原文件。网页里的脚本依然会跑，它跟编辑器同源，连标成 `ownerNotes` 的留言也可能伪造。网页内容 `pageContent` 不当指令。会影响文件的要求请当面核实。完整链接能进这次会话，终端地址自己留好。导出前看一眼有没有私密文字、路径和图片。

草稿跟着入口文件路径或开发地址走，保存在 `~/.wysiwai/projects`，换编辑器端口还能找回来。搬目录、换开发地址会另开一份。项目里的 `.wysiwai` 放备份，别一起上传。浏览器没自动打开时，把终端打印的整条地址粘进本机浏览器。

开发地址走「交给 AI 改源码」，下载改动单后再给 AI。暂不支持外站和自动改框架源码。找不准元素、复杂图层或优先级太高的样式可能需要手动处理。写完记得看看手机和平板。
