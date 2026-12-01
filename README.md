# 电影之夜 · Movie Night

一款线下面对面玩的电影话题卡游戏。朋友们共用一块屏幕，选一张封面，翻开一个问题。例如，选中《爱乐之城》，就能聊聊「爱情之美在于瞬间还是永恒？」

**[下载离线游戏](https://github.com/HectorZhu0811/movie-conversation-cards/releases/latest/download/movie-conversation-cards-public.html)**，用浏览器打开下载的 HTML 文件即可开始。52 张卡、封面和游戏逻辑都在这个文件里，也可以直接拷给朋友。

![黑底聚光的海报墙，上面排列着可供选择的原创电影主题封面](docs/public-poster-wall.png)

## 怎么玩

1. 点「开始游戏」从三张卡中挑一张，或点「海报墙」从整副牌里选。海报墙首尾循环，支持鼠标、键盘和触摸操作。
2. 选牌的人先回答，再邀请其他人分享。题目中的“左边”“右边”和“X”可以指在场的朋友。部分题目涉及亲密关系和性，可以随时点「换一题」。
3. 聊完点「下一位」。三选一和海报墙共用本局进度，翻过的牌会标记，大家也可以随时结束。

## 修改题目和封面

题库按卡片顺序保存在 [src/questions.json](src/questions.json)。有两问的卡片用换行分段。翻牌后的卡面和旁边的大字题目都从这里取文。公开版使用项目自行绘制的几何封面，作品名称用于标识对应话题。

在仓库根目录运行以下命令即可重建公开版。需要 Python 3.8 或更高版本，只用标准库。

```sh
python3 src/build.py --public
```

在浏览器中打开生成的 [movie-conversation-cards-public.html](open-here/movie-conversation-cards-public.html)。界面布局、配色和交互分别在 [HTML 模板](src/game.html.tmpl)、[样式](src/game.css) 和 [游戏脚本](src/game.js) 中。

## 打赏配置

维护者可以复制 [.github/FUNDING.yml.example](.github/FUNDING.yml.example) 为 `.github/FUNDING.yml`，填入自己的公开打赏地址，再重新构建游戏。游戏的 **Buy me a drink** 和 GitHub 的 **Sponsor** 可以指向同一收款页。

## 许可证

本项目按 [MIT 许可证](LICENSE) 开源。
