# 项目特定编码规范

本文档记录 yunlink-server 项目中特定的编码约定，这些约定优先于通用规范。

## 1. 枚举类（Enum）写法

### 1.1 规范要点

| 要求 | 说明 |
|-----|------|
| 实现接口 | 必须实现 `ArrayValuable<T>` 接口 |
| 注解 | 使用 `@Getter` 注解，不使用 `@AllArgsConstructor` |
| 属性 | 必须包含 `name`、`code`、`value` 三个属性，使用 `private final` 修饰 |
| 查找 Map | 必须定义静态 Map 用于快速查找，使用静态代码块初始化 |
| 查找方法 | 必须提供静态查找方法（如 `fromCode`、`fromValue` 等） |
| 注释 | 类、枚举值、公共方法都必须有 Javadoc 注释 |
| 命名 | 类名大驼峰（不使用 Enum 后缀），枚举值全大写下划线分隔 |

### 1.2 标准示例

```java
package com.deepstack.yunlink.domain.cs.channel;

import java.util.HashMap;
import java.util.Map;

import com.deepstack.yunlink.common.base.ArrayValuable;

import lombok.Getter;

/**
 * 渠道类型枚举。
 */
@Getter
public enum ChannelType implements ArrayValuable<ChannelType> {

    /**
     * 微信公众号渠道。
     */
    WECHAT("微信公众号", "wechat", 1),

    /**
     * 飞书机器人渠道。
     */
    FEISHU("飞书机器人", "feishu", 2),

    /**
     * 网页客服渠道。
     */
    WEB("网页客服", "web", 3);

    /**
     * 名称
     */
    private final String name;

    /**
     * 编码
     */
    private final String code;

    /**
     * 值
     */
    private final int value;

    /**
     * 编码到枚举的映射
     */
    private static final Map<String, ChannelType> CODE_MAP = new HashMap<>();

    static {
        for (ChannelType type : values()) {
            CODE_MAP.put(type.getCode(), type);
        }
    }

    /**
     * 构造函数
     *
     * @param name 名称
     * @param code 编码
     * @param value 值
     */
    private ChannelType(String name, String code, int value) {
        this.name = name;
        this.code = code;
        this.value = value;
    }

    /**
     * 根据渠道类型编码获取渠道类型。
     *
     * @param code 渠道类型编码
     * @return 渠道类型，如果不存在则返回 null
     */
    public static ChannelType fromCode(String code) {
        return CODE_MAP.get(code);
    }

    @Override
    public ChannelType[] getArray() {
        return values();
    }
}
```

## 注意事项

1. **优先级**：本文档约定优先于通用规范（Google Java Style、Alibaba Java Guidelines 等）
2. **一致性**：所有代码必须遵循本文档约定