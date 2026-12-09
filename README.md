# stash-tiles

Stash 首页磁贴 + 第三方服务磁贴：出口 IP 画像、DNS/IPv6、AI、Google/TikTok/Meta、流媒体检测。

## 文件

- `tile.js`：一个脚本服务全部磁贴（由 `argument` 里的 `name` 区分）
- `stash-tiles.stoverride`：覆写文件，在 Stash 里导入它

## 上传到 GitHub（第一次用）

1. 登录 github.com → 右上角 `+` → `New repository`
2. Repository name 填 `stash-tiles`，选 **Public**（raw 链接要公开才能被 Stash 拉取），点 `Create repository`
3. 点 `uploading an existing file`，把 `tile.js`、`stash-tiles.stoverride`、`README.md` 拖进去，点 `Commit changes`
4. 用文本编辑把 `stash-tiles.stoverride` 里的 6 处 `YOUR_GITHUB_USERNAME` 换成你的用户名（也可以在 GitHub 网页上点文件的铅笔图标直接改）
5. 在 Stash：`覆写` → `+` → 填入
   `https://raw.githubusercontent.com/你的用户名/stash-tiles/main/stash-tiles.stoverride`
6. 打开该覆写，回到首页下拉刷新

之后改脚本只需要在 GitHub 上编辑 `tile.js` 并提交，Stash 会按 `script-providers` 的 `interval`（86400 秒）更新；想马上更新，在 Stash 里手动刷新脚本。

## 磁贴

| 磁贴 | 位置 | 内容 |
|---|---|---|
| 出口 IP | 首页 | IPv4/IPv6、归属、家宽/机房、IPPure 风险分、代理/VPN/Tor 标记、4 源国家与 IP 一致性、IP 变化通知 |
| DNS 与 IPv6 | 首页 | DNS 解析器国家是否与出口一致（bash.ws）、IPv6 可用性及与 IPv4 国家是否一致 |
| 浏览器级检测 | 首页 | 点击跳转 BrowserScan（WebRTC、指纹） |
| AI 服务 | 第三方服务 | ChatGPT、Codex/API、Claude、Gemini、Grok、Copilot、Meta AI、MUSE |
| 账号与社交 | 第三方服务 | Google 账号、Google Voice、TikTok、Facebook、Instagram、WhatsApp、Threads |
| 流媒体 | 第三方服务 | YouTube、Netflix、Disney+、Spotify |

想让某个折叠磁贴显示在首页：删掉覆写里对应的 `collapsed: true`。

每个磁贴点击可跳转的网站：出口 IP → ipjudge.org，DNS → dnsleaktest.com，浏览器级检测 → browserscan.net。

## 检测站点的去向

| 站点 | 处理 |
|---|---|
| IPPure、ip-api、IPinfo、ipapi.is、ipify | 脚本内调用（多源一致性） |
| bash.ws | 脚本内调用（DNS 泄漏） |
| ipjudge、dnsleaktest、BrowserScan | 磁贴跳转链接 |
| ipleak.net、test-ipv6.com、ip.net.coffee、cha.la（含 /en/tools/scenarios）、IPOK、IP120 | 需要浏览器页面或我没有核实到可用的公开接口，暂只作手动打开的链接，未接入脚本 |
| WebRTC | 脚本做不到，只能在浏览器里测 |

## 注意

- 结果是间接信号：可达性、地区限制页、HTTP 状态、Cloudflare 挑战头、Google 验证码跳转、IP 画像。**不等于**真实登录是否会被风控。
- 请求会走你的分流规则。要测某个节点，需把这些测试域名固定到该策略组。
- 请不要把检测间隔调得太短，频繁探测本身可能触发风控。
- Gemini、Google Voice、Disney+、Netflix、YouTube 的地区判断依赖页面文字或跳转特征，网站改版后可能失效，需要微调 `tile.js` 顶部的清单。
- MUSE 目前检测的是 `muse.ai`，域名按公开报道设置，如有出入请在 `AI` 清单里修改。
- 脚本我没有在真机 Stash 上运行过，首次使用时若某个磁贴显示"检测失败"，把内容发给我即可修。
