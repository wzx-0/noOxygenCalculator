# heybox-miniapp

## 命令

```bash
npm install
npm run hb-sdk -- login
npm run hb-sdk -- remote create
# 已有远端小程序时改用：npm run hb-sdk -- remote bind <mini-program-id>
npm run dev
npm run build
npm run deploy -- --release-note "更新说明"
```

`package.json#heybox.category` 初始声明为 `other`（其他）。发布前请按实际用途选择 `tool`（工具）、`game`（游戏）或 `other`（其他）；该字段为必填，修改后需重新构建。

发布前请补充 `package.json#heybox.desc`，描述已实现的主要功能和适用场景。模板不预填简介，以免占位文案被当作真实介绍发布。

如果小程序服务于特定 PC 游戏，可运行 `npm run hb-sdk -- remote games search "游戏名" --json` 查询平台游戏 appid，核对结果后运行 `npm run hb-sdk -- remote games configure --app-id <appid>` 写回本地配置，或在调试台左侧“关联游戏”Tab中搜索并多选。关联后，已发布的小程序可在对应 PC 游戏工作区被发现，仍受适配平台等条件限制。工具类应主动检查，无需关联游戏时可保持为空，也可稍后设置。关联游戏随版本审核，修改后需重新构建；能否绑定以部署预检为准。

`package.json#heybox.platforms` 默认声明全平台 `android`、`ios`、`ohos`、`windows`、`macos`，请按项目实际完成适配并验收的平台保留，未适配的平台务必删除。`linux` 目前没有客户端基线与 API 兼容声明，暂不建议声明。

## 游戏资料（可选）

需要读取游戏资料时，用下面的参数创建新项目；CLI 会把精确资源清单写入
`package.json#heybox.permissions.user_game_data`，并生成带类型的示例与浏览器 Mock
（已有项目请新开目录，或手工补充同样的清单）：

```bash
hb-sdk create my-miniapp --game ark --features profile,gacha --purpose "展示养成进度和抽卡统计"
hb-sdk create my-miniapp --game black_myth_wukong --features save_analysis,save_files --purpose "根据存档进度推荐收集路线"
hb-sdk create my-miniapp --resources game.ark.profile --purpose "规划干员培养顺序"
```

`user_game_data` 是声明型权限：不需要 `remote permission apply`，也不会因此附加 `userInfo`、
`network` 或 OAuth scopes；但每项资源仍需用户在本设备逐项许可。`resources` 以精确资源 key 为索引，每项必填 `purpose`，去除首尾空白后为 1～30 个 Unicode 码点；请按实际功能逐项调整。资源 key 精确匹配，不接受
`*`、前缀或未开放的 key，目录新增资源也不会自动扩大已有声明。

更多内容见 [CLI 指南](https://docs.xiaoheihe.cn/hb_sdk/guide/cli) 和 [SDK 文档](https://docs.xiaoheihe.cn/hb_sdk/)。
