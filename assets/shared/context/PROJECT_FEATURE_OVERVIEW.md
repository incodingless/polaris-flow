## 项目详细信息

### 描述

<!-- 从技术角度描述项目的基本情况 ，例如：A microservice-based e-commerce platform, including portal, merchant, and common modules. -->

## 技术栈
<!-- 技术栈，包括语言、框架、AI框架、Web框架、数据访问、数据库、缓存、配置中心、安全、映射、JSON、测试等 -->

| 类别 | 技术 |
|----------|------------|
| Language | {{.Language}} |
{{.Content}}
 

## 项目结构

### 1. 项目结构概述

The code project is a multi-project engineering based on Maven.

### 1.1 Maven Modules

| Module Name | Description | Directory |
|-------------|-------------|-----------|
| yunlink-common | 公共模块 - 通用工具类、常量、异常定义、基类等 | yunlink-common/ |
| yunlink-domain | 领域层 - 领域模型、值对象、领域服务、仓储接口 | yunlink-domain/ |
| yunlink-repo | 仓储层 - 仓储实现、DAO、数据实体、数据库配置 | yunlink-repo/ |
| yunlink-infra | 基础设施层 - AI能力组件、WebSocket、外部接口、技术组件 | yunlink-infra/ |
| yunlink-service | 应用服务层 - 应用服务、DTO、业务编排 | yunlink-service/ |
| yunlink-api | API层 - 包含多个子模块，提供各端REST接口 | yunlink-api/ |
| yunlink-api-common | API共享模块 - 认证、异常处理、通用工具等 | yunlink-api/yunlink-api-common/ |
| yunlink-api-customer | 用户端API - 客户咨询、会话、消息等接口 | yunlink-api/yunlink-api-customer/ |
| yunlink-api-merchant | 商户端API - 客服工作台、商户管理等接口 | yunlink-api/yunlink-api-merchant/ |
| yunlink-api-platform | 平台端API - 平台运营管理等接口 | yunlink-api/yunlink-api-platform/ |

### 2. “docs” 目录
这个目录包含项目相关的文件：

— prd：产品要求文档
- arch：架构文档
- 背景：项目知识背景

## Layer Dependencies


### 2.1 Data Flow Dependencies (数据流向依赖)

| Direction | Layer | Data Flow Description | Dependencies |
|-----------|-------|------------------------|--------------|
| ↓ 请求流向 | API Layer | 接收HTTP请求，参数校验，调用Service层 | 依赖 yunlink-service |
| ↓ | Service Layer | 业务编排，DTO转换，调用Domain层和Infra层 | 依赖 yunlink-domain、yunlink-infra |
| ↓ | Domain Layer | 业务逻辑处理，通过仓储接口操作数据 | 依赖 yunlink-repo（仓储接口）、yunlink-common |
| ↓ | Infra Layer | 提供技术能力支持（缓存、消息、AI等） | 依赖 yunlink-common |
| ↓ | Repo Layer | 数据访问实现，与数据库交互 | 依赖 yunlink-domain（实体）、yunlink-common |
| ↑ 响应流向 | Repo Layer | 返回数据库查询结果（实体对象） | → Domain Layer |
| ↑ | Domain Layer | 返回领域模型或领域服务结果 | → Service Layer |
| ↑ | Service Layer | 转换为DTO返回 | → API Layer |
| ↑ | API Layer | 包装为统一响应格式返回给客户端 | → 客户端 |

**核心依赖原则：**
1. **单向依赖**：上层依赖下层，下层不依赖上层
2. **Domain 为核心**：Domain 层是业务核心，不依赖其他业务层
3. **Common 为基础**：所有层都依赖 yunlink-common
4. **接口隔离**：Domain 层定义仓储接口，Repo 层实现接口


## 命名约定

### 1. 包命名约定

- base package: `com.deepstack.yunlink`
- controller package: `portal`
- domain model package: `domain`
- service package: `service`
- repository package: `repo`
- infrastructure package: `infra`
- tools package: `utility`
  All the base packages are implemented with different business implementations based on business sub-packages.

### 2. 类/接口命名约定

- Category/Interface, Large camel case, noun, e.g. `UserService`, `OrderService`
- Method, Small camel case, verb + noun structure, describes **what to do** rather than **how to do**, e.g. `getUserById`, `createOrder`
- Variable, Small camel case, noun, meaningful, e.g. `userName`, `orders`
- Constant, All in uppercase, underscore connection, e.g. `MAX_CONNECTION_COUNT`
- DTO/VO Object, Suffix indicates purpose, e.g. `UserDTO`, `OrderCreateRequest`