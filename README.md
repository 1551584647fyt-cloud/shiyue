# shiyue · 拾页更新通道

这个仓库放「拾页」安卓 App 的热更清单，App 启动时通过 `api.github.com` 读 `updates/latest.json`（github.com 在部分网络下不通，api.github.com 可达）。

```json
{
  "version": "1.0.1",
  "url": "<热更包 zip 的 https 地址>",
  "size": 146279,
  "sha256": "...",
  "notes": "改了什么"
}
```

- App 内置包版本：1.0.0（包名 `com.fangyuting.shiyue`）
- 清单里的 version 大于手机当前版本 → 静默下载，下次启动生效
- 新包起来后 10 秒内没 `notifyAppReady` 会回滚到上一版
- 源码与打包说明在本地工程 `D:\DoubaoApps\reader`
