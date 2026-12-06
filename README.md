# tampermonkey-scripts

Userscripts for [Tampermonkey](https://www.tampermonkey.net/).

## Clean Bilibili Home Feed

[![Greasy Fork version](https://img.shields.io/greasyfork/v/609435)](https://greasyfork.org/en/scripts/609435-clean-bilibili-home-feed)
[![Greasy Fork installs](https://img.shields.io/greasyfork/dt/609435)](https://greasyfork.org/en/scripts/609435-clean-bilibili-home-feed)
[![License](https://img.shields.io/greasyfork/l/609435)](LICENSE)

[`clean-bilibili-home-feed.user.js`](clean-bilibili-home-feed.user.js) cleans up the [bilibili.com](https://www.bilibili.com/) home feed:

- Removes the recommended carousel at the top.
- Hides ads (广告), promoted videos (rocket icon), livestreams and category cards (番剧, 国创, 综艺, 电影, ...).
- Keeps the grid even after cards are hidden, and loads more videos to fill the screen, including after resizing the window.
- Makes 换一换 refresh the whole feed instead of only the top block, without reloading the page.
- Prefetches the next refresh in the background, so 换一换 shows new videos in about 50 ms.

### Install

With Tampermonkey installed, open the script on [Greasy Fork](https://greasyfork.org/en/scripts/609435-clean-bilibili-home-feed) and click Install.

You can also install straight from GitHub: open the [raw script](https://github.com/hongyilyu/tampermonkey-scripts/raw/master/clean-bilibili-home-feed.user.js) and click Install.

## License

[MIT](LICENSE)
