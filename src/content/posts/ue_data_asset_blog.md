---
title: UDataAsset与UPrimaryDataAsset
date: 2026-12-24
categories:
  - Unreal Engine
tags:
  - UE5
  - C++
  - DataAsset
  - AssetManager
description: 面向初学者的 UDataAsset 与 UPrimaryDataAsset 完整入门指南，从设计动机、核心概念、AssetManager 配置到硬/软引用与常见踩坑。
---

做游戏开发时，我们迟早会遇到一个经典问题：**代码逻辑明明只有一套，但兵种、武器、道具、建筑却有几十上百种，这些配置数据该放在哪？**

如果你也纠结过 `UDataAsset`、`UPrimaryDataAsset` 和 `UDataTable` 到底怎么选，这篇文章会带你从零理清它们的来龙去脉。

## TL;DR（先看结论）

| 类型                    | 一句话定位                 | 适合场景                                                        |
| ----------------------- | -------------------------- | --------------------------------------------------------------- |
| **`UDataAsset`**        | 纯粹的“数据卡片”           | 配置数量不多，由 Actor/Manager **直接拖引用**即可               |
| **`UPrimaryDataAsset`** | 带全项目“身份证”的数据卡片 | 需要**全局枚举、短 ID 存档/联网、异步按需加载、分包/Cook 管理** |
| **`UDataTable`**        | Excel 风格的二维数值表     | 几百上千行纯同构数值（如掉落表、升级经验表）                    |

---

## 1. 先解决一个问题：没有 DataAsset 会怎样？

假设我们在做一个 RTS 游戏，有**步兵（Trooper）**、**工人（Worker）**、**迫击炮（Mortar）**、**先锋（Vanguard）**等多种单位。它们都需要：

- 名字（`DisplayName`）
- 移速（`MoveSpeed`）、碰撞半径（`CapsuleRadius`）
- 模型（`SkeletalMesh`）、图标（`Icon`）、动画（`IdleAnim` / `MoveAnim` / `AttackAnim`）

初学者常见的三种做法各有痛点：

1. **硬编码在 C++**：`if (Type == "Trooper") MoveSpeed = 500.f;`  
   策划每改一个数值都要重新编译 C++，几乎没法协作。
2. **每个单位建一个子蓝图**：`BP_Trooper`、`BP_Worker`……都继承自单位基类。  
   明明只是数值不同，却造了一堆蓝图类，逻辑和配置混在一起；想读步兵移速时，往往不得不把整个蓝图类加载进内存。
3. **只用 DataTable（数据表）**：  
   适合纯数值批量管理，但不太方便做复杂的资产结构扩展，而且**多人同时改同一张 `.uasset` 表格非常容易冲突**。

### DataAsset 的核心思想：数据与逻辑分离

- 单位 Actor 类（例如 `ARTSUnit`）只负责**逻辑**：怎么移动、怎么播动画、怎么被选中。
- 数据资产（例如 `DA_U_Trooper`）只负责**数据**：叫什么名字、移速 500、用哪个模型、播哪个待机动画。

> **一句话类比**：`ARTSUnit` 是一台空的游戏机，`UDataAsset` 就是插进去的**游戏卡带**。机器只有一种，换张卡带就变成另一种兵种。

而且每个兵种都是**独立的 `.uasset` 文件**（如 `DA_U_Trooper.uasset`、`DA_U_Worker.uasset`），策划改步兵、美术换工人图标，各自提交互不冲突。

---

## 2. UDataAsset：最纯粹的“数据卡片”

### 2.1 继承关系

`UDataAsset` 直接继承自 `UObject`（**不是 Actor**，不能拖进关卡摆放，没有 Transform，没有 Tick）：

```text
UObject
 └── UDataAsset
      └── UPrimaryDataAsset
           └── 你的数据类（例如 URTSUnitDefinition）
```

### 2.2 最简 C++ 写法

```cpp
// MyWeaponData.h
#pragma once

#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "MyWeaponData.generated.h"

class UTexture2D;

UCLASS(BlueprintType)
class UMyWeaponData : public UDataAsset
{
	GENERATED_BODY()

public:
	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Weapon")
	FText WeaponName;

	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Weapon")
	float Damage = 25.0f;

	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Weapon")
	TObjectPtr<UTexture2D> Icon = nullptr;
};
```

三个常用宏/说明符：

- `UCLASS(BlueprintType)`：让蓝图可以声明该类型的变量并读取属性。
- `EditDefaultsOnly`：DataAsset 本身没有关卡实例，通常写 `EditDefaultsOnly`（写 `EditAnywhere` 也可以编辑）。
- `BlueprintReadOnly`：防止运行时蓝图误改配置资产本身——**DataAsset 应该作为只读模板数据**，运行时的动态状态（如当前血量）要保存在 Actor 或 `AttributeSet` 里。

### 2.3 在编辑器里创建和使用

1. 编译后打开 UE 编辑器。
2. 在 Content Browser 右键 → **Miscellaneous（杂项） → Data Asset**。
3. 选择你的 C++ 类（如 `MyWeaponData`）。
4. 命名为 `DA_Rifle`，双击打开填数值、拖资源。
5. 在 Actor 或 Component 里加一个引用属性：

```cpp
UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Data")
TObjectPtr<UMyWeaponData> WeaponData;
```

然后在蓝图细节面板中把 `DA_Rifle` 拖进去即可。

### 2.4 UDataAsset 的局限性

只要你手里已经有指向某个 `UDataAsset` 的引用，它就非常简单好用。但项目稍微变大，你就会遇到 4 个问题：

1. **怎么列出全项目所有单位定义？**（例如做造兵 UI 列表）——`UDataAsset` 自己不知道同类资产还有多少。
2. **存档 / 网络同步怎么表示“这是哪个兵种”？**——总不能每次都传一整串长路径 `/Game/RTS/Data/Units/DA_U_Trooper.DA_U_Trooper`。
3. **打包（Cook）和分包（Chunk / DLC）怎么统一制定规则？**
4. **怎么按需异步加载某一个兵种，而不是开局把所有模型全塞进内存？**

这正是 `UPrimaryDataAsset` 要解决的问题。

---

## 3. UPrimaryDataAsset：带“身份证号”的升级版

### 3.1 它和 UDataAsset 的核心区别

`UPrimaryDataAsset` 是 `UDataAsset` 的直接子类，核心能力只有一件大事：**给资产发放全项目唯一的“身份证号”——`FPrimaryAssetId`**，让它能被 UE 的 **`UAssetManager`** 统一登记、查询、异步加载、分包和 Cook。

> **生活类比**：
>
> - `UDataAsset` = 抽屉里的一张名片（别人得知道抽屉在哪，亲手拿才能用）。
> - `UPrimaryDataAsset` = 图书馆里**已编目**的书（有唯一索书号，管理员随时能查到馆藏列表、按编号借阅，不用一次搬空整个书库）。

### 3.2 认识 `FPrimaryAssetId`

`FPrimaryAssetId` 由两部分组成：

```text
FPrimaryAssetId = (PrimaryAssetType, PrimaryAssetName)
                      ↑ 类型（类别）      ↑ 名称（个体）
```

以 RTS 里的步兵为例：

- `PrimaryAssetType` = `RTSUnit`
- `PrimaryAssetName` = `DA_U_Trooper`（资产文件名 `GetFName()`）

拼成字符串就是：`RTSUnit:DA_U_Trooper`。

### 3.3 重写 `GetPrimaryAssetId()`

```cpp
// RTSUnitDefinition.h
#pragma once

#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "RTSUnitDefinition.generated.h"

class USkeletalMesh;
class UTexture2D;

UCLASS(BlueprintType)
class URTSUnitDefinition : public UPrimaryDataAsset
{
	GENERATED_BODY()

public:
	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Identity")
	FText DisplayName;

	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Movement")
	float MoveSpeed = 500.0f;

	// ... 更多字段 ...

	virtual FPrimaryAssetId GetPrimaryAssetId() const override;
};
```

```cpp
// RTSUnitDefinition.cpp
#include "RTSUnitDefinition.h"

FPrimaryAssetId URTSUnitDefinition::GetPrimaryAssetId() const
{
	return FPrimaryAssetId(FName(TEXT("RTSUnit")), GetFName());
}
```

> **为什么建议显式重写？**  
> 即使不重写，`UPrimaryDataAsset` 默认也会返回一个 ID（`Type` 默认取类名，`Name` 取资产名）。显式返回稳定的字符串（如 `"RTSUnit"`），以后就算重构 C++ 类名，也不会破坏存档或配置里的 ID。

### 3.4 进阶：Asset Bundles（资源打包标签）

很多时候我们想**分阶段加载**同一个资产里的不同资源。例如：打开造兵 UI 只需要**图标**，真正往战场上放单位时才需要**骨骼网格体**。

```cpp
UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "UI", meta = (AssetBundles = "UI"))
TSoftObjectPtr<UTexture2D> Icon;

UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Visuals", meta = (AssetBundles = "Game"))
TSoftObjectPtr<USkeletalMesh> SkeletalMesh;
```

打上 `AssetBundles` 标签后：

- 进 UI 界面时只加载 `"UI"` 组 → 只把图标读进内存。
- 实际生成兵种时再加载 `"Game"` 组 → 才异步加载模型。

*(注意：`AssetBundles` **只对软引用生效**，原因见第 5 节。)*

---

## 4. UAssetManager：管理身份证的“图书管理员”

光让类继承 `UPrimaryDataAsset` **还不够**——你不告诉 `UAssetManager` 去哪个目录扫描，它根本不知道这些资产的存在。

### 4.1 必做一步：配置 `Primary Asset Types to Scan`

整体工作流可以用这张图概括：

```text
Project Settings 配置扫描目录
        │
        ▼
AssetManager 启动时扫描 .uasset
        │  调用 GetPrimaryAssetId() 登记
        ▼
得到索引表：("RTSUnit", "DA_U_Trooper") -> 资产路径
        │
        ▼
运行时调用 GetPrimaryAssetIdList / LoadPrimaryAsset
```

打开 **Project Settings → Game → Asset Manager → Primary Asset Types to Scan**，新增一条规则：

| 字段                      | 推荐填写               | 说明                                                                         |
| ------------------------- | ---------------------- | ---------------------------------------------------------------------------- |
| **Primary Asset Type**    | `RTSUnit`              | **必须和 `GetPrimaryAssetId()` 返回的 Type 完全一致**                        |
| **Asset Base Class**      | `RTSUnitDefinition`    | 资产的 C++ 基类                                                              |
| **Has Blueprint Classes** | `false`                | 直接右键创建的 DataAsset 实例保持 `false`；如果是继承它的蓝图子类才勾 `true` |
| **Directories**           | `/Game/RTS/Data/Units` | 启动时要扫描的目录                                                           |
| **Rules → Cook Rule**     | `Always Cook`（按需）  | 即使没被关卡直接引用，打包时也包含这些资产                                   |

对应的 `Config/DefaultGame.ini` 写法示例：

```ini
[/Script/Engine.AssetManagerSettings]
+PrimaryAssetTypesToScan=(PrimaryAssetType="RTSUnit",AssetBaseClass="/Script/YourGame.RTSUnitDefinition",bHasBlueprintClasses=False,bIsEditorOnly=False,Directories=((Path="/Game/RTS/Data/Units")),SpecificAssets=,Rules=(Priority=-1,ChunkId=-1,bApplyRecursively=True,CookRule=AlwaysCook))
```

*(把 `YourGame` 换成你实际的模块名；直接在编辑器 UI 里配好会自动写入正确格式。)*

### 4.2 查询与异步加载代码示例

```cpp
#include "Engine/AssetManager.h"

UAssetManager& Manager = UAssetManager::Get();

// 1. 枚举所有已登记的 RTSUnit（只拿 ID，不加载资产本体，非常快）
TArray<FPrimaryAssetId> UnitIds;
Manager.GetPrimaryAssetIdList(FPrimaryAssetType(TEXT("RTSUnit")), UnitIds);

// 2. 异步加载指定单位（推荐，避免主线程卡顿）
const FPrimaryAssetId TrooperId(FName(TEXT("RTSUnit")), FName(TEXT("DA_U_Trooper")));
Manager.LoadPrimaryAsset(
	TrooperId,
	TArray<FName>(), // 若配置了 AssetBundles，可传入 { FName("UI") } 或 { FName("Game") }
	FStreamableDelegate::CreateWeakLambda(this, [TrooperId]()
	{
		if (URTSUnitDefinition* Def = Cast<URTSUnitDefinition>(
			UAssetManager::Get().GetPrimaryAssetObject(TrooperId)))
		{
			UE_LOG(LogTemp, Log, TEXT("Loaded unit: %s"), *Def->DisplayName.ToString());
		}
	})
);
```

蓝图中也有完全对应的节点：**`Get Primary Asset Id List`** 与 **`Async Load Primary Asset`**。

---

## 5. 硬引用 vs 软引用：新手最容易踩的内存坑

在 `UDataAsset` / `UPrimaryDataAsset` 里引用模型、贴图、动画时，有两种常见写法：

| 写法       | 类型                            | 加载行为                                                   | 适用场景                                 |
| ---------- | ------------------------------- | ---------------------------------------------------------- | ---------------------------------------- |
| **硬引用** | `TObjectPtr<USkeletalMesh>`     | 一加载 DataAsset，就**立刻连锁加载**引用的模型、贴图、动画 | 资产较少、体量小，或加载后马上必用       |
| **软引用** | `TSoftObjectPtr<USkeletalMesh>` | DataAsset 里**只存路径**，不立刻加载模型；需要时再异步加载 | 单位/道具/皮肤很多，需控制内存与启动耗时 |

> **形象比喻**：
>
> - 硬引用 = 名片后面用铁链拴着真模型，拿名片必须连人带车一起搬走。
> - 软引用 = 名片上只写着“模型放在 3 号仓库 B 架”，真要用时再按地址去搬。

两个小提醒：

- `AssetBundles` **只对软引用（`TSoftObjectPtr` / `TSoftClassPtr` / `FSoftObjectPath`）生效**。如果字段写的是 `TObjectPtr<...>`，它早就随 DataAsset 一起硬加载进来了。
- 使用软引用前记得检查是否已加载（`SoftPtr.Get()`），没加载时优先走异步加载，尽量不要在战斗帧里直接调 `LoadSynchronous()` 卡住主线程。

---

## 6. 实战复盘：RTS 项目里的 3 个常见现状

在实际写一个 RTS Demo 时，你经常会看到下面这样的设计演进过程——正好可以对照检查自己的项目：

假设我们建了两个类：

- `URTSUnitDefinition : public UPrimaryDataAsset`（返回 `("RTSUnit", GetFName())`），存放 `DisplayName`、`GameplayTag`、模型、图标、动画、移动与碰撞参数。
- `URTSBuildingDefinition : public UPrimaryDataAsset`（返回 `("RTSBuilding", GetFName())`），存放建筑参数与占位尺寸 `FootprintSize`。

资产按目录归类：

- `/Game/RTS/Data/Units/`（如 `DA_U_Trooper`、`DA_U_Worker`、`DA_U_Mortar`）
- `/Game/RTS/Data/Buildings/`（如 `DA_B_Barracks`、`DA_B_Hub`、`DA_B_Turret`）

在早期开发中，非常容易出现以下 **3 个典型现状**：

1. **继承了 `UPrimaryDataAsset`，却忘了注册扫描规则**  
   `Config/DefaultGame.ini` 里只有默认的 `Map`、`PrimaryAssetLabel`、`GameFeatureData`，漏掉了 `RTSUnit` 和 `RTSBuilding`。结果调用 `GetPrimaryAssetIdList("RTSUnit")` 始终返回空数组。
2. **还在用硬编码路径 `LoadObject` 加载**  
   比如调试代码里直接写：

   ```cpp
   URTSUnitDefinition* TrooperDef = LoadObject<URTSUnitDefinition>(
       nullptr, TEXT("/Game/RTS/Data/Units/DA_U_Trooper.DA_U_Trooper"));
   ```

   早期测试没问题，但正式做造兵、存档、联网时，改成通过 `AssetManager` + `FPrimaryAssetId` 加载会稳妥得多。
3. **前期直接用了硬引用 `TObjectPtr`**  
   当只有 6 种单位、6 种建筑时，`TObjectPtr` 简单直接、不易空指针；等规模上来后，再逐步把 `SkeletalMesh`、`Icon`、动画迁到 `TSoftObjectPtr` + `AssetBundles` 是很合理的渐进式演进。

---

## 7. 新手避坑清单

1. **不要在 DataAsset 里存运行时可变状态**（如当前血量、剩余弹药、位置）：它是共享的只读模板资产，运行时修改会影响所有引用它的单位。
2. **`GetPrimaryAssetIdList` 查不到东西** → 检查 **Project Settings → Asset Manager → Primary Asset Types to Scan** 里的 `Primary Asset Type` 拼写与目录路径。
3. **改完 `DefaultGame.ini` 好像没生效** → 重启 UE 编辑器，`AssetManager` 会在启动阶段重新扫描索引。
4. **打包（Package）后 `LoadPrimaryAsset` 找不到资产** → 检查扫描规则的 `Cook Rule` 是否设为 `Always Cook`（或确认资产被其他已 Cook 资产引用）。
5. **想用 `AssetBundles` 懒加载，却把字段写成了 `TObjectPtr`** → 必须改成软引用（`TSoftObjectPtr` / `TSoftClassPtr` / `FSoftObjectPath`）。

---

## 小结

- 想**简单拆分数据与逻辑**，直接用 **`UDataAsset`**。
- 想让资产**被全局索引、短 ID 传输、按需异步加载和分包 Cook**，用 **`UPrimaryDataAsset`** + **`UAssetManager`** 扫描规则。
- 资产规模变大后，记得配合 **`TSoftObjectPtr`** + **`AssetBundles`** 控制内存。
