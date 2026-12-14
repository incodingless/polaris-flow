# 项目工程结构

## 项目概述

yunlink-server 是一个基于微服务架构的智能客服平台，采用 DDD（领域驱动设计）分层架构。

## 技术栈

| 技术 | 版本 | 说明 |
|------|------|------|
| Java | 17 | 编程语言 |
| Spring Boot | 3.2.0 | 应用框架 |
| Spring Cloud | 2023.0.0 | 微服务框架 |
| Spring AI Alibaba | 1.1.2.0 | AI集成 |
| MyBatis Plus | 3.5.5 | ORM框架 |
| MySQL | 8.0.33 | 关系型数据库 |
| Redisson | 3.25.0 | Redis客户端 |
| Milvus | 2.3.5 | 向量数据库 |
| Knife4j | 4.4.0 | API文档 |

## 模块依赖关系

```
┌─────────────────────────────────────────────────────────────┐
│  yunlink-api-customer  yunlink-api-merchant  yunlink-api-platform  │
│         (yunlink-api 子模块)                                │
└─────────────────────────────────────────────────────────────┘
                          ↓
                   yunlink-api-common
                          ↓
                   yunlink-service
                          ↓
        ┌─────────────────────────────────────────┐
        ↓              ↓                  ↓       ↓
   yunlink-domain  yunlink-repo  yunlink-infra
        ↓
   yunlink-common
```

## 完整目录结构

```
yunlink-server/
├── pom.xml                                    # Maven父POM
│
├── yunlink-common/                           # 公共模块
│   ├── pom.xml
│   ├── AGENTS.md
│   └── src/main/java/com/deepstack/yunlink/common/
│       ├── utility/                          # 工具类
│       ├── constant/                         # 常量定义
│       ├── exception/                        # 异常定义
│       ├── enums/                           # 枚举定义
│       ├── annotation/                       # 注解
│       └── base/                            # 基类
│
├── yunlink-domain/                           # 领域层
│   ├── pom.xml
│   ├── AGENTS.md
│   └── src/main/java/com/deepstack/yunlink/domain/
│       ├── cs/
│       │   ├── tenant/                       # 租户子域
│       │   ├── session/                      # 会话子域
│       │   ├── agent/                        # 客服子域
│       │   ├── allocation/                   # 分配策略子域
│       │   ├── knowledge/                    # 知识库子域
│       │   ├── message/                      # 消息子域
│       │   └── customer/                     # 客户子域
│       └── shared/                           # 共享内核
│
├── yunlink-repo/                             # 仓储层（变化频繁）
│   ├── pom.xml
│   ├── AGENTS.md
│   └── src/main/java/com/deepstack/yunlink/repo/
│       ├── cs/
│       │   ├── tenant/
│       │   │   ├── mapper/                   # Mapper接口
│       │   │   ├── entity/                   # 数据实体
│       │   │   └── repo/                     # 仓储实现
│       │   ├── session/
│       │   ├── agent/
│       │   ├── allocation/
│       │   ├── knowledge/
│       │   ├── message/
│       │   └── customer/
│       └── config/                           # 数据库配置
│   └── src/main/resources/
│       └── mapper/                           # MyBatis XML映射文件
│
├── yunlink-infra/                            # 基础设施层（相对稳定）
│   ├── pom.xml
│   ├── AGENTS.md
│   └── src/main/java/com/deepstack/yunlink/infra/
│       ├── ai/
│       │   ├── llm/                          # LLM服务
│       │   ├── rag/                          # RAG服务
│       │   └── prompt/                       # Prompt模板
│       ├── websocket/                        # WebSocket服务
│       ├── channel/                          # 渠道适配器
│       │   ├── wechat/
│       │   ├── feishu/
│       │   └── web/
│       ├── vector/                           # 向量数据库
│       ├── cache/                            # 缓存服务
│       ├── storage/                          # 文件存储
│       └── config/                           # 功能组件配置
│
├── yunlink-service/                           # 应用服务层
│   ├── pom.xml
│   ├── AGENTS.md
│   └── src/main/java/com/deepstack/yunlink/service/
│       ├── cs/
│       │   ├── tenant/                       # 租户应用服务
│       │   ├── session/                      # 会话应用服务
│       │   ├── agent/                        # 客服应用服务
│       │   ├── allocation/                   # 分配策略应用服务
│       │   ├── knowledge/                    # 知识库应用服务
│       │   ├── message/                      # 消息应用服务
│       │   └── customer/                     # 客户应用服务
│       ├── dto/                              # DTO定义
│       │   ├── request/                      # 请求DTO
│       │   └── response/                     # 响应DTO
│       └── assembler/                        # 组装器
│
├── yunlink-api/                               # API层父模块
│   ├── pom.xml
│   │
│   ├── yunlink-api-common/                   # API层共享模块
│   │   ├── pom.xml
│   │   ├── AGENTS.md
│   │   └── src/main/java/com/deepstack/yunlink/api/common/
│   │       ├── auth/          # 认证授权
│   │       ├── advice/        # 全局异常处理
│   │       ├── interceptor/   # 拦截器
│   │       ├── config/        # 配置
│   │       ├── dto/           # 通用DTO
│   │       │   ├── request/   # 通用请求
│   │       │   └── response/  # 通用响应
│   │       └── util/          # 工具类
│   │
│   ├── yunlink-api-customer/                 # 用户端API（可独立部署）
│   │   ├── pom.xml
│   │   ├── AGENTS.md
│   │   └── src/main/java/com/deepstack/yunlink/api/customer/
│   │       ├── portal/
│   │       │   ├── controller/   # Controller
│   │       │   ├── dto/          # 请求/响应DTO
│   │       │   │   ├── request/
│   │       │   │   └── response/
│   │       │   └── config/      # 配置
│   │       └── CustomerApiApplication.java    # 启动类
│   │   └── src/main/resources/
│   │       ├── application.yml         # 主配置文件
│   │       ├── application-dev.yml     # 开发环境配置
│   │       ├── application-prod.yml    # 生产环境配置
│   │       └── logback-spring.xml      # 日志配置
│   │
│   ├── yunlink-api-merchant/                 # 商户端API（可独立部署）
│   │   ├── pom.xml
│   │   ├── AGENTS.md
│   │   └── src/main/java/com/deepstack/yunlink/api/merchant/
│   │       ├── portal/
│   │       │   ├── controller/   # Controller
│   │       │   ├── dto/          # 请求/响应DTO
│   │       │   │   ├── request/
│   │       │   │   └── response/
│   │       │   └── config/      # 配置
│   │       └── MerchantApiApplication.java    # 启动类
│   │   └── src/main/resources/
│   │       ├── application.yml         # 主配置文件
│   │       ├── application-dev.yml     # 开发环境配置
│   │       ├── application-prod.yml    # 生产环境配置
│   │       └── logback-spring.xml      # 日志配置
│   │
│   └── yunlink-api-platform/                 # 平台端API（可独立部署）
│       ├── pom.xml
│       ├── AGENTS.md
│       └── src/main/java/com/deepstack/yunlink/api/platform/
│           ├── portal/
│           │   ├── controller/   # Controller
│           │   ├── dto/          # 请求/响应DTO
│           │   │   ├── request/
│           │   │   └── response/
│           │   └── config/      # 配置
│           └── PlatformApiApplication.java    # 启动类
│       └── src/main/resources/
│           ├── application.yml         # 主配置文件
│           ├── application-dev.yml     # 开发环境配置
│           ├── application-prod.yml    # 生产环境配置
│           └── logback-spring.xml      # 日志配置
│
├── docs/                                     # 文档目录
│   ├── prd/                                  # 需求文档
│   ├── arch/                                 # 架构文档
│   ├── design/                               # 详细设计
│   └── context/                              # 项目上下文
│       ├── PROJECT_FEATURE_OVERVIEW.md
│       └── PROJECT_STRUCTURE.md
│
├── .trae/                                    # Trae配置
├── .vscode/                                  # VSCode配置
├── AGENTS.md                                 # 项目规则
├── SOUL.md                                   # 项目灵魂
└── LICENSE                                   # 许可证
```

## 模块职责说明

### 共享模块（所有端共用）

#### 1. yunlink-common（公共基础层）
- 通用工具类 (utility)
- 常量定义 (constant)
- 异常体系 (exception)
- 基础注解 (annotation)
- 基类定义 (base)

#### 2. yunlink-domain（领域层）
- 领域模型（聚合根、实体）
- 值对象
- 领域服务
- 仓储接口定义（repo）
- 领域事件

#### 3. yunlink-repo（仓储层）
- 仓储接口实现（repo）
- 数据实体（DO）
- DAO/Mapper
- 数据库配置
- 缓存实现
- **变化频繁，需要持续更新维护**

#### 4. yunlink-infra（基础设施层）
- AI能力组件（LLM、RAG）
- WebSocket服务
- 消息推送
- 向量数据库操作
- 缓存服务
- 文件存储
- 多渠道适配器
- **相对稳定，开发完成后基本不动**

#### 5. yunlink-service（应用服务层）
- 应用服务（Application Service）
- DTO/VO定义
- 事务协调
- 领域事件发布
- 权限校验

### API层共享模块

#### 6. yunlink-api-common（API层共享）
- 统一认证授权
- 全局异常处理
- 通用拦截器
- API文档配置
- 通用请求/响应对象

### API模块（可独立部署）

#### 7. yunlink-api-customer（用户端API）
- 客户会话创建和管理
- 客户消息收发
- 机器人客服交互
- 转人工客服
- 会话历史查询
- WebSocket连接

#### 8. yunlink-api-merchant（商户端API）
- 客服登录和认证
- 客服工作台
- 会话接入和处理
- 会话转接
- 客服管理
- 客服分组管理
- 技能标签管理
- 分配策略配置
- 知识库管理
- WebSocket连接

#### 9. yunlink-api-platform（平台端API）
- 平台管理员登录和认证
- 租户管理
- 商户管理
- 平台配置管理
- 统计报表
- 系统监控
- 运营数据查看

## 模块依赖规则

| 模块 | 可依赖 | 不可依赖 |
|------|--------|----------|
| yunlink-api-customer | yunlink-api-common | 其他API模块 |
| yunlink-api-merchant | yunlink-api-common | 其他API模块 |
| yunlink-api-platform | yunlink-api-common | 其他API模块 |
| yunlink-api-common | yunlink-service | API模块 |
| yunlink-service | domain、repo、infra | API模块 |
| yunlink-domain | yunlink-common | repo、infra、service、API |
| yunlink-repo | yunlink-domain | service、API |
| yunlink-infra | yunlink-common | domain、repo、service、API |
| yunlink-common | 无 | 所有业务模块 |

## 包名规范

| 包名规则 | 说明 |
|---------|------|
| base package | `com.deepstack.yunlink` |
| controller 包 | `com.deepstack.yunlink.api.{端}.portal` |
| domain 包 | `com.deepstack.yunlink.domain` |
| service 包 | `com.deepstack.yunlink.service` |
| repository 包 | `com.deepstack.yunlink.repo` |
| infrastructure 包 | `com.deepstack.yunlink.infra` |
| tools 包 | `com.deepstack.yunlink.common.utility` |

## 开发指南

### 添加新功能步骤

1. **领域层**：在 `yunlink-domain` 中定义领域模型和仓储接口
2. **仓储层**：在 `yunlink-repo` 中实现仓储、定义DO和Mapper
3. **基础设施层**：如需要，在 `yunlink-infra` 中添加技术组件
4. **应用服务层**：在 `yunlink-service` 中实现应用服务、DTO和组装器
5. **API层**：在对应的 `yunlink-api-{端}` 中添加Controller
6. **配置**：如需要，在对应的API模块中添加配置

### 命名规范

参照项目根目录 `AGENTS.md` 中的命名约定。

### 代码规范

- 文件大小不超过1000行
- 添加必要的注释说明代码意图
- 遵循Checkstyle、PMD、StopBugs、Sonar检查规则

---

## 关于模块分离的设计说明

### yunlink-repo 和 yunlink-infra 的分离
**设计初衷：**
- **yunlink-repo**：负责数据持久化相关代码（Mapper、Entity、Repository实现），这部分会随着业务需求频繁变化，需要持续更新维护
- **yunlink-infra**：负责AI组件、外部接口、技术组件等，这部分一旦开发完成后趋于稳定，基本上不动

**符合开闭原则（Open/Closed Principle）：**
- 对扩展开放：可以在 yunlink-infra 中稳定运行的同时，持续在 yunlink-repo 中添加新的数据访问逻辑
- 对修改关闭：稳定的基础设施代码不需要频繁修改

### 三端API分离
**设计初衷：**
- **独立部署**：三个端可以独立部署，灵活扩展
- **职责清晰**：每个端有明确的职责边界
- **便于维护**：各端代码独立，互不影响
- **共享认证**：三端使用统一的认证机制，通过 yunlink-api-common 共享
