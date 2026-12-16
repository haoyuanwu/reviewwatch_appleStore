# ReviewWatch · App 审核看板

面向浏览器的 App Store Connect 只读看板。手机、平板和电脑可查看同一授权范围中的所有 App。支持 iOS、macOS、tvOS 和 visionOS。源码只依赖浏览器 Web Crypto、IndexedDB、Fetch 和 Node.js 内置模块，无需安装生产依赖。

## Mac 快捷脚本

安装 Node.js 20 或更高版本后，在 Finder 中打开项目文件夹，双击对应的脚本即可使用。

| 文件 | 操作 |
| --- | --- |
| 启动看板.command | 在后台启动服务并打开 [本机看板](http://127.0.0.1:4180/)。再次双击会复用现有进程。关闭终端窗口后仍可使用。 |
| 关闭看板.command | 停止本文件夹启动的本机看板。线上站点和浏览器授权不受影响。 |
| 打包看板.command | 在临时目录内测试、构建并校验，成功后在 Finder 中选中 `打包输出/ReviewWatch.zip`。新包会替换同名文件，失败时保留上次成功的包。 |

部署包包含源码、部署示例、构建产物和上述脚本，解压后可直接运行。打包使用当前磁盘上的源码，无需 Git 或安装依赖。不会打包浏览器授权、私钥文件、环境配置、日志或托管信息，也不会执行远程发布。

启动日志在 `~/Library/Logs/ReviewWatch/4180.log`。若 4180 已被其他项目占用，可在终端里使用 `REVIEWWATCH_PORT=4181 ./启动看板.command`，关闭时使用相同端口。不同端口对应独立的浏览器存储。

## 团队首次使用

1. 打开看板，选择“接入账号”里的“团队密钥”。
2. 在 [App Store Connect 的用户和访问](https://appstoreconnect.apple.com/access/integrations/api)中选择“集成 → App Store Connect API → 团队密钥”。首次使用可能需要账户持有人申请 API 访问权限。创建团队密钥需要管理或账户持有人权限。不要使用内购交易或推送服务的密钥。
3. 在浏览器选取团队的 `AuthKey_XXXXXXXXXX.p8`。标准命名的文件会自动填入 Key ID。粘贴同一团队的 Issuer ID 后选择“连接并同步”。Apple 只允许下载一次原文件，请保存在公司认可的安全位置。
4. 勾选“记住此浏览器”后，再次访问相同网址时会自动接入。受浏览器存储隔离限制，不同设备、独立主屏幕应用或其他浏览器资料可能要单独配置。使用公共电脑请取消勾选。
5. 若改用个人密钥，请在右上角用户名的“编辑个人资料”里创建。看板切换成“个人密钥”后无需 Issuer ID，权限随个人 Apple 账号。

在右上角的密钥设置中可以更换或移除本机授权。移除会清掉当前浏览器的本地缓存、关注和变更记录，不会撤销 Apple 后台的密钥。需要停用泄露或不再使用的密钥时，请在 Apple 后台撤销。

## 怎么看

- 入口可以公开访问。未连接时，所有标记“示例数据”的名称、时间和状态都是虚构演示。没有有效密钥就无法读取 Apple 的实际数据。拥有其他团队密钥的人只能看到其密钥有权读取的内容。
- 概览中应用总数按 App 去重，状态按 App 与平台的最新版本计数。点状态卡片、搜索、选平台或只看星标。详细页可切换历史版本。
- “需处理”包括准备提交、可供审核、被拒绝、撤回和存在未解决问题的提交。“已通过”包含待发布、分发处理中、可分发。出口合规和 Apple 尚未识别的枚举单独保留在全部列表。已接受的 App 版本可能仍有同批次项目未通过。
- “概览”显示版本、关联提交及观察记录。“提交项目”按整次提交列出项目，内购版本优先与商品名匹配。“内购”独立展示整个 App 的商品及最新商品版本状态。“TestFlight”按上传时间查询外测审核，可继续加载历史构建。
- 创建时间来自 `createdDate`，提交时间来自关联提交的 `submittedDate`。没有关联时显示“—”。轮询首次观察到状态的时间不代表 Apple 实际变更时间。看板不会估算排队名次、审核百分比、剩余时间。
- 默认开启页面时同步，处于前台时每 15 分钟刷新，可选择 10、15、30 分钟或手动刷新。切回前台会检查是否到期。没有后台轮询或 Webhook，关页期间的中间变化无法追溯。各设备的历史与星标独立。
- 401 请确认文件、密钥类型、Key ID、Issuer ID、设备时间和密钥有效性。403 请核对可访问的 App 和角色权限。429 按 Retry-After 等待，缺省 60 秒。其他网络错误会注明最近成功数据。

## 授权边界

- 浏览器用 Web Crypto 将 .p8 导入为不可导出的 P-256 签名密钥。仅授权时，密钥随当前页面保存在内存。记住时，浏览器把 CryptoKey、标识和最近看板写入同源 IndexedDB。浏览器可清理本地存储，请保留下载的原文件。
- 每次仅对一个 Apple GET 路径及查询签发约 2 分钟有效的 ES256 JWT。团队使用 iss，个人使用 sub=user。请求体将此短期凭证交给同源 /api/apple。代理检查请求描述、来源、有效期、只读范围，只向 api.appstoreconnect.apple.com 发 GET。Apple 校验签名和授权。服务器不保存密钥、JWT 或查询结果，不接收 Apple ID 登录密码。应用图标来自 Apple 图片域名。
- 不可导出仍允许同源脚本调用签名。仅在可信网址、可信浏览器中接入。多人使用同一浏览器资料时，请关闭“记住”或主动移除授权。团队密钥可覆盖团队中所有 App，原始文件在本工具之外的能力由 Apple 角色决定。优先使用满足查看需要的最小权限，每位员工独立授权便于回收。
- 不要把 .p8 放在源码、网站目录或请求日志中。反向代理请关闭请求体记录与接口缓存。独立域名有助于避免与其他应用共享浏览器存储。

## 自行部署

安装 Node.js 20 或以上版本（建议 22 或 24），解压后进入项目目录。无需 npm install。

```sh
node server.mjs
```

在本机打开 http://127.0.0.1:4180/ 。macOS 也可以双击「启动看板.command」。生产环境使用独立 HTTPS 域名，外层反向代理将根路径和 /api/apple 一同转发给本机服务并保留 Host。纯静态空间无法运行查询代理。无需在服务器配置 Apple 密钥。

```sh
SITE_ORIGIN=https://review.example.com PORT=4180 node server.mjs
```

Nginx 示例见 [部署示例](deploy/reviewwatch.nginx.conf)。由公司自行配置域名、TLS 证书和进程托管。容器可设置 `HOST=0.0.0.0` 并配合 `SITE_ORIGIN`，仅向内部反向代理开放应用端口。若只允许公司内网访问，请在入口使用现有 VPN 或登录网关。

## 校验

```sh
node scripts/build.mjs
node scripts/validate-artifact.mjs
node --test test/*.test.mjs
node scripts/check-openapi.mjs /path/to/openapi.oas.json
```

最后一项可选，使用 [Apple OpenAPI 规范](https://developer.apple.com/sample-code/app-store-connect/app-store-connect-openapi-specification.zip)中的 JSON 核对查询字段、平台与状态。另有可选的浏览器集成测试 `test/browser.e2e.cjs`，需要本机已有 Playwright 和 Chrome，可用环境变量 PLAYWRIGHT_PATH、CHROME_PATH 指定路径。测试只使用临时生成的密钥与模拟的 Apple 响应。

## 接口依据

- [Apple API 密钥](https://developer.apple.com/cn/help/app-store-connect/get-started/app-store-connect-api) 和 [JWT 声明与作用域](https://developer.apple.com/documentation/appstoreconnectapi/generating-tokens-for-api-requests)。
- [版本状态](https://developer.apple.com/documentation/appstoreconnectapi/appversionstate) 与 [审核提交](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-apps-_id_-reviewsubmissions)。
- [提交项目](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-reviewsubmissions-_id_-items) 与 [内购商品](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-apps-_id_-inapppurchasesv2)。
