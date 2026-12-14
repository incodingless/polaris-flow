# Workbuddy工具清单



以下为当前会话的全部工具，[KNOWN]（来自已加载的工具定义）。「直接可用」的可以立即调用；「按需加载」的要先查到参数定义才能调用，你正常提需求即可，这步我来做。

## 一、直接可用的工具

| 工具名称                                             | 工具说明                             | 使用方法                           |
| ---------------------------------------------------- | ------------------------------------ | ---------------------------------- |
| `Read`                                               | 读取本地文件，支持指定起始行和行数   | 「读一下 /路径/文件.md」           |
| `Write`                                              | 新建文件或整份覆盖                   | 「把以下内容写成 xx.md」           |
| `Edit`                                               | 对文件做精确的字符串替换             | 「把文件里的 A 改成 B」            |
| `Glob`                                               | 按文件名模式查找文件                 | 「找出所有 *.ts 文件」             |
| `Grep`                                               | 按内容搜索（支持正则）               | 「搜一下哪里调用了 foo」           |
| `Bash`                                               | 执行终端命令，长任务可放后台         | 「跑测试」「提交代码」             |
| `ViewImage`                                          | 查看图片并回答关于图片的问题         | 直接发截图或图片路径               |
| `WebSearch`                                          | 联网搜索，可限定时间和域名           | 「查 xxx 的最新价格」              |
| `WebFetch`                                           | 抓取网页并提炼出你要的信息           | 「看下这个链接讲了什么」           |
| `Skill`                                              | 调用一项技能，加载它的专项流程       | 「用 xxx 技能做…」，多数会自动触发 |
| `Agent`                                              | 启动子代理，独立完成多步任务         | 「派一个代理并行做 xxx」           |
| `SendMessage`                                        | 给团队成员发消息、回应协作请求       | 你明确要求多代理协作时才用         |
| `TaskCreate` / `TaskUpdate` / `TaskList` / `TaskGet` | 创建、更新、查看任务清单             | 「把这件事拆成待办」               |
| `AskUserQuestion`                                    | 向你提问，确认选项                   | 遇到需要你决定的地方会自动弹出     |
| `ToolSearch`                                         | 查找按需加载工具的名称和参数         | 内部使用，你不用管                 |
| `DeferExecuteTool`                                   | 调用按需加载的工具                   | 内部使用，你不用管                 |
| `automation_update`                                  | 创建、修改、查看、删除定时任务       | 「每天 9 点提醒我 xxx」            |
| `present_files`                                      | 把做好的文件或链接展示给你           | 产出文件后自动调用                 |
| `widget_guidelines` / `show_widget`                  | 在对话里直接画流程图、图表、交互页面 | 「画个图讲讲 xxx」                 |

## 二、按需加载的工具

| 工具名称                                                    | 工具说明                                     | 使用方法                       |
| ----------------------------------------------------------- | -------------------------------------------- | ------------------------------ |
| `ImageGen`                                                  | 文字或图片生成图片                           | 「生成一张 xxx 的图」          |
| `VideoGen`                                                  | 文字、图片、视频生成短视频                   | 「用这张图生成一段视频」       |
| `AudioTranscribe`                                           | 音频转文字，支持区分说话人                   | 「把这段录音转成文字」         |
| `domain_search`                                             | 多来源深度调研并综合                         | 「深入调研 xxx，给出综合结论」 |
| `conversation_search`                                       | 搜索历史对话                                 | 「之前我们怎么定 xxx 的」      |
| `knowledge_search`                                          | 搜索资料库、知识库、腾讯文档、网盘、会议记录 | 「在资料库里找 xxx」           |
| `LSP`                                                       | 向语言服务器查询代码定义、引用               | 「跳到这个函数的定义」         |
| `TaskStop`                                                  | 停止后台任务                                 | 「停掉那个任务」               |
| `TeamCreate` / `TeamDelete`                                 | 创建、删除多代理团队                         | 「组个团队并行做」             |
| `list_installed_plugins`                                    | 查看已安装的连接器和状态                     | 「我装了哪些连接器」           |
| `search_plugins`                                            | 搜索可用的连接器和专家                       | 「有没有能连 xxx 的插件」      |
| `suggest_plugin_install`                                    | 推荐连接器或专家供你安装                     | 自动触发，你会看到推荐卡片     |
| `reconnect_plugin`                                          | 连接器授权失效后重新授权                     | 「xxx 重新连接一下」           |
| `uninstall_plugin`                                          | 卸载连接器                                   | 「卸载 xxx」                   |
| `search_and_install_skills`                                 | 搜索并安装技能                               | 「帮我安装 xxx 技能」          |
| `skill_management`                                          | 查看或停用已启用的技能                       | 「列出我启用的技能」           |
| `LibraryUpload`                                             | 把本地文件上传到资料库                       | 「把这份表存进资料库」         |
| `mcp__space-library__library_search`                        | 搜索资料库                                   | 「资料库里有没有 xxx」         |
| `mcp__space-library__library_export`                        | 从资料库导出                                 | 「把资料库的 xxx 导出来」      |
| `connect_cloud_service`                                     | 获取云服务的调用凭证                         | 内部使用                       |
| `workbuddy_cloud_service`                                   | 云数据库、文件存储、用户认证、调用大模型     | 「给这个应用加数据库和登录」   |
| `workbuddy_sites_deploy`                                    | 把本地项目发布成在线链接                     | 「把这个网站发布上线」         |
| `workbuddy_sites_unpublish`                                 | 把已发布的网站下线                           | 「把 xxx 下线」                |
| `workbuddy_miniprogram_scaffold`                            | 展开微信小程序基础模板                       | 「新建一个小程序项目」         |
| `workbuddy_app_set_conversation_title`                      | 修改左侧对话标题                             | 「把这个对话改名为 xxx」       |
| `connect_open_platform`                                     | 获取开放平台令牌                             | 内部使用                       |
| `im_list_conversations`                                     | 列出即时消息会话                             | 「我有哪些群」                 |
| `im_get_messages`                                           | 读取某个会话的消息                           | 「看下 xxx 群最近的消息」      |
| `agent_mail_upload_attachment`                              | 把本地文件作为邮件附件上传                   | 发带附件的邮件时自动调用       |
| `agent_mail_download_attachment`                            | 下载邮件附件到本地                           | 「把邮件里的附件存下来」       |
| `mcp__sheetagent__resolve_workbook`                         | 定位并打开要操作的表格                       | 使用表格技能时自动调用         |
| `mcp__sheetagent__read_table`                               | 读取表格内容                                 | 「读这个 Excel」               |
| `mcp__sheetagent__get_cell_ranges`                          | 查询可用的单元格范围                         | 自动调用                       |
| `mcp__sheetagent__set_cell_range`                           | 写入单元格                                   | 「把 C 列改成 xxx」            |
| `mcp__sheetagent__search_data`                              | 在表格里搜索数据                             | 「找出金额大于 1 万的行」      |
| `mcp__sheetagent__run_command`                              | 执行表格操作命令（排序、筛选等）             | 「按日期排序」                 |
| `mcp__sheetagent__calculate_formula`                        | 计算公式                                     | 「算一下合计」                 |
| `mcp__sheetagent__fill_formula`                             | 批量填充公式                                 | 「把公式填到整列」             |
| `mcp__weixinpay__weixinpay_register`                        | 开通、绑定、重新绑定微信 AI 支付             | 「开通微信支付」               |
| `mcp__weixinpay__weixinpay_preauthorize_payment`            | 发起支付                                     | 商户要求支付时自动发起         |
| `mcp__weixinpay__weixinpay_retry_pay`                       | 对原订单重试支付                             | 「再付一次」                   |
| `mcp__weixinpay__weixinpay_reorder`                         | 重新下单                                     | 换商品或再买一份时使用         |
| `mcp__weixinpay__weixinpay_feedback`                        | 提交支付问题反馈                             | 「支付出问题了，帮我反馈」     |
| `mcp__weixinpay__weixinpay_api_level`                       | 查询支付接口权限等级                         | 内部使用                       |
| `mcp__weixinpay__weixinpay_internal_get_open_authorization` | 获取开通授权                                 | 内部使用                       |
| `mcp__inspiration-community__community_creation_create`     | 创建灵感社区作品                             | 「发布到灵感社区」             |
| `mcp__inspiration-community__community_creation_search`     | 搜索灵感社区作品                             | 「看看社区里有什么」           |
| `mcp__inspiration-community__community_creation_mine`       | 查看我发布的作品                             | 「我发布过哪些」               |
| `mcp__inspiration-community__community_creation_get`        | 查看某个作品的详情                           | 内部使用                       |
| `mcp__inspiration-community__community_creation_edit`       | 编辑作品                                     | 「改一下我发布的那个」         |
| `mcp__inspiration-community__community_creation_preview`    | 预览作品                                     | 发布前自动调用                 |
| `mcp__inspiration-community__community_creation_relist`     | 重新上架作品                                 | 「重新上架 xxx」               |
| `mcp__inspiration-community__community_creation_unpublish`  | 下架作品                                     | 「下架 xxx」                   |
| `mcp__inspiration-community__community_creation_cancel`     | 取消进行中的创建                             | 内部使用                       |
| `mcp__inspiration-community__community_creation_delete`     | 删除作品                                     | 「删掉这个作品」               |
| `mcp__inspiration-community__community_upload_token`        | 获取上传凭证                                 | 内部使用                       |

## 三、技能（通过 `Skill` 调用）

| 类别     | 技能名称                                                     | 用途                                   |
| -------- | ------------------------------------------------------------ | -------------------------------------- |
| 办公文档 | `workbuddy-pptx`                                             | 创建、修改、解读 PPT                   |
|          | `workbuddy-docx`                                             | 生成、排版、美化 Word                  |
|          | `workbuddy-office-routing`                                   | 读写 Office、PDF、思维导图前的统一入口 |
|          | `workbuddy-local-office-edit`                                | 实时编辑本地已打开的 Office 文件       |
|          | `workbuddy-sheetagent`                                       | 表格读取、编辑、分析的入口             |
|          | `workbuddy-pdf`                                              | 读取、搜索、核对 PDF                   |
|          | `tencent-xmind`                                              | 创建、修改思维导图                     |
|          | `tdoc-orchestrator`                                          | 文档写作与美化的编排入口               |
| 在线文档 | `tencent-docs`                                               | 腾讯文档个人版的创建、编辑、搜索       |
|          | `tencent-saas-docs`                                          | 腾讯文档企业版的创建、编辑、知识库管理 |
|          | `library`                                                    | 资料库、知识库、工作台的入口           |
| 做应用   | `cloud-service`                                              | 网站和小程序接入数据库、登录、文件存储 |
|          | `mini-program-development`                                   | 开发、预览、发布微信小程序             |
|          | `发布为应用`                                                 | 把本地项目发布成在线链接               |
| 内容生成 | `buddy-image-processing`                                     | 图片去字、去水印、增强、修复、抠图     |
|          | `buddy-multimodal-generation`                                | 生成 3D 模型、图片转视频特效           |
| 扩展能力 | `plugin-creator`                                             | 创建、修改插件                         |
|          | `recommend-plugins`                                          | 按任务推荐连接器                       |
|          | `recommend-experts`                                          | 按任务推荐专家                         |
|          | `marketplace-skill-installer`                                | 搜索并安装技能                         |
|          | `expert-manager`                                             | 创建、修改、审查专家包                 |
|          | `skill-creator`                                              | 教你创建新技能                         |
| 行业专用 | `workbuddy-finance-skill`                                    | 金融、股票、基金、量化等场景           |
|          | `geo-map-compliance-guard`                                   | 地图类生成、展示的合规检查             |
|          | `weixinpay-pay` / `weixinpay-register` / `weixinpay-feedback` | 微信支付开通、付款、反馈               |
| 企业微信 | `wecom-media-upload`                                         | 发送本地文件到企业微信聊天             |
|          | `wecom-wedrive-reference`                                    | 读取你在企业微信里引用的微盘文件       |

## 四、使用时的注意点

- **「内部使用」的工具你不用管**，我在对应场景下会自动调用。
- **按需加载的表格、支付、社区工具通常由技能代为调用**，你直接说业务目标即可，比如「读这个 Excel」，不要指定具体工具名。
- **涉及外部系统的工具需要先授权**，包括云服务、企业微信、微信支付、灵感社区；没授权时我会让你在界面上点一次连接。
- **没有直接发送邮件的工具在「直接可用」列表里**，发邮件需要先加载智能体邮箱的发送工具；你说「发封邮件」，我来加载。