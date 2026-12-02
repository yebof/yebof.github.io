# GA4：个人主页与 VPS 镜像

## 当前状态

已部署并启用 Measurement ID `G-47CLJB4P35`，三个 hostname 共用同一 Web 数据流。
2026-12-02 已在 Google 后台确认报告时区为 Singapore（UTC+8 / Asia/Singapore），
发布三个域名的跨域配置，启用文件下载检测，并关闭浏览器历史变化触发的额外浏览事件。

实测结果（真实浏览器操作，在 GA4 实时报告中核对）：

| 测试 | 实时报告结果 |
| --- | --- |
| GitHub 首页 `?ga_verify=20261202-github` | 对应 page_location 的 page_view 为 1 |
| VPS 首页 `?ga_verify=20261202-vps` | 对应 page_location 的 page_view 为 1 |
| www 首页 `?ga_verify=20261202-www` | 对应 page_location 的 page_view 为 1 |
| GitHub 论文页面点击本地 MIR PDF | `/assets/pdf/feng2026viberesearching.pdf` 的 file_download 为 1 |
| VPS 论文页面点击无后缀 arXiv PDF | `/pdf/2611.31806` 的 file_download 为 1 |

三个域名的首页、publications、cv 均确认只包含一次本站统计初始化，并使用同一 ID。
浏览器中三个首页均只加载一次 Google tag；原有 canonical 保持不变。
测试访问会计入当天统计。尚未执行实际跨域链接跳转的身份连续性测试；直接分别访问
两个域名不能证明访客已跨域合并。简历 PDF 尚未提供，因此没有测试简历下载按钮。

## 创建与启用

1. 打开 https://analytics.google.com/，管理 → 创建 → 媒体资源。
   名称可用 Personal Website，报告时区选择新加坡（Asia/Singapore，UTC+8）。
   已有媒体资源可在管理 → 媒体资源详细信息中修改时区；变更只影响之后的数据。
2. 在这一个媒体资源中创建一个 Web 数据流，网址填 `https://fengyebo.com`，
   流名称可用 Personal Website。这个网址不限制标签从其他域名收集数据。
   不要为镜像再创建第二个数据流或媒体资源。
3. 复制数据流详情中的 `G-` Measurement ID，填入 `_config.yml` 的
   `google_analytics`，并把 `enable_google_analytics` 改成 `true`。
   Measurement ID 是公开的前端配置；不要提交密码、API secret、服务账户密钥。
4. 提交源代码到发布分支 `master`。现有 workflow 构建并发布 `gh-pages`，VPS 继续
   自动同步同一份构建结果。不要手改 `_site` 或 `gh-pages`。

## 后台必须设置

### 增强型衡量

管理 → 数据收集和修改 → 数据流 → 该 Web 流 → 增强型衡量：

- 保留网页浏览、滚动、出站点击、文件下载。来源、国家、设备由正常 GA4 采集提供。
- 网页浏览的高级设置：保留页面加载浏览，关闭“基于浏览器历史记录事件的网页更改”。
  本站是多页面 Jekyll 网站，不需要历史变化额外发送 page_view。
- 确认 Google tag 设置中的自动事件检测也允许文件下载。
- 不再通过 GTM、另一段 gtag、GA4“创建事件”规则发送第二份 page_view 或 file_download。

普通 `.pdf`（包括日后的简历 PDF）使用增强型衡量 `file_download`。
论文 PDF 按钮如果没有可识别后缀（例如 `https://arxiv.org/pdf/2611.31806`），
才由本站代码补发一次同名事件，参数沿用 `file_extension`、`file_name`、
`link_url`、`link_text`、`link_id`、`link_classes`。
有标准文件后缀的链接不会触发补充事件。

这是**下载链接点击次数**，不保证文件已完整下载或保存；直接打开 PDF 地址不会执行
网页统计代码，也不会补计一次下载。外部 PDF 还可能有 `click`（出站）事件，
它和 `file_download` 是不同指标，不能把两种事件相加当作下载次数。

目前 `_pages/cv.md` 的 `cv_pdf` 为空，网站只有 `/cv/` 经历页面，尚无简历 PDF 下载按钮。
提供简历后，放入 `assets/pdf/` 并设置 `cv_pdf: 文件名.pdf`，现有按钮自动支持统计。

### 跨域衡量

同一 Web 流 → 配置代码设置（Configure tag settings）→ 配置您的网域
（Configure your domains），增加三条“完全匹配”条件并保存：

- `yebof.github.io`
- `fengyebo.com`
- `www.fengyebo.com`

如果 Google tag 已自动升级为 Tag Manager 容器，入口为左侧 **Settings →
Configure your domains**。保存后还需右上角 **Submit → Publish**，确认版本已上线。
本次已发布 Version 2，包含三条域名规则和自动事件检测设置。
升级提示不意味着必须再安装一段 GTM 代码；本站继续使用同一 Measurement ID 的 gtag，
避免额外安装造成重复发送。自动事件检测入口为 **Settings → Manage automatic event
detection**：File downloads 开启，Page views on browser history change 关闭。

只填 hostname，不带协议或路径；不要填写整个 `github.io`。
跨域设置通过 Google 后台配置，不在代码里另建 linker 配置。
保留默认自动 cookie domain；不要把 cookie_domain 固定为其中某一站。

通过携带 `_gl` 的跨域链接导航时，Google 可以传递浏览器身份和会话信息。
需要两端使用同一标签、允许统计且跳转保留 `_gl`。重定向不能丢掉查询参数。
同一浏览器直接分别输入两个独立域名，并不保证识别为同一访客；换浏览器、换设备、
清除或阻止 cookie、拒绝统计、拦截脚本也会限制识别。
同一媒体资源的总用户数是 GA4 在现有证据下的去重估计，不是精确的自然人数；
不要相加各 Hostname 的用户数后称为去重访客。

## 查看数据

同一媒体资源的报告默认汇总三种 hostname。可在报告加比较条件，或在探索 → 自由形式
添加 `Hostname` 维度，分别筛选三个 hostname。Hostname 是内置维度，无需注册自定义维度。

| 需求 | 报告或探索维度/指标 |
| --- | --- |
| 浏览量、热门页面 | 网页和屏幕：Views、Page path and screen class、Page title；加 Hostname 区分站点 |
| 访客数 | Total users / Active users，保持统计口径一致；总计不要从分组用户数求和 |
| 来源 | 流量获取：Session source / medium、Session default channel group |
| 国家 | 用户属性：Country |
| 设备 | 技术详情：Device category、Browser、Operating system |
| 论文/简历点击 | 事件名筛选 `file_download`，按 Link URL、File name、Link text、Hostname 查看 Event count |

用 Page path 聚合可合并镜像中的相同页面；用 Page location 或 Hostname + Page path 可区分站点。
代码使用真实浏览器 URL，不把 canonical 或 `_config.yml` 的 site.url 当成 page_location。
如果报告默认未展示所需维度，可在探索中添加；标准报告的数据处理可能需要 24–48 小时。

## 验收清单（启用后执行）

1. 确认三个 host 的首页、`/publications/`、`/cv/` 均加载同一真实 ID，且没有额外 GTM/gtag。
   源码的默认布局和 Distill 布局共用主题的 analytics include；只在 production 构建启用，
   只允许这三个 host，重复执行初始化不会重复配置标签。
2. 浏览器无广告拦截并允许统计，打开开发者工具 Network，筛选 `collect`。
   每次完整导航只应有一个 `en=page_view` 事件（注意请求可能批量承载多个事件），
   `tid` 是该 ID，`dl` 是当前实际域名。其他 session_start/user_engagement 事件不是重复浏览。
3. 分别在三个 host 新开首页和 publications；在 GA4 实时报告/实时页面中查看 page_view、
   事件详情的 page_location。必要时用 Google Tag Assistant 启用调试后在 DebugView 核对。
   网络请求发出或返回成功，只证明发送链路，不能代替 GA4 实时报告的接收验证。
4. 点击一篇本地 `.pdf` 和一篇无后缀 arXiv PDF，每次应只有一个 file_download；
   填入简历 PDF 后再验证简历按钮。不要用脚本伪造正式访问数据。
5. 在两域之间通过实际跨域链接跳转，检查 `_gl` 和会话连续性。
   若当前页面没有跨域互链，单独输入两域地址不算跨域 linker 验证。
6. 核对 VPS 同步已经完成；不变更域名、canonical、发布 workflow、VPS 同步脚本、Kuma。
   Kuma 普通 HTTP 健康检查不会执行浏览器 JavaScript；若使用浏览器型监控则需单独过滤其流量。

## 官方参考

- 创建媒体资源和 Web 数据流：https://support.google.com/analytics/answer/9304153
- 自动浏览与防重复：https://developers.google.com/analytics/devguides/collection/ga4/views
- 增强型衡量及文件后缀：https://support.google.com/analytics/answer/9216061
- 跨域衡量：https://support.google.com/analytics/answer/10071811
- 跨域 cookie 与 linker：https://developers.google.com/tag-platform/devguides/cross-domain
