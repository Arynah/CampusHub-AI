# CampusHub Phase 3 —— 核心类图设计_交付物2

# 2.1 AI 原始设计（存在问题）

AI 初始设计采用：

```text
单 Task 类 + category 字段
```

即：

```text
Task
 ├── category = errand
 ├── category = study
 ├── category = secondhand
 └── category = team
```

所有业务字段全部堆积在 Task 中。

例如：

```text
pickupCode
courseName
sellingPrice
memberLimit
```

全部放在一个类。

该设计存在严重 SOLID 问题。

---

# 2.2 SOLID 检查表

| SOLID 原则 | AI 原始设计问题                        | 是否违反 | 修正方案                           |
| -------- | -------------------------------- | ---- | ------------------------------ |
| S 单一职责原则 | Task 同时负责跑腿、辅导、二手、组队业务           | 是    | 拆分为四个 Task 子类                  |
| O 开闭原则   | 新增任务类型需修改 Task 类                 | 是    | 使用 Task 抽象父类 + 继承扩展            |
| L 里氏替换原则 | 子类型逻辑依赖 category 判断，无法真正替换       | 是    | 使用真实继承结构                       |
| I 接口隔离原则 | RecommendationService 初稿包含过多无关方法 | 是    | 提炼 RecommendationStrategy 接口   |
| D 依赖倒置原则 | MatchService 直接依赖具体推荐实现          | 是    | 改为依赖 RecommendationStrategy 抽象 |

---

# 2.3 详细问题分析与修复

## （1）S —— 单一职责原则（SRP）

### AI 原始问题

初始 Task 类：

```text
Task
```

同时负责：

* 快递代取
* 学习辅导
* 二手交易
* 组队匹配

导致：

* 类过于庞大
* 业务耦合严重
* 修改风险高

### 修复方案

采用继承结构：

```text
Task
 ├── ErrandTask
 ├── StudyTask
 ├── SecondHandTask
 └── TeamTask
```

每个类只负责自己的业务。

---

## （2）O —— 开闭原则（OCP）

### AI 原始问题

新增任务类型时：

```text
兼职任务
拼车任务
宠物代养
```

必须修改：

```text
Task
```

违反：

* 对扩展开放
* 对修改关闭

### 修复方案

采用抽象父类：

```text
abstract Task
```

新增类型：

```text
class RideShareTask extends Task
```

无需修改已有代码。

---

## （3）L —— 里氏替换原则（LSP）

### AI 原始问题

原始设计通过：

```text
if(task.category == xxx)
```

决定行为。

本质上：

并未真正使用多态。

### 修复方案

改为真实继承：

```text
Task <|-- StudyTask
```

子类可替换父类使用。

---

## （4）I —— 接口隔离原则（ISP）

### AI 原始问题

推荐接口初稿：

```text
recommendByDistance()
recommendByHistory()
recommendByCredit()
recommendHotTasks()
```

接口过于庞大。

### 修复方案

改为：

```text
RecommendationStrategy
```

仅保留：

```text
recommend(userId)
```

不同策略自行实现。

---

## （5）D —— 依赖倒置原则（DIP）

### AI 原始问题

MatchService：

```text
new DistanceRecommendationService()
```

高层模块直接依赖低层实现。

### 修复方案

改为：

```text
MatchService -> RecommendationStrategy
```

依赖抽象接口。

---

# 2.4 修复后的最终设计收益

修复后系统具备：

* 更清晰领域建模
* 更强扩展能力
* 更低耦合度
* 更高可维护性
* 更符合面向对象设计
* 更适合后续数据库设计

同时：

* 满足 P3 验收要求
* 满足 SOLID 原则检查
* 满足至少两种设计模式要求
* 满足 AI 缺陷注入实验要求
